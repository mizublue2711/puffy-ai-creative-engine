import React, { useId } from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import {
  ProceduralContactShadow,
  type ShadowMode,
} from "./ProceduralContactShadow";

export type Act00MattressModel = "cloud" | "lux" | "royal";

export interface Act00StudioStageProps {
  model?: Act00MattressModel;
  /** Layer 1 switch: toggles the raw dirty studio wall/floor backdrop. */
  showDirtyBackdrop?: boolean;
  /** 0.0 (full dirty backdrop) -> 1.0 (clean baseBackground via clip-path wipe). */
  backdropWipeProgress?: number;
  /** Clean studio canvas revealed underneath the dirty backdrop (default '#FFFFFF', e.g. '#E5E3DF' Warm Linen). */
  baseBackground?: string;
  /** Layer 2 switch: toggles the procedural contact shadow plate. */
  showShadow?: boolean;
  shadowMode?: ShadowMode;
  shadowCustomOffsetY?: number;
  /** Layer 3 independent vertical bobbing offset in px. */
  mattressOffsetY?: number;
}

/**
 * Wall/floor horizon seam Y coordinate in 1920x1080 space.
 * Intentionally placed at Y = 340px (~31.5%) — strictly ABOVE the mattress crown (~400-420px)
 * so the mattress rests completely on the studio floor plane.
 */
export const STUDIO_HORIZON_Y_PX = 340;

export const Act00StudioStage: React.FC<Act00StudioStageProps> = ({
  model = "lux",
  showDirtyBackdrop = true,
  backdropWipeProgress = 0,
  baseBackground = "#FFFFFF",
  showShadow = true,
  shadowMode = "contact",
  shadowCustomOffsetY,
  mattressOffsetY = 0,
}) => {
  const noiseId = useId().replace(/:/g, "");
  const clampedWipe = Math.max(0, Math.min(1, backdropWipeProgress));
  const mattressSrc = staticFile(
    `assets/act0/products/puffy_${model}_45deg_clean.png`,
  );

  return (
    <AbsoluteFill
      data-stage="Act00StudioStage"
      data-model={model}
      style={{
        backgroundColor: baseBackground,
        overflow: "hidden",
      }}
    >
      {/* LAYER 01: DIRTY STUDIO BACKDROP (Wall #9CA3AF + Floor #D1D5DB + Concrete Grain + Seam at Y=340px) */}
      {showDirtyBackdrop && clampedWipe < 1 && (
        <AbsoluteFill
          data-layer="LAYER_01_DIRTY_BACKDROP"
          style={{
            zIndex: 1,
            clipPath: `inset(0 ${clampedWipe * 100}% 0 0)`,
          }}
        >
          {/* Upper Studio Wall (#9CA3AF base with subtle vertical studio falloff) */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: STUDIO_HORIZON_Y_PX,
              background:
                "linear-gradient(180deg, #8E949E 0%, #9CA3AF 75%, #9399A3 100%)",
            }}
          />

          {/* Lower Studio Concrete Floor (#D1D5DB base with subtle perspective depth) */}
          <div
            style={{
              position: "absolute",
              top: STUDIO_HORIZON_Y_PX,
              left: 0,
              width: "100%",
              height: 1080 - STUDIO_HORIZON_Y_PX,
              background:
                "linear-gradient(180deg, #C8CDD5 0%, #D1D5DB 25%, #BCC2CC 100%)",
            }}
          />

          {/* Subtle Deterministic Concrete/Studio Grain Overlay */}
          <svg
            viewBox="0 0 1920 1080"
            width="100%"
            height="100%"
            style={{
              position: "absolute",
              inset: 0,
              opacity: 0.055,
              mixBlendMode: "multiply",
              pointerEvents: "none",
            }}
          >
            <defs>
              <filter id={`concrete-grain-${noiseId}`}>
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.65"
                  numOctaves={3}
                  seed={1337}
                  stitchTiles="stitch"
                />
                <feColorMatrix type="saturate" values="0" />
              </filter>
            </defs>
            <rect
              width="1920"
              height="1080"
              filter={`url(#concrete-grain-${noiseId})`}
            />
          </svg>

          {/* Horizontal Wall/Floor Seam Line at Y = 340px (above mattress crown) */}
          <div
            style={{
              position: "absolute",
              top: STUDIO_HORIZON_Y_PX - 2,
              left: 0,
              width: "100%",
              height: 4,
              backgroundColor: "rgba(75, 85, 99, 0.35)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: STUDIO_HORIZON_Y_PX + 2,
              left: 0,
              width: "100%",
              height: 2,
              backgroundColor: "rgba(255, 255, 255, 0.24)",
            }}
          />
        </AbsoluteFill>
      )}

      {/* LAYER 02: PROCEDURAL CONTACT SHADOW PLATE */}
      {showShadow && (
        <AbsoluteFill style={{ zIndex: 2, pointerEvents: "none" }}>
          <ProceduralContactShadow
            mode={shadowMode}
            offsetY={shadowCustomOffsetY}
          />
        </AbsoluteFill>
      )}

      {/* LAYER 03: CLEAN 3D MATTRESS CUTOUT (0-pixel drift, independent Y bobbing) */}
      <AbsoluteFill
        data-layer="LAYER_03_CLEAN_MATTRESS"
        style={{
          zIndex: 3,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
          transform: `translateY(${mattressOffsetY}px)`,
        }}
      >
        <Img
          src={mattressSrc}
          style={{
            width: 1920,
            height: 1080,
            objectFit: "contain",
            display: "block",
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
