import React from 'react';

export interface SpotlightSweepProps {
  /** Animation progress 0.0 -> 1.0 */
  progress?: number;
  /** Angle of the light beam in degrees (default: -25) */
  angle?: number;
  /** Width of the sweep beam relative to container (default: '45%') */
  width?: string;
  /** Custom tint color (falls back to CSS variable --cap-spotlight-tint) */
  tint?: string;
  /** Optional container class name */
  className?: string;
  /** Optional inline styles */
  style?: React.CSSProperties;
}

/**
 * SpotlightSweep (Tier-1 Universal Primitive)
 * Deterministic metallic glint/shine sweep effect driven by progress.
 * Zero external runtime dependencies, 100% pure deterministic math.
 */
export const SpotlightSweep: React.FC<SpotlightSweepProps> = ({
  progress = 0,
  angle = -25,
  width = '45%',
  tint,
  className,
  style,
}) => {
  // Clamp progress to [0, 1]
  const clampedProgress = Math.min(1, Math.max(0, progress));

  // Interpolate translateX: -150% at progress 0.0 -> +250% at progress 1.0
  const translateXPercent = -150 + clampedProgress * 400;

  const effectiveTint = tint || 'var(--cap-spotlight-tint, rgba(255, 255, 255, 0.45))';

  return (
    <div
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        ...style,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '-50%',
          bottom: '-50%',
          left: 0,
          width,
          transform: `translateX(${translateXPercent}%) rotate(${angle}deg)`,
          background: `linear-gradient(90deg, transparent 0%, ${effectiveTint} 50%, transparent 100%)`,
          mixBlendMode: 'overlay',
          willChange: 'transform',
        }}
      />
    </div>
  );
};

export default SpotlightSweep;
