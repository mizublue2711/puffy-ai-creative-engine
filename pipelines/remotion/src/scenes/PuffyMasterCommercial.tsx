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

export const PuffyMasterCommercial: React.FC = () => {
  const frame = useCurrentFrame();

  // Subtle push into Act 03 (1194 -> 1215 settles back to 1.0).
  const push = interpolate(frame, [1194, 1200, 1215], [1, 1.04, 1], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0D11" }}>
      <Sequence from={ACT_1_FROM} durationInFrames={ACT_1_DUR}>
        <Act01MasterComposition />
      </Sequence>
      <Sequence from={ACT_2_FROM} durationInFrames={ACT_2_DUR}>
        <AbsoluteFill style={{ transform: `scale(${push})` }}>
          <Act02BedroomSanctuaryComposition />
        </AbsoluteFill>
      </Sequence>
      <Sequence from={ACT_3_FROM} durationInFrames={ACT_3_DUR}>
        <AbsoluteFill style={{ transform: `scale(${push})` }}>
          <Act03MattressAnatomyComposition />
        </AbsoluteFill>
      </Sequence>
      <Sequence from={ACT_4_FROM} durationInFrames={ACT_4_DUR}>
        <Act04InteractiveWebappOutro />
      </Sequence>
      <FogSeam frame={frame} />
      <WipeSeam frame={frame} />

      {/* Master Hip-Hop Vocal Stems */}
      <Sequence from={45} durationInFrames={120} name="Vocal_01_Hook">
        <Audio src={staticFile("audio/vocals/vocal_01_hook.wav")} volume={1.0} />
      </Sequence>
      <Sequence from={390} name="Vocal_02_Anomaly">
        <Audio src={staticFile("audio/vocals/vocal_02_anomaly.wav")} volume={1.0} />
      </Sequence>
      <Sequence from={1445} name="Vocal_03_Snap">
        <Audio src={staticFile("audio/vocals/vocal_03_snap.wav")} volume={1.0} />
      </Sequence>
      <Sequence from={1800} name="Vocal_04_Outro">
        <Audio src={staticFile("audio/vocals/vocal_04_outro.wav")} volume={1.0} />
      </Sequence>

      {/* Act 01 Kinetic Typography 808 Sub-Bass Slams (synced to 170f One-Shot: f45 / f75 / f105 / f145) */}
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
    </AbsoluteFill>
  );
};
