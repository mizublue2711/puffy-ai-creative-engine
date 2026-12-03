import React from "react";
import { interpolate } from "remotion";
import { DigitRoll } from "./DigitRoll";
import { HudCalloutLine } from "./HudCalloutLine";

export interface RedMetricRulerProps {
  /** Anchor X coordinate of the vertical dashed ruler in pixels */
  x: number;
  /** Top Y coordinate of the vertical dashed ruler in pixels */
  y: number;
  /** Ruler height in pixels (default: 140) */
  height?: number;
  /** Target offset value in centimeters (default: 50.2) */
  targetCm?: number;
  /** Animation progress 0.0 -> 1.0 */
  progress: number;
  /** Accent color (default: '#EF4444') */
  color?: string;
  /** Optional HUD callout label */
  calloutLabel?: string;
  /** Optional container style */
  style?: React.CSSProperties;
}

/**
 * RedMetricRuler
 * Composite anomaly ruler reusing DigitRoll + HudCalloutLine with a vertical
 * dashed SVG guide to display +50.2cm shadow-offset telemetry.
 */
export const RedMetricRuler: React.FC<RedMetricRulerProps> = ({
  x,
  y,
  height = 140,
  targetCm = 50.2,
  progress,
  color = "#EF4444",
  calloutLabel = "ANOMALY // SHADOW_OFFSET",
  style,
}) => {
  const clamped = Math.min(1, Math.max(0, progress));
  const drawnHeight = interpolate(clamped, [0, 1], [0, height], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const readoutOpacity = interpolate(clamped, [0.15, 0.5], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        ...style,
      }}
    >
      {/* Vertical dashed SVG guide */}
      <svg
        width="100%"
        height="100%"
        style={{ position: "absolute", inset: 0, overflow: "visible" }}
      >
        <line
          x1={x - 10}
          y1={y}
          x2={x + 10}
          y2={y}
          stroke={color}
          strokeWidth={2}
          opacity={readoutOpacity}
        />
        <line
          x1={x}
          y1={y}
          x2={x}
          y2={y + drawnHeight}
          stroke={color}
          strokeWidth={2}
          strokeDasharray="6 5"
        />
        <line
          x1={x - 10}
          y1={y + drawnHeight}
          x2={x + 10}
          y2={y + drawnHeight}
          stroke={color}
          strokeWidth={2}
          opacity={readoutOpacity}
        />
      </svg>

      {/* Reused HudCalloutLine */}
      <HudCalloutLine
        label={calloutLabel}
        color={color}
        fromX={x}
        fromY={y + drawnHeight * 0.5}
        length={90}
        angleDeg={-25}
        progress={clamped}
      />

      {/* Reused DigitRoll readout */}
      <div
        style={{
          position: "absolute",
          left: x + 16,
          top: y + drawnHeight * 0.5 - 16,
          display: "inline-flex",
          alignItems: "baseline",
          gap: 3,
          padding: "4px 10px",
          borderRadius: 6,
          backgroundColor: "rgba(239, 68, 68, 0.16)",
          border: `1px solid ${color}`,
          opacity: readoutOpacity,
          fontFamily:
            "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        }}
      >
        <span style={{ color, fontSize: 16, fontWeight: 700 }}>+</span>
        <DigitRoll
          value={targetCm}
          decimals={1}
          progress={clamped}
          fontSize={16}
          textColor={color}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
        />
        <span style={{ color, fontSize: 12, fontWeight: 600 }}>cm</span>
      </div>
    </div>
  );
};
