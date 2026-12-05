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
import act3Manifest from "../../public/assets/act3/act3_manifest.json";
import { DigitRoll } from "../components/motion/DigitRoll";
import { DustField } from "../components/motion/DustField";
import { HudCalloutLine } from "../components/motion/HudCalloutLine";
import {
  Mattress10LayerSchematicIcon3D,
  QuantumTriggerNodeIcon3D,
} from "../components/ui/CyberpunkHudElements";
import {
  AUDIO_BEAT_MAP,
  getFramesSinceBeat,
  useAudioEnvelope,
  useBeatTrigger,
} from "../utils/useAudioReactive";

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

export interface Act03MattressAnatomyProps {
  /** Global timeline frame offset inside PuffyMasterCommercial (default: 1200) */
  globalFrameOffset?: number;
}

export const Act03MattressAnatomyComposition: React.FC<
  Act03MattressAnatomyProps
> = ({ globalFrameOffset = 1200 }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const globalFrame = frame + globalFrameOffset;

  // Local sub-card & HUD micro-reactivity ONLY (0% fullscreen footage shake after 30s):
  // - Kick spring (1.0 -> 1.03) isolated to active 10-layer badge & metric sub-cards
  // - Snare impulse isolated to horizontal laser scan pulse
  // - Bass envelope (attack=2, decay=8) drives elasticity meter & neon glow
  const kickCardScale = useBeatTrigger(globalFrame, AUDIO_BEAT_MAP.kickFrames, {
    amplitude: 0.03,
    damping: 14,
    stiffness: 220,
    mass: 0.65,
  });
  const kickNormalized = Math.min(
    1,
    Math.max(0, (kickCardScale - 1.0) / 0.03),
  );
  const snareImpulse = useBeatTrigger(globalFrame, AUDIO_BEAT_MAP.snareFrames, {
    amplitude: 0.05,
    damping: 12,
    stiffness: 260,
    mass: 0.55,
  });
  const snareNormalized = Math.min(1, Math.max(0, (snareImpulse - 1.0) / 0.05));
  const framesSinceSnare = getFramesSinceBeat(
    globalFrame,
    AUDIO_BEAT_MAP.snareFrames,
  );
  const trebleEnv = useAudioEnvelope(
    globalFrame,
    AUDIO_BEAT_MAP.trebleEnergy,
    2,
    8,
  );
  const bassEnv = useAudioEnvelope(
    globalFrame,
    AUDIO_BEAT_MAP.bassEnergy,
    2,
    8,
  );
  // Dynamic horizontal laser sweep re-fired on every Snare during layer anatomy (f25..245)
  const isSnareLaserActive =
    frame >= 25 && frame <= 245 && framesSinceSnare <= 12;
  const snareLaserT = Math.min(1, framesSinceSnare / 12);
  const snareLaserY = interpolate(snareLaserT, [0, 1], [190, 880], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const snareLaserOpacity =
    interpolate(snareLaserT, [0, 0.15, 0.75, 1], [0.95, 1, 0.45, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }) *
    (0.65 + trebleEnv * 0.35);
  const subMetricScale = 1.0 + kickNormalized * 0.022;
  const elasticityFillPct = Math.min(100, Math.round(62 + bassEnv * 38));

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
    9,
    Math.max(0, Math.floor(interpolate(frame, [30, 88], [0, 9.99], {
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
  // Layer 4 (f150..220): Craft Metrics Strip + DigitRoll
  // ---------------------------------------------------------------------------
  const isMetricsVisible = frame >= 150 && frame <= 220;
  const metricsOpacity = interpolate(
    frame,
    [150, 162, 206, 220],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const metricsTranslateY = interpolate(frame, [150, 164], [32, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const digitRollProgress = interpolate(frame, [154, 192], [0, 1], {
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

  const [metricCooler, metricZones, metricRebound, metricCraft] =
    act3Manifest.craftMetrics;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0D11",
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
              background:
                "linear-gradient(90deg, rgba(0, 240, 255, 0.15) 0%, #00F0FF 20%, #E0FFFF 50%, #00F0FF 80%, rgba(0, 240, 255, 0.15) 100%)",
              filter:
                "drop-shadow(0 0 12px #00F0FF) drop-shadow(0 0 28px rgba(0, 240, 255, 0.9))",
            }}
          />
        </AbsoluteFill>
      )}

      {/* Snare-Triggered Horizontal Laser Scan Pulse during 10-layer dissection */}
      {isSnareLaserActive && (
        <AbsoluteFill
          style={{
            zIndex: 22,
            pointerEvents: "none",
            opacity: snareLaserOpacity,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 84,
              transform: `translateY(${(snareLaserY - 42).toFixed(1)}px)`,
              background:
                "linear-gradient(180deg, rgba(0, 240, 255, 0) 0%, rgba(0, 240, 255, 0.28) 50%, rgba(0, 240, 255, 0) 100%)",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 3,
              transform: `translateY(${snareLaserY.toFixed(1)}px)`,
              background:
                "linear-gradient(90deg, rgba(0, 240, 255, 0.08) 0%, #00F0FF 24%, #FFFFFF 50%, #00F0FF 76%, rgba(0, 240, 255, 0.08) 100%)",
              filter: `drop-shadow(0 0 ${(8 + trebleEnv * 14).toFixed(1)}px #00F0FF)`,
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
              color: "#00F0FF",
              fontWeight: 600,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Mattress10LayerSchematicIcon3D size={24} />
              <span>INDOOR LAB // 10-LAYER STACK</span>
            </div>
            <span>{act3Manifest.profileHeight}</span>
          </div>

          {act3Manifest.layers.map((layer, idx) => {
            const isHighlighted = isMacroPhase
              ? layer.id === 7 || layer.id === 8
              : idx === scanLayerIdx;
            // Local kick micro-bounce (scale: 1.0 -> 1.03) isolated strictly to the active layer badge
            const layerKickX = isHighlighted ? kickNormalized * 5.0 : 0;
            const layerScale = isHighlighted ? kickCardScale : 1.0;
            const pulse = isHighlighted
              ? Math.min(1, 0.8 + kickNormalized * 0.2 + trebleEnv * 0.08)
              : 1;

            return (
              <div
                key={layer.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "6px 10px",
                  borderRadius: 6,
                  backgroundColor: isHighlighted
                    ? `rgba(0, 240, 255, ${(0.14 + kickNormalized * 0.14 + snareNormalized * 0.06).toFixed(3)})`
                    : "rgba(255, 255, 255, 0.03)",
                  border: isHighlighted
                    ? `1px solid rgba(0, 240, 255, ${(0.62 + kickNormalized * 0.35).toFixed(3)})`
                    : "1px solid rgba(255, 255, 255, 0.06)",
                  boxShadow: isHighlighted
                    ? `0 0 ${(14 + kickNormalized * 16 + bassEnv * 8).toFixed(1)}px rgba(0, 240, 255, ${(0.22 + kickNormalized * 0.34).toFixed(3)})`
                    : "none",
                  transform: `translateX(${layerKickX.toFixed(2)}px) scale(${layerScale.toFixed(4)})`,
                  transformOrigin: "left center",
                  opacity: isHighlighted ? pulse : 0.68,
                }}
              >
                <span
                  style={{
                    minWidth: 32,
                    fontSize: 12,
                    fontWeight: 700,
                    color: isHighlighted ? "#00F0FF" : "#94A3B8",
                    letterSpacing: "0.06em",
                  }}
                >
                  L{layer.id}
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
                  {layer.name}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    color: isHighlighted ? "#67E8F9" : "#64748B",
                    flexShrink: 0,
                  }}
                >
                  {layer.thickness}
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
            label="[ EXCLUSIVE TO ROYAL: CLOUD BREEZE™ COOLING ]"
            metric='LAYER 07 · 2.5" SCULPTED 5-ZONE AIRFLOW'
            color="#00F0FF"
            fromX={1120}
            fromY={560}
            length={150}
            angleDeg={-32}
            progress={breezeCalloutProgress}
            pulsePhase={frame * 0.22}
          />
          <HudCalloutLine
            label="[ LAYER 08: 5-ZONE CONTOUR-ADAPT POCKET COILS // INDEPENDENT MOTION ISOLATION ]"
            metric='6" INDIVIDUALLY ENCASED COIL MATRIX'
            color="#67E8F9"
            fromX={1210}
            fromY={775}
            length={150}
            angleDeg={-164}
            progress={coilsCalloutProgress}
            pulsePhase={frame * 0.22 + 1.2}
          />
        </AbsoluteFill>
      )}

      {/* Layer 4 (f150..220): Bottom 4-Cell Craft Metrics Strip from act3_manifest.json */}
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
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 18,
            fontFamily: MONO_FONT,
          }}
        >
          {/* Cell 1: 10x Cooler Sleep (DigitRoll 1..10) */}
          <div
            style={{
              padding: "16px 20px",
              borderRadius: 10,
              backgroundColor: "rgba(11, 13, 17, 0.84)",
              border: `1px solid rgba(0, 240, 255, ${(0.32 + kickNormalized * 0.36).toFixed(3)})`,
              backdropFilter: "blur(12px)",
              boxShadow: `0 10px 28px rgba(0, 0, 0, 0.45), 0 0 ${(8 + bassEnv * 14).toFixed(1)}px rgba(0, 240, 255, ${(0.1 + kickNormalized * 0.22).toFixed(3)})`,
              transform: `scale(${subMetricScale.toFixed(4)})`,
              transformOrigin: "center bottom",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: 2 }}>
              <DigitRoll
                progress={digitRollProgress}
                value={10}
                decimals={0}
                fontSize={34}
                textColor="#00F0FF"
                fontFamily={MONO_FONT}
              />
              <span
                style={{
                  fontSize: 28,
                  fontWeight: 700,
                  color: "#00F0FF",
                }}
              >
                x
              </span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
              {metricCooler.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>
              {metricCooler.sub}
            </div>
          </div>

          {/* Cell 2: 5-Zone Support */}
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
                color: "#E0F2FE",
                lineHeight: 1.4,
              }}
            >
              {metricZones.value}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
              {metricZones.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>
              {metricZones.sub}
            </div>
          </div>

          {/* Cell 3: 99.4% Rapid Rebound (DigitRoll 0..99.4% + Bass-Reactive Elasticity Bar) */}
          <div
            style={{
              padding: "16px 20px",
              borderRadius: 10,
              backgroundColor: "rgba(11, 13, 17, 0.84)",
              border: `1px solid rgba(52, 211, 153, ${(0.32 + kickNormalized * 0.42).toFixed(3)})`,
              backdropFilter: "blur(12px)",
              boxShadow: `0 10px 28px rgba(0, 0, 0, 0.45), 0 0 ${(10 + bassEnv * 18).toFixed(1)}px rgba(52, 211, 153, ${(0.12 + bassEnv * 0.24).toFixed(3)})`,
              transform: `scale(${subMetricScale.toFixed(4)})`,
              transformOrigin: "center bottom",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: 2 }}>
              <DigitRoll
                progress={digitRollProgress}
                value={99.4}
                decimals={1}
                fontSize={34}
                textColor="#34D399"
                fontFamily={MONO_FONT}
              />
              <span
                style={{
                  fontSize: 26,
                  fontWeight: 700,
                  color: "#34D399",
                }}
              >
                %
              </span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
              {metricRebound.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>
              {metricRebound.sub}
            </div>
            {/* Bass-Reactive Viscoelastic Rebound Meter */}
            <div
              style={{
                marginTop: 6,
                width: "100%",
                height: 5,
                borderRadius: 999,
                backgroundColor: "rgba(52, 211, 153, 0.16)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${elasticityFillPct}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: "linear-gradient(90deg, #10B981 0%, #34D399 65%, #A7F3D0 100%)",
                  boxShadow: `0 0 ${(6 + bassEnv * 12).toFixed(1)}px rgba(52, 211, 153, 0.85)`,
                }}
              />
            </div>
          </div>

          {/* Cell 4: 10 Layers · 14" Profile */}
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
                color: "#F8FAFC",
                lineHeight: 1.4,
              }}
            >
              {metricCraft.value}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#F8FAFC", letterSpacing: "0.06em" }}>
              {metricCraft.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>
              {metricCraft.sub}
            </div>
          </div>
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
            <span>ZERO-PRESSURE SLEEP // CRAFTED IN USA</span>
          </div>
          <div
            style={{
              fontSize: 12,
              letterSpacing: "0.1em",
              color: "#94A3B8",
            }}
          >
            PUFFY ROYAL {act3Manifest.profileHeight} · {act3Manifest.firmnessScore.toUpperCase()}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

export default Act03MattressAnatomyComposition;
