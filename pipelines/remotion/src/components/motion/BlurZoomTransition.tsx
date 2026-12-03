import React from 'react';

export interface BlurZoomTransitionProps {
  /** Transition progress 0.0 -> 1.0 */
  progress?: number;
  /** Child content to transition */
  children?: React.ReactNode;
  /** Void background color to prevent visible seams */
  backgroundColor?: string;
  /** Optional container class */
  className?: string;
  /** Optional container style */
  style?: React.CSSProperties;
}

/**
 * BlurZoomTransition (Tier-1 Universal Primitive)
 * Biphasic blur-zoom transition wrapper with void seam protection.
 * Zero external runtime dependencies, 100% pure deterministic math.
 */
export const BlurZoomTransition: React.FC<BlurZoomTransitionProps> = ({
  progress = 0,
  children,
  backgroundColor,
  className,
  style,
}) => {
  const effectiveBg = backgroundColor || 'var(--cap-bg-void, #000000)';
  const clampedProgress = Math.min(1, Math.max(0, progress));

  let scale = 1.0;
  let blur = 0;
  let opacity = 1.0;

  if (clampedProgress <= 0.5) {
    // Phase 1 (Out): progress 0.0 -> 0.5
    // Normalized phase progress 0 -> 1
    const pOut = clampedProgress / 0.5;
    scale = 1.0 + pOut * 0.08; // 1.0 -> 1.08
    blur = pOut * 12; // 0px -> 12px
    opacity = 1.0 - pOut; // 1.0 -> 0.0
  } else {
    // Phase 2 (In): progress 0.5 -> 1.0
    // Normalized phase progress 0 -> 1
    const pIn = (clampedProgress - 0.5) / 0.5;
    scale = 1.15 - pIn * 0.15; // 1.15 -> 1.0
    blur = (1.0 - pIn) * 12; // 12px -> 0px
    opacity = pIn; // 0.0 -> 1.0
  }

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        backgroundColor: effectiveBg,
        ...style,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          transform: `scale(${scale})`,
          filter: `blur(${blur.toFixed(2)}px)`,
          opacity,
          willChange: 'transform, filter, opacity',
        }}
      >
        {children}
      </div>
    </div>
  );
};

export default BlurZoomTransition;
