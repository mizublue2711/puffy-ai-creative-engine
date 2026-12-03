import React from "react";
import {
  AbsoluteFill,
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
import {
  DustField,
  computeMeadowSurfaceSkimCamera,
} from "../components";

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

/**
 * Act01WoolMeadowStage
 * 4-Tier Equidistant Frosted Glass Slate Architecture (1200x750, Z: 0 / 70 / 140 / 210px)
 * driven by the deterministic 5-Beat Choreography solver.
 */
export const Act01WoolMeadowStage: React.FC<Act01WoolMeadowStageProps> = ({
  cameraMode = "surface_skim",
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const isSkim = cameraMode === "surface_skim";
  const skimCam = isSkim ? computeMeadowSurfaceSkimCamera(frame, fps) : null;

  // Typewriter title reveal in Beat 1 -> Beat 2
  const typedCharCount = Math.floor(
    interpolate(frame, [4, 46], [0, TITLE_TEXT.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );
  const typedTitle = TITLE_TEXT.slice(0, typedCharCount);
  const cursorVisible = frame < 60 && Math.floor(frame / 6) % 2 === 0;
  const headerOpacity = isSkim
    ? interpolate(frame, [0, 10, 255, 275], [0, 1, 1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : interpolate(frame, [0, 10, 210, 228], [0, 1, 1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });

  // Classic mode fallback springs
  const explodeSpring =
    frame >= 60
      ? spring({
          frame: frame - 60,
          fps,
          config: { damping: 18, mass: 1.2 },
        })
      : 0;
  const collapseSpring =
    frame >= 210
      ? spring({
          frame: frame - 210,
          fps,
          config: { damping: 15, stiffness: 120, mass: 1.0 },
        })
      : 0;

  const stageFactor = skimCam
    ? skimCam.stageFactor
    : Math.max(0, explodeSpring - collapseSpring);

  const rotateX = skimCam
    ? skimCam.rotateX
    : stageFactor * act1Manifest.cameraTilt.rotateX;
  const rotateZ = skimCam
    ? skimCam.rotateZ
    : stageFactor * act1Manifest.cameraTilt.rotateZ;
  const driftY = interpolate(frame, [60, 210], [0, 8], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rotateY = skimCam ? skimCam.rotateY : stageFactor * driftY;
  const stageScale = skimCam ? skimCam.stageScale : 1 - stageFactor * 0.2;
  const stageTranslateX = skimCam ? skimCam.translateX : 0;
  const stageTranslateY = skimCam ? skimCam.translateY : 0;

  // Equidistant 70px Z-offsets across the 4 Frosted Glass Slates (0px in Beat 1 & Beat 4+)
  const zTier1 = 0;
  const zTier2 = 70 * stageFactor;
  const zTier3 = 140 * stageFactor;
  const zTier4 = 210 * stageFactor;

  // Subtle sine floating on Tier 3 Mattress (active only when exploded)
  const mattressFloatY =
    stageFactor * Math.sin(((frame - 74) / 75) * Math.PI * 2) * 10;

  // Specular reflection sweep across glass panes during Beat 3 surface skim (115..225)
  const specularOffsetPct = interpolate(frame, [115, 225], [22, 78], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Tier 4 HUD & Dock visibility
  const hudOpacity = interpolate(
    frame,
    [0, 12, 265, 280],
    [0.92, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  // Beat 3 UI Dock deconfliction: fade to 0.15 during surface skim (115-225) so mattress is 100% unobstructed
  const dockSkimFactor = isSkim
    ? interpolate(frame, [110, 122, 215, 228], [0, 1, 1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;
  const dockOpacity = hudOpacity * interpolate(dockSkimFactor, [0, 1], [1, 0.15]);

  // Beat 5 (280-345): Crossfade to 360° cinematic WebM tour
  const handoffStart = isSkim ? 280 : act1Manifest.handoffFrame;
  const videoOpacity = skimCam
    ? skimCam.videoOpacity
    : interpolate(
        frame,
        [handoffStart, handoffStart + 6],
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

      {/* 2.5D Perspective Stage */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          perspective: "1400px",
          perspectiveOrigin: "50% 50%",
          opacity: stageOpacity,
        }}
      >
        <div
          style={{
            position: "relative",
            width: 1920,
            height: 1080,
            transformStyle: "preserve-3d",
            transform: `translate3d(${stageTranslateX.toFixed(1)}px, ${stageTranslateY.toFixed(1)}px, 0px) scale(${stageScale.toFixed(4)}) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) rotateZ(${rotateZ.toFixed(2)}deg)`,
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
            {/* Floating Puffy Royal Mattress Cutout */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                transform: `translateY(${mattressFloatY.toFixed(2)}px)`,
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
              progress={frame / durationInFrames}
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

      {/* Beat 5 (280-345): Smooth Crossfade to 360° Cinematic Tour */}
      {frame >= handoffStart && (
        <Sequence from={handoffStart} durationInFrames={durationInFrames - handoffStart}>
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
