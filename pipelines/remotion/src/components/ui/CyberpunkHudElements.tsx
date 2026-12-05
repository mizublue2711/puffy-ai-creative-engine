import React, { useId } from "react";
import {
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  AUDIO_BEAT_MAP,
  useAudioEnvelope,
  useBeatTrigger,
} from "../../utils/useAudioReactive";

const clampOpt = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const MONO_FONT =
  "'JetBrains Mono', 'SF Mono', 'Fira Code', ui-monospace, Menlo, Monaco, Consolas, monospace";

// ============================================================================
// 1. InspectionReticleIcon3D
// ============================================================================

export interface InspectionReticleIcon3DProps {
  /** Pixel width & height of the square reticle container. Default: 56 */
  readonly size?: number;
  /** Primary neon stroke color. Default: "#00F0FF" */
  readonly color?: string;
  /** Secondary accent color for 360° ticks & core. Default: "#67E8F9" */
  readonly accentColor?: string;
  /** Optional frame override; defaults to Remotion useCurrentFrame() */
  readonly frameOverride?: number;
  /** Optional inline style */
  readonly style?: React.CSSProperties;
}

/**
 * CNC Line-Art Octagonal Chamfered Bezel with independent rotating Laser Crosshair,
 * 360° degree ruler ticks, sinusoidal laser pulse, and 3D perspective tilt.
 */
export const InspectionReticleIcon3D: React.FC<InspectionReticleIcon3DProps> = ({
  size = 56,
  color = "#00F0FF",
  accentColor = "#67E8F9",
  frameOverride,
  style,
}) => {
  const hookFrame = useCurrentFrame();
  const frame = frameOverride ?? hookFrame;
  const uid = useId().replace(/:/g, "");

  // Deterministic rotation & sinusoidal laser pulse
  const crosshairAngle = (frame * 0.75) % 360;
  const outerRingAngle = -((frame * 0.25) % 360);
  const laserPulse = 0.55 + 0.45 * Math.sin(frame * 0.15);

  // Regular chamfered octagon vertices on a 100x100 viewBox (r = 44)
  const octagonPoints =
    "31.8,6 68.2,6 94,31.8 94,68.2 68.2,94 31.8,94 6,68.2 6,31.8";
  const innerOctagonPoints =
    "34.5,12 65.5,12 88,34.5 88,65.5 65.5,88 34.5,88 12,65.5 12,34.5";

  // 24 radial ticks (every 15 deg, major every 45 deg)
  const ticks = Array.from({ length: 24 }, (_, idx) => {
    const deg = idx * 15;
    const rad = (deg * Math.PI) / 180;
    const isMajor = idx % 3 === 0;
    const rOuter = 38;
    const rInner = isMajor ? 31.5 : 34.5;
    return {
      deg,
      isMajor,
      x1: 50 + Math.cos(rad) * rInner,
      y1: 50 + Math.sin(rad) * rInner,
      x2: 50 + Math.cos(rad) * rOuter,
      y2: 50 + Math.sin(rad) * rOuter,
    };
  });

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        perspective: 400,
        flexShrink: 0,
        ...style,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: "perspective(400px) rotateX(12deg)",
          transformStyle: "preserve-3d",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
          fill="none"
          style={{ overflow: "visible" }}
        >
          <defs>
            <filter
              id={`reticle-glow-${uid}`}
              x="-30%"
              y="-30%"
              width="160%"
              height="160%"
            >
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer CNC Chamfered Octagonal Bezel */}
          <polygon
            points={octagonPoints}
            stroke={color}
            strokeWidth="2.4"
            strokeLinejoin="miter"
            fill="rgba(0, 240, 255, 0.05)"
            filter={`url(#reticle-glow-${uid})`}
          />
          <polygon
            points={innerOctagonPoints}
            stroke={accentColor}
            strokeWidth="1"
            strokeOpacity={0.42}
            strokeDasharray="6 4"
          />

          {/* 360° Degree Ruler Ticks (slow counter-rotation) */}
          <g transform={`rotate(${outerRingAngle} 50 50)`}>
            <circle
              cx="50"
              cy="50"
              r="38"
              stroke={color}
              strokeWidth="0.9"
              strokeOpacity={0.35}
            />
            {ticks.map((t) => (
              <line
                key={t.deg}
                x1={t.x1.toFixed(2)}
                y1={t.y1.toFixed(2)}
                x2={t.x2.toFixed(2)}
                y2={t.y2.toFixed(2)}
                stroke={t.isMajor ? color : accentColor}
                strokeWidth={t.isMajor ? 1.8 : 1}
                strokeOpacity={t.isMajor ? 0.92 : 0.48}
                strokeLinecap="round"
              />
            ))}
          </g>

          {/* Independent Rotating Laser Crosshair */}
          <g
            transform={`rotate(${crosshairAngle} 50 50)`}
            opacity={laserPulse}
            filter={`url(#reticle-glow-${uid})`}
          >
            {/* 4 Laser Reticle Arms */}
            <line
              x1="50"
              y1="18"
              x2="50"
              y2="37"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="50"
              y1="63"
              x2="50"
              y2="82"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="18"
              y1="50"
              x2="37"
              y2="50"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="63"
              y1="50"
              x2="82"
              y2="50"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Precision Inner Target Ring */}
            <circle
              cx="50"
              cy="50"
              r="11"
              stroke="#FFFFFF"
              strokeWidth="1.4"
              strokeDasharray="10 7"
            />
          </g>

          {/* Center Laser Emitter Core */}
          <circle
            cx="50"
            cy="50"
            r={2.8 + laserPulse * 1.1}
            fill="#FFFFFF"
            opacity={0.7 + laserPulse * 0.3}
            filter={`url(#reticle-glow-${uid})`}
          />
        </svg>
      </div>
    </div>
  );
};

// ============================================================================
// 2. Mattress10LayerSchematicIcon3D
// ============================================================================

export interface Mattress10LayerSchematicIcon3DProps {
  /** Pixel width & height of the schematic icon. Default: 64 */
  readonly size?: number;
  /** Primary wireframe cyan color. Default: "#00F0FF" */
  readonly color?: string;
  /** Secondary pillar/trace color. Default: "#34D399" */
  readonly accentColor?: string;
  /** Optional frame override; defaults to Remotion useCurrentFrame() */
  readonly frameOverride?: number;
  /** Optional inline style */
  readonly style?: React.CSSProperties;
}

/**
 * 3-Tier Isometric 3D Wireframe Floating Glass Slates with 4 vertical laser pillars,
 * staggered sinusoidal levitation, and a 45-frame cyclic horizontal laser scan.
 */
export const Mattress10LayerSchematicIcon3D: React.FC<
  Mattress10LayerSchematicIcon3DProps
> = ({
  size = 64,
  color = "#00F0FF",
  accentColor = "#67E8F9",
  frameOverride,
  style,
}) => {
  const hookFrame = useCurrentFrame();
  const frame = frameOverride ?? hookFrame;
  const uid = useId().replace(/:/g, "");

  // Staggered phase-offset sinusoidal levitation (top, mid, bottom)
  const yTop = Math.sin(frame * 0.14) * 3.2;
  const yMid = Math.sin(frame * 0.14 + 1.35) * 3.2;
  const yBot = Math.sin(frame * 0.14 + 2.7) * 3.2;

  // 45-frame cyclic horizontal laser scan across the middle/top circuit slates
  const scanCycle = (frame % 45) / 45;
  const scanSweepX = interpolate(scanCycle, [0, 1], [16, 84], clampOpt);
  const scanOpacity = interpolate(
    scanCycle,
    [0, 0.12, 0.85, 1],
    [0, 1, 1, 0],
    clampOpt,
  );

  // Isometric diamond corners around center (50, baseY): rx = 34, ry = 13
  const makeSlatePoints = (cy: number): string =>
    `50,${(cy - 13).toFixed(1)} 84,${cy.toFixed(1)} 50,${(cy + 13).toFixed(1)} 16,${cy.toFixed(1)}`;

  const topCy = 26 + yTop;
  const midCy = 50 + yMid;
  const botCy = 74 + yBot;

  // 4 vertical laser pillar coordinates connecting top slate to bottom slate
  const pillars = [
    { x: 50, yTop: topCy - 13, yBot: botCy - 13 },
    { x: 84, yTop: topCy, yBot: botCy },
    { x: 50, yTop: topCy + 13, yBot: botCy + 13 },
    { x: 16, yTop: topCy, yBot: botCy },
  ];

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        ...style,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        style={{ overflow: "visible" }}
      >
        <defs>
          <filter
            id={`slate-glow-${uid}`}
            x="-30%"
            y="-30%"
            width="160%"
            height="160%"
          >
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient
            id={`slate-fill-${uid}`}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* 4 Vertical Laser Pillars */}
        {pillars.map((p, i) => (
          <line
            key={i}
            x1={p.x}
            y1={p.yTop.toFixed(1)}
            x2={p.x}
            y2={p.yBot.toFixed(1)}
            stroke={color}
            strokeWidth="1.2"
            strokeOpacity={i === 0 ? 0.32 : 0.55}
            strokeDasharray="3 2.5"
          />
        ))}

        {/* Bottom Slate: 5-Zone Coil Matrix */}
        <g>
          <polygon
            points={makeSlatePoints(botCy)}
            fill={`url(#slate-fill-${uid})`}
            stroke={accentColor}
            strokeWidth="1.7"
            strokeOpacity={0.75}
            strokeLinejoin="round"
          />
          <line
            x1="33"
            y1={(botCy - 6.5).toFixed(1)}
            x2="67"
            y2={(botCy + 6.5).toFixed(1)}
            stroke={accentColor}
            strokeWidth="1"
            strokeOpacity={0.45}
          />
          <line
            x1="67"
            y1={(botCy - 6.5).toFixed(1)}
            x2="33"
            y2={(botCy + 6.5).toFixed(1)}
            stroke={accentColor}
            strokeWidth="1"
            strokeOpacity={0.45}
          />
        </g>

        {/* Middle Slate: Cooling Core + 45f Laser Circuit Sweep */}
        <g filter={`url(#slate-glow-${uid})`}>
          <polygon
            points={makeSlatePoints(midCy)}
            fill={`url(#slate-fill-${uid})`}
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Inner circuit trace */}
          <polygon
            points={`50,${(midCy - 7).toFixed(1)} 68,${midCy.toFixed(1)} 50,${(midCy + 7).toFixed(1)} 32,${midCy.toFixed(1)}`}
            stroke="#FFFFFF"
            strokeWidth="1"
            strokeOpacity={0.55}
            fill="none"
          />
          {/* 45-Frame Cyclic Laser Scan Beam */}
          <line
            x1={scanSweepX.toFixed(1)}
            y1={(midCy - 11).toFixed(1)}
            x2={scanSweepX.toFixed(1)}
            y2={(midCy + 11).toFixed(1)}
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity={scanOpacity}
          />
        </g>

        {/* Top Slate: Quilted Comfort Shell */}
        <g filter={`url(#slate-glow-${uid})`}>
          <polygon
            points={makeSlatePoints(topCy)}
            fill="rgba(0, 240, 255, 0.16)"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="50" cy={topCy.toFixed(1)} r="2.2" fill={color} />
        </g>
      </svg>
    </div>
  );
};

// ============================================================================
// 3. QuantumTriggerNodeIcon3D
// ============================================================================

export interface QuantumTriggerNodeIcon3DProps {
  /** Pixel width & height of the node container. Default: 56 */
  readonly size?: number;
  /** Primary wireframe color. Default: "#00F0FF" */
  readonly color?: string;
  /** Inner diamond core color. Default: "#FFFFFF" */
  readonly coreColor?: string;
  /** Enables active optical shockwave & intensified core pulse. Default: true */
  readonly active?: boolean;
  /** Optional frame where an optical trigger shockwave fires */
  readonly triggerFrame?: number;
  /** Optional frame override; defaults to Remotion useCurrentFrame() */
  readonly frameOverride?: number;
  /** Optional inline style */
  readonly style?: React.CSSProperties;
}

type Vec3 = readonly [number, number, number];

function projectIso3D(
  [x, y, z]: Vec3,
  rotXDeg: number,
  rotYDeg: number,
  scale: number,
  fov = 4.2,
): readonly [number, number] {
  const rx = (rotXDeg * Math.PI) / 180;
  const ry = (rotYDeg * Math.PI) / 180;

  // Rotate around Y
  const x1 = x * Math.cos(ry) + z * Math.sin(ry);
  const z1 = -x * Math.sin(ry) + z * Math.cos(ry);
  const y1 = y;

  // Rotate around X
  const y2 = y1 * Math.cos(rx) - z1 * Math.sin(rx);
  const z2 = y1 * Math.sin(rx) + z1 * Math.cos(rx);
  const x2 = x1;

  const factor = fov / (fov + z2);
  return [50 + x2 * scale * factor, 50 + y2 * scale * factor];
}

const CUBE_VERTS: readonly Vec3[] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];

const CUBE_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

const OCTAHEDRON_VERTS: readonly Vec3[] = [
  [0, -1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [0, 1, 0],
];

const OCTAHEDRON_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [5, 1],
  [5, 2],
  [5, 3],
  [5, 4],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 1],
];

/**
 * Tesseract 4D Wireframe Cube enclosing an independently spinning Octahedron Diamond,
 * using deterministic gimbal rotation (outer X-axis, inner Y-axis) + optical pulse when active.
 */
export const QuantumTriggerNodeIcon3D: React.FC<
  QuantumTriggerNodeIcon3DProps
> = ({
  size = 56,
  color = "#00F0FF",
  coreColor = "#FFFFFF",
  active = true,
  triggerFrame,
  frameOverride,
  style,
}) => {
  const hookFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const frame = frameOverride ?? hookFrame;
  const uid = useId().replace(/:/g, "");

  // Gimbal rotation: Outer cube rotates around X-axis, inner diamond rotates around Y-axis at offset speed
  const outerRotX = (frame * 1.45) % 360;
  const outerRotY = 28; // fixed 3/4 yaw so 3D depth reads cleanly
  const innerRotX = 16;
  const innerRotY = (frame * 2.75) % 360;

  const outerPts = CUBE_VERTS.map((v) =>
    projectIso3D(v, outerRotX, outerRotY, 24),
  );
  const innerCubePts = CUBE_VERTS.map((v) =>
    projectIso3D(v, outerRotX, outerRotY, 13.5),
  );
  const diamondPts = OCTAHEDRON_VERTS.map((v) =>
    projectIso3D(v, innerRotX, innerRotY, 15),
  );

  // Active optical pulse (either triggered by triggerFrame spring or cyclic 30f pulse)
  let shockwaveProgress = 0;
  if (active) {
    if (triggerFrame !== undefined && frame >= triggerFrame) {
      shockwaveProgress = spring({
        frame: frame - triggerFrame,
        fps,
        config: { damping: 14, stiffness: 120, mass: 0.8 },
        durationInFrames: 24,
      });
    } else {
      shockwaveProgress = (frame % 30) / 30;
    }
  }

  const pulseRadius = interpolate(shockwaveProgress, [0, 1], [10, 46], clampOpt);
  const pulseOpacity = active
    ? interpolate(shockwaveProgress, [0, 0.2, 1], [0.85, 0.55, 0], clampOpt)
    : 0;
  const coreGlow = active ? 0.65 + 0.35 * Math.sin(frame * 0.22) : 0.35;

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        ...style,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        style={{ overflow: "visible" }}
      >
        <defs>
          <filter
            id={`quantum-glow-${uid}`}
            x="-35%"
            y="-35%"
            width="170%"
            height="170%"
          >
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Active Optical Shockwave Ring */}
        {active && pulseOpacity > 0.01 && (
          <circle
            cx="50"
            cy="50"
            r={pulseRadius.toFixed(1)}
            stroke={color}
            strokeWidth="1.8"
            opacity={pulseOpacity}
            filter={`url(#quantum-glow-${uid})`}
          />
        )}

        {/* Tesseract Vertex Struts (outer <-> inner cube) */}
        {outerPts.map((op, i) => {
          const ip = innerCubePts[i];
          return (
            <line
              key={`strut-${i}`}
              x1={op[0].toFixed(1)}
              y1={op[1].toFixed(1)}
              x2={ip[0].toFixed(1)}
              y2={ip[1].toFixed(1)}
              stroke={color}
              strokeWidth="0.9"
              strokeOpacity={0.35}
            />
          );
        })}

        {/* Outer Tesseract Wireframe Cube */}
        <g filter={`url(#quantum-glow-${uid})`}>
          {CUBE_EDGES.map(([a, b], i) => (
            <line
              key={`outer-${i}`}
              x1={outerPts[a][0].toFixed(1)}
              y1={outerPts[a][1].toFixed(1)}
              x2={outerPts[b][0].toFixed(1)}
              y2={outerPts[b][1].toFixed(1)}
              stroke={color}
              strokeWidth="1.6"
              strokeOpacity={0.85}
              strokeLinecap="round"
            />
          ))}
        </g>

        {/* Inner Glowing Octahedron Diamond */}
        <g
          filter={`url(#quantum-glow-${uid})`}
          opacity={0.7 + coreGlow * 0.3}
        >
          {OCTAHEDRON_EDGES.map(([a, b], i) => (
            <line
              key={`oct-${i}`}
              x1={diamondPts[a][0].toFixed(1)}
              y1={diamondPts[a][1].toFixed(1)}
              x2={diamondPts[b][0].toFixed(1)}
              y2={diamondPts[b][1].toFixed(1)}
              stroke={coreColor}
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          ))}
        </g>

        {/* Quantum Core Singularity */}
        <circle
          cx="50"
          cy="50"
          r={(2.6 + coreGlow * 1.4).toFixed(2)}
          fill={coreColor}
          opacity={coreGlow}
          filter={`url(#quantum-glow-${uid})`}
        />
      </svg>
    </div>
  );
};

// ============================================================================
// 4. CyberpunkMasterCtaButton
// ============================================================================

export interface CyberpunkMasterCtaButtonProps {
  /** Primary uppercase CTA label */
  readonly label: string;
  /** Optional left-side wireframe icon node */
  readonly icon?: React.ReactNode;
  /** Optional right-side indicator (arrow, chevron, etc.) */
  readonly trailingIcon?: React.ReactNode;
  /** Primary neon accent color. Default: "#00F0FF" */
  readonly accentColor?: string;
  /** Secondary teal/depth glow color. Default: "#008080" */
  readonly secondaryColor?: string;
  /** Optional list of frame numbers where audio beats spike the border glow */
  readonly beatFrames?: readonly number[];
  /** Global timeline frame offset inside PuffyMasterCommercial for BGM lookup (default: 0) */
  readonly globalFrameOffset?: number;
  /** Optional frame where a tactile click dip & bloom shockwave occur */
  readonly clickFrame?: number;
  /** Optional frame override; defaults to Remotion useCurrentFrame() */
  readonly frameOverride?: number;
  /** Optional inline style on outer wrapper */
  readonly style?: React.CSSProperties;
}

/**
 * Cyberpunk HUD Master CTA Button with:
 * - 4 CNC Neon corner brackets [ ]
 * - Continuous stroke-dasharray perimeter tracer beam
 * - Micro-dot CNC background matrix matching HyperFrames Act 1
 * - Audio-beat reactive border radiance & 60-frame vertical laser scanline
 */
export const CyberpunkMasterCtaButton: React.FC<
  CyberpunkMasterCtaButtonProps
> = ({
  label,
  icon,
  trailingIcon,
  accentColor = "#00F0FF",
  secondaryColor = "#008080",
  beatFrames,
  globalFrameOffset = 0,
  clickFrame,
  frameOverride,
  style,
}) => {
  const hookFrame = useCurrentFrame();
  const frame = frameOverride ?? hookFrame;
  const globalFrame = frame + globalFrameOffset;
  const uid = useId().replace(/:/g, "");

  // 1. Continuous perimeter stroke-dasharray beam offset
  const beamOffset = -((frame * 2.4) % 100);

  // 2. Audio-reactive Neon radiance & ||| energy bars driven by bassEnergy + real kickFrames
  const bassEnv = useAudioEnvelope(globalFrame, AUDIO_BEAT_MAP.bassEnergy, 2, 8);
  const trebleEnv = useAudioEnvelope(
    globalFrame,
    AUDIO_BEAT_MAP.trebleEnergy,
    2,
    8,
  );
  const effectiveBeatFrames =
    beatFrames && beatFrames.length > 0
      ? beatFrames
      : AUDIO_BEAT_MAP.kickFrames;
  const beatLookupFrame =
    beatFrames && beatFrames.length > 0 ? frame : globalFrame;
  const kickSpring = useBeatTrigger(beatLookupFrame, effectiveBeatFrames, {
    amplitude: 0.08,
    damping: 12,
    stiffness: 220,
    mass: 0.65,
  });
  const beatPulse = Math.min(1, Math.max(0, (kickSpring - 1.0) / 0.08));
  const combinedGlow = Math.min(
    1,
    0.26 + bassEnv * 0.52 + beatPulse * 0.34,
  );
  // 3-bar CNC energy meter levels (|||) smoothly modulated by bassEnergy & trebleEnergy
  const energyBars = [
    Math.min(1, 0.28 + bassEnv * 0.72),
    Math.min(1, 0.24 + bassEnv * 0.56 + beatPulse * 0.32),
    Math.min(1, 0.22 + bassEnv * 0.45 + trebleEnv * 0.45),
  ] as const;

  // 3. Vertical laser scanline sweeping top-to-bottom every 60 frames
  const scanT = (frame % 60) / 60;
  const scanTopPct = interpolate(scanT, [0, 1], [-18, 118], clampOpt);
  const scanAlpha = interpolate(
    scanT,
    [0, 0.1, 0.85, 1],
    [0, 0.85, 0.85, 0],
    clampOpt,
  );

  // 4. Optional tactile click compression + bloom shockwave
  let clickScale = 1;
  let bloomOpacity = 0;
  let bloomScale = 1;
  if (clickFrame !== undefined && frame >= clickFrame) {
    const dt = frame - clickFrame;
    if (dt <= 3) {
      clickScale = interpolate(dt, [0, 3], [1, 0.96], {
        ...clampOpt,
        easing: Easing.out(Easing.quad),
      });
    } else if (dt <= 9) {
      clickScale = interpolate(dt, [3, 9], [0.96, 1], {
        ...clampOpt,
        easing: Easing.out(Easing.back(1.5)),
      });
    }

    if (dt <= 17) {
      const bt = interpolate(dt, [0, 17], [0, 1], {
        ...clampOpt,
        easing: Easing.out(Easing.cubic),
      });
      bloomScale = interpolate(bt, [0, 1], [1, 1.28]);
      bloomOpacity = interpolate(bt, [0, 0.2, 1], [0, 0.9, 0]);
    }
  }

  const glowBlur = 16 + combinedGlow * 28;
  const borderAlpha = 0.22 + combinedGlow * 0.45;
  const bracketSize = 11;

  return (
    <div
      style={{
        position: "relative",
        display: "inline-flex",
        transform: `scale(${clickScale})`,
        transformOrigin: "center center",
        ...style,
      }}
    >
      {/* Audio-Beat Reactive Outer Aura */}
      <div
        style={{
          position: "absolute",
          inset: -10,
          borderRadius: 14,
          background: `radial-gradient(ellipse at center, rgba(0, 240, 255, ${(0.18 + combinedGlow * 0.28).toFixed(3)}) 0%, rgba(0, 128, 128, 0.22) 52%, transparent 76%)`,
          filter: "blur(18px)",
          pointerEvents: "none",
        }}
      />

      {/* Click Bloom Shockwave */}
      {bloomOpacity > 0.005 && (
        <div
          style={{
            position: "absolute",
            inset: -3,
            borderRadius: 10,
            border: "2px solid #FFFFFF",
            boxShadow: `0 0 36px #FFFFFF, 0 0 64px ${accentColor}`,
            transform: `scale(${bloomScale})`,
            opacity: bloomOpacity,
            pointerEvents: "none",
          }}
        />
      )}

      {/* Main Button Chassis with Micro-Dot CNC Background */}
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          display: "inline-flex",
          alignItems: "center",
          gap: 14,
          padding: "16px 32px",
          borderRadius: 6,
          backgroundColor: "rgba(10, 14, 22, 0.94)",
          backgroundImage:
            "radial-gradient(rgba(0, 229, 255, 0.16) 1px, transparent 1px)",
          backgroundSize: "10px 10px",
          border: `1px solid rgba(0, 240, 255, ${borderAlpha.toFixed(3)})`,
          boxShadow: `0 12px 36px rgba(0, 0, 0, 0.65), 0 0 ${glowBlur.toFixed(1)}px rgba(0, 240, 255, ${(0.2 + combinedGlow * 0.32).toFixed(3)}), inset 0 1px 0 rgba(255, 255, 255, 0.14)`,
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
        }}
      >
        {/* 60-Frame Vertical Laser Scanline */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: `${scanTopPct}%`,
            height: 16,
            opacity: scanAlpha,
            background: `linear-gradient(180deg, transparent 0%, rgba(0, 240, 255, 0.25) 45%, #FFFFFF 50%, rgba(0, 240, 255, 0.25) 55%, transparent 100%)`,
            pointerEvents: "none",
          }}
        />

        {/* SVG Perimeter Stroke-Dasharray Tracer Beam */}
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            overflow: "visible",
            pointerEvents: "none",
          }}
        >
          <defs>
            <linearGradient
              id={`cta-beam-${uid}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor={secondaryColor} stopOpacity="0.2" />
              <stop offset="60%" stopColor={accentColor} stopOpacity="0.95" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
            </linearGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="calc(100% - 2px)"
            height="calc(100% - 2px)"
            rx="5"
            ry="5"
            fill="none"
            stroke={`url(#cta-beam-${uid})`}
            strokeWidth="2"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="24 76"
            strokeDashoffset={beamOffset}
            style={{
              filter: `drop-shadow(0 0 6px ${accentColor})`,
            }}
          />
        </svg>

        {/* 4 Neon Corner Brackets [ ] */}
        <span
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: bracketSize,
            height: bracketSize,
            borderTop: `2.5px solid ${accentColor}`,
            borderLeft: `2.5px solid ${accentColor}`,
            boxShadow: `0 0 8px ${accentColor}`,
            pointerEvents: "none",
          }}
        />
        <span
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            width: bracketSize,
            height: bracketSize,
            borderTop: `2.5px solid ${accentColor}`,
            borderRight: `2.5px solid ${accentColor}`,
            boxShadow: `0 0 8px ${accentColor}`,
            pointerEvents: "none",
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            width: bracketSize,
            height: bracketSize,
            borderBottom: `2.5px solid ${accentColor}`,
            borderLeft: `2.5px solid ${accentColor}`,
            boxShadow: `0 0 8px ${accentColor}`,
            pointerEvents: "none",
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: 0,
            right: 0,
            width: bracketSize,
            height: bracketSize,
            borderBottom: `2.5px solid ${accentColor}`,
            borderRight: `2.5px solid ${accentColor}`,
            boxShadow: `0 0 8px ${accentColor}`,
            pointerEvents: "none",
          }}
        />

        {/* Optional Left 3D Wireframe Icon */}
        {icon && (
          <span
            style={{
              position: "relative",
              display: "inline-flex",
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            {icon}
          </span>
        )}

        {/* Label */}
        <span
          style={{
            position: "relative",
            fontFamily: MONO_FONT,
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: "0.09em",
            color: "#FFFFFF",
            textShadow: `0 0 ${(8 + combinedGlow * 14).toFixed(1)}px rgba(0, 240, 255, ${(0.45 + bassEnv * 0.45).toFixed(3)})`,
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>

        {/* Audio-Reactive CNC Energy Level Bars (|||) */}
        <span
          aria-hidden
          style={{
            position: "relative",
            display: "inline-flex",
            alignItems: "flex-end",
            gap: 3,
            height: 18,
            paddingLeft: 4,
            paddingRight: 2,
            flexShrink: 0,
          }}
        >
          {energyBars.map((level, idx) => (
            <span
              key={idx}
              style={{
                width: 3,
                height: `${Math.round(5 + level * 13)}px`,
                borderRadius: 1.5,
                backgroundColor: level > 0.72 ? "#FFFFFF" : accentColor,
                opacity: 0.48 + level * 0.52,
                boxShadow: `0 0 ${(4 + level * 12).toFixed(1)}px ${accentColor}`,
              }}
            />
          ))}
        </span>

        {/* Trailing Icon / Arrow */}
        {trailingIcon ? (
          <span
            style={{
              position: "relative",
              display: "inline-flex",
              alignItems: "center",
              flexShrink: 0,
            }}
          >
            {trailingIcon}
          </span>
        ) : (
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            style={{
              position: "relative",
              flexShrink: 0,
              filter: `drop-shadow(0 0 ${(5 + combinedGlow * 9).toFixed(1)}px ${accentColor})`,
            }}
          >
            <path
              d="M5.25 12.75L12.75 5.25M12.75 5.25H6.75M12.75 5.25V11.25"
              stroke={accentColor}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
};
