import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Act01MasterComposition } from "./Act01MasterComposition";
import { Act02BedroomSanctuaryComposition } from "./Act02BedroomSanctuaryComposition";
import { Act03MattressAnatomyComposition } from "./Act03MattressAnatomyComposition";
import { Act04InteractiveWebappOutro } from "./Act04InteractiveWebappOutro";
import {
  InspectionReticleIcon3D,
  Mattress10LayerSchematicIcon3D,
  QuantumTriggerNodeIcon3D,
} from "../components/ui/CyberpunkHudElements";
import {
  AUDIO_BEAT_MAP,
  useAudioEnvelope,
  useBeatTrigger,
  useGlobalBeatScale,
} from "../utils/useAudioReactive";

export const MASTER_TOTAL_FRAMES = 1890;

const ACT_1_FROM = 0;
const ACT_1_DUR = 900;
const ACT_2_FROM = 900;
const ACT_2_DUR = 300;
const ACT_3_FROM = 1200;
const ACT_3_DUR = 300;
const ACT_4_FROM = 1500;
const ACT_4_DUR = 390;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const BGM_BASE_VOLUME = 0.75;
const BGM_DUCK_VOLUME = 0.25;
const DUCK_RAMP_FRAMES = 6;

const VOCAL_DUCK_WINDOWS: ReadonlyArray<readonly [number, number]> = [
  [45, 165], // Vocal_01_Hook (120f)
  [390, 495], // Vocal_02_Anomaly (105f)
  [1445, 1605], // Vocal_03_Snap (160f)
  [1800, 1855], // Vocal_04_Outro (55f)
];

// Smooth 6-frame ramp auto-ducking: 0.75 -> 0.25 during voiceovers, back to 0.75 after
const getBgmVolume = (currentFrame: number): number => {
  let volume = BGM_BASE_VOLUME;
  for (const [start, end] of VOCAL_DUCK_WINDOWS) {
    const windowVolume = interpolate(
      currentFrame,
      [start - DUCK_RAMP_FRAMES, start, end, end + DUCK_RAMP_FRAMES],
      [BGM_BASE_VOLUME, BGM_DUCK_VOLUME, BGM_DUCK_VOLUME, BGM_BASE_VOLUME],
      clamp
    );
    if (windowVolume < volume) {
      volume = windowVolume;
    }
  }
  return volume;
};

// Seam 1 @900: soft ambient fog crossfade (885 -> 915, peak at 900).
const FogSeam: React.FC<{ frame: number }> = ({ frame }) => {
  const opacity = interpolate(frame, [885, 900, 915], [0, 0.6, 0], clamp);
  if (opacity <= 0) return null;
  return (
    <AbsoluteFill
      style={{
        zIndex: 100,
        pointerEvents: "none",
        opacity,
        background:
          "radial-gradient(ellipse at 50% 60%, rgba(245,248,252,0.95) 0%, rgba(214,222,232,0.8) 60%, rgba(180,190,204,0.7) 100%)",
      }}
    />
  );
};

// Seam 2 @1200: quick wipe bar (1194 -> 1206).
const WipeSeam: React.FC<{ frame: number }> = ({ frame }) => {
  if (frame < 1194 || frame > 1206) return null;
  const x = interpolate(frame, [1194, 1206], [-30, 130], clamp);
  return (
    <AbsoluteFill
      style={{
        zIndex: 100,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: `${x}%`,
          width: "30%",
          background:
            "linear-gradient(90deg, rgba(180,220,255,0) 0%, rgba(210,235,255,0.75) 50%, rgba(180,220,255,0) 100%)",
          transform: "skewX(-12deg)",
        }}
      />
    </AbsoluteFill>
  );
};

// Seam 3 @1500: pure zero-gap hard cut (no overlay).

const MasterTelemetryHud: React.FC<{ frame: number }> = ({ frame }) => {
  // Audio-reactive beat trigger + smooth bass envelope for Master HUD (Acts 2, 3, 4)
  const kickImpulse = useBeatTrigger(frame, AUDIO_BEAT_MAP.kickFrames, {
    amplitude: 0.08,
    damping: 12,
    stiffness: 220,
    mass: 0.65,
  });
  const bassEnv = useAudioEnvelope(frame, AUDIO_BEAT_MAP.bassEnergy, 2, 8);

  // Show subtle top-right telemetry badge during Acts 2, 3, and 4 (frames 900..1890)
  // while keeping Act 1 HyperFrames + Meadow clean.
  if (frame < 900) return null;

  const isAct2 = frame >= 900 && frame < 1200;
  const isAct3 = frame >= 1200 && frame < 1500;
  const kickGlow = Math.min(1, Math.max(0, (kickImpulse - 1.0) / 0.08));
  const hudGlow = Math.min(1, bassEnv * 0.65 + kickGlow * 0.45);

  const label = isAct2
    ? "OPTICAL_SCAN // ACT_02"
    : isAct3
      ? "10_LAYER_CORE // ACT_03"
      : "WEBGL_SHOWROOM // ACT_04";

  return (
    <div
      style={{
        position: "absolute",
        top: 32,
        right: 44,
        zIndex: 90,
        pointerEvents: "none",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "8px 14px",
        borderRadius: 6,
        backgroundColor: "rgba(11, 13, 17, 0.72)",
        border: `1px solid rgba(0, 240, 255, ${(0.24 + hudGlow * 0.56).toFixed(3)})`,
        backdropFilter: "blur(10px)",
        boxShadow: `0 8px 24px rgba(0, 0, 0, 0.38), 0 0 ${(10 + hudGlow * 20).toFixed(1)}px rgba(0, 240, 255, ${(0.12 + hudGlow * 0.34).toFixed(3)})`,
        fontFamily:
          "'JetBrains Mono', 'SF Mono', 'Fira Code', ui-monospace, Menlo, Monaco, Consolas, monospace",
      }}
    >
      {isAct2 && <InspectionReticleIcon3D size={28} />}
      {isAct3 && <Mattress10LayerSchematicIcon3D size={28} />}
      {!isAct2 && !isAct3 && (
        <QuantumTriggerNodeIcon3D
          size={28}
          active
          triggerFrame={1795}
        />
      )}
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.12em",
          color: "#E0F2FE",
        }}
      >
        {label}
      </span>
    </div>
  );
};

export const PuffyMasterCommercial: React.FC = () => {
  const frame = useCurrentFrame();

  // Global camera/root beat bounce active strictly before 30.0s (frame < 900).
  // From frame 900..1890, globalBounce is locked to 1.0 (0% fullscreen camera shake).
  const globalBounce = useGlobalBeatScale(frame, AUDIO_BEAT_MAP.kickFrames, {
    damping: 14,
    stiffness: 180,
    amplitude: 0.025,
  });

  // Subtle push into Act 03 (1194 -> 1215 settles back to 1.0).
  const push = interpolate(frame, [1194, 1200, 1215], [1, 1.04, 1], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0D11" }}>
      <AbsoluteFill
        style={{
          transform: globalBounce === 1.0 ? undefined : `scale(${globalBounce.toFixed(4)})`,
          transformOrigin: "center center",
        }}
      >
        <Sequence from={ACT_1_FROM} durationInFrames={ACT_1_DUR}>
          <Act01MasterComposition />
        </Sequence>
        <Sequence from={ACT_2_FROM} durationInFrames={ACT_2_DUR}>
          <AbsoluteFill style={{ transform: `scale(${push})` }}>
            <Act02BedroomSanctuaryComposition globalFrameOffset={ACT_2_FROM} />
          </AbsoluteFill>
        </Sequence>
        <Sequence from={ACT_3_FROM} durationInFrames={ACT_3_DUR}>
          <AbsoluteFill style={{ transform: `scale(${push})` }}>
            <Act03MattressAnatomyComposition globalFrameOffset={ACT_3_FROM} />
          </AbsoluteFill>
        </Sequence>
        <Sequence from={ACT_4_FROM} durationInFrames={ACT_4_DUR}>
          <Act04InteractiveWebappOutro />
        </Sequence>
      </AbsoluteFill>
      <FogSeam frame={frame} />
      <WipeSeam frame={frame} />
      <MasterTelemetryHud frame={frame} />

      {/* ===== LAYER 1: BGM TRACK XUYÊN SUỐT VỚI AUTO-DUCKING (6-FRAME SMOOTH RAMP) ===== */}
      <Sequence from={0} durationInFrames={MASTER_TOTAL_FRAMES} name="Audio_Stem_BGM">
        <Audio
          src={staticFile("audio/bgm/master_bgm_track.mp3")}
          volume={(f) => getBgmVolume(f)}
        />
      </Sequence>

      {/* ===== LAYER 2: AMBIENCE & CINEMATIC TRANSITIONS ===== */}
      <Sequence from={0} durationInFrames={75} name="Ambience_SpiralWind">
        <Audio src={staticFile("audio/ambience/rifling_spiral_wind.wav")} volume={0.4} />
      </Sequence>
      <Sequence from={115} durationInFrames={30} name="Ambience_RiserTrigger">
        <Audio src={staticFile("audio/ambience/riser_trigger.wav")} volume={0.6} />
      </Sequence>
      <Sequence from={145} durationInFrames={25} name="Transition_WhipPanScene2">
        <Audio src={staticFile("audio/ambience/transition_whoosh.wav")} volume={0.5} />
      </Sequence>
      <Sequence from={1445} durationInFrames={15} name="Ambience_MagneticSnap">
        <Audio src={staticFile("audio/ambience/magnetic_snap.wav")} volume={0.85} />
      </Sequence>

      {/* ===== LAYER 3: KINETIC SFX SUB-BASS SLAMS (ACT 01) ===== */}
      <Sequence from={45} durationInFrames={25} name="SFX_Bass_Chunk1_WhatHappens">
        <Audio src={staticFile("audio/sfx/sub_bass_slam.wav")} volume={0.8} />
      </Sequence>
      <Sequence from={75} durationInFrames={25} name="SFX_Bass_Chunk2_InTheMillisecond">
        <Audio src={staticFile("audio/sfx/sub_bass_slam.wav")} volume={0.85} />
      </Sequence>
      <Sequence from={105} durationInFrames={25} name="SFX_Bass_Chunk3_AfterYouHit">
        <Audio src={staticFile("audio/sfx/sub_bass_slam.wav")} volume={0.9} />
      </Sequence>
      <Sequence from={145} durationInFrames={40} name="SFX_Bass_Chunk4_TriggerClimax">
        <Audio src={staticFile("audio/sfx/sub_bass_slam.wav")} volume={1.0} />
      </Sequence>

      {/* ===== LAYER 4: 4-TRACK VOCAL STEMS (FULL UNCLIPPED PLAYBACK) ===== */}
      <Sequence from={45} durationInFrames={120} name="Vocal_01_Hook">
        <Audio src={staticFile("audio/vocals/vocal_01_hook.wav")} volume={1.0} />
      </Sequence>
      <Sequence from={390} durationInFrames={105} name="Vocal_02_Anomaly">
        <Audio src={staticFile("audio/vocals/vocal_02_anomaly.wav")} volume={1.0} />
      </Sequence>
      <Sequence from={1445} durationInFrames={160} name="Vocal_03_Snap">
        <Audio src={staticFile("audio/vocals/vocal_03_snap.wav")} volume={1.0} />
      </Sequence>
      <Sequence from={1800} durationInFrames={55} name="Vocal_04_Outro">
        <Audio src={staticFile("audio/vocals/vocal_04_outro.wav")} volume={1.0} />
      </Sequence>
    </AbsoluteFill>
  );
};
