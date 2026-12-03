import React from "react";
import { interpolate } from "remotion";

export interface HudCalloutLineProps {
  /** Primary uppercase telemetry label */
  label: string;
  /** Optional secondary metric string (e.g., 'ELEVATION: +0.47M') */
  metric?: string;
  /** Accent color for line, terminal dot, and highlight (default: '#C5A059') */
  color?: string;
  /** Anchor X coordinate in pixels */
  fromX: number;
  /** Anchor Y coordinate in pixels */
  fromY: number;
  /** Leader line length in pixels (default: 130) */
  length?: number;
  /** Angle in degrees from the anchor point (default: -35) */
  angleDeg?: number;
  /** Animation progress 0.0 to 1.0 (typically driven by Remotion spring) */
  progress: number;
  /** Optional pulse phase in radians for terminal dot glow */
  pulsePhase?: number;
}

/**
 * HudCalloutLine
 * High-tech SVG leader line connecting 2.5D exploded layer corners to telemetry badges.
 * Pure CSS/SVG + Remotion math — zero Three.js or R3F runtime dependencies.
 */
export const HudCalloutLine: React.FC<HudCalloutLineProps> = ({
  label,
  metric,
  color = "#C5A059",
  fromX,
  fromY,
  length = 130,
  angleDeg = -35,
  progress,
  pulsePhase = 0,
}) => {
  const clampedProgress = Math.min(1, Math.max(0, progress));
  const angleRad = (angleDeg * Math.PI) / 180;
  const toX = fromX + Math.cos(angleRad) * length;
  const toY = fromY + Math.sin(angleRad) * length;

  const dashOffset = interpolate(clampedProgress, [0, 1], [length, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const badgeOpacity = interpolate(clampedProgress, [0.45, 1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const dotScale = interpolate(clampedProgress, [0, 0.25], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const glowRadius = 5 + Math.sin(pulsePhase) * 2.5;
  const alignRight = Math.cos(angleRad) < 0;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      <svg
        width="100%"
        height="100%"
        style={{
          position: "absolute",
          inset: 0,
          overflow: "visible",
        }}
      >
        {/* Dashed Leader Line */}
        <line
          x1={fromX}
          y1={fromY}
          x2={toX}
          y2={toY}
          stroke={color}
          strokeWidth={1.5}
          strokeDasharray="4 3"
          strokeDashoffset={dashOffset}
          strokeOpacity={clampedProgress > 0.01 ? 0.9 : 0}
        />

        {/* Pulsating Glow Halo at Anchor */}
        <circle
          cx={fromX}
          cy={fromY}
          r={glowRadius * dotScale}
          fill={color}
          fillOpacity={0.28 * clampedProgress}
        />

        {/* Terminal Dot */}
        <circle
          cx={fromX}
          cy={fromY}
          r={3 * dotScale}
          fill={color}
          style={{
            filter: `drop-shadow(0 0 ${glowRadius.toFixed(1)}px ${color})`,
          }}
        />
      </svg>

      {/* Telemetry Badge */}
      <div
        style={{
          position: "absolute",
          left: toX,
          top: toY,
          transform: alignRight
            ? "translate(-100%, -50%) translateX(-8px)"
            : "translate(0%, -50%) translateX(8px)",
          opacity: badgeOpacity,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          fontSize: 11,
          lineHeight: 1.35,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: "#F6F4EE",
          backgroundColor: "rgba(30, 32, 44, 0.85)",
          border: "1px solid rgba(255, 255, 255, 0.15)",
          borderRadius: 4,
          padding: "3px 8px",
          whiteSpace: "nowrap",
          boxShadow: "0 4px 14px rgba(0, 0, 0, 0.35)",
          backdropFilter: "blur(6px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span
            style={{
              width: 5,
              height: 5,
              borderRadius: "50%",
              backgroundColor: color,
              display: "inline-block",
            }}
          />
          <span>{label}</span>
        </div>
        {metric ? (
          <div
            style={{
              color,
              fontSize: 10,
              marginTop: 1,
              fontWeight: 600,
            }}
          >
            {metric}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default HudCalloutLine;
