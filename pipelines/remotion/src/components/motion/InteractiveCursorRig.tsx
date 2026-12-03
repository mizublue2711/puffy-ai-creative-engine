import React from "react";
import {
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export interface CursorPoint {
  x: number;
  y: number;
}

export interface InteractiveCursorRigProps {
  /** Starting cursor coordinates in pixels */
  from: CursorPoint;
  /** Target button/element coordinates in pixels */
  to: CursorPoint;
  /** Frame when cursor begins translating (default: 0) */
  startFrame?: number;
  /** Frame when click press occurs (default: 36) */
  clickFrame?: number;
  /** Magnetic hesitation offset in frames near target (default: 6) */
  hesitationFrames?: number;
  /** Cursor icon size in pixels (default: 32) */
  cursorSize?: number;
  /** Ripple accent color (default: '#00E5FF') */
  rippleColor?: string;
  /** Optional target element rendered at `to` that scales to 0.92 on click */
  children?: (state: { isHovered: boolean; isPressed: boolean; buttonScale: number }) => React.ReactNode;
  /** Optional container style */
  style?: React.CSSProperties;
}

/**
 * InteractiveCursorRig
 * Renders cursor_macos.svg translating from (x1, y1) to (x2, y2) with spring-driven
 * magnetic hesitation, click ripple, and button scale(0.92) feedback.
 */
export const InteractiveCursorRig: React.FC<InteractiveCursorRigProps> = ({
  from,
  to,
  startFrame = 0,
  clickFrame = 36,
  hesitationFrames = 6,
  cursorSize = 32,
  rippleColor = "#00E5FF",
  children,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const moveSpring =
    frame >= startFrame
      ? spring({
          frame: frame - startFrame,
          fps,
          config: { damping: 16, stiffness: 120, mass: 0.9 },
        })
      : 0;

  // Magnetic hesitation: subtle micro-pause before snapping onto target
  const hesitationOffset =
    frame >= startFrame && frame < clickFrame
      ? Math.sin(
          interpolate(
            frame,
            [startFrame, Math.max(startFrame + 1, clickFrame - hesitationFrames)],
            [0, Math.PI],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
          ),
        ) * 6
      : 0;

  const cursorX = interpolate(moveSpring, [0, 1], [from.x, to.x]) - hesitationOffset;
  const cursorY = interpolate(moveSpring, [0, 1], [from.y, to.y]) + hesitationOffset * 0.4;

  const isHovered = moveSpring > 0.88;
  const pressProgress =
    frame >= clickFrame
      ? spring({
          frame: frame - clickFrame,
          fps,
          config: { damping: 12, stiffness: 260, mass: 0.6 },
        })
      : 0;
  const releaseProgress =
    frame >= clickFrame + 6
      ? spring({
          frame: frame - (clickFrame + 6),
          fps,
          config: { damping: 14, stiffness: 200, mass: 0.7 },
        })
      : 0;

  const netPress = Math.max(0, pressProgress - releaseProgress);
  const isPressed = netPress > 0.2;
  const buttonScale = 1 - netPress * 0.08; // reaches 0.92 at full press
  const cursorScale = 1 - netPress * 0.1;

  // Click ripple ring
  const rippleProgress = interpolate(
    frame,
    [clickFrame, clickFrame + 22],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const rippleRadius = interpolate(rippleProgress, [0, 1], [4, 38]);
  const rippleOpacity =
    frame >= clickFrame
      ? interpolate(rippleProgress, [0, 0.2, 1], [0.85, 0.6, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 0;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        ...style,
      }}
    >
      {children && (
        <div
          style={{
            position: "absolute",
            left: to.x,
            top: to.y,
            transform: `translate(-50%, -50%) scale(${buttonScale.toFixed(4)})`,
            transformOrigin: "center center",
          }}
        >
          {children({ isHovered, isPressed, buttonScale })}
        </div>
      )}

      {/* Click Ripple */}
      {rippleOpacity > 0 && (
        <svg
          width={96}
          height={96}
          viewBox="0 0 96 96"
          style={{
            position: "absolute",
            left: cursorX - 48,
            top: cursorY - 48,
            overflow: "visible",
          }}
        >
          <circle
            cx={48}
            cy={48}
            r={rippleRadius}
            fill="none"
            stroke={rippleColor}
            strokeWidth={2}
            opacity={rippleOpacity}
          />
        </svg>
      )}

      {/* macOS Vector Cursor */}
      <div
        style={{
          position: "absolute",
          left: cursorX,
          top: cursorY,
          width: cursorSize,
          height: cursorSize,
          transform: `translate(-6px, -4px) scale(${cursorScale.toFixed(4)})`,
          transformOrigin: "6px 4px",
        }}
      >
        <Img
          src={staticFile("assets/act0/ui/cursor_macos.svg")}
          style={{ width: "100%", height: "100%", display: "block" }}
        />
      </div>
    </div>
  );
};
