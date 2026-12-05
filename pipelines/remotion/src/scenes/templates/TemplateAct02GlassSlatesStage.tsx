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
import act1Manifest from "../../config/act1_manifest.json";
import { DustField, HudCalloutLine, SpotlightSweep } from "../../components";
import type { UniversalWebAppProps } from "../../schemas/templates/universalWebAppSchema";
import {
  AUDIO_BEAT_MAP,
  useAudioEnvelope,
  useBeatTrigger,
} from "../../utils/useAudioReactive";

export interface TemplateAct02GlassSlatesStageProps {
  brand?: Partial<UniversalWebAppProps["brand"]>;
  architecture?: Partial<UniversalWebAppProps["act2Architecture"]>;
  globalFrameOffset?: number;
}

const SLATE_WIDTH = 1200;
const SLATE_HEIGHT = 750;
const SLATE_RADIUS = 28;
const SLATE_LEFT = (1920 - SLATE_WIDTH) / 2; // 360px
const SLATE_TOP = (1080 - SLATE_HEIGHT) / 2; // 165px

interface GlassSlateProps {
  zOffsetPx: number;
  driftY?: number;
  driftRotZ?: number;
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
  driftY = 0,
  driftRotZ = 0,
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
        transform: `translate3d(0, ${driftY.toFixed(2)}px, ${zOffsetPx.toFixed(2)}px) rotateZ(${driftRotZ.toFixed(3)}deg)`,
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
  borderStyle: "solid",
  pointerEvents: "none",
};

const SCENE_DURATION_FRAMES = 360; // 180f drift + 60f hyper-expansion/magnetic collapse + 120f (4.0s) Beat 3 360° tour
const PHASE1_END_FRAME = 180;
const PHASE2_FINALE_START = 180;
const PHASE2_HYPER_EXPANSION_FRAMES = 35; // offset 0 -> 35 (f180..215)
const PHASE2_COLLAPSE_START =
  PHASE2_FINALE_START + PHASE2_HYPER_EXPANSION_FRAMES; // f215 (offset 35 -> 60: 25f magnetic collapse)
const PHASE2_SNAP_END = 240;
const BEAT5_HANDOFF_START = 240; // 4.0s (120f) 360° tour from f240..360
const BEAT5_CROSSFADE_FRAMES = 15;
const MOMENTUM_EASING = Easing.bezier(0.16, 1, 0.3, 1);

/**
 * TemplateAct02GlassSlatesStage
 * Tightened 360-frame (12.0s @ 30fps) 4-Tier Frosted Glass Slate Architecture:
 * - Phase 1 (f0..180): 2.5D Oblique Stage Rig with inertia push-in (1.30x, -130px, -50px) + HUD & Spotlight accents
 * - Phase 2A (f180..215, 35f): Hyper-Expansion (Z-spacing ~80px -> 180px/tier + Zero-G floating drift) + Slow Push-in Skim
 * - Phase 2B (f215..240, 25f): Magnetic Collapse (180px -> 0px unified layer + 0.98->1.0 rebound squash) + continuous 2° camera skim
 * - Phase 3 (f240..360): 4.0s 360° cinematic tour crossfade
 */
export const TemplateAct02GlassSlatesStage: React.FC<
  TemplateAct02GlassSlatesStageProps
> = ({ brand, architecture, globalFrameOffset = 465 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const globalFrame = frame + globalFrameOffset;
  const brandName = brand?.name ?? "Acme SaaS";
  const brandDomain = brand?.domain ?? "acme.example";
  const logoUrl = brand?.logoUrl ?? "assets/templates/saas-demo-logo.svg";
  const logoSrc =
    /^(https?:|data:)/i.test(logoUrl) ? logoUrl : staticFile(logoUrl);
  const primaryColor = brand?.primaryColor ?? "#B6FF4A";
  const accentColor = brand?.accentNeonColor ?? "#00E5FF";
  const bgDarkColor = brand?.bgDarkColor ?? "#0B0D11";
  const title = architecture?.title ?? "One Platform. Every Workflow.";
  const subtitle =
    architecture?.subtitle ?? "Connect, orchestrate, and optimize your team's work.";
  const configuredLayerLabels = (
    architecture?.glassLayerLabels ??
    "INPUTS // YOUR TOOLS\nORCHESTRATION // AI AGENTS\nEXECUTION // AUTOMATIONS\nINSIGHTS // LIVE RESULTS"
  ).split(/\r?\n/);
  const glassLayerLabels =
    configuredLayerLabels.length === 4
      ? configuredLayerLabels
      : ["INPUTS", "ORCHESTRATION", "EXECUTION", "INSIGHTS"];

  // Audio reactivity smoothly tapers to 0 before Phase 2 Finale (f165..180 local / f705..720 global)
  // so Hyper-Expansion (f180..215), Magnetic Collapse (f215..240), and 360° Tour (f240..360)
  // run on 100% pure original math with zero beat conflict or frame-750 discontinuity.
  const audioPhase1Weight = interpolate(
    frame,
    [PHASE1_END_FRAME - 15, PHASE1_END_FRAME],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const bassEnv =
    useAudioEnvelope(globalFrame, AUDIO_BEAT_MAP.bassEnergy, 2, 8) *
    audioPhase1Weight;
  const rawKickImpulse = useBeatTrigger(globalFrame, AUDIO_BEAT_MAP.kickFrames, {
    amplitude: 0.036,
    damping: 13,
    stiffness: 195,
    mass: 0.72,
  });
  const beatScaleImpulse = 1 + (rawKickImpulse - 1) * audioPhase1Weight;

  // Typewriter title reveal in opening beat
  const typedCharCount = Math.floor(
    interpolate(frame, [4, 46], [0, title.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );
  const typedTitle = title.slice(0, typedCharCount);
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

  // Finale 60f local clock (f180..240 -> 0..60)
  const finaleLocalFrame = Math.max(
    0,
    Math.min(
      PHASE2_SNAP_END - PHASE2_FINALE_START,
      frame - PHASE2_FINALE_START,
    ),
  );

  // Phase 2A (f180..215, 35f): Hyper-Expansion spring (Z-spacing ~80px -> 180px/tier)
  const hyperExpandSpring =
    frame >= PHASE2_FINALE_START
      ? spring({
          frame: frame - PHASE2_FINALE_START,
          fps,
          config: { damping: 14, mass: 0.9, stiffness: 100 },
        })
      : 0;

  // Phase 2B (f215..240, 25f): Pure Magnetic Collapse spring (180px -> 0px unified layer)
  const magneticCollapseSpring =
    frame >= PHASE2_COLLAPSE_START
      ? spring({
          frame: frame - PHASE2_COLLAPSE_START,
          fps,
          config: {
            damping: 10,
            mass: 0.6,
            stiffness: 220,
            overshootClamping: false,
          },
        })
      : 0;

  // Physical stop at Z=0px prevents Z-fighting while overshoot drives magnetic rebound squash
  const collapseZMultiplier = Math.max(0, 1 - magneticCollapseSpring);
  const collapseOvershoot = Math.max(0, magneticCollapseSpring - 1);
  // Magnetic impact rebound squash: 1.0 -> 0.98 -> 1.0 synchronized to collision overshoot
  const magneticSquashScale =
    1 - Math.min(0.02, (collapseOvershoot / 0.215) * 0.02);

  // Zero-G floating drift envelope during Hyper-Expansion (f180..215), locked to 0 on collapse
  const driftEnvelope =
    interpolate(
      frame,
      [PHASE2_FINALE_START, PHASE2_FINALE_START + 8],
      [0, 1],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
    ) *
    interpolate(
      frame,
      [PHASE2_COLLAPSE_START, PHASE2_COLLAPSE_START + 5],
      [1, 0],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
    );

  // Bass-driven organic breathing buoyancy strictly in Phase 1 (0 in Finale & Collapse)
  const bassFloatWeight = audioPhase1Weight * collapseZMultiplier;
  const getZeroGDrift = (tierIndex: number) => {
    const bassLiftY =
      Math.sin(frame * 0.09 + tierIndex * 1.15) *
      (6 + tierIndex * 3.5) *
      bassEnv *
      bassFloatWeight;
    const bassBreathZ = (8 + tierIndex * 10) * bassEnv * bassFloatWeight;
    return {
      y:
        Math.sin(finaleLocalFrame * 0.14 + tierIndex * 1.45) *
          (5 + tierIndex * 2.5) *
          driftEnvelope +
        bassLiftY,
      z:
        Math.cos(finaleLocalFrame * 0.11 + tierIndex * 1.1) *
          (6 + tierIndex * 3) *
          driftEnvelope +
        bassBreathZ,
      rotZ:
        Math.sin(finaleLocalFrame * 0.09 + tierIndex * 1.7) *
          (0.3 + tierIndex * 0.12) *
          driftEnvelope +
        Math.cos(frame * 0.07 + tierIndex) * 0.25 * bassEnv * bassFloatWeight,
    };
  };

  const drift1 = getZeroGDrift(0);
  const drift2 = getZeroGDrift(1);
  const drift3 = getZeroGDrift(2);
  const drift4 = getZeroGDrift(3);

  // Stage alignment into unified plane runs during Phase 2B Magnetic Collapse (f215..240)
  // so the 3D Hyper-Expansion in Phase 2A (f180..215) remains dramatically readable in oblique view
  const snapProgress = interpolate(
    frame,
    [PHASE2_COLLAPSE_START, PHASE2_SNAP_END],
    [0, 1],
    {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const phase1Scale = interpolate(frame, [0, PHASE1_END_FRAME], [1.0, 1.3], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: MOMENTUM_EASING,
  });
  const phase1PanX = interpolate(frame, [0, PHASE1_END_FRAME], [0, -130], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: MOMENTUM_EASING,
  });
  const phase1PanY = interpolate(frame, [0, PHASE1_END_FRAME], [0, -50], {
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

  // Continuous Slow Push-in Skim across the entire 60f finale (CSS 3D equivalent of camera.position.z -= 0.006/f)
  // plus gentle 2° oblique tilt to capture the full hyper-expansion and magnetic snap
  const cameraSkimZPx = finaleLocalFrame * 1.4;
  const cameraSkimTiltY = interpolate(finaleLocalFrame, [0, 60], [0, 2], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const baseScale = interpolate(snapProgress, [0, 1], [phase1Scale, 1.0]);
  const scale = baseScale * magneticSquashScale * beatScaleImpulse;
  const panX = interpolate(snapProgress, [0, 1], [phase1PanX, 0]);
  const panY = interpolate(snapProgress, [0, 1], [phase1PanY, 0]);

  const currentPitchX = interpolate(
    frame,
    [PHASE2_COLLAPSE_START, PHASE2_SNAP_END],
    [42, 0],
    {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );
  const currentTiltZ = interpolate(snapProgress, [0, 1], [phase1TiltZ, 0]);

  // Accent Beat 1 (f50..90, clean exit f90..105): HUD Callout Line with spring bounce + numeric roll
  const calloutSpring =
    frame >= 50
      ? spring({
          frame: frame - 50,
          fps,
          config: { damping: 14, stiffness: 180, mass: 0.8 },
        })
      : 0;
  const calloutFadeOut = interpolate(frame, [90, 105], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const calloutProgress = calloutSpring * calloutFadeOut;
  const elevationCm = interpolate(frame, [50, 74], [0, 47.8], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  // Accent Beat 2 (f110..150): Metallic SpotlightSweep across mattress surface
  const spotlightProgress = interpolate(frame, [110, 150], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Staggered Spring Z-offsets across the 4 Frosted Glass Slates (f0 / f8 / f20 / f32),
  // expanding to 180px/tier in Phase 2A (f180..215) and magnetically snapping to 0px in Phase 2B (f215..240)
  const entryTier2 =
    frame >= 8
      ? spring({
          frame: Math.max(0, frame - 8),
          fps,
          config: { damping: 14, mass: 0.8, stiffness: 120 },
        }) * 70
      : 0;
  const entryTier3 =
    frame >= 20
      ? spring({
          frame: Math.max(0, frame - 20),
          fps,
          config: { damping: 12, mass: 0.9, stiffness: 110 },
        }) * 160
      : 0;
  const entryTier4 =
    frame >= 32
      ? spring({
          frame: Math.max(0, frame - 32),
          fps,
          config: { damping: 13, mass: 0.7, stiffness: 130 },
        }) * 240
      : 0;

  const zTier1 = drift1.z * collapseZMultiplier;
  const zTier2 =
    (entryTier2 + (180 - 70) * hyperExpandSpring + drift2.z) *
    collapseZMultiplier;
  const zTier3 =
    (entryTier3 + (360 - 160) * hyperExpandSpring + drift3.z) *
    collapseZMultiplier;
  const zTier4 =
    (entryTier4 + (540 - 240) * hyperExpandSpring + drift4.z) *
    collapseZMultiplier;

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
        backgroundColor: bgDarkColor,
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
            transform: `scale(${scale.toFixed(4)}) rotateX(${currentPitchX.toFixed(2)}deg) rotateY(${cameraSkimTiltY.toFixed(2)}deg) rotateZ(${currentTiltZ.toFixed(2)}deg) translate3d(${panX.toFixed(1)}px, ${panY.toFixed(1)}px, ${cameraSkimZPx.toFixed(1)}px)`,
          }}
        >
          {/* TIER 1 (Z = 0px): THE_WIREFRAME_BASE_SCREEN */}
          <GlassSlate
            zOffsetPx={zTier1}
            driftY={drift1.y}
            driftRotZ={drift1.rotZ}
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
                  `linear-gradient(to right, color-mix(in srgb, ${accentColor} 8%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, ${accentColor} 8%, transparent) 1px, transparent 1px)`,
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
                color: accentColor,
                backgroundColor: "rgba(11, 13, 17, 0.72)",
                border: `1px solid color-mix(in srgb, ${accentColor} 28%, transparent)`,
                borderRadius: 6,
                padding: "5px 10px",
                zIndex: 2,
              }}
            >
              {glassLayerLabels[0]}
            </div>
          </GlassSlate>

          {/* TIER 2 (Z = +70px -> +180px -> 0px): THE_LIVING_MEADOW_SCREEN */}
          <GlassSlate
            zOffsetPx={zTier2}
            driftY={drift2.y}
            driftRotZ={drift2.rotZ}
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
              {glassLayerLabels[1]}
            </div>
          </GlassSlate>

          {/* TIER 3 (Z = +160px -> +360px -> 0px): THE_MATTRESS_PRODUCT_SCREEN */}
          <GlassSlate
            zOffsetPx={zTier3}
            driftY={drift3.y}
            driftRotZ={drift3.rotZ}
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
              {/* Accent Beat 2 (f110..150): Metallic Spotlight Sweep across mattress */}
              {frame >= 110 && frame <= 155 && (
                <SpotlightSweep
                  progress={spotlightProgress}
                  angle={-25}
                  tint="rgba(255, 255, 255, 0.65)"
                />
              )}
            </div>
            {/* Accent Beat 1 (f50..90): Spring HUD Callout Line at mattress edge */}
            {calloutProgress > 0.01 && (
              <HudCalloutLine
                label="FLOATING LEVITATION"
                metric={`[+${elevationCm.toFixed(1)}cm FLOATING LEVITATION]`}
                color={accentColor}
                fromX={680}
                fromY={365}
                length={110}
                angleDeg={-145}
                progress={calloutProgress}
              />
            )}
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
                border: `1px solid color-mix(in srgb, ${primaryColor} 45%, transparent)`,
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
                  backgroundColor: primaryColor,
                  display: "inline-block",
                }}
              />
              <span>{glassLayerLabels[2]}</span>
            </div>
          </GlassSlate>

          {/* TIER 4 (Z = +240px -> +540px -> 0px): THE_INTERACTIVE_UI_HUD_SCREEN (Perimeter Frosted + Clear Center) */}
          <GlassSlate
            zOffsetPx={zTier4}
            driftY={drift4.y}
            driftRotZ={drift4.rotZ}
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
                    backgroundColor: primaryColor,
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
                  src={logoSrc}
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
                    color: primaryColor,
                    textShadow:
                      "0 0 18px rgba(255, 255, 255, 0.45), 0 2px 10px rgba(11, 13, 17, 0.85)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {subtitle}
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
              <span>{brandDomain}</span>
              <span style={{ opacity: 0.35 }}>|</span>
              <span style={{ fontWeight: 700, color: primaryColor }}>
                {brandName}
              </span>
              <span style={{ opacity: 0.35 }}>|</span>
              <span>360° TOUR</span>
            </div>

            {/* HUD Corner Telemetry Brackets */}
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                borderColor: accentColor,
                top: 14,
                left: 14,
                borderWidth: "2px 0 0 2px",
              }}
            />
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                borderColor: accentColor,
                top: 14,
                right: 14,
                borderWidth: "2px 2px 0 0",
              }}
            />
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                borderColor: accentColor,
                bottom: 14,
                left: 14,
                borderWidth: "0 0 2px 2px",
              }}
            />
            <div
              style={{
                ...CORNER_BRACKET_BASE,
                borderColor: accentColor,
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

export default TemplateAct02GlassSlatesStage;
