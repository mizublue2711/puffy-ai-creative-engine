import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

/**
 * Structural MotionValue interface compatible with Framer Motion's MotionValue<number>
 * without coupling satellite projects to `framer-motion` at compile or runtime.
 */
export interface MotionValue<T = number> {
  get: () => T;
}

/**
 * Spatial contract mirrored from `DigitalMagnifier3D.meta.json`.
 */
export const DIGITAL_MAGNIFIER_3D_META = {
  id: '3d.DigitalMagnifier3D',
  boundingBox: { x: 2.4, y: 2.8, z: 0.4 },
  pivots: {
    center: [0, 0, 0] as readonly [number, number, number],
    lensFocalCenter: [0, 0, 0.02] as readonly [number, number, number],
    gripEnd: [1.9, -1.9, -0.04] as readonly [number, number, number],
  },
  sockets: {
    reticleFocus: [0, 0, 0.04] as readonly [number, number, number],
    opticalAxisPlane: [0, 0, 0.02] as readonly [number, number, number],
  },
} as const;

export interface DigitalMagnifier3DProps {
  /** Normalized progress 0.0 -> 1.0 driving deterministic floating/scan motion */
  progress?: number | MotionValue<number>;
  /** Optical magnification factor (default: 5.0) */
  zoomFactor?: number;
  /** Primary lens radius in world units (default: 1.0) */
  lensRadius?: number;
  /** Normalized UV focal center [u, v] for the 5X shader (default: [0.5, 0.5]) */
  lensCenter?: [number, number];
  /** Target texture to magnify 5X via Universal UV Lens Shader; falls back to PBR refraction when null */
  targetTexture?: THREE.Texture | null;
  /** HUD accent color; supports hex or CSS variable syntax such as `var(--cap-accent-cyan, #00e5ff)` */
  accentColor?: string;
  /** HUD reticle laser opacity 0.0 -> 1.0 (default: 0.85) */
  reticleOpacity?: number;
  /** Enable deterministic floating oscillation driven by `progress` (default: false) */
  floating?: boolean;
  /** Optical FOV telemetry readout in degrees (default: 18.4) */
  fovDeg?: number;
  /** Optional DOM element used as style root when resolving `var(--cap-...)` tokens */
  themeElement?: HTMLElement | null;
  /** Standard Three.js group transform props */
  position?: [number, number, number] | THREE.Vector3;
  rotation?: [number, number, number] | THREE.Euler;
  scale?: number | [number, number, number] | THREE.Vector3;
  visible?: boolean;
}

const DEFAULT_ACCENT_HEX = '#00e5ff';

function resolveProgressValue(progress: number | MotionValue<number> | undefined): number {
  if (typeof progress === 'number') {
    return Number.isFinite(progress) ? progress : 0;
  }
  if (progress && typeof progress.get === 'function') {
    const val = progress.get();
    return Number.isFinite(val) ? val : 0;
  }
  return 0;
}

function extractCssVarName(expr: string): { name: string | null; fallback: string } {
  const match = expr.trim().match(/^var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)$/);
  if (!match) {
    return { name: null, fallback: expr.trim() };
  }
  return {
    name: match[1],
    fallback: (match[2] ?? '').trim().replace(/^['"]|['"]$/g, ''),
  };
}

function resolveCssColor(
  expr: string,
  themeElement: HTMLElement | null | undefined,
  fallback: string = DEFAULT_ACCENT_HEX
): string {
  const { name, fallback: exprFallback } = extractCssVarName(expr);
  if (name && typeof window !== 'undefined' && typeof document !== 'undefined') {
    const targetEl = themeElement ?? document.documentElement;
    if (targetEl) {
      const raw = window.getComputedStyle(targetEl).getPropertyValue(name).trim();
      if (raw.length > 0) {
        return raw;
      }
    }
  }
  if (!name && expr.trim().length > 0) {
    return expr.trim();
  }
  return exprFallback || fallback;
}

// 5X Optical Magnification Shader + Barrel Distortion + Chromatic Aberration + Fresnel Glare
const MagnifierLensShader = {
  uniforms: {
    uTexture: { value: null as THREE.Texture | null },
    uZoom: { value: 5.0 },
    uRadius: { value: 1.0 },
    uAberration: { value: 0.015 },
    uLensCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uAccentColor: { value: new THREE.Color(DEFAULT_ACCENT_HEX) },
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewPosition;

    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform sampler2D uTexture;
    uniform float uZoom;
    uniform float uAberration;
    uniform vec2 uLensCenter;
    uniform vec3 uAccentColor;
    varying vec2 vUv;
    varying vec3 vNormal;

    void main() {
      vec2 d = vUv - uLensCenter;
      float dist = length(d);

      // Spherical barrel distortion toward the outer lens rim
      float distortion = 1.0 + dist * dist * 0.15;
      float safeZoom = max(uZoom, 0.001);
      vec2 zoomedUv = uLensCenter + (d / safeZoom) * distortion;

      // Chromatic Aberration (RGB channel split along radial offset)
      float r = texture2D(uTexture, clamp(zoomedUv + (d * uAberration), 0.0, 1.0)).r;
      float g = texture2D(uTexture, clamp(zoomedUv, 0.0, 1.0)).g;
      float b = texture2D(uTexture, clamp(zoomedUv - (d * uAberration), 0.0, 1.0)).b;

      // Fresnel rim glare tinted with the active laser HUD accent
      float fresnel = pow(1.0 - abs(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0))), 3.0);
      vec3 glare = uAccentColor * fresnel * 0.4;

      gl_FragColor = vec4(vec3(r, g, b) + glare, 0.96);
    }
  `,
};

/**
 * Builds a hollow 8-sided CNC-chamfered octagonal bezel around the circular optical aperture.
 * Centered on Z = 0 so the central lens core remains 100% unobstructed.
 */
function buildOctagonalBezelGeometry(lensRadius: number): THREE.ExtrudeGeometry {
  const outerRadius = lensRadius * 1.12;
  const innerRadius = lensRadius * 0.94;
  const shape = new THREE.Shape();

  const sides = 8;
  const phase = Math.PI / sides; // Flat top/bottom/left/right Swiss Brutalist facets
  for (let i = 0; i < sides; i++) {
    const angle = phase + (i * Math.PI * 2) / sides;
    const x = Math.cos(angle) * outerRadius;
    const y = Math.sin(angle) * outerRadius;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();

  // Circular optical cutout
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const depth = 0.13;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 48,
  });

  geometry.translate(0, 0, -depth / 2);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Compact vector-stroke CAD glyph definitions in normalized [0..1] x [0..1] cell space.
 * Enables zero-canvas, zero-font-asset laser telemetry readouts in pure Three.js LineSegments.
 */
type StrokeSegment = readonly [number, number, number, number];

const CAD_VECTOR_GLYPHS: Record<string, readonly StrokeSegment[]> = {
  '0': [
    [0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0], [0.15, 0.15, 0.85, 0.85],
  ],
  '1': [[0.5, 0, 0.5, 1], [0.25, 0.8, 0.5, 1], [0.2, 0, 0.8, 0]],
  '2': [[0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5], [0, 0.5, 0, 0], [0, 0, 1, 0]],
  '3': [[0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0], [0.2, 0.5, 1, 0.5]],
  '4': [[0, 1, 0, 0.45], [0, 0.45, 1, 0.45], [0.75, 1, 0.75, 0]],
  '5': [[1, 1, 0, 1], [0, 1, 0, 0.55], [0, 0.55, 1, 0.55], [1, 0.55, 1, 0], [1, 0, 0, 0]],
  '6': [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, 0.5], [1, 0.5, 0, 0.5]],
  '7': [[0, 1, 1, 1], [1, 1, 0.35, 0]],
  '8': [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0], [0, 0.5, 1, 0.5]],
  '9': [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0.5], [0, 0.5, 1, 0.5]],
  'A': [[0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.2, 0.4, 0.8, 0.4]],
  'C': [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0]],
  'F': [[0, 0, 0, 1], [0, 1, 1, 1], [0, 0.55, 0.75, 0.55]],
  'G': [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 1, 0.5], [1, 0.5, 0.5, 0.5]],
  'I': [[0.2, 1, 0.8, 1], [0.5, 1, 0.5, 0], [0.2, 0, 0.8, 0]],
  'M': [[0, 0, 0, 1], [0, 1, 0.5, 0.45], [0.5, 0.45, 1, 1], [1, 1, 1, 0]],
  'O': [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]],
  'P': [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5]],
  'T': [[0, 1, 1, 1], [0.5, 1, 0.5, 0]],
  'V': [[0, 1, 0.5, 0], [0.5, 0, 1, 1]],
  'X': [[0, 1, 1, 0], [0, 0, 1, 1]],
  '.': [[0.4, 0, 0.6, 0], [0.5, 0, 0.5, 0.14]],
  ':': [[0.5, 0.2, 0.5, 0.34], [0.5, 0.66, 0.5, 0.8]],
  '_': [[0, 0, 1, 0]],
  '°': [[0.25, 0.72, 0.75, 0.72], [0.75, 0.72, 0.75, 1], [0.75, 1, 0.25, 1], [0.25, 1, 0.25, 0.72]],
  ' ': [],
};

/**
 * Builds a centered Three.js BufferGeometry for LineSegments rendering of a CAD HUD label.
 */
function buildCadLabelGeometry(text: string, charHeight: number): THREE.BufferGeometry {
  const charWidth = charHeight * 0.62;
  const spacing = charHeight * 0.24;
  const upper = text.toUpperCase();
  const totalWidth = upper.length > 0 ? upper.length * charWidth + (upper.length - 1) * spacing : 0;
  const startX = -totalWidth / 2;
  const startY = -charHeight / 2;

  const positions: number[] = [];

  for (let i = 0; i < upper.length; i++) {
    const ch = upper[i];
    const strokes = CAD_VECTOR_GLYPHS[ch];
    if (!strokes || strokes.length === 0) continue;

    const ox = startX + i * (charWidth + spacing);
    for (const [x1, y1, x2, y2] of strokes) {
      positions.push(
        ox + x1 * charWidth,
        startY + y1 * charHeight,
        0,
        ox + x2 * charWidth,
        startY + y2 * charHeight,
        0
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

const MAJOR_TICK_DEGREES = [0, 90, 180, 270] as const;
const MINOR_TICK_DEGREES = [30, 60, 120, 150, 210, 240, 300, 330] as const;
const GRIP_RING_OFFSETS = [-0.3, -0.5, -0.7, -0.9] as const;

/**
 * DigitalMagnifier3D (Tier-1 Universal 3D Optical HUD Primitive)
 * Cybernetic Swiss Brutalism 3D magnifying lens featuring:
 * - Dual-mode 5X Optical Lens Core (Universal UV Lens Shader w/ Barrel Distortion &
 *   Chromatic Aberration + PBR Physical Refraction fallback when `targetTexture` is omitted)
 * - Hollow CNC-chamfered octagonal anodized aluminum bezel
 * - Procedural Zero-Canvas laser HUD reticle with CAD ticks, crosshair & vector telemetry
 * - Ergonomic ribbed industrial handle with glowing optical status indicator
 *
 * SSOT Law Compliant: Zero Canvas, Zero GSAP, Zero Brand IP, deterministic `progress` motion.
 */
export const DigitalMagnifier3D: React.FC<DigitalMagnifier3DProps> = ({
  progress = 0,
  zoomFactor = 5.0,
  lensRadius = 1.0,
  lensCenter = [0.5, 0.5],
  targetTexture = null,
  accentColor = 'var(--cap-accent-cyan, #00e5ff)',
  reticleOpacity = 0.85,
  floating = false,
  fovDeg = 18.4,
  themeElement = null,
  position,
  rotation,
  scale,
  visible = true,
}) => {
  const floatingGroupRef = useRef<THREE.Group>(null);
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null);

  const resolvedAccentColor = useMemo(
    () => resolveCssColor(accentColor, themeElement, DEFAULT_ACCENT_HEX),
    [accentColor, themeElement]
  );

  // Initialize Universal UV Lens ShaderMaterial
  const lensMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(MagnifierLensShader.uniforms),
      vertexShader: MagnifierLensShader.vertexShader,
      fragmentShader: MagnifierLensShader.fragmentShader,
      transparent: true,
      side: THREE.DoubleSide,
    });
  }, []);

  // Synchronize shader uniforms cleanly outside render body
  useEffect(() => {
    lensMaterial.uniforms.uZoom.value = zoomFactor;
    lensMaterial.uniforms.uTexture.value = targetTexture;
    lensMaterial.uniforms.uRadius.value = lensRadius;
    lensMaterial.uniforms.uLensCenter.value.set(lensCenter[0], lensCenter[1]);
    lensMaterial.uniforms.uAccentColor.value.set(resolvedAccentColor);
  }, [lensMaterial, zoomFactor, targetTexture, lensRadius, lensCenter, resolvedAccentColor]);

  // Dispose ShaderMaterial on unmount
  useEffect(() => {
    return () => {
      lensMaterial.dispose();
    };
  }, [lensMaterial]);

  // Build hollow octagonal bezel geometry
  const bezelGeometry = useMemo(
    () => buildOctagonalBezelGeometry(lensRadius),
    [lensRadius]
  );

  useEffect(() => {
    return () => {
      bezelGeometry.dispose();
    };
  }, [bezelGeometry]);

  // Build zero-canvas procedural vector-stroke HUD telemetry labels
  const topTelemetryLabel = `${zoomFactor.toFixed(1)}X MAG_OPTIC`;
  const bottomTelemetryLabel = `FOV: ${fovDeg.toFixed(1)}°`;

  const topLabelGeometry = useMemo(
    () => buildCadLabelGeometry(topTelemetryLabel, lensRadius * 0.055),
    [topTelemetryLabel, lensRadius]
  );

  const bottomLabelGeometry = useMemo(
    () => buildCadLabelGeometry(bottomTelemetryLabel, lensRadius * 0.052),
    [bottomTelemetryLabel, lensRadius]
  );

  useEffect(() => {
    return () => {
      topLabelGeometry.dispose();
    };
  }, [topLabelGeometry]);

  useEffect(() => {
    return () => {
      bottomLabelGeometry.dispose();
    };
  }, [bottomLabelGeometry]);

  // Deterministic floating levitation driven by `progress`
  useFrame(() => {
    if (!floatingGroupRef.current) return;
    if (floating) {
      const p = resolveProgressValue(progress);
      floatingGroupRef.current.position.y = Math.sin(p * Math.PI * 2) * 0.06;
      floatingGroupRef.current.rotation.z = Math.sin(p * Math.PI) * 0.04;
    } else {
      floatingGroupRef.current.position.y = 0;
      floatingGroupRef.current.rotation.z = 0;
    }
  });

  const majorTickRadius = lensRadius * 0.82;
  const minorTickRadius = lensRadius * 0.855;

  return (
    <group
      name="DigitalMagnifier3D"
      position={position}
      rotation={rotation}
      scale={scale}
      visible={visible}
    >
      <group ref={floatingGroupRef} name="DigitalMagnifier3D_MotionRoot">
        {/* 1. 5X OPTICAL MAGNIFICATION LENS CORE */}
        <mesh position={[0, 0, 0.02]} name="OpticalLensCore">
          <circleGeometry args={[lensRadius * 0.95, 64]} />
          {targetTexture ? (
            <primitive object={lensMaterial} ref={shaderMatRef} attach="material" />
          ) : (
            // PBR Physical Refraction fallback when no targetTexture is supplied
            <meshPhysicalMaterial
              transmission={0.98}
              ior={2.4}
              roughness={0.03}
              thickness={1.4}
              color="#ffffff"
              clearcoat={1.0}
              attenuationColor={resolvedAccentColor}
              attenuationDistance={1.8}
            />
          )}
        </mesh>

        {/* 2. HOLLOW OCTAGONAL CYBER BEZEL CHASSIS */}
        <mesh position={[0, 0, 0]} geometry={bezelGeometry} name="OctagonalCyberBezel">
          <meshStandardMaterial
            color="#121316"
            metalness={0.92}
            roughness={0.22}
            flatShading
          />
        </mesh>

        {/* Inner CNC-milled protective bezel ring */}
        <mesh position={[0, 0, 0.06]} name="CncProtectiveRing">
          <ringGeometry args={[lensRadius * 0.94, lensRadius * 1.04, 48]} />
          <meshStandardMaterial
            color="#22252e"
            metalness={0.88}
            roughness={0.35}
          />
        </mesh>

        {/* 3. DIGITAL OPTICAL RETICLE HUD */}
        <group position={[0, 0, 0.04]} name="HUDReticle">
          {/* 360-degree laser graduation ring */}
          <mesh name="ReticleOuterRing">
            <ringGeometry args={[lensRadius * 0.88, lensRadius * 0.90, 64]} />
            <meshBasicMaterial
              color={resolvedAccentColor}
              transparent
              opacity={reticleOpacity * 0.6}
            />
          </mesh>

          {/* 4 Major CAD cardinal measurement ticks */}
          {MAJOR_TICK_DEGREES.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <mesh
                key={deg}
                rotation={[0, 0, rad]}
                position={[
                  Math.cos(rad) * majorTickRadius,
                  Math.sin(rad) * majorTickRadius,
                  0.001,
                ]}
              >
                <planeGeometry args={[lensRadius * 0.12, 0.015]} />
                <meshBasicMaterial
                  color={resolvedAccentColor}
                  transparent
                  opacity={reticleOpacity}
                />
              </mesh>
            );
          })}

          {/* 8 Minor CAD angular ticks */}
          {MINOR_TICK_DEGREES.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <mesh
                key={deg}
                rotation={[0, 0, rad]}
                position={[
                  Math.cos(rad) * minorTickRadius,
                  Math.sin(rad) * minorTickRadius,
                  0.001,
                ]}
              >
                <planeGeometry args={[lensRadius * 0.055, 0.008]} />
                <meshBasicMaterial
                  color={resolvedAccentColor}
                  transparent
                  opacity={reticleOpacity * 0.55}
                />
              </mesh>
            );
          })}

          {/* Micro Center Crosshair */}
          <mesh position={[0, 0, 0.002]} name="CenterCrosshairH">
            <planeGeometry args={[0.08, 0.006]} />
            <meshBasicMaterial
              color={resolvedAccentColor}
              transparent
              opacity={reticleOpacity * 0.7}
            />
          </mesh>
          <mesh position={[0, 0, 0.002]} name="CenterCrosshairV">
            <planeGeometry args={[0.006, 0.08]} />
            <meshBasicMaterial
              color={resolvedAccentColor}
              transparent
              opacity={reticleOpacity * 0.7}
            />
          </mesh>

          {/* Procedural Zero-Canvas Laser Telemetry Readouts */}
          <lineSegments
            geometry={topLabelGeometry}
            position={[0, lensRadius * 0.68, 0.004]}
            name="TelemetryLabelMag"
          >
            <lineBasicMaterial
              color={resolvedAccentColor}
              transparent
              opacity={reticleOpacity * 0.92}
            />
          </lineSegments>
          <lineSegments
            geometry={bottomLabelGeometry}
            position={[0, -lensRadius * 0.68, 0.004]}
            name="TelemetryLabelFov"
          >
            <lineBasicMaterial
              color={resolvedAccentColor}
              transparent
              opacity={reticleOpacity * 0.85}
            />
          </lineSegments>
        </group>

        {/* 4. ERGONOMIC INDUSTRIAL CYBERNETIC HANDLE */}
        <group
          position={[lensRadius * 0.95, -lensRadius * 0.95, -0.04]}
          rotation={[0, 0, -Math.PI / 4]}
          name="IndustrialHandle"
        >
          {/* Metallic hinge joint */}
          <mesh position={[0, 0.15, 0]}>
            <boxGeometry args={[0.22, 0.3, 0.14]} />
            <meshStandardMaterial color="#1a1c22" metalness={0.9} roughness={0.3} />
          </mesh>

          {/* Main heat-sink grip shaft */}
          <mesh position={[0, -0.7, 0]}>
            <cylinderGeometry args={[0.09, 0.08, 1.4, 24]} />
            <meshStandardMaterial color="#0f1013" metalness={0.7} roughness={0.45} />
          </mesh>

          {/* CNC anti-slip grip rings */}
          {GRIP_RING_OFFSETS.map((yOffset, idx) => (
            <mesh key={idx} position={[0, yOffset, 0]}>
              <cylinderGeometry args={[0.102, 0.102, 0.05, 24]} />
              <meshStandardMaterial color="#20232a" metalness={0.95} roughness={0.2} />
            </mesh>
          ))}

          {/* Optical power status LED cap */}
          <mesh position={[0, -1.42, 0]} name="PowerStatusCap">
            <cylinderGeometry args={[0.06, 0.06, 0.04, 16]} />
            <meshBasicMaterial color={resolvedAccentColor} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

export default DigitalMagnifier3D;
