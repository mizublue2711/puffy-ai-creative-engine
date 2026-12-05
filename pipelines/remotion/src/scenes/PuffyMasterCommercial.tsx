import React from "react";
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from "remotion";
import { Act01MasterComposition } from "./Act01MasterComposition";
import { Act02BedroomSanctuaryComposition } from "./Act02BedroomSanctuaryComposition";
import { Act03MattressAnatomyComposition } from "./Act03MattressAnatomyComposition";
import { Act04InteractiveWebappOutro } from "./Act04InteractiveWebappOutro";

export const MASTER_TOTAL_FRAMES = 1815;

const ACT_1_FROM = 0;
const ACT_1_DUR = 825;
const ACT_2_FROM = 825;
const ACT_2_DUR = 300;
const ACT_3_FROM = 1125;
const ACT_3_DUR = 300;
const ACT_4_FROM = 1425;
const ACT_4_DUR = 390;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Seam 1 @825: soft ambient fog crossfade (810 -> 840, peak at 825).
const FogSeam: React.FC<{ frame: number }> = ({ frame }) => {
  const opacity = interpolate(frame, [810, 825, 840], [0, 0.6, 0], clamp);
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

// Seam 2 @1125: quick wipe bar (1119 -> 1131).
const WipeSeam: React.FC<{ frame: number }> = ({ frame }) => {
  if (frame < 1119 || frame > 1131) return null;
  const x = interpolate(frame, [1119, 1131], [-30, 130], clamp);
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

// Seam 3 @1425: hard cut (zero gap) + 3-frame micro-bloom flash (1423 -> 1426).
const BloomSeam: React.FC<{ frame: number }> = ({ frame }) => {
  const opacity = interpolate(frame, [1423, 1424, 1426], [0, 0.45, 0], clamp);
  if (opacity <= 0) return null;
  return (
    <AbsoluteFill
      style={{
        zIndex: 100,
        pointerEvents: "none",
        opacity,
        background:
          "radial-gradient(circle at 50% 50%, rgba(255,255,255,1) 0%, rgba(160,200,255,0.6) 50%, rgba(160,200,255,0) 100%)",
        mixBlendMode: "screen",
      }}
    />
  );
};

export const PuffyMasterCommercial: React.FC = () => {
  const frame = useCurrentFrame();

  // Subtle push into Act 03 (1119 -> 1140 settles back to 1.0).
  const push = interpolate(frame, [1119, 1125, 1140], [1, 1.04, 1], clamp);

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
      <BloomSeam frame={frame} />
    </AbsoluteFill>
  );
};
