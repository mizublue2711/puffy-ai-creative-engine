import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  MacBookWorkspaceStage,
  ProceduralContactShadow,
  RedMetricRuler,
  SymmetricalHookTypography,
  computeUltramockCamera,
  type Act00MattressModel,
} from "../components";
import { Act01WoolMeadowStage } from "./Act01WoolMeadowStage";

interface TrackConfig {
  id: string;
  label: string;
  model: Act00MattressModel;
  y: number;
  rawAsset: string;
  cleanAsset: string;
  startFrame: number;
  isAnomaly?: boolean;
}

const PROMPT_DIRECTIVE = "Task: Remove Background // Drop Shadow 45°";

const PIPELINE_TRACKS: readonly TrackConfig[] = [
  {
    id: "track1_cloud",
    label: "TRACK 01 // CLOUD",
    model: "cloud",
    y: -220,
    rawAsset: "assets/act0/products/puffy_cloud_45deg_dirty.png",
    cleanAsset: "assets/act0/products/puffy_cloud_45deg_clean.png",
    startFrame: 160,
  },
  {
    id: "track2_royal",
    label: "TRACK 02 // ROYAL",
    model: "royal",
    y: 0,
    rawAsset: "assets/act0/products/puffy_royal_45deg_dirty.png",
    cleanAsset: "assets/act0/products/puffy_royal_45deg_clean.png",
    startFrame: 225,
  },
  {
    id: "track3_lux",
    label: "TRACK 03 // LUX HYBRID",
    model: "lux",
    y: 220,
    rawAsset: "assets/act0/products/puffy_lux_45deg_dirty.png",
    cleanAsset: "assets/act0/products/puffy_lux_45deg_clean.png",
    startFrame: 290,
    isAnomaly: true,
  },
];

const MASTER_SLOTS = [
  {
    id: "slot_cloud",
    name: "01_CLOUD_RAW",
    asset: "assets/act0/products/puffy_cloud_45deg_dirty.png",
  },
  {
    id: "slot_royal",
    name: "02_ROYAL_RAW",
    asset: "assets/act0/products/puffy_royal_45deg_dirty.png",
  },
  {
    id: "slot_lux",
    name: "03_LUX_RAW",
    asset: "assets/act0/products/puffy_lux_45deg_dirty.png",
  },
] as const;

const CARD_BASE: React.CSSProperties = {
  backgroundColor: "rgba(14, 19, 29, 0.94)",
  borderRadius: 14,
  border: "1px solid rgba(255, 255, 255, 0.18)",
  boxShadow:
    "0 16px 36px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.14)",
  backfaceVisibility: "hidden",
};

// Static cached SVG dot-grid to eliminate GPU Moiré/flicker during canvas pans
const STATIC_DOT_GRID_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Ccircle cx='16' cy='16' r='1.4' fill='rgba(0,229,255,0.14)'/%3E%3C/svg%3E")`;

const CINEMATIC_HEADER_STYLE: React.CSSProperties = {
  textTransform: "uppercase",
  fontFamily:
    "'Cabinet Grotesk', 'Syne', 'Clash Display', 'Space Grotesk', sans-serif",
  fontWeight: 900,
  fontSize: 170,
  lineHeight: 0.9,
  letterSpacing: "0.06em",
  color: "#FFFFFF",
  textAlign: "center",
};

const SLAM_CHUNKS: readonly { lines: [string, string] }[] = [
  { lines: ["WHAT", "HAPPENS"] },
  { lines: ["IN THE", "MILLISECOND"] },
  { lines: ["AFTER", "YOU HIT"] },
];

const StylizedQuestionMark: React.FC<{
  frame: number;
  fps: number;
  visibleOpacity: number;
}> = ({ frame, fps, visibleOpacity }) => {
  const floatSpring = spring({
    frame: Math.max(0, frame - 45),
    fps,
    config: { damping: 12, stiffness: 90 },
  });
  const floatY = (1 - floatSpring) * 18 + Math.sin(frame * 0.14) * 6;

  return (
    <span
      style={{
        display: "inline-block",
        fontFamily: "'Space Grotesk', 'Syne', sans-serif",
        fontWeight: 900,
        fontSize: 130,
        lineHeight: 1,
        color: "#00E5FF",
        opacity: visibleOpacity,
        transform: `translateY(${floatY.toFixed(1)}px)`,
        textShadow:
          "0 0 50px rgba(0, 229, 255, 0.9), 0 0 100px rgba(0, 229, 255, 0.5)",
      }}
    >
      ?
    </span>
  );
};

const CinematicBeat0Header: React.FC<{
  frame: number;
  fps: number;
  triggerClickFrame: number;
}> = ({ frame, fps, triggerClickFrame }) => {
  // 3 stacked 170px slam chunks (0-15, 15-30, 30-45)
  if (frame < 45) {
    const chunkIndex = frame < 15 ? 0 : frame < 30 ? 1 : 2;
    const frameInChunk = frame - chunkIndex * 15;
    const chunk = SLAM_CHUNKS[chunkIndex];

    const slamScale = interpolate(frameInChunk, [0, 5, 14], [2.1, 1.0, 0.98], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    });
    const blurPx = interpolate(frameInChunk, [0, 4], [18, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const opacity = interpolate(frameInChunk, [0, 2], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });

    const isImpactFrame = frameInChunk === 3;
    const rumbleX = isImpactFrame ? 3 : 0;
    const rumbleY = isImpactFrame ? -3 : 0;
    const textShadow = isImpactFrame
      ? "0 0 95px rgba(0, 229, 255, 0.9), 0 0 40px rgba(255, 255, 255, 0.65), 0 10px 30px rgba(0, 0, 0, 0.95)"
      : "0 0 60px rgba(0, 229, 255, 0.4), 0 10px 30px rgba(0, 0, 0, 0.95)";

    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: 1680,
          opacity,
          filter: blurPx > 0.1 ? `blur(${blurPx.toFixed(1)}px)` : "none",
          transform: `translate3d(${rumbleX}px, ${rumbleY}px, 0px) scale(${slamScale.toFixed(4)})`,
          backfaceVisibility: "hidden",
        }}
      >
        <div style={{ ...CINEMATIC_HEADER_STYLE, textShadow }}>
          <div>{chunk.lines[0]}</div>
          <div>{chunk.lines[1]}</div>
        </div>
      </div>
    );
  }

  // CHUNK 4 FINALE (45+): Massive 680x128px Cyber-Digital [⚡ TRIGGER] + 130px ?
  const keySpring = spring({
    frame: frame - 45,
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  const clickPress =
    frame >= triggerClickFrame
      ? spring({
          frame: frame - triggerClickFrame,
          fps,
          config: { damping: 14, stiffness: 280, mass: 0.6 },
        })
      : 0;
  const clickRelease =
    frame >= triggerClickFrame + 6
      ? spring({
          frame: frame - (triggerClickFrame + 6),
          fps,
          config: { damping: 16, stiffness: 210, mass: 0.7 },
        })
      : 0;
  const netPress = Math.max(0, clickPress - clickRelease);
  const btnScale = keySpring * (1 - netPress * 0.08);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 36,
        backfaceVisibility: "hidden",
      }}
    >
      <div
        style={{
          width: 680,
          height: 128,
          borderRadius: 24,
          background:
            "linear-gradient(135deg, rgba(0, 229, 255, 0.22) 0%, rgba(11, 13, 17, 0.92) 100%)",
          border: "2px solid rgba(0, 229, 255, 0.85)",
          boxShadow:
            "0 0 60px rgba(0, 229, 255, 0.5), inset 0 0 24px rgba(0, 229, 255, 0.25)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          backdropFilter: frame < 88 ? "blur(12px)" : "none",
          WebkitBackdropFilter: frame < 88 ? "blur(12px)" : "none",
          transform: `scale(${btnScale.toFixed(4)})`,
        }}
      >
        <span
          style={{
            fontFamily: "'Space Grotesk', 'Syne', 'JetBrains Mono', sans-serif",
            fontWeight: 900,
            fontSize: 58,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "#00E5FF",
            textShadow: "0 0 30px rgba(0, 229, 255, 0.9)",
            whiteSpace: "nowrap",
          }}
        >
          ⚡ TRIGGER
        </span>
      </div>

      <StylizedQuestionMark frame={frame} fps={fps} visibleOpacity={keySpring} />
    </div>
  );
};

/**
 * Beats 0–3 (Frames 0–465, 15.5s @ 30fps):
 * Progressive Spatial Infinite Canvas:
 * - Zone A (-2400, 0): Isolated Beat 0 Opening Hook & [⚡ TRIGGER] (0-90)
 * - Zone B (0, 0): Master Repo Node + 3 Parallel Tracks (90-340)
 * - Zone C (+380, +420): Track 3 Lux Anomaly +50.2cm + Variant B Dilemma + Macro Dive (340-465)
 */
const PipelineCanvasStage: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cam = computeUltramockCamera(frame, fps);

  // Beat 0 Cursor in Zone A (-2400, 0): glides 58..74, clicks [⚡ TRIGGER] at f76
  const triggerClickFrame = 76;
  const triggerFired = frame >= triggerClickFrame;
  const beat0CursorMove =
    frame >= 60
      ? spring({
          frame: frame - 60,
          fps,
          config: { damping: 20, stiffness: 210 },
        })
      : 0;
  const beat0CursorOpacity = interpolate(frame, [56, 62, 86, 94], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const beat0CursorX = -2400 + interpolate(beat0CursorMove, [0, 1], [300, -65]);
  const beat0CursorY = interpolate(beat0CursorMove, [0, 1], [210, 4]);
  const beat0Ripple = interpolate(
    frame,
    [triggerClickFrame, triggerClickFrame + 14],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const beat0RippleOpacity = triggerFired
    ? interpolate(beat0Ripple, [0, 0.25, 1], [0.95, 0.65, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  // Beat 3 Anomaly & Meta-Choice (f290..465)
  const anomalyFaultFrame = 312;
  const anomalyActive = frame >= anomalyFaultFrame;
  const anomalyBlink = 0.5 + 0.5 * Math.sin((frame - anomalyFaultFrame) * 0.35);
  const rulerProgress = interpolate(frame, [314, 330], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Zone C Dilemma & Action Buttons (mount at f340 directly below Node 3)
  const showQuestion = frame >= 340;
  const buttonsMount =
    frame >= 340
      ? spring({
          frame: frame - 340,
          fps,
          config: { damping: 16, stiffness: 180 },
        })
      : 0;

  // Beat 3 Cursor in Zone C: parks on [🗑️ Delete] 340..376 (1.20s hesitation), pulls to Enter 376..420, clicks f425
  const beat3CursorOpacity = interpolate(frame, [332, 338], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const leg1 =
    frame >= 334
      ? spring({
          frame: frame - 334,
          fps,
          config: { damping: 18, stiffness: 230 },
        })
      : 0;
  const leg2 =
    frame >= 376
      ? spring({
          frame: frame - 376,
          fps,
          config: { damping: 16, stiffness: 145 },
        })
      : 0;
  const arcY = Math.sin(leg2 * Math.PI) * 26;
  const beat3CursorX =
    380 +
    interpolate(leg1, [0, 1], [320, -105]) +
    interpolate(leg2, [0, 1], [0, 230]);
  const beat3CursorY = 556 + interpolate(leg1, [0, 1], [140, 0]) + arcY;

  const deleteWarningActive = frame >= 340 && frame < 378;
  const deleteWarningGlow = deleteWarningActive
    ? 0.55 + 0.35 * Math.sin((frame - 340) * 0.35)
    : 0;
  const magneticActive = frame >= 376;
  const magneticPulse = magneticActive
    ? 0.5 + 0.5 * Math.sin((frame - 376) * 0.38)
    : 0;
  const hoverRamp = interpolate(frame, [404, 418], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const enterClickFrame = 425;
  const enterPress =
    frame >= enterClickFrame
      ? spring({
          frame: frame - enterClickFrame,
          fps,
          config: { damping: 12, stiffness: 280, mass: 0.6 },
        })
      : 0;
  const enterRelease =
    frame >= enterClickFrame + 6
      ? spring({
          frame: frame - (enterClickFrame + 6),
          fps,
          config: { damping: 14, stiffness: 200, mass: 0.7 },
        })
      : 0;
  const netEnterClick = Math.max(0, enterPress - enterRelease);
  const enterDreamScale = 1 + hoverRamp * 0.08 - netEnterClick * 0.16;

  const shockProgress = interpolate(
    frame,
    [enterClickFrame, enterClickFrame + 28],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const shockOpacity =
    frame >= enterClickFrame
      ? interpolate(shockProgress, [0, 0.2, 1], [0.95, 0.7, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 0;

  const whiteFlashOpacity = interpolate(frame, [454, 465], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const gridStep = Math.round(32 * cam.canvasZoom);
  const gridOffsetX = Math.round(960 - cam.canvasX * cam.canvasZoom);
  const gridOffsetY = Math.round(540 - cam.canvasY * cam.canvasZoom);
  const roundedCamX = Math.round(-cam.canvasX);
  const roundedCamY = Math.round(-cam.canvasY);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0D11", overflow: "hidden" }}>
      {/* Static Cached SVG Dot-Grid (GPU-accelerated, zero Moiré flicker) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: STATIC_DOT_GRID_SVG,
          backgroundSize: `${gridStep}px ${gridStep}px`,
          backgroundPosition: `${gridOffsetX}px ${gridOffsetY}px`,
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
        }}
      />

      {/* World-Space Camera Transform Root (integer-rounded translate3d + GPU layer) */}
      <div
        style={{
          position: "absolute",
          left: 960,
          top: 540,
          width: 0,
          height: 0,
          transform: `scale(${cam.canvasZoom.toFixed(4)}) translate3d(${roundedCamX}px, ${roundedCamY}px, 0px)`,
          transformOrigin: "0 0",
          willChange: "transform",
          backfaceVisibility: "hidden",
        }}
      >
        {/* ================= ZONE A (-2400, 0): COLOSSAL CINEMATIC OPENING HEADER ================= */}
        <div
          style={{
            position: "absolute",
            left: -2400,
            top: 0,
            transform: "translate(-50%, -50%) translateZ(2px)",
            zIndex: 18,
          }}
        >
          <CinematicBeat0Header
            frame={frame}
            fps={fps}
            triggerClickFrame={triggerClickFrame}
          />
        </div>

        {/* Beat 0 Shockwave & Cursor in Zone A */}
        {beat0RippleOpacity > 0 && (
          <svg
            width={110}
            height={110}
            viewBox="0 0 110 110"
            style={{
              position: "absolute",
              left: beat0CursorX - 55,
              top: beat0CursorY - 55,
              zIndex: 28,
              overflow: "visible",
            }}
          >
            <circle
              cx={55}
              cy={55}
              r={interpolate(beat0Ripple, [0, 1], [6, 52])}
              fill="none"
              stroke="#00E5FF"
              strokeWidth={2.5}
              opacity={beat0RippleOpacity}
            />
          </svg>
        )}
        {beat0CursorOpacity > 0 && (
          <div
            style={{
              position: "absolute",
              left: beat0CursorX,
              top: beat0CursorY,
              width: 34,
              height: 34,
              opacity: beat0CursorOpacity,
              transform: "translate(-6px, -4px)",
              zIndex: 30,
            }}
          >
            <Img
              src={staticFile("assets/act0/ui/cursor_macos.svg")}
              style={{ width: "100%", height: "100%", display: "block" }}
            />
          </div>
        )}

        {/* ================= ZONE B (0, 0): MASTER REPO & 3-TRACK PIPELINE ================= */}
        {/* Master Repo Node centered at (-460, 0) */}
        <div
          style={{
            position: "absolute",
            left: -620,
            top: -185,
            width: 320,
            padding: 16,
            ...CARD_BASE,
            border: triggerFired
              ? "1px solid rgba(0, 229, 255, 0.45)"
              : "1px solid rgba(255, 255, 255, 0.20)",
            zIndex: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 12,
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              fontSize: 11,
              letterSpacing: "0.08em",
              color: "#E2E8F0",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                backgroundColor: "#00E5FF",
                boxShadow: "0 0 10px #00E5FF",
                display: "inline-block",
              }}
            />
            <span>MASTER REPO // 3 MATTRESS ASSETS</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {MASTER_SLOTS.map((slot) => (
              <div
                key={slot.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "6px 10px",
                  borderRadius: 8,
                  backgroundColor: "rgba(255, 255, 255, 0.04)",
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                }}
              >
                <div
                  style={{
                    width: 84,
                    height: 54,
                    borderRadius: 6,
                    overflow: "hidden",
                    backgroundColor: "rgba(255, 255, 255, 0.04)",
                    flexShrink: 0,
                  }}
                >
                  <Img
                    src={staticFile(slot.asset)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      transform: "scale(1.68)",
                    }}
                  />
                </div>
                <span
                  style={{
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: 11,
                    color: "#CBD5E1",
                    letterSpacing: "0.06em",
                  }}
                >
                  {slot.name}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* SVG Cubic Bezier Connectors (World-Space Coordinates) */}
        <svg
          width={1800}
          height={1200}
          viewBox="-700 -500 1800 1200"
          style={{
            position: "absolute",
            left: -700,
            top: -500,
            pointerEvents: "none",
            zIndex: 8,
          }}
        >
          {PIPELINE_TRACKS.map((track) => {
            const startX = -300;
            const startY = 0;
            const endX = -220;
            const endY = track.y;
            const midX = (startX + endX) / 2;
            const d = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;

            const active = frame >= track.startFrame;
            const pulseProgress = interpolate(
              frame,
              [track.startFrame, track.startFrame + 16],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            );
            const isRed = Boolean(track.isAnomaly && anomalyActive);
            const strokeColor = isRed ? "#EF4444" : "#00E5FF";

            return (
              <g key={track.id}>
                <path
                  d={d}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.15)"
                  strokeWidth={2}
                />
                {active && (
                  <path
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={2.5}
                    strokeDasharray="340"
                    strokeDashoffset={340 * (1 - pulseProgress)}
                    style={{
                      filter: `drop-shadow(0 0 8px ${strokeColor})`,
                    }}
                  />
                )}
                <line
                  x1={80}
                  y1={endY}
                  x2={130}
                  y2={endY}
                  stroke={active ? strokeColor : "rgba(255,255,255,0.15)"}
                  strokeWidth={2}
                />
                <line
                  x1={370}
                  y1={endY}
                  x2={420}
                  y2={endY}
                  stroke={active ? strokeColor : "rgba(255,255,255,0.15)"}
                  strokeWidth={2}
                />
              </g>
            );
          })}
        </svg>

        {/* 3 Parallel Pipeline Tracks */}
        {PIPELINE_TRACKS.map((track) => {
          const tLocal = Math.max(0, frame - track.startFrame);
          const isActive = frame >= track.startFrame;
          const promptChars = Math.floor(
            interpolate(tLocal, [8, 34], [0, PROMPT_DIRECTIVE.length], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          );
          const rawLoaded = tLocal >= 18;
          const laserSweep = interpolate(tLocal, [22, 42], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const resultReady = tLocal >= 40;
          const isFault = Boolean(track.isAnomaly && anomalyActive);

          const cardTop = track.y - 80;
          const resultHeight = isFault ? 235 : 160;

          return (
            <React.Fragment key={track.id}>
              {/* Track Label */}
              <div
                style={{
                  position: "absolute",
                  left: -220,
                  top: cardTop - 22,
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: 10,
                  letterSpacing: "0.1em",
                  color: isFault
                    ? "#EF4444"
                    : isActive
                      ? "#00E5FF"
                      : "rgba(255,255,255,0.38)",
                  zIndex: 12,
                }}
              >
                {track.label}
              </div>

              {/* Station 1: Prompt Node */}
              <div
                style={{
                  position: "absolute",
                  left: -220,
                  top: cardTop,
                  width: 300,
                  height: 160,
                  padding: 16,
                  ...CARD_BASE,
                  border: isFault
                    ? "1px solid rgba(239, 68, 68, 0.55)"
                    : isActive
                      ? "1px solid rgba(0, 229, 255, 0.45)"
                      : "1px solid rgba(255, 255, 255, 0.14)",
                  zIndex: 12,
                }}
              >
                <div
                  style={{
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: 10,
                    color: "#64748B",
                    marginBottom: 10,
                    letterSpacing: "0.08em",
                  }}
                >
                  PROMPT_DIRECTIVE
                </div>
                <div
                  style={{
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: isActive ? "#E2E8F0" : "rgba(255,255,255,0.25)",
                  }}
                >
                  {isActive
                    ? PROMPT_DIRECTIVE.slice(0, promptChars)
                    : "// awaiting trigger..."}
                  {isActive && promptChars < PROMPT_DIRECTIVE.length && (
                    <span style={{ color: "#00E5FF" }}>_</span>
                  )}
                </div>
              </div>

              {/* Station 2: Raw Frame (75%-80% mattress fill) + Laser Sweep */}
              <div
                style={{
                  position: "absolute",
                  left: 130,
                  top: cardTop,
                  width: 240,
                  height: 160,
                  padding: 8,
                  ...CARD_BASE,
                  overflow: "hidden",
                  zIndex: 12,
                }}
              >
                <div
                  style={{
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: 10,
                    color: "#64748B",
                    marginBottom: 4,
                  }}
                >
                  RAW_INPUT
                </div>
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: 124,
                    borderRadius: 8,
                    overflow: "hidden",
                    backgroundColor: "rgba(255, 255, 255, 0.03)",
                  }}
                >
                  {rawLoaded && (
                    <Img
                      src={staticFile(track.rawAsset)}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "contain",
                        transform: "scale(1.68)",
                      }}
                    />
                  )}
                  {laserSweep > 0 && laserSweep < 1 && (
                    <div
                      style={{
                        position: "absolute",
                        left: `${(laserSweep * 100).toFixed(1)}%`,
                        top: 0,
                        bottom: 0,
                        width: 3,
                        backgroundColor: "#00E5FF",
                        boxShadow: "0 0 16px #00E5FF",
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Station 3: Result Frame (75%-80% mattress fill; Node 3 expands for decoupled shadow + alert) */}
              <div
                style={{
                  position: "absolute",
                  left: 420,
                  top: cardTop,
                  width: 320,
                  height: resultHeight,
                  padding: 8,
                  ...CARD_BASE,
                  border: isFault
                    ? `1.5px solid rgba(239, 68, 68, ${(0.55 + anomalyBlink * 0.45).toFixed(2)})`
                    : resultReady
                      ? "1px solid rgba(34, 197, 94, 0.55)"
                      : "1px solid rgba(255, 255, 255, 0.14)",
                  zIndex: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 4,
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: 10,
                  }}
                >
                  <span style={{ color: "#64748B" }}>RESULT_CUTOUT</span>
                  {resultReady && !isFault && (
                    <span style={{ color: "#22C55E", fontWeight: 700 }}>
                      STATUS: 200 OK
                    </span>
                  )}
                  {isFault && (
                    <span
                      style={{
                        color: "#EF4444",
                        fontWeight: 700,
                        opacity: 0.65 + 0.35 * anomalyBlink,
                      }}
                    >
                      STATUS: FAULT
                    </span>
                  )}
                </div>

                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: isFault ? 196 : 124,
                    borderRadius: 8,
                    backgroundColor: "rgba(255, 255, 255, 0.03)",
                    overflow: "hidden",
                  }}
                >
                  {resultReady && (
                    <>
                      {/* Contact / Decoupled Ground Shadow */}
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          transform: isFault
                            ? "translateY(48px) scale(0.74)"
                            : "translateY(6px) scale(0.76)",
                          transformOrigin: "center center",
                        }}
                      >
                        <ProceduralContactShadow
                          mode={isFault ? "glitch_drop" : "contact"}
                          offsetY={isFault ? 54 : 0}
                        />
                      </div>

                      {/* Enlarged Mattress Cutout (75%-80% fill) */}
                      <Img
                        src={staticFile(track.cleanAsset)}
                        style={{
                          position: "relative",
                          width: "100%",
                          height: "100%",
                          objectFit: "contain",
                          transform: isFault
                            ? "translateY(-30px) scale(1.52)"
                            : "scale(1.68)",
                        }}
                      />

                      {/* Red Anomaly Alert Anchored Directly Adjacent to Decoupled Ground Shadow */}
                      {isFault && (
                        <div
                          style={{
                            position: "absolute",
                            left: 10,
                            right: 10,
                            bottom: 8,
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "center",
                            padding: "4px 8px",
                            borderRadius: 6,
                            backgroundColor: "rgba(239, 68, 68, 0.18)",
                            border: "1px solid rgba(239, 68, 68, 0.72)",
                            fontFamily:
                              "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: "0.06em",
                            color: "#FCA5A5",
                            opacity: 0.7 + 0.3 * anomalyBlink,
                          }}
                        >
                          [⚠️ ANOMALY: DECOUPLED SHADOW]
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </React.Fragment>
          );
        })}

        {/* Beat 3: RedMetricRuler (+50.2cm) right next to Track 3 Node 3 */}
        {anomalyActive && (
          <RedMetricRuler
            x={758}
            y={180}
            height={145}
            targetCm={50.2}
            progress={rulerProgress}
            calloutLabel="SHADOW_GAP // +50.2CM"
          />
        )}

        {/* ================= ZONE C (+380, +420): CONTEXTUAL DILEMMA DIRECTLY BELOW NODE 3 ================= */}
        {showQuestion && (
          <div
            style={{
              position: "absolute",
              left: 380,
              top: 430,
              transform: "translate(-50%, 0)",
              width: 820,
              display: "flex",
              justifyContent: "center",
              zIndex: 24,
            }}
          >
            <SymmetricalHookTypography
              variant="meta_echo"
              startFrame={340}
              typeDurationFrames={35}
              morphStartFrame={375}
              triggerClickFrame={enterClickFrame}
              fontSize={28}
              isDimmedActive={true}
            />
          </div>
        )}

        {buttonsMount > 0 && (
          <div
            style={{
              position: "absolute",
              left: 380,
              top: 530,
              transform: `translate(-50%, ${((1 - buttonsMount) * 18).toFixed(2)}px)`,
              opacity: buttonsMount,
              display: "flex",
              alignItems: "center",
              gap: 26,
              zIndex: 26,
            }}
          >
            <div
              style={{
                borderRadius: 10,
                boxShadow: deleteWarningActive
                  ? `0 0 26px rgba(239, 68, 68, ${deleteWarningGlow.toFixed(3)})`
                  : "none",
              }}
            >
              <Img
                src={staticFile("assets/act0/ui/btn_delete.svg")}
                style={{ width: 170, height: "auto", display: "block" }}
              />
            </div>
            <div
              style={{
                borderRadius: 10,
                transform: `scale(${enterDreamScale.toFixed(4)})`,
                transformOrigin: "center center",
                boxShadow: magneticActive
                  ? `0 0 ${(20 + magneticPulse * 18).toFixed(1)}px rgba(0, 229, 255, ${(0.45 + magneticPulse * 0.4).toFixed(3)})`
                  : "none",
              }}
            >
              <Img
                src={staticFile("assets/act0/ui/btn_enter_to_dream.svg")}
                style={{ width: 290, height: "auto", display: "block" }}
              />
            </div>
          </div>
        )}

        {/* Beat 3 Shockwave & Cursor in Zone C */}
        {shockOpacity > 0 && (
          <svg
            width={240}
            height={240}
            viewBox="0 0 240 240"
            style={{
              position: "absolute",
              left: beat3CursorX - 120,
              top: beat3CursorY - 120,
              zIndex: 29,
              overflow: "visible",
            }}
          >
            <circle
              cx={120}
              cy={120}
              r={interpolate(shockProgress, [0, 1], [10, 110])}
              fill="none"
              stroke="#00E5FF"
              strokeWidth={3.5}
              opacity={shockOpacity}
            />
          </svg>
        )}
        {beat3CursorOpacity > 0 && (
          <div
            style={{
              position: "absolute",
              left: beat3CursorX,
              top: beat3CursorY,
              width: 36,
              height: 36,
              opacity: beat3CursorOpacity,
              transform: `translate(-6px, -4px) scale(${(1 - netEnterClick * 0.1).toFixed(4)})`,
              zIndex: 30,
            }}
          >
            <Img
              src={staticFile("assets/act0/ui/cursor_macos.svg")}
              style={{ width: "100%", height: "100%", display: "block" }}
            />
          </div>
        )}
      </div>

      {/* Macro Dive White Flash Handoff (f454..465) */}
      {whiteFlashOpacity > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: "#FFFFFF",
            opacity: whiteFlashOpacity,
            zIndex: 40,
          }}
        />
      )}
    </AbsoluteFill>
  );
};

/**
 * Act01MasterDraft
 * 810-frame (27.0s @ 30fps) Causal Narrative Sequence:
 * - Beats 0–3 (0..465): Progressive 3-Zone Spatial Pipeline Canvas + Meta-Choice + Macro Dive
 * - Beats 4–5 (465..810): Act01WoolMeadowStage 4-Tier Frosted Glass Slates + 5-Beat Choreography (345f)
 */
export const Act01MasterDraft: React.FC = () => {
  const frame = useCurrentFrame();
  const phase3WhiteDissolve = interpolate(frame, [465, 473], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0D11" }}>
      <Sequence from={0} durationInFrames={465}>
        <MacBookWorkspaceStage ambientBackground="#0B0D11" finish="space-gray">
          <PipelineCanvasStage />
        </MacBookWorkspaceStage>
      </Sequence>

      <Sequence from={465} durationInFrames={345}>
        <Act01WoolMeadowStage cameraMode="surface_skim" />
        {phase3WhiteDissolve > 0 && (
          <AbsoluteFill
            style={{
              backgroundColor: "#FFFFFF",
              opacity: phase3WhiteDissolve,
              pointerEvents: "none",
            }}
          />
        )}
      </Sequence>
    </AbsoluteFill>
  );
};
