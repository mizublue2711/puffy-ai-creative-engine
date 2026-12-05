import React from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { DustField } from "../../components/motion/DustField";
import { HudCalloutLine } from "../../components/motion/HudCalloutLine";
import {
  Mattress10LayerSchematicIcon3D,
  QuantumTriggerNodeIcon3D,
} from "../../components/ui/CyberpunkHudElements";
import type { UniversalWebAppProps } from "../../schemas/templates/universalWebAppSchema";

interface Act03ClipConfig {
  readonly id: string;
  readonly file: string;
  readonly from: number;
  readonly duration: number;
}

const CLIP_SEQUENCE: readonly Act03ClipConfig[] = [
  {
    id: "clip01",
    file: "assets/act3/clip01_core_explosion_bloom.mp4",
    from: 0,
    duration: 90,
  },
  {
    id: "clip02",
    file: "assets/act3/clip02_hero_coils_inspection.mp4",
    from: 90,
    duration: 120,
  },
  {
    id: "clip03",
    file: "assets/act3/clip03_magnetic_snap_back.mp4",
    from: 210,
    duration: 90,
  },
] as const;

const MONO_FONT =
  "'JetBrains Mono', 'SF Mono', 'Fira Code', ui-monospace, Menlo, Monaco, Consolas, monospace";

export interface TemplateAct03BentoFeaturesStageProps {
  brand?: Partial<UniversalWebAppProps["brand"]>;
  features?: UniversalWebAppProps["act3Features"];
}

const DEFAULT_FEATURES: UniversalWebAppProps["act3Features"] = [
  {
    title: "Workflow Automation",
    metricValue: "10x",
    metricLabel: "FASTER OPERATIONS",
    description: "Automate repetitive tasks across your entire stack.",
  },
  {
    title: "AI Orchestration",
    metricValue: "24/7",
    metricLabel: "ALWAYS ON",
    description: "Coordinate agents and services without manual handoffs.",
  },
  {
    title: "Unified Integrations",
    metricValue: "200+",
    metricLabel: "CONNECTED APPS",
    description: "Bring your team's favorite tools into one workflow.",
  },
];

export const TemplateAct03BentoFeaturesStage: React.FC<
  TemplateAct03BentoFeaturesStageProps
> = ({ brand, features: configuredFeatures }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const features =
    configuredFeatures && configuredFeatures.length > 0
      ? configuredFeatures
      : DEFAULT_FEATURES;
  const brandName = brand?.name ?? "Acme SaaS";
  const brandDomain = brand?.domain ?? "acme.example";
  const accentColor = brand?.accentNeonColor ?? "#00F0FF";
  const primaryColor = brand?.primaryColor ?? "#B6FF4A";
  const bgDarkColor = brand?.bgDarkColor ?? "#0B0D11";

  const overallProgress = frame / Math.max(1, durationInFrames - 1);

  // ---------------------------------------------------------------------------
  // Seam Entrance (f0..15): Cyan Laser trigger handoff from Act 2
  // ---------------------------------------------------------------------------
  const isLaserEntranceActive = frame <= 15;
  const laserProgress = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const laserOpacity = interpolate(frame, [0, 3, 10, 15], [0.95, 1, 0.75, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const laserY = interpolate(laserProgress, [0, 1], [860, 180]);

  // ---------------------------------------------------------------------------
  // Layer 2 (f30..210): Vertical 10-Layer Stepper HUD (L1..L10)
  // ---------------------------------------------------------------------------
  const isStepperVisible = frame >= 30 && frame <= 210;
  const stepperOpacity = interpolate(
    frame,
    [30, 42, 196, 210],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const stepperTranslateX = interpolate(frame, [30, 44], [-28, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // During bloom (f30..90), sweep sequentially through L1..L10.
  // During macro inspection (f90..210), lock active glow onto Layer 7 & Layer 8.
  const scanLayerIdx = Math.min(
    features.length - 1,
    Math.max(0, Math.floor(interpolate(frame, [30, 88], [0, features.length - 0.01], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }))),
  );
  const isMacroPhase = frame >= 90;

  // ---------------------------------------------------------------------------
  // Layer 3 (f100..190): Hero Callout Tags on clip02
  // ---------------------------------------------------------------------------
  const isCalloutsActive = frame >= 100 && frame <= 190;
  const calloutFadeOut = interpolate(frame, [178, 190], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const coilsCalloutProgress =
    spring({
      frame: Math.max(0, frame - 100),
      fps,
      config: { damping: 18, stiffness: 140, mass: 0.9 },
    }) * calloutFadeOut;
  const breezeCalloutProgress =
    spring({
      frame: Math.max(0, frame - 108),
      fps,
      config: { damping: 18, stiffness: 140, mass: 0.9 },
    }) * calloutFadeOut;

  // ---------------------------------------------------------------------------
  // Layer 4 (f150..220): SaaS feature cards
  // ---------------------------------------------------------------------------
  const isMetricsVisible = frame >= 150 && frame <= 450;
  const metricsOpacity = interpolate(
    frame,
    [150, 162, 430, 450],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const metricsTranslateY = interpolate(frame, [150, 164], [32, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // ---------------------------------------------------------------------------
  // Layer 5 (f240..260): Silver Shockwave Ring on Magnetic Snap-Back
  // ---------------------------------------------------------------------------
  const isShockwaveActive = frame >= 240 && frame <= 260;
  const shockwaveT = interpolate(frame, [240, 260], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const shockwaveScale = interpolate(shockwaveT, [0, 1], [0.8, 1.4]);
  const shockwaveOpacity = interpolate(shockwaveT, [0, 1], [0.8, 0]);

  // ---------------------------------------------------------------------------
  // Outro Handoff (f270..300): Studio Lock HUD
  // ---------------------------------------------------------------------------
  const isOutroVisible = frame >= 270;
  const outroOpacity = interpolate(frame, [270, 282], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const outroTranslateY = interpolate(frame, [270, 284], [18, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const metricCooler = features[0] ?? DEFAULT_FEATURES[0];
  const metricZones = features[1] ?? DEFAULT_FEATURES[1];
  const metricRebound = features[2] ?? DEFAULT_FEATURES[2];
  const metricCraft = features[3];

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bgDarkColor,
        overflow: "hidden",
      }}
    >
      {/* Layer 0: Sequential Frame-Exact H.264 3D Footage (<OffthreadVideo>) */}
      {CLIP_SEQUENCE.map((clip) => (
        <Sequence
          key={clip.id}
          from={clip.from}
          durationInFrames={clip.duration}
        >
          <AbsoluteFill>
            <OffthreadVideo
              src={staticFile(clip.file)}
              muted
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          </AbsoluteFill>
        </Sequence>
      ))}

      {/* Layer 1: Ambient Dark Tech Studio DustField */}
      <DustField
        progress={overallProgress}
        count={46}
        spread={1.1}
        seed={3030}
        tint="rgba(165, 240, 255, 0.34)"
        style={{ zIndex: 10 }}
      />

      {/* Seam Entrance (f0..15): Cyan Laser trigger sweep from Act 2 */}
      {isLaserEntranceActive && (
        <AbsoluteFill
          style={{
            zIndex: 20,
            pointerEvents: "none",
            opacity: laserOpacity,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 120,
              transform: `translateY(${laserY}px)`,
              background:
                "linear-gradient(180deg, rgba(0, 240, 255, 0.45) 0%, rgba(0, 240, 255, 0.14) 24%, rgba(0, 240, 255, 0) 100%)",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 4,
              transform: `translateY(${laserY}px)`,
              background: `linear-gradient(90deg, color-mix(in srgb, ${accentColor} 15%, transparent) 0%, ${accentColor} 20%, #E0FFFF 50%, ${accentColor} 80%, color-mix(in srgb, ${accentColor} 15%, transparent) 100%)`,
              filter: `drop-shadow(0 0 12px ${accentColor}) drop-shadow(0 0 28px color-mix(in srgb, ${accentColor} 90%, transparent))`,
            }}
          />
        </AbsoluteFill>
      )}

      {/* Layer 2 (f30..210): Vertical 10-Layer Indoor Lab Stepper (L1..L10) */}
      {isStepperVisible && (
        <div
          style={{
            position: "absolute",
            left: 48,
            top: 148,
            zIndex: 30,
            width: 310,
            opacity: stepperOpacity,
            transform: `translateX(${stepperTranslateX}px)`,
            display: "flex",
            flexDirection: "column",
            gap: 7,
            padding: "16px 14px",
            borderRadius: 10,
            backgroundColor: "rgba(11, 13, 17, 0.76)",
            border: "1px solid rgba(0, 240, 255, 0.2)",
            backdropFilter: "blur(10px)",
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.45)",
            fontFamily: MONO_FONT,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingBottom: 8,
              marginBottom: 2,
              borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
              fontSize: 11,
              letterSpacing: "0.1em",
              color: accentColor,
              fontWeight: 600,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Mattress10LayerSchematicIcon3D size={24} />
              <span>{brandName.toUpperCase()} // FEATURE STACK</span>
            </div>
            <span>{brandDomain}</span>
          </div>

          {features.map((feature, idx) => {
            const isHighlighted = isMacroPhase
              ? idx === Math.min(1, features.length - 1)
              : idx === scanLayerIdx;

            return (
              <div
                key={`${feature.title}-${idx}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "6px 10px",
                  borderRadius: 6,
                  backgroundColor: isHighlighted
                    ? `color-mix(in srgb, ${accentColor} 14%, transparent)`
                    : "rgba(255, 255, 255, 0.03)",
                  border: isHighlighted
                    ? `1px solid ${accentColor}`
                    : "1px solid rgba(255, 255, 255, 0.06)",
                  boxShadow: isHighlighted
                    ? `0 0 14px ${accentColor}`
                    : "none",
                  opacity: isHighlighted ? 1 : 0.68,
                }}
              >
                <span
                  style={{
                    minWidth: 32,
                    fontSize: 12,
                    fontWeight: 700,
                    color: isHighlighted ? accentColor : "#94A3B8",
                    letterSpacing: "0.06em",
                  }}
                >
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span
                  style={{
                    flex: 1,
                    fontSize: 11,
                    fontWeight: isHighlighted ? 600 : 400,
                    color: isHighlighted ? "#F8FAFC" : "#CBD5E1",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {feature.title}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    color: isHighlighted ? primaryColor : "#64748B",
                    flexShrink: 0,
                  }}
                >
                  {feature.metricLabel}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Layer 3 (f100..190): Hero Callout Lines on clip02 */}
      {isCalloutsActive && (
        <AbsoluteFill style={{ zIndex: 40, pointerEvents: "none" }}>
          <HudCalloutLine
            label={features[0]?.title ?? "Workflow Automation"}
            metric={features[0]?.description ?? ""}
            color={accentColor}
            fromX={1120}
            fromY={560}
            length={150}
            angleDeg={-32}
            progress={breezeCalloutProgress}
            pulsePhase={frame * 0.22}
          />
          <HudCalloutLine
            label={features[1]?.title ?? features[0]?.title ?? "AI Orchestration"}
            metric={features[1]?.description ?? features[0]?.description ?? ""}
            color={accentColor}
            fromX={1210}
            fromY={775}
            length={150}
            angleDeg={-164}
            progress={coilsCalloutProgress}
            pulsePhase={frame * 0.22 + 1.2}
          />
        </AbsoluteFill>
      )}

      {/* Layer 4 (f150..220): Data-driven SaaS feature cards */}
      {isMetricsVisible && (
        <div
          style={{
            position: "absolute",
            left: 56,
            right: 56,
            bottom: 40,
            zIndex: 50,
            opacity: metricsOpacity,
            transform: `translateY(${metricsTranslateY}px)`,
            display: "grid",
            gridTemplateColumns: `repeat(${features.length}, minmax(0, 1fr))`,
            gap: 18,
            fontFamily: MONO_FONT,
          }}
        >
          {/* Cell 1 */}
          <div
            style={{
              padding: "16px 20px",
              borderRadius: 10,
              backgroundColor: "rgba(11, 13, 17, 0.84)",
              border: `1px solid color-mix(in srgb, ${accentColor} 32%, transparent)`,
              backdropFilter: "blur(12px)",
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ fontSize: 34, fontWeight: 800, color: accentColor }}>
              {metricCooler.metricValue}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
              {metricCooler.metricLabel.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>
              {metricCooler.title}: {metricCooler.description}
            </div>
          </div>

          {/* Cell 2 */}
          <div
            style={{
              padding: "16px 20px",
              borderRadius: 10,
              backgroundColor: "rgba(11, 13, 17, 0.84)",
              border: "1px solid rgba(255, 255, 255, 0.16)",
              backdropFilter: "blur(12px)",
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 4,
            }}
          >
            <div
              style={{
                fontSize: 28,
                fontWeight: 700,
                color: accentColor,
                lineHeight: 1.4,
              }}
            >
              {metricZones.metricValue}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
              {metricZones.metricLabel.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>
              {metricZones.title}: {metricZones.description}
            </div>
          </div>

          {/* Cell 3 */}
          <div
            style={{
              padding: "16px 20px",
              borderRadius: 10,
              backgroundColor: "rgba(11, 13, 17, 0.84)",
              border: `1px solid color-mix(in srgb, ${primaryColor} 32%, transparent)`,
              backdropFilter: "blur(12px)",
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ fontSize: 34, fontWeight: 800, color: primaryColor }}>
              {metricRebound.metricValue}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
              {metricRebound.metricLabel.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>
              {metricRebound.title}: {metricRebound.description}
            </div>
          </div>

          {metricCraft && (
            <div
              style={{
                padding: "16px 20px",
                borderRadius: 10,
                backgroundColor: "rgba(11, 13, 17, 0.84)",
                border: `1px solid color-mix(in srgb, ${accentColor} 32%, transparent)`,
                backdropFilter: "blur(12px)",
                boxShadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 4,
              }}
            >
              <div
                style={{
                  fontSize: 34,
                  fontWeight: 800,
                  color: accentColor,
                }}
              >
                {metricCraft.metricValue}
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
                {metricCraft.metricLabel.toUpperCase()}
              </div>
              <div style={{ fontSize: 11, color: "#94A3B8" }}>
                {metricCraft.title}: {metricCraft.description}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Layer 5 (f240..260): Metallic Silver Mechanical Shockwave Ring */}
      {isShockwaveActive && (
        <AbsoluteFill
          style={{
            zIndex: 60,
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: 1160,
              height: 410,
              marginTop: 140,
              borderRadius: "50%",
              transform: `scale(${shockwaveScale})`,
              opacity: shockwaveOpacity,
              border: "3px solid rgba(226, 232, 240, 0.92)",
              background:
                "radial-gradient(ellipse at center, rgba(226, 232, 240, 0) 58%, rgba(226, 232, 240, 0.24) 84%, rgba(255, 255, 255, 0.05) 100%)",
              boxShadow:
                "0 0 46px rgba(203, 213, 225, 0.7), inset 0 0 32px rgba(255, 255, 255, 0.45)",
              filter: "blur(1.5px)",
            }}
          />
        </AbsoluteFill>
      )}

      {/* Outro Handoff (f270..300): Studio Lock HUD */}
      {isOutroVisible && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: 52,
            transform: `translate(-50%, ${outroTranslateY}px)`,
            zIndex: 70,
            opacity: outroOpacity,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 8,
            padding: "14px 30px",
            borderRadius: 8,
            backgroundColor: "rgba(11, 13, 17, 0.82)",
            border: "1px solid rgba(226, 232, 240, 0.26)",
            backdropFilter: "blur(12px)",
            boxShadow: "0 14px 36px rgba(0, 0, 0, 0.5)",
            fontFamily: MONO_FONT,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: "0.14em",
              color: "#F8FAFC",
            }}
          >
            <QuantumTriggerNodeIcon3D size={26} active />
            <span>{brandName.toUpperCase()} // AUTOMATION PLATFORM</span>
          </div>
          <div
            style={{
              fontSize: 12,
              letterSpacing: "0.1em",
              color: "#94A3B8",
            }}
          >
            {brandDomain} · {features[0]?.metricLabel ?? "LIVE FEATURES"}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

export default TemplateAct03BentoFeaturesStage;
