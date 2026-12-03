import React, { useId } from "react";
import { AbsoluteFill } from "remotion";

export type ShadowMode = "contact" | "glitch_drop";

export interface ProceduralContactShadowProps {
  /** 'contact' grounds the shadow under the mattress; 'glitch_drop' decouples it downward. */
  mode?: ShadowMode;
  /** Vertical offset in px (defaults to 0 for 'contact', +140 for 'glitch_drop'). */
  offsetY?: number;
  /** Overall opacity multiplier (0..1, default 0.75). */
  opacity?: number;
  /** Uniform scale multiplier around the shadow center (default 1.0). */
  scale?: number;
  /** Base Gaussian blur radius in px for Tier 2 ambient occlusion (default 14). */
  blurRadius?: number;
}

/**
 * Triple-tier SVG radial-gradient shadow aligned to the 1920x1080 hero45 mattress footprint.
 * Mirrors scripts/shadow_engine.py contact-occlusion + ambient-occlusion + directional-falloff hierarchy.
 */
export const ProceduralContactShadow: React.FC<ProceduralContactShadowProps> = ({
  mode = "contact",
  offsetY,
  opacity = 0.75,
  scale = 1.0,
  blurRadius = 14,
}) => {
  const uid = useId().replace(/:/g, "");
  const resolvedOffsetY = offsetY ?? (mode === "glitch_drop" ? 140 : 0);
  const clampedOpacity = Math.max(0, Math.min(1, opacity));
  const safeBlur = Math.max(0, blurRadius);

  const coreBlurId = `puffy-shadow-core-blur-${uid}`;
  const aoBlurId = `puffy-shadow-ao-blur-${uid}`;
  const falloffBlurId = `puffy-shadow-falloff-blur-${uid}`;
  const coreGradId = `puffy-shadow-core-grad-${uid}`;
  const aoGradId = `puffy-shadow-ao-grad-${uid}`;
  const falloffGradId = `puffy-shadow-falloff-grad-${uid}`;

  // Hero45 mattress base center in 1920x1080 canvas coordinates
  const cx = 960;
  const cy = 576;

  return (
    <AbsoluteFill
      data-layer="LAYER_02_SHADOW_PLATE"
      data-shadow-mode={mode}
      style={{
        pointerEvents: "none",
        opacity: clampedOpacity,
      }}
    >
      <svg
        viewBox="0 0 1920 1080"
        width="100%"
        height="100%"
        style={{ display: "block", overflow: "visible" }}
      >
        <defs>
          {/* Tier 1: Tight core contact occlusion (#050508) */}
          <radialGradient id={coreGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#050508" stopOpacity="0.88" />
            <stop offset="55%" stopColor="#050508" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#050508" stopOpacity="0" />
          </radialGradient>

          {/* Tier 2: Mid-spread under-mattress ambient occlusion (#0F1219) */}
          <radialGradient id={aoGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0F1219" stopOpacity="0.52" />
            <stop offset="60%" stopColor="#0F1219" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0F1219" stopOpacity="0" />
          </radialGradient>

          {/* Tier 3: Wide directional studio floor falloff (#1F2937) */}
          <radialGradient id={falloffGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1F2937" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#1F2937" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#1F2937" stopOpacity="0" />
          </radialGradient>

          <filter id={coreBlurId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation={Math.max(2, safeBlur * 0.32)} />
          </filter>
          <filter id={aoBlurId} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={safeBlur} />
          </filter>
          <filter id={falloffBlurId} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation={safeBlur * 2.1} />
          </filter>
        </defs>

        <g
          transform={`translate(${cx}, ${cy + resolvedOffsetY}) scale(${scale}) translate(${-cx}, ${-cy})`}
        >
          {/* Tier 3: Directional soft falloff boundary */}
          <ellipse
            cx={cx + 16}
            cy={cy + 18}
            rx={350}
            ry={118}
            transform={`rotate(-4 ${cx + 16} ${cy + 18})`}
            fill={`url(#${falloffGradId})`}
            filter={`url(#${falloffBlurId})`}
          />

          {/* Tier 2: Ambient occlusion middle ellipse */}
          <ellipse
            cx={cx + 4}
            cy={cy + 8}
            rx={258}
            ry={82}
            transform={`rotate(-5 ${cx + 4} ${cy + 8})`}
            fill={`url(#${aoGradId})`}
            filter={`url(#${aoBlurId})`}
          />

          {/* Tier 1: Deep core contact ellipse */}
          <ellipse
            cx={cx}
            cy={cy}
            rx={196}
            ry={54}
            transform={`rotate(-6 ${cx} ${cy})`}
            fill={`url(#${coreGradId})`}
            filter={`url(#${coreBlurId})`}
          />
        </g>
      </svg>
    </AbsoluteFill>
  );
};
