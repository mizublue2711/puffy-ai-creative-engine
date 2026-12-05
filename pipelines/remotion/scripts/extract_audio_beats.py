#!/usr/bin/env python3
"""
Deterministic Audio-Reactive Beat & Frequency Extractor for PuffyMasterCommercial.

Decodes `public/audio/bgm/master_bgm_track.mp3` via ffmpeg into mono 44.1kHz float32 PCM,
then uses scipy.signal + numpy to extract:
  - bassEnergy (20Hz - 150Hz) normalized [0.0, 1.0] per frame (1890 frames @ 30fps)
  - trebleEnergy (5kHz - 16kHz) normalized [0.0, 1.0] per frame
  - kickFrames (sub-bass/kick onset peaks)
  - snareFrames (mid-high crack/snare onset peaks)
  - dropFrames (structural energy surges / beat drops snapped to nearest kickFrame)

Output: `src/data/audio_beat_map.json`
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import List

import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, find_peaks, sosfiltfilt

FPS = 30
TOTAL_FRAMES = 1890
SAMPLE_RATE = 44100
HOP_SAMPLES = SAMPLE_RATE // FPS  # 1470 samples per 30fps frame


def decode_audio_mono_f32(audio_path: Path, sample_rate: int, total_samples: int) -> np.ndarray:
    """Decode any audio file to mono float32 PCM using ffmpeg."""
    if not audio_path.exists():
        raise FileNotFoundError(f"Audio source not found: {audio_path}")

    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-i",
        str(audio_path),
        "-ac",
        "1",
        "-ar",
        str(sample_rate),
        "-f",
        "f32le",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    samples = np.frombuffer(proc.stdout, dtype=np.float32)

    if samples.size < total_samples:
        padded = np.zeros(total_samples, dtype=np.float32)
        padded[: samples.size] = samples
        return padded
    return samples[:total_samples].copy()


def bandpass_filter(signal: np.ndarray, low_hz: float, high_hz: float, sr: int, order: int = 4) -> np.ndarray:
    """Zero-phase Butterworth bandpass filter."""
    nyq = 0.5 * sr
    low = max(1e-5, low_hz / nyq)
    high = min(0.9999, high_hz / nyq)
    sos = butter(order, [low, high], btype="bandpass", output="sos")
    return sosfiltfilt(sos, signal).astype(np.float32)


def frame_rms(signal: np.ndarray, total_frames: int, hop: int) -> np.ndarray:
    """Compute per-frame RMS energy aligned to exact video frames."""
    trimmed = signal[: total_frames * hop].reshape(total_frames, hop)
    return np.sqrt(np.mean(trimmed * trimmed, axis=1) + 1e-12)


def normalize_energy(values: np.ndarray, percentile: float = 99.0) -> np.ndarray:
    """Normalize energy array to [0.0, 1.0] using robust high-percentile scaling."""
    scale = float(np.percentile(values, percentile))
    if scale <= 1e-9:
        return np.zeros_like(values, dtype=np.float64)
    return np.clip(values / scale, 0.0, 1.0)


def detect_band_onsets(
    band_rms: np.ndarray,
    min_distance: int = 8,
    local_window: int = 21,
    prominence_std: float = 0.55,
    height_ratio: float = 0.22,
) -> List[int]:
    """Detect percussive onset frames using positive half-wave energy flux + adaptive peak picking."""
    flux = np.maximum(0.0, np.diff(band_rms, prepend=band_rms[0]))
    local_mean = uniform_filter1d(flux, size=local_window, mode="nearest")
    adaptive_flux = np.maximum(0.0, flux - local_mean * 0.85)

    max_val = float(np.max(adaptive_flux))
    if max_val <= 1e-9:
        return []

    norm_flux = adaptive_flux / max_val
    prominence = max(0.08, float(np.std(norm_flux)) * prominence_std)

    peaks, _ = find_peaks(
        norm_flux,
        distance=min_distance,
        prominence=prominence,
        height=height_ratio,
    )
    return [int(p) for p in peaks]


def detect_drops(
    bass_norm: np.ndarray,
    full_norm: np.ndarray,
    kick_frames: List[int],
    window_frames: int = 45,
    min_spacing: int = 120,
) -> List[int]:
    """Detect major structural beat drops where post-window energy surges over pre-window energy."""
    combined = 0.7 * bass_norm + 0.3 * full_norm
    n = len(combined)
    contrast = np.zeros(n, dtype=np.float64)

    for i in range(window_frames, n - window_frames):
        pre = float(np.mean(combined[i - window_frames : i]))
        post = float(np.mean(combined[i : i + window_frames]))
        # Strong transition from quieter/build section into high-energy section
        if post > 0.35:
            contrast[i] = max(0.0, post - pre) * post

    max_c = float(np.max(contrast))
    if max_c <= 1e-9:
        return []

    norm_contrast = contrast / max_c
    peaks, _ = find_peaks(
        norm_contrast,
        distance=min_spacing,
        prominence=0.18,
        height=0.28,
    )

    snapped: List[int] = []
    for p in peaks:
        p_int = int(p)
        if kick_frames:
            nearest_kick = min(kick_frames, key=lambda k: abs(k - p_int))
            if abs(nearest_kick - p_int) <= 15:
                p_int = nearest_kick
        if not snapped or p_int - snapped[-1] >= min_spacing // 2:
            snapped.append(p_int)
    return sorted(set(snapped))


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    bgm_path = root / "public" / "audio" / "bgm" / "master_bgm_track.mp3"
    out_path = root / "src" / "data" / "audio_beat_map.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    total_samples = TOTAL_FRAMES * HOP_SAMPLES
    audio = decode_audio_mono_f32(bgm_path, SAMPLE_RATE, total_samples)

    # Bandpass signals
    bass_sig = bandpass_filter(audio, 20.0, 150.0, SAMPLE_RATE)
    kick_sig = bandpass_filter(audio, 20.0, 120.0, SAMPLE_RATE)
    snare_sig = bandpass_filter(audio, 1500.0, 6000.0, SAMPLE_RATE)
    treble_sig = bandpass_filter(audio, 5000.0, 16000.0, SAMPLE_RATE)

    # Per-frame RMS energies (1890 frames)
    full_rms = frame_rms(audio, TOTAL_FRAMES, HOP_SAMPLES)
    bass_rms = frame_rms(bass_sig, TOTAL_FRAMES, HOP_SAMPLES)
    kick_rms = frame_rms(kick_sig, TOTAL_FRAMES, HOP_SAMPLES)
    snare_rms = frame_rms(snare_sig, TOTAL_FRAMES, HOP_SAMPLES)
    treble_rms = frame_rms(treble_sig, TOTAL_FRAMES, HOP_SAMPLES)

    full_norm = normalize_energy(full_rms)
    bass_norm = normalize_energy(bass_rms)
    treble_norm = normalize_energy(treble_rms)

    kick_frames = detect_band_onsets(
        kick_rms,
        min_distance=8,
        local_window=21,
        prominence_std=0.55,
        height_ratio=0.18,
    )
    snare_frames = detect_band_onsets(
        snare_rms,
        min_distance=8,
        local_window=21,
        prominence_std=0.60,
        height_ratio=0.20,
    )
    drop_frames = detect_drops(bass_norm, full_norm, kick_frames)

    payload = {
        "fps": FPS,
        "totalFrames": TOTAL_FRAMES,
        "kickFrames": kick_frames,
        "snareFrames": snare_frames,
        "dropFrames": drop_frames,
        "bassEnergy": [round(float(v), 4) for v in bass_norm],
        "trebleEnergy": [round(float(v), 4) for v in treble_norm],
    }

    out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    print(f"Wrote {out_path}")
    print(f"  totalFrames : {payload['totalFrames']} @ {payload['fps']}fps")
    print(f"  kickFrames  : {len(kick_frames)} detected -> first 15: {kick_frames[:15]}")
    print(f"  snareFrames : {len(snare_frames)} detected -> first 15: {snare_frames[:15]}")
    print(f"  dropFrames  : {len(drop_frames)} detected -> all: {drop_frames}")
    print(
        f"  bassEnergy  : len={len(payload['bassEnergy'])}, "
        f"min={min(payload['bassEnergy']):.4f}, max={max(payload['bassEnergy']):.4f}"
    )
    print(
        f"  trebleEnergy: len={len(payload['trebleEnergy'])}, "
        f"min={min(payload['trebleEnergy']):.4f}, max={max(payload['trebleEnergy']):.4f}"
    )


if __name__ == "__main__":
    main()
