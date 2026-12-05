import { spring, useVideoConfig, type SpringConfig } from "remotion";
import rawBeatMap from "../data/audio_beat_map.json";

export interface AudioBeatMap {
  readonly fps: number;
  readonly totalFrames: number;
  readonly kickFrames: readonly number[];
  readonly snareFrames: readonly number[];
  readonly dropFrames: readonly number[];
  readonly bassEnergy: readonly number[];
  readonly trebleEnergy: readonly number[];
}

export const AUDIO_BEAT_MAP: AudioBeatMap = rawBeatMap as AudioBeatMap;

/** Global camera/container beat cutoff at 25.00s (frame 750 @ 30fps). */
export const GLOBAL_BEAT_CUTOFF_FRAME = 750;

export interface BeatTriggerOptions {
  /** Remotion spring physics config for the recovery rebound. */
  readonly damping?: number;
  readonly stiffness?: number;
  readonly mass?: number;
  readonly overshootClamping?: boolean;
  /** Peak impulse delta above 1.0 (default 0.08 -> 1.0 -> 1.08 -> 1.0). */
  readonly amplitude?: number;
  /** Frames before the release spring begins pulling back to 1.0 (default 2). */
  readonly holdFrames?: number;
  /** Optional FPS override; defaults to Remotion useVideoConfig().fps. */
  readonly fpsOverride?: number;
}

/**
 * Binary-searches a sorted beat array for the most recent beatFrame <= frame.
 * Returns -1 if no beat has occurred yet.
 */
export function findLatestBeatFrame(
  frame: number,
  beatFrames: readonly number[],
): number {
  const len = beatFrames.length;
  if (len === 0 || frame < beatFrames[0]) {
    return -1;
  }

  let lo = 0;
  let hi = len - 1;
  let result = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (beatFrames[mid] <= frame) {
      result = beatFrames[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result;
}

/**
 * Returns frames elapsed since the most recent beatFrame <= frame, or Infinity if none.
 */
export function getFramesSinceBeat(
  frame: number,
  beatFrames: readonly number[],
): number {
  if (frame >= GLOBAL_BEAT_CUTOFF_FRAME) {
    return Number.POSITIVE_INFINITY;
  }
  const latest = findLatestBeatFrame(frame, beatFrames);
  return latest < 0 ? Number.POSITIVE_INFINITY : frame - latest;
}

/**
 * Finds the closest beatFrame to `targetFrame` within `maxDeltaFrames`.
 * Falls back to `targetFrame` if no beat is within the tolerance window.
 */
export function findNearestBeatFrame(
  targetFrame: number,
  beatFrames: readonly number[],
  maxDeltaFrames = 20,
): number {
  if (beatFrames.length === 0) return targetFrame;

  let best = targetFrame;
  let bestDist = maxDeltaFrames + 1;
  for (let i = 0; i < beatFrames.length; i++) {
    const dist = Math.abs(beatFrames[i] - targetFrame);
    if (dist < bestDist) {
      bestDist = dist;
      best = beatFrames[i];
    }
  }
  return bestDist <= maxDeltaFrames ? best : targetFrame;
}

/**
 * useBeatTrigger
 *
 * Fires a deterministic Remotion spring() impulse (1.0 -> 1.08 -> 1.0 by default)
 * whenever `frame` crosses the latest beat in `kickFrames`.
 * Never maps raw volume directly to scale.
 */
export function useBeatTrigger(
  frame: number,
  kickFrames: readonly number[],
  springConfig?: Partial<SpringConfig> & BeatTriggerOptions,
): number {
  const { fps: videoFps } = useVideoConfig();

  // Hard cutoff: 100% static neutral scale (1.0) from frame 750 (25.0s) onward
  if (frame >= GLOBAL_BEAT_CUTOFF_FRAME) {
    return 1.0;
  }

  const fps = springConfig?.fpsOverride ?? videoFps ?? 30;
  const amplitude = springConfig?.amplitude ?? 0.08;
  const holdFrames = springConfig?.holdFrames ?? 2;

  const latestBeat = findLatestBeatFrame(frame, kickFrames);
  if (latestBeat < 0) {
    return 1.0;
  }

  const dt = frame - latestBeat;
  if (dt > 45) {
    return 1.0;
  }

  const attackSpring = spring({
    frame: dt,
    fps,
    config: {
      damping: 14,
      stiffness: 340,
      mass: 0.45,
      overshootClamping: true,
    },
  });

  const releaseSpring =
    dt >= holdFrames
      ? spring({
          frame: dt - holdFrames,
          fps,
          config: {
            damping: springConfig?.damping ?? 13,
            stiffness: springConfig?.stiffness ?? 170,
            mass: springConfig?.mass ?? 0.75,
            overshootClamping: springConfig?.overshootClamping ?? false,
          },
        })
      : 0;

  const impulse = Math.max(0, attackSpring - releaseSpring);
  return 1.0 + amplitude * impulse;
}

/**
 * useGlobalBeatScale
 *
 * Returns a kick-driven spring scale for the Master Camera/Root Container
 * during 0s..25s (frames 0..749), then locks strictly to 1.0 from frame 750
 * onward so the Meadow glass collapse, 360° tour, and Acts 02–04 glide
 * smoothly with zero global screen shake.
 * Always invokes useBeatTrigger unconditionally to satisfy React Rules of Hooks.
 */
export function useGlobalBeatScale(
  frame: number,
  kickFrames: readonly number[] = AUDIO_BEAT_MAP.kickFrames,
  springConfig?: Partial<SpringConfig> & BeatTriggerOptions,
): number {
  const isAfterCutoff = frame >= GLOBAL_BEAT_CUTOFF_FRAME;
  const rawBounce = useBeatTrigger(frame, kickFrames, {
    damping: 14,
    stiffness: 180,
    amplitude: 0.028,
    ...springConfig,
  });
  return isAfterCutoff ? 1.0 : rawBounce;
}

/**
 * useAudioEnvelope
 *
 * Deterministic, scrubbing-safe causal Attack-Decay envelope follower over
 * a pre-extracted frequency energy array (`bassEnergy` or `trebleEnergy`).
 * Fast attack (`attack = 2`) catches transients; slow decay (`decay = 8`)
 * eliminates jittery flickering.
 */
export function useAudioEnvelope(
  frame: number,
  energyArray: readonly number[],
  attack = 2,
  decay = 8,
): number {
  // Hard cutoff: 100% static neutral energy (0) from frame 750 (25.0s) onward
  if (frame >= GLOBAL_BEAT_CUTOFF_FRAME) {
    return 0;
  }

  const len = energyArray.length;
  if (len === 0) return 0;

  const clampedFrame = Math.max(0, Math.min(len - 1, Math.floor(frame)));
  const safeAttack = Math.max(1, attack);
  const safeDecay = Math.max(1, decay);
  const lookback = Math.max(48, Math.ceil(safeDecay * 6));
  const startIdx = Math.max(0, clampedFrame - lookback);

  let env = energyArray[startIdx] ?? 0;
  for (let i = startIdx + 1; i <= clampedFrame; i++) {
    const sample = energyArray[i] ?? 0;
    const rate = sample > env ? 1 / safeAttack : 1 / safeDecay;
    env += (sample - env) * rate;
  }

  return Math.max(0, Math.min(1, env));
}
