import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  Sequence,
  Video,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import act1Manifest from "../config/act1_manifest.json";
import { DustField } from "../components";

export interface Act01WoolMeadowStageProps {
  /** Camera choreography mode (default: 'surface_skim' 5-beat sequence) */
  cameraMode?: "classic" | "surface_skim";
}

const TITLE_TEXT = "PROJECT: ZERO-GRAVITY SHOWCASE // SCENE_01: WOOL_MEADOW";

const SLATE_WIDTH = 1200;
const SLATE_HEIGHT = 750;
const SLATE_RADIUS = 28;
const SLATE_LEFT = (1920 - SLATE_WIDTH) / 2; // 360px
const SLATE_TOP = (1080 - SLATE_HEIGHT) / 2; // 165px

interface GlassSlateProps {
  zOffsetPx: number;
  opacity?: number;
  blurPx?: number;
  specularOffsetPct?: number;
  children: React.ReactNode;
}

/**
 * Reusable frosted glass artboard slate (1200x750, 28px radius, hairline border, rim shine).
 */
const GlassSlate: React.FC<GlassSlateProps> = ({
  zOffsetPx,
  opacity = 1,
  blurPx = 10,
  specularOffsetPct = 35,
  children,
}) => {
  return (
    <div
      style={{
        position: "absolute",
        left: SLATE_LEFT,
        top: SLATE_TOP,
        width: SLATE_WIDTH,
        height: SLATE_HEIGHT,
        borderRadius: SLATE_RADIUS,
        transformStyle: "preserve-3d",
        transform: `translateZ(${zOffsetPx.toFixed(2)}px)`,
        opacity,
        background:
          "linear-gradient(135deg, rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.02) 100%)",
        border: "1px solid rgba(255, 255, 255, 0.22)",
        boxShadow:
          "0 24px 48px -12px rgba(0, 0, 0, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.35)",
        backdropFilter: blurPx > 0 ? `blur(${blurPx}px)` : "none",
        WebkitBackdropFilter: blurPx > 0 ? `blur(${blurPx}px)` : "none",
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      {/* Diagonal Specular Glass Reflection Sheen */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `linear-gradient(115deg, transparent ${specularOffsetPct - 18}%, rgba(255, 255, 255, 0.06) ${specularOffsetPct}%, transparent ${specularOffsetPct + 18}%)`,
          pointerEvents: "none",
          zIndex: 1,
        }}
      />
      {children}
    </div>
  );
};

const CORNER_BRACKET_BASE: React.CSSProperties = {
  position: "absolute",
  width: 18,
  height: 18,
  borderColor: "rgba(0, 229, 255, 0.55)",
  borderStyle: "solid",
  pointerEvents: "none",
};

const SCENE_DURATION_FRAMES = 420; // 300f stage + 120f (4.0s) Beat 5 360° tour
const PHASE1_END_FRAME = 240;
const PHASE2_SNAP_START = 240;
const PHASE2_SNAP_END = 300;
const BEAT5_HANDOFF_START = 300; // 4.0s (120f) 360° tour from f300..420
const BEAT5_CROSSFADE_FRAMES = 15;
const MOMENTUM_EASING = Easing.bezier(0.25, 0.1, 0.25, 1.0);

/**
 * Act01WoolMeadowStage
 * Biphasic 4-Tier Equidistant Frosted Glass Slate Architecture:
 * - Phase 1 (f0..240): 2.5D Oblique Stage Rig (42° / -18° -> -24.5°) with high-momentum push-in & pan
 * - Phase 2 (f240..300): Mechanical Snap-to-Plane (scale -> 1.0, pan -> 0, 42° -> 0°, tiltZ -> 0°, Z -> 0)
 * - Beat 5 (f300..420): 4.0s 360° cinematic tour crossfade
 */
export const Act01WoolMeadowStage: React.FC<Act01WoolMeadowStageProps> = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Typewriter title reveal in opening beat
  const typedCharCount = Math.floor(
    interpolate(frame, [4, 46], [0, TITLE_TEXT.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );
  const typedTitle = TITLE_TEXT.slice(0, typedCharCount);
  const cursorVisible = frame < 60 && Math.floor(frame / 6) % 2 === 0;
  const headerOpacity = interpolate(
    frame,
    [0, 10, BEAT5_HANDOFF_START, BEAT5_HANDOFF_START + BEAT5_CROSSFADE_FRAMES],
    [0, 1, 1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  // Immediate one-way Z-layer opening lift (f0+) + Phase 2 mechanical Snap-to-Plane collapse (f240..300)
  const depthOpen = spring({
    frame,
    fps,
    config: { damping: 22, stiffness: 90, mass: 1.1 },
  });
  const zDispersion = interpolate(
    frame,
    [PHASE2_SNAP_START, PHASE2_SNAP_END],
    [1.0, 0.0],
    {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );
  const depthFactor = depthOpen * zDispersion;

  // Phase 1 (f0..240) high-momentum oblique push-in & pan -> Phase 2 (f240..300) centered Snap-to-Plane
  const snapProgress = interpolate(
    frame,
    [PHASE2_SNAP_START, PHASE2_SNAP_END],
    [0, 1],
    {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const phase1Scale = interpolate(frame, [0, PHASE1_END_FRAME], [1.0, 1.28], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: MOMENTUM_EASING,
  });
  const phase1PanX = interpolate(frame, [0, PHASE1_END_FRAME], [0, -110], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: MOMENTUM_EASING,
  });
  const phase1PanY = interpolate(frame, [0, PHASE1_END_FRAME], [0, -45], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: MOMENTUM_EASING,
  });
  const phase1RotationDelta = interpolate(
    frame,
    [0, PHASE1_END_FRAME],
    [0, -6.5],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: MOMENTUM_EASING,
    },
  );
  const phase1TiltZ = -18 + phase1RotationDelta;

  const scale = interpolate(snapProgress, [0, 1], [phase1Scale, 1.0]);
  const panX = interpolate(snapProgress, [0, 1], [phase1PanX, 0]);
  const panY = interpolate(snapProgress, [0, 1], [phase1PanY, 0]);

  const currentPitchX = interpolate(
    frame,
    [PHASE2_SNAP_START, PHASE2_SNAP_END],
    [42, 0],
    {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );
  const currentTiltZ = interpolate(snapProgress, [0, 1], [phase1TiltZ, 0]);

  // Equidistant 70px Z-offsets across the 4 Frosted Glass Slates (collapse to 0px at f300)
  const zTier1 = 0;
  const zTier2 = 70 * depthFactor;
  const zTier3 = 140 * depthFactor;
  const zTier4 = 210 * depthFactor;

  // Monotonic specular reflection sweep across glass panes
  const specularOffsetPct = interpolate(frame, [0, PHASE2_SNAP_END], [22, 78], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Tier 4 HUD & Dock visibility (remains visible through f300 snapped poster, fades into Beat 5)
  const hudOpacity = interpolate(
    frame,
    [0, 12, BEAT5_HANDOFF_START, BEAT5_HANDOFF_START + BEAT5_CROSSFADE_FRAMES],
    [0.92, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const dockOpacity = hudOpacity;

  // Beat 5 (f300..420, 120f = 4.0s): 15-frame crossfade to 360° cinematic WebM tour
  const handoffStart = BEAT5_HANDOFF_START;
  const videoOpacity = interpolate(
    frame,
    [handoffStart, handoffStart + BEAT5_CROSSFADE_FRAMES],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const stageOpacity = 1 - videoOpacity;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0D11",
        overflow: "hidden",
      }}
    >
      {/* Subtle Dark Studio Tech Grid */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          opacity: stageOpacity,
        }}
      />

      {/* 2.5D Perspective Stage (Oblique Stage Rig) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          perspective: "1200px",
          perspectiveOrigin: "50% 50%",
          transformStyle: "preserve-3d",
          opacity: stageOpacity,
        }}
      >
        <div
          style={{
            position: "relative",
            width: 1920,
            height: 1080,
            transformStyle: "preserve-3d",
            transformOrigin: "center center",
            transform: `scale(${scale.toFixed(4)}) rotateX(${currentPitchX.toFixed(2)}deg) rotateZ(${currentTiltZ.toFixed(2)}deg) translate3d(${panX.toFixed(1)}px, ${panY.toFixed(1)}px, 0)`,
          }}
        >
          {/* TIER 1 (Z = 0px): THE_WIREFRAME_BASE_SCREEN */}
          <GlassSlate
            zOffsetPx={zTier1}
            blurPx={10}
            specularOffsetPct={specularOffsetPct}
          >
            {/* Pass 00 Dawn Sky ambient gradient backing */}
            <Img
              src={staticFile("assets/act1/pass00_dawn_sky.png")}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                opacity: 0.42,
              }}
            />
            {/* Cyan Tech Wireframe Grid */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: "rgba(11, 13, 17, 0.55)",
                backgroundImage:
                  "linear-gradient(to right, rgba(0, 229, 255, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(0, 229, 255, 0.08) 1px, transparent 1px)",
                backgroundSize: "48px 48px",
              }}
            />
            {/* Bottom-Left Index Tag */}
            <div
              style={{
                position: "absolute",
                left: 28,
                bottom: 24,
                fontFamily:
                  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: 11,
                letterSpacing: "0.1em",
                color: "rgba(0, 229, 255, 0.85)",
                backgroundColor: "rgba(11, 13, 17, 0.72)",
                border: "1px solid rgba(0, 229, 255, 0.28)",
                borderRadius: 6,
                padding: "5px 10px",
                zIndex: 2,
              }}
            >
              COORDINATE: [0.0, 0.0, 0.0] // BASE_PLATFORM
            </div>
          </GlassSlate>

          {/* TIER 2 (Z = +70px): THE_LIVING_MEADOW_SCREEN */}
          <GlassSlate
            zOffsetPx={zTier2}
            blurPx={10}
            specularOffsetPct={specularOffsetPct + 4}
          >
            <Img
              src={staticFile("assets/act1/pass01_meadow_clean.png")}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
            <Img
              src={staticFile("assets/act1/pass02_sheep_flock.png")}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
            {/* Surface-Etched Label */}
            <div
              style={{
                position: "absolute",
                left: 28,
                bottom: 24,
                fontFamily:
                  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: 11,
                letterSpacing: "0.1em",
                color: "#F6F4EE",
                backgroundColor: "rgba(18, 22, 31, 0.78)",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                borderRadius: 6,
                padding: "5px 10px",
                zIndex: 2,
              }}
            >
              LAYER 01 // ORGANIC WOOL PASTURE
            </div>
          </GlassSlate>

          {/* TIER 3 (Z = +140px): THE_MATTRESS_PRODUCT_SCREEN */}
          <GlassSlate
            zOffsetPx={zTier3}
            blurPx={0}
            specularOffsetPct={specularOffsetPct + 8}
          >
            {/* Soft Directional Ambient Contact Shadow */}
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "58%",
                width: 560,
                height: 220,
                transform: "translate(-50%, -50%)",
                borderRadius: "50%",
                background:
                  "radial-gradient(ellipse at center, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.14) 55%, transparent 75%)",
                filter: "blur(12px)",
              }}
            />
            {/* Puffy Royal Mattress Cutout (static anchor, zero oscillation) */}
            <div
              style={{
                position: "absolute",
                inset: 0,
              }}
            >
              <Img
                src={staticFile("assets/act1/pass03_mattress_pad.png")}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            </div>
            {/* Technical Spec Callout Badge anchored inside Tier 3 */}
            <div
              style={{
                position: "absolute",
                right: 28,
                bottom: 24,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontFamily:
                  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: 11,
                letterSpacing: "0.08em",
                color: "#F6F4EE",
                backgroundColor: "rgba(18, 22, 31, 0.84)",
                border: "1px solid rgba(197, 160, 89, 0.45)",
                borderRadius: 6,
                padding: "6px 12px",
                zIndex: 2,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: "#C5A059",
                  display: "inline-block",
                }}
              />
              <span>ROYAL HYBRID // 12-INCH DUAL CLOUD FOAM</span>
            </div>
          </GlassSlate>

          {/* TIER 4 (Z = +210px): THE_INTERACTIVE_UI_HUD_SCREEN (Perimeter Frosted + Clear Center) */}
          <GlassSlate
            zOffsetPx={zTier4}
            opacity={hudOpacity}
            blurPx={0}
            specularOffsetPct={specularOffsetPct + 12}
          >
            {/* Subtle Atmospheric Dust inside HUD Slate */}
            <DustField
              count={24}
              tint="#FFFFFF"
              spread={0.25}
              progress={Math.min(1, frame / SCENE_DURATION_FRAMES)}
            />

            {/* Top Perimeter Frosted Glass Header Bar (keeps center 100% clear over mattress) */}
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: 112,
                background:
                  "linear-gradient(180deg, rgba(18, 22, 31, 0.56) 0%, rgba(18, 22, 31, 0.08) 100%)",
                backdropFilter: "blur(10px)",
                WebkitBackdropFilter: "blur(10px)",
                borderBottom: "1px solid rgba(255, 255, 255, 0.14)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 28px",
                zIndex: 3,
              }}
            >
              {/* Top-Left Pinned Project Badge */}
              <div
                style={{
                  opacity: headerOpacity,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: "#F6F4EE",
                  backgroundColor: "rgba(11, 13, 17, 0.72)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  borderRadius: 6,
                  padding: "6px 12px",
                  whiteSpace: "nowrap",
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    backgroundColor: "#C5A059",
                    display: "inline-block",
                  }}
                />
                <span>{typedTitle}</span>
                <span style={{ opacity: cursorVisible ? 1 : 0 }}>_</span>
              </div>

              {/* Top-Center Kinetic Title & Puffy Cloudlet Logo */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                }}
              >
                <Img
                  src={staticFile("assets/act1/puffy_cloud_logo.svg")}
                  style={{
                    width: 82,
                    height: "auto",
                    filter: "drop-shadow(0 4px 12px rgba(0, 0, 0, 0.4))",
                  }}
                />
                <div
                  style={{
                    fontFamily: "Georgia, 'Times New Roman', serif",
                    fontStyle: "italic",
                    fontSize: 24,
                    letterSpacing: "0.04em",
                    color: "#F6F4EE",
                    textShadow:
                      "0 0 18px rgba(255, 255, 255, 0.45), 0 2px 10px rgba(11, 13, 17, 0.85)",
                    whiteSpace: "nowrap",
                  }}
                >
                  enter to the dream.
                </div>
              </div>
            </div>

            {/* Bottom Perimeter Frosted Strip + Lower-Right UI Capsule Dock */}
            <div
              style={{
                position: "absolute",
                right: 28,
                bottom: 22,
                opacity: dockOpacity,
                width: 470,
                height: 52,
                borderRadius: 28,
                background: "rgba(18, 22, 31, 0.78)",
                border: "1px solid rgba(255, 255, 255, 0.22)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                boxShadow: "0 12px 32px rgba(0, 0, 0, 0.42)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 24px",
                fontFamily:
                  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: 11,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#F6F4EE",
                zIndex: 3,
              }}
            >
              <span>WOOL MEADOW</span>
              <span style={{ opacity: 0.35 }}>|</span>
              <span style={{ fontWeight: 700, color: "#C5A059" }}>
                PUFFY ROYAL 12&quot;
              </span>
              <span style={{ opacity: 0.35 }}>|</span>
              <span>360° TOUR</span>
            </div>

            {/* HUD Corner Telemetry Brackets */}
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                top: 14,
                left: 14,
                borderWidth: "2px 0 0 2px",
              }}
            />
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                top: 14,
                right: 14,
                borderWidth: "2px 2px 0 0",
              }}
            />
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                bottom: 14,
                left: 14,
                borderWidth: "0 0 2px 2px",
              }}
            />
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                bottom: 14,
                right: 14,
                borderWidth: "0 2px 2px 0",
              }}
            />
          </GlassSlate>
        </div>
      </div>

      {/* Beat 5 (f300..420, 120f = 4.0s): Smooth Crossfade to 360° Cinematic Tour */}
      {frame >= handoffStart && (
        <Sequence from={handoffStart} durationInFrames={SCENE_DURATION_FRAMES - handoffStart}>
          <AbsoluteFill style={{ opacity: videoOpacity }}>
            <Video
              src={staticFile(act1Manifest.cinematicTourSource)}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </AbsoluteFill>
        </Sequence>
      )}
    </AbsoluteFill>
  );
};

export default Act01WoolMeadowStage;
