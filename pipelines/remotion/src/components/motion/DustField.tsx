import React, { useMemo } from 'react';

export interface DustFieldProps {
  /** Animation progress 0.0 -> 1.0 */
  progress?: number;
  /** Number of floating dust motes (default: 40) */
  count?: number;
  /** Vertical and horizontal drift spread factor (default: 1.0) */
  spread?: number;
  /** Seed for deterministic particle generation (default: 42) */
  seed?: number;
  /** Custom dust tint color */
  tint?: string;
  /** Optional container class */
  className?: string;
  /** Optional container style */
  style?: React.CSSProperties;
}

interface ParticleConfig {
  x: number;
  initialY: number;
  size: number;
  speed: number;
  blur: number;
  baseAlpha: number;
}

/**
 * Deterministic Linear Congruential Generator (LCG)
 * Guarantees 100% frame-independent, repeatable particle coordinates.
 */
function createDeterministicPRNG(initialSeed: number) {
  let s = initialSeed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * DustField (Tier-1 Universal Primitive)
 * Cinematic floating micro-particle field driven purely by progress.
 * Zero external runtime dependencies, 100% pure deterministic math.
 */
export const DustField: React.FC<DustFieldProps> = ({
  progress = 0,
  count = 40,
  spread = 1.0,
  seed = 42,
  tint,
  className,
  style,
}) => {
  const effectiveTint = tint || 'var(--cap-dust-tint, rgba(255, 255, 255, 0.35))';
  const clampedProgress = Math.min(1, Math.max(0, progress));

  // Generate deterministic particles based on seed and count
  const particles: ParticleConfig[] = useMemo(() => {
    const nextRandom = createDeterministicPRNG(seed);
    const list: ParticleConfig[] = [];

    for (let i = 0; i < count; i++) {
      list.push({
        x: nextRandom() * 100,
        initialY: nextRandom() * 100,
        size: 1 + nextRandom() * 2.5, // 1.0px to 3.5px
        speed: (0.15 + nextRandom() * 0.35) * spread,
        blur: 0.5 + nextRandom() * 1.0, // 0.5px to 1.5px
        baseAlpha: 0.2 + nextRandom() * 0.7,
      });
    }

    return list;
  }, [count, spread, seed]);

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
      {particles.map((p, index) => {
        // Compute wrapped vertical drift: (initialY - progress * speed * 100)
        // Modulo 100 with positive wrap
        const rawY = (p.initialY - clampedProgress * p.speed * 100) % 100;
        const currentY = rawY < 0 ? rawY + 100 : rawY;

        // Subtle horizontal harmonic drift
        const harmonicX = p.x + Math.sin((clampedProgress + index) * Math.PI * 2) * 2;

        // Smooth fade-in & fade-out curve across progress lifecycle
        const lifecycleAlpha = Math.sin(clampedProgress * Math.PI);
        const opacity = Math.max(0, Math.min(1, lifecycleAlpha * p.baseAlpha));

        return (
          <div
            key={index}
            style={{
              position: 'absolute',
              left: `${harmonicX}%`,
              top: `${currentY}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              borderRadius: '50%',
              backgroundColor: effectiveTint,
              filter: `blur(${p.blur}px)`,
              opacity,
              willChange: 'transform, opacity',
            }}
          />
        );
      })}
    </div>
  );
};

export default DustField;
