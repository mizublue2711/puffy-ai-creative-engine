import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { TemplateAct01SlamHookStage } from "./TemplateAct01SlamHookStage";
import { TemplateAct02GlassSlatesStage } from "./TemplateAct02GlassSlatesStage";
import { TemplateAct03BentoFeaturesStage } from "./TemplateAct03BentoFeaturesStage";
import { TemplateAct04MacBookOutroStage } from "./TemplateAct04MacBookOutroStage";
import {
  InspectionReticleIcon3D,
  Mattress10LayerSchematicIcon3D,
  QuantumTriggerNodeIcon3D,
} from "../../components/ui/CyberpunkHudElements";
import type { UniversalWebAppProps } from "../../schemas/templates/universalWebAppSchema";
import {
  AUDIO_BEAT_MAP,
  useAudioEnvelope,
  useBeatTrigger,
  useGlobalBeatScale,
} from "../../utils/useAudioReactive";

export const MASTER_TOTAL_FRAMES = 1890;

export const ACT_DURATIONS = {
  ACT_01_HOOK: 465,
  ACT_02_PLATFORM: 360,
  ACT_03_FEATURES: 465,
  ACT_04_OUTRO: 600,
} as const;

const ACT_1_FROM = 0;
const ACT_1_DUR = ACT_DURATIONS.ACT_01_HOOK;
const ACT_2_FROM = ACT_1_FROM + ACT_1_DUR;
const ACT_2_DUR = ACT_DURATIONS.ACT_02_PLATFORM;
const ACT_3_FROM = ACT_2_FROM + ACT_2_DUR;
const ACT_3_DUR = ACT_DURATIONS.ACT_03_FEATURES;
const ACT_4_FROM = ACT_3_FROM + ACT_3_DUR;
const ACT_4_DUR = ACT_DURATIONS.ACT_04_OUTRO;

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

// Seam 1 @465: soft ambient fog crossfade (450 -> 480, peak at 465).
const FogSeam: React.FC<{ frame: number }> = ({ frame }) => {
  const opacity = interpolate(frame, [450, 465, 480], [0, 0.6, 0], clamp);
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

// Seam 2 @825: quick wipe bar (819 -> 831).
const WipeSeam: React.FC<{ frame: number }> = ({ frame }) => {
  if (frame < 819 || frame > 831) return null;
  const x = interpolate(frame, [819, 831], [-30, 130], clamp);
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

const MasterTelemetryHud: React.FC<{
  frame: number;
  brandName: string;
  accentColor: string;
}> = ({ frame, brandName, accentColor }) => {
  // Audio-reactive beat trigger + smooth bass envelope for Master HUD (Acts 2, 3, 4)
  const kickImpulse = useBeatTrigger(frame, AUDIO_BEAT_MAP.kickFrames, {
    amplitude: 0.08,
    damping: 12,
    stiffness: 220,
    mass: 0.65,
  });
  const bassEnv = useAudioEnvelope(frame, AUDIO_BEAT_MAP.bassEnergy, 2, 8);

  if (frame < ACT_2_FROM) return null;

  const isAct2 = frame >= ACT_2_FROM && frame < ACT_3_FROM;
  const isAct3 = frame >= ACT_3_FROM && frame < ACT_4_FROM;
  const kickGlow = Math.min(1, Math.max(0, (kickImpulse - 1.0) / 0.08));
  const hudGlow = Math.min(1, bassEnv * 0.65 + kickGlow * 0.45);

  const label = isAct2
    ? `${brandName.toUpperCase()} // PLATFORM`
    : isAct3
      ? `${brandName.toUpperCase()} // FEATURES`
      : `${brandName.toUpperCase()} // APP`;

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
        border: `1px solid color-mix(in srgb, ${accentColor} ${(24 + hudGlow * 56).toFixed(1)}%, transparent)`,
        backdropFilter: "blur(10px)",
        boxShadow: `0 8px 24px rgba(0, 0, 0, 0.38), 0 0 ${(10 + hudGlow * 20).toFixed(1)}px color-mix(in srgb, ${accentColor} ${(12 + hudGlow * 34).toFixed(1)}%, transparent)`,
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
          triggerFrame={ACT_4_FROM + 295}
        />
      )}
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.12em",
          color: accentColor,
        }}
      >
        {label}
      </span>
    </div>
  );
};

export const SaaSMasterCommercialTemplate: React.FC<UniversalWebAppProps> = (
  props,
) => {
  const frame = useCurrentFrame();
  const { brand, hook, act2Architecture, act3Features, act4Outro } = props;

  // Keep the original global camera/root beat bounce math intact.
  const globalBounce = useGlobalBeatScale(frame, AUDIO_BEAT_MAP.kickFrames, {
    damping: 14,
    stiffness: 180,
    amplitude: 0.025,
  });

  // Subtle push into Act 03 (819 -> 840 settles back to 1.0).
  const push = interpolate(frame, [819, ACT_3_FROM, 840], [1, 1.04, 1], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: brand.bgDarkColor }}>
      <AbsoluteFill
        style={{
          transform: globalBounce === 1.0 ? undefined : `scale(${globalBounce.toFixed(4)})`,
          transformOrigin: "center center",
        }}
      >
        <Sequence from={ACT_1_FROM} durationInFrames={ACT_1_DUR}>
          <TemplateAct01SlamHookStage
            slamLines={hook.slamLines}
            triggerButtonText={hook.triggerButtonText}
            accentColor={brand.accentNeonColor}
            bgDarkColor={brand.bgDarkColor}
          />
        </Sequence>
        <Sequence from={ACT_2_FROM} durationInFrames={ACT_2_DUR}>
          <AbsoluteFill style={{ transform: `scale(${push})` }}>
            <TemplateAct02GlassSlatesStage
              brand={brand}
              architecture={act2Architecture}
              globalFrameOffset={ACT_2_FROM}
            />
          </AbsoluteFill>
        </Sequence>
        <Sequence from={ACT_3_FROM} durationInFrames={ACT_3_DUR}>
          <AbsoluteFill style={{ transform: `scale(${push})` }}>
            <TemplateAct03BentoFeaturesStage
              brand={brand}
              features={act3Features}
            />
          </AbsoluteFill>
        </Sequence>
        <Sequence from={ACT_4_FROM} durationInFrames={ACT_4_DUR}>
          <TemplateAct04MacBookOutroStage
            brand={brand}
            outro={act4Outro}
            globalFrameOffset={ACT_4_FROM}
          />
        </Sequence>
      </AbsoluteFill>
      <FogSeam frame={frame} />
      <WipeSeam frame={frame} />
      <MasterTelemetryHud
        frame={frame}
        brandName={brand.name}
        accentColor={brand.accentNeonColor}
      />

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
