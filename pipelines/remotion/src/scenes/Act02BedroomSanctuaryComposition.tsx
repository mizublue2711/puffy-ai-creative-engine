import React from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { DustField } from "../components/motion/DustField";
import { SpotlightSweep } from "../components/motion/SpotlightSweep";
import {
  InspectionReticleIcon3D,
  Mattress10LayerSchematicIcon3D,
} from "../components/ui/CyberpunkHudElements";
import {
  AUDIO_BEAT_MAP,
  useAudioEnvelope,
  useBeatTrigger,
} from "../utils/useAudioReactive";

interface Act02ShotConfig {
  readonly id: string;
  readonly file: string;
  readonly from: number;
  readonly duration: number;
  readonly hud: string;
}

const SOURCE_TO_COMP_RATE = 0.8; // 240f source flight mapped smoothly across 300f composition

const SEQUENCE_MAP: readonly Act02ShotConfig[] = [
  {
    id: "shot01",
    file: "assets/act2/shot01_classic_japandi_cloud.mp4",
    from: 0,
    duration: 50,
    hud: 'CLASSIC // JAPANDI // KYOTO // CLOUD 10"',
  },
  {
    id: "shot02",
    file: "assets/act2/shot02_modern_nordic_lux.mp4",
    from: 50,
    duration: 25,
    hud: 'MODERN // NORDIC COASTAL // SOLACE // LUX HYBRID 12"',
  },
  {
    id: "shot03",
    file: "assets/act2/shot03_classic_midcentury_royal.mp4",
    from: 75,
    duration: 25,
    hud: 'CLASSIC // MID-CENTURY // MILAN // ROYAL HYBRID 14"',
  },
  {
    id: "shot04",
    file: "assets/act2/shot04_modern_urban_cloud.mp4",
    from: 100,
    duration: 25,
    hud: 'MODERN // URBAN LOFT // KYOTO // CLOUD 10"',
  },
  {
    id: "shot05",
    file: "assets/act2/shot05_classic_nordic_lux.mp4",
    from: 125,
    duration: 25,
    hud: 'CLASSIC // NORDIC COASTAL // SOLACE // LUX HYBRID 12"',
  },
  {
    id: "shot06",
    file: "assets/act2/shot06_modern_japandi_royal.mp4",
    from: 150,
    duration: 25,
    hud: 'MODERN // JAPANDI // MILAN // ROYAL HYBRID 14"',
  },
  {
    id: "shot07",
    file: "assets/act2/shot07_classic_urban_lux.mp4",
    from: 175,
    duration: 25,
    hud: 'CLASSIC // URBAN LOFT // SOLACE // LUX HYBRID 12"',
  },
  {
    id: "shot08",
    file: "assets/act2/shot08_hero_classic_japandi_royal.mp4",
    from: 200,
    duration: 100,
    hud: 'CLASSIC SANCTUARY // MILAN // ROYAL HYBRID 14"',
  },
] as const;

function getActiveShot(frame: number): Act02ShotConfig {
  for (let i = SEQUENCE_MAP.length - 1; i >= 0; i--) {
    const shot = SEQUENCE_MAP[i];
    if (frame >= shot.from) {
      return shot;
    }
  }
  return SEQUENCE_MAP[0];
}

export interface Act02BedroomSanctuaryProps {
  /** Global timeline frame offset inside PuffyMasterCommercial (default: 900) */
  globalFrameOffset?: number;
}

export const Act02BedroomSanctuaryComposition: React.FC<
  Act02BedroomSanctuaryProps
> = ({ globalFrameOffset = 900 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const globalFrame = frame + globalFrameOffset;

  const kickCameraScale = useBeatTrigger(
    globalFrame,
    AUDIO_BEAT_MAP.kickFrames,
    {
      amplitude: 0.028,
      damping: 15,
      stiffness: 200,
      mass: 0.75,
    },
  );
  const dropCameraScale = useBeatTrigger(
    globalFrame,
    AUDIO_BEAT_MAP.dropFrames,
    {
      amplitude: 0.06,
      damping: 12,
      stiffness: 220,
      mass: 0.65,
    },
  );
  const beatScale = Math.max(kickCameraScale, dropCameraScale);
  const bassEnv = useAudioEnvelope(globalFrame, AUDIO_BEAT_MAP.bassEnergy, 2, 8);

  const activeShot = getActiveShot(frame);
  const overallProgress = frame / Math.max(1, durationInFrames - 1);

  // Layer 2: Seam Luma Mist Bloom (f0..25)
  const mistOpacity = interpolate(frame, [0, 25], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const mistScale = interpolate(frame, [0, 25], [1.04, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Layer 3: SpotlightSweep (f235..270 on shot08)
  const isSpotlightActive = frame >= 235 && frame <= 270;
  const spotlightProgress = interpolate(frame, [235, 270], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Layer 5: Cyan Scanner Gate (f275..300)
  const isScannerActive = frame >= 275;
  const scannerProgress = interpolate(frame, [275, 299], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const scannerOpacity = interpolate(frame, [275, 280], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // Sweep vertically across mattress silhouette (32% -> 84% of frame height)
  const scannerY = interpolate(scannerProgress, [0, 1], [340, 910]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0D11",
        overflow: "hidden",
      }}
    >
      {/* Layer 0: Locked-trajectory 8-shot hard Match-Cut sequence */}
      {SEQUENCE_MAP.map((shot) => (
        <Sequence
          key={shot.id}
          from={shot.from}
          durationInFrames={shot.duration}
        >
          <AbsoluteFill
            style={{
              transform: `scale(${beatScale.toFixed(4)})`,
              transformOrigin: "center center",
            }}
          >
            <OffthreadVideo
              src={staticFile(shot.file)}
              startFrom={Math.round(shot.from * SOURCE_TO_COMP_RATE)}
              playbackRate={SOURCE_TO_COMP_RATE}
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

      {/* Layer 1: Sunlit ambient dust particles */}
      <DustField
        progress={overallProgress}
        count={48}
        spread={1.15}
        seed={2026}
        tint="rgba(255, 248, 232, 0.38)"
        style={{ zIndex: 10 }}
      />

      {/* Layer 2: Seam Luma Mist Bloom entrance from Act 1 (f0..25) */}
      {frame <= 25 && (
        <AbsoluteFill
          style={{
            zIndex: 20,
            pointerEvents: "none",
            opacity: mistOpacity,
            transform: `scale(${mistScale})`,
            background:
              "radial-gradient(circle at 50% 45%, #F6F4EE 0%, #E3DFD5 70%, #E3DFD5 100%)",
          }}
        />
      )}

      {/* Layer 3: Metallic SpotlightSweep over quilted mattress surface (f235..270) */}
      {isSpotlightActive && (
        <SpotlightSweep
          progress={spotlightProgress}
          angle={-25}
          width="42%"
          tint="rgba(255, 255, 255, 0.75)"
          style={{ zIndex: 30 }}
        />
      )}

      {/* Layer 4: Bottom-left mono HUD telemetry (hard switch on every cut) */}
      <div
        style={{
          position: "absolute",
          left: 56,
          bottom: 48,
          zIndex: 40,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 18px",
          borderRadius: 6,
          backgroundColor: "rgba(11, 13, 17, 0.72)",
          border: `1px solid rgba(0, 240, 255, ${(0.18 + bassEnv * 0.45).toFixed(3)})`,
          backdropFilter: "blur(10px)",
          fontFamily:
            "'JetBrains Mono', 'SF Mono', 'Fira Code', ui-monospace, Menlo, Monaco, Consolas, monospace",
          fontSize: 15,
          fontWeight: 500,
          letterSpacing: "0.08em",
          color: "#F3F5F8",
          boxShadow: `0 8px 24px rgba(0, 0, 0, 0.35), 0 0 ${(10 + bassEnv * 18).toFixed(1)}px rgba(0, 240, 255, ${(0.12 + bassEnv * 0.25).toFixed(3)})`,
        }}
      >
        <InspectionReticleIcon3D size={26} color="#34D399" accentColor="#00F0FF" />
        <span>{activeShot.hud}</span>
      </div>

      {/* Layer 5: Cyan Scanner Gate opening toward Act 3 (f275..300) */}
      {isScannerActive && (
        <AbsoluteFill
          style={{
            zIndex: 50,
            pointerEvents: "none",
            opacity: scannerOpacity,
          }}
        >
          {/* Trailing cyan scan glow band */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 110,
              transform: `translateY(${scannerY - 110}px)`,
              background:
                "linear-gradient(180deg, rgba(0, 240, 255, 0) 0%, rgba(0, 240, 255, 0.18) 82%, rgba(0, 240, 255, 0.45) 100%)",
            }}
          />

          {/* Primary laser scan beam */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: 4,
              transform: `translateY(${scannerY}px)`,
              background:
                "linear-gradient(90deg, rgba(0, 240, 255, 0.15) 0%, #00F0FF 20%, #E0FFFF 50%, #00F0FF 80%, rgba(0, 240, 255, 0.15) 100%)",
              filter:
                "drop-shadow(0 0 10px #00F0FF) drop-shadow(0 0 24px rgba(0, 240, 255, 0.85))",
            }}
          />

          {/* Technical Act 3 initialization HUD banner */}
          <div
            style={{
              position: "absolute",
              right: 56,
              bottom: 48,
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "11px 20px",
              borderRadius: 6,
              backgroundColor: "rgba(6, 16, 24, 0.82)",
              border: "1px solid rgba(0, 240, 255, 0.55)",
              boxShadow: "0 0 22px rgba(0, 240, 255, 0.25)",
              fontFamily:
                "'JetBrains Mono', 'SF Mono', 'Fira Code', ui-monospace, Menlo, Monaco, Consolas, monospace",
              fontSize: 15,
              fontWeight: 600,
              letterSpacing: "0.09em",
              color: "#00F0FF",
              textShadow: "0 0 12px rgba(0, 240, 255, 0.65)",
            }}
          >
            <Mattress10LayerSchematicIcon3D size={26} />
            <span>[ TARGET LOCKED: PUFFY ROYAL 14&quot; // INITIALIZING 10-LAYER ANATOMY... ]</span>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

export default Act02BedroomSanctuaryComposition;
