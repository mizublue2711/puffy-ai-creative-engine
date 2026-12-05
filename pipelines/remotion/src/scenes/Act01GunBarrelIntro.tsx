import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import {
  AbsoluteFill,
  Easing,
  continueRender,
  delayRender,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";
import {
  DigitalTriggerGun3D,
  type GunShotOverride,
} from "../components/props-3d/DigitalTriggerGun3D";
import {
  STUDIO_CANVAS_CONFIG,
  StudioLightingRig,
} from "../components/props-3d/StudioLightingRig";

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;
const LAST_FRAME = 44; // 45 frames total (0..44); frame 44 matches Act01TriggerGunShot frame 0 1:1
const DEG2RAD = Math.PI / 180;

// Exact 1:1 gun rig constants from Act01TriggerGunShot.tsx
const GUN_SCALE = 0.45;
const GUN_POSITION: [number, number, number] = [-1.18, -0.22, 0];
const GUN_TILT_Z = 6 * DEG2RAD;
const MUZZLE_LOCAL_X = 1.85;
const MUZZLE_LOCAL_Y = 0.03;

const COS_TILT = Math.cos(GUN_TILT_Z);
const SIN_TILT = Math.sin(GUN_TILT_Z);

function gunLocalToWorld(
  lx: number,
  ly: number,
  lz: number,
): [number, number, number] {
  return [
    GUN_POSITION[0] + (lx * COS_TILT - ly * SIN_TILT) * GUN_SCALE,
    GUN_POSITION[1] + (lx * SIN_TILT + ly * COS_TILT) * GUN_SCALE,
    GUN_POSITION[2] + lz * GUN_SCALE,
  ];
}

// Exact Frame 0 camera state from Act01TriggerGunShot.tsx
const END_CAM_POS: [number, number, number] = [0.85, 0.35, 3.65];
const END_LOOK_AT: [number, number, number] = [0.0, 0.05, 0.0];
const END_FOV = 34;

// Cubic Bezier interpolation for smooth spiral pull-back & orbit
function evalCubicBezier3(
  t: number,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
): [number, number, number] {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return [
    uuu * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + ttt * p3[0],
    uuu * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + ttt * p3[1],
    uuu * p0[2] + 3 * uu * t * p1[2] + 3 * u * tt * p2[2] + ttt * p3[2],
  ];
}

interface IntroCameraState {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  near: number;
  rollRad: number;
}

const IntroCamRig: React.FC<{
  cameraState: IntroCameraState;
  onWebGLReady: () => void;
}> = ({ cameraState, onWebGLReady }) => {
  const { camera, gl, scene } = useThree();
  const readyFiredRef = useRef(false);

  useEffect(() => {
    scene.background = new THREE.Color("#000000");
    gl.setClearColor(0x000000, 1);
    gl.setPixelRatio(1);
    gl.setSize(CANVAS_WIDTH, CANVAS_HEIGHT, false);
  }, [gl, scene]);

  useEffect(() => {
    camera.position.set(...cameraState.position);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = CANVAS_WIDTH / CANVAS_HEIGHT;
      camera.fov = cameraState.fov;
      camera.near = cameraState.near;
      camera.updateProjectionMatrix();
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(...cameraState.lookAt);
    if (Math.abs(cameraState.rollRad) > 1e-5) {
      camera.rotateZ(cameraState.rollRad);
    }

    if (!readyFiredRef.current) {
      readyFiredRef.current = true;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          gl.render(scene, camera);
          onWebGLReady();
        });
      });
    }
  }, [camera, cameraState, gl, scene, onWebGLReady]);

  return null;
};

interface BarrelPlasmaChargeProps {
  phaseFrame: number;
  chargeIntensity: number;
}

/**
 * Exact replica of BarrelPlasmaCharge from Act01TriggerGunShot.tsx so frame 44
 * converges identically to frame 0 of Act01TriggerGunShot.tsx.
 */
const BarrelPlasmaCharge: React.FC<BarrelPlasmaChargeProps> = ({
  phaseFrame,
  chargeIntensity,
}) => {
  const flicker60Hz = 0.65 + 0.35 * Math.sin((phaseFrame / 30) * Math.PI * 2 * 60);
  const pulse = chargeIntensity * flicker60Hz;

  const particles = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        phase: (i / 14) * Math.PI * 2,
        radius: 0.045 + (i % 3) * 0.022,
        speed: 1.6 + (i % 4) * 0.45,
        offsetX: (i / 14) * 1.45,
      })),
    [],
  );

  if (pulse <= 0.02) return null;

  return (
    <group name="BarrelPlasmaCharge">
      <mesh position={[0.92, MUZZLE_LOCAL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.024, 0.036, 1.55, 12]} />
        <meshBasicMaterial
          color="#00F0FF"
          transparent
          opacity={Math.min(0.95, 0.35 + pulse * 0.6)}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <mesh position={[0.98, MUZZLE_LOCAL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.01, 0.016, 1.48, 8]} />
        <meshBasicMaterial
          color="#FFFFFF"
          transparent
          opacity={Math.min(0.9, pulse * 0.75)}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {particles.map((p, idx) => {
        const t = phaseFrame / 30;
        const rawX = p.offsetX + t * p.speed;
        const xTravel = (((rawX % 1.5) + 1.5) % 1.5) + 0.2;
        const angle = p.phase + t * 8.0;
        const y = MUZZLE_LOCAL_Y + Math.sin(angle) * p.radius;
        const z = Math.cos(angle) * p.radius;
        return (
          <mesh key={idx} position={[xTravel, y, z]}>
            <octahedronGeometry args={[0.016, 0]} />
            <meshBasicMaterial
              color={idx % 2 === 0 ? "#00F0FF" : "#00E5FF"}
              transparent
              opacity={Math.min(1, pulse * 0.9)}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        );
      })}
    </group>
  );
};

const LASER_RAIL_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LASER_RAIL_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uCharge;
  varying vec2 vUv;

  void main() {
    // vUv.x = 0 at breech (core), 1 at muzzle -> +uTime pulls pulses inward toward the breech core
    float surge1 = pow(0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 15.0), 6.0);
    float surge2 = pow(0.5 + 0.5 * sin(vUv.x * 32.0 + uTime * 24.0 + 1.4), 10.0);
    float coreProximity = smoothstep(0.95, 0.0, vUv.x);

    vec3 cyan = vec3(0.0, 0.941, 1.0); // #00F0FF
    vec3 white = vec3(1.0, 1.0, 1.0);
    float intensity = (0.38 + 0.45 * coreProximity + 0.95 * surge1 + 0.75 * surge2) * (0.75 + 0.35 * uCharge);
    vec3 col = mix(cyan, white, clamp(surge1 * 0.65 + surge2 * 0.5, 0.0, 0.92));

    gl_FragColor = vec4(col * intensity, clamp(intensity * uOpacity, 0.0, 1.0));
  }
`;

/**
 * Builds a sharp, chamfered trapezoidal mechanical rifling fin swept along a 180° helix.
 * Uses unshared per-face vertices so Three.js computes crisp faceted metallic bevel normals.
 */
function buildChamferedRiflingFinGeometry(
  baseAngle: number,
  xStart: number,
  xEnd: number,
  wallRadius: number,
  finHeight: number,
  baseHalfWidth: number,
  topHalfWidth: number,
  totalTwist: number,
  segments: number,
): THREE.BufferGeometry {
  const positions: number[] = [];

  const sampleProfile = (u: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] => {
    const x = xStart + u * (xEnd - xStart);
    const angle = baseAngle + u * totalTwist;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const ty = cosA;
    const tz = -sinA;

    const rBase = wallRadius;
    const rTop = wallRadius - finHeight;

    const p0 = new THREE.Vector3(
      x,
      MUZZLE_LOCAL_Y + sinA * rBase - ty * baseHalfWidth,
      cosA * rBase - tz * baseHalfWidth,
    );
    const p1 = new THREE.Vector3(
      x,
      MUZZLE_LOCAL_Y + sinA * rTop - ty * topHalfWidth,
      cosA * rTop - tz * topHalfWidth,
    );
    const p2 = new THREE.Vector3(
      x,
      MUZZLE_LOCAL_Y + sinA * rTop + ty * topHalfWidth,
      cosA * rTop + tz * topHalfWidth,
    );
    const p3 = new THREE.Vector3(
      x,
      MUZZLE_LOCAL_Y + sinA * rBase + ty * baseHalfWidth,
      cosA * rBase + tz * baseHalfWidth,
    );
    return [p0, p1, p2, p3];
  };

  const pushQuad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
  ) => {
    positions.push(
      a.x, a.y, a.z,
      b.x, b.y, b.z,
      c.x, c.y, c.z,
      a.x, a.y, a.z,
      c.x, c.y, c.z,
      d.x, d.y, d.z,
    );
  };

  let prev = sampleProfile(0);
  for (let s = 1; s <= segments; s++) {
    const curr = sampleProfile(s / segments);
    // Left chamfer bevel
    pushQuad(prev[0], prev[1], curr[1], curr[0]);
    // Top machined land
    pushQuad(prev[1], prev[2], curr[2], curr[1]);
    // Right chamfer bevel
    pushQuad(prev[2], prev[3], curr[3], curr[2]);
    prev = curr;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

interface GunBarrelInteriorTunnelProps {
  frame: number;
  tunnelOpacity: number;
  chargePulse: number;
}

/**
 * High-contrast cyberpunk abyssal barrel bore (#000000 / #0B0D11) with:
 * - 8 chamfered dark titanium (#1A1D24) helical rifling fins
 * - 8 hairline Neon Cyan (#00F0FF) laser rails pulsing inward toward the breech
 * - Compact compressed HDR Cyan plasma nucleus framed by a dark contrast moat
 * - CNC-machined titanium aperture iris rims with radial detent lugs
 * Unmounts completely by f25 so f25..f44 renders solely the unmodified DigitalTriggerGun3D.
 */
const GunBarrelInteriorTunnel: React.FC<GunBarrelInteriorTunnelProps> = ({
  frame,
  tunnelOpacity,
  chargePulse,
}) => {
  const { finGeometries, laserRailGeometries } = useMemo(() => {
    const numGrooves = 8;
    const xStart = 0.08;
    const xEnd = 1.84;
    const wallRadius = 0.212;
    const finHeight = 0.024;
    const totalTwist = Math.PI; // 180° helical rifling twist

    const fins: THREE.BufferGeometry[] = [];
    const rails: THREE.BufferGeometry[] = [];

    for (let g = 0; g < numGrooves; g++) {
      const baseAngle = (g / numGrooves) * Math.PI * 2;
      fins.push(
        buildChamferedRiflingFinGeometry(
          baseAngle,
          xStart,
          xEnd,
          wallRadius,
          finHeight,
          0.02,
          0.0075,
          totalTwist,
          44,
        ),
      );

      // Recessed hairline Neon Cyan laser rail running along the spine of each titanium fin
      const railPts: THREE.Vector3[] = [];
      const railRadius = wallRadius - finHeight - 0.0018;
      const railSegs = 36;
      for (let s = 0; s <= railSegs; s++) {
        const u = s / railSegs;
        const x = xStart + u * (xEnd - xStart);
        const angle = baseAngle + u * totalTwist;
        railPts.push(
          new THREE.Vector3(
            x,
            MUZZLE_LOCAL_Y + Math.sin(angle) * railRadius,
            Math.cos(angle) * railRadius,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(railPts);
      rails.push(new THREE.TubeGeometry(curve, 56, 0.0032, 6, false));
    }

    return { finGeometries: fins, laserRailGeometries: rails };
  }, []);

  const laserRailMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 1 },
          uCharge: { value: 1 },
        },
        vertexShader: LASER_RAIL_VERTEX_SHADER,
        fragmentShader: LASER_RAIL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    laserRailMat.uniforms.uTime.value = frame / 30;
    laserRailMat.uniforms.uOpacity.value = tunnelOpacity;
    laserRailMat.uniforms.uCharge.value = chargePulse;
  }, [laserRailMat, frame, tunnelOpacity, chargePulse]);

  useEffect(() => {
    return () => {
      finGeometries.forEach((g) => g.dispose());
      laserRailGeometries.forEach((g) => g.dispose());
      laserRailMat.dispose();
    };
  }, [finGeometries, laserRailGeometries, laserRailMat]);

  const cncIrisLugs = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return {
          angle: a,
          y: MUZZLE_LOCAL_Y + Math.sin(a) * 0.194,
          z: Math.cos(a) * 0.194,
        };
      }),
    [],
  );

  if (tunnelOpacity <= 0.005) return null;

  const apertureXPositions = [0.34, 0.72, 1.1, 1.48, 1.78];
  const plasmaRingPositions = [0.16, 0.34, 0.54];

  return (
    <group name="GunBarrelInteriorTunnel">
      {/* Deep Abyssal (#05070A) inner bore wall — immune to external rim-light washout */}
      <mesh position={[0.96, MUZZLE_LOCAL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.215, 0.215, 1.84, 36, 1, true]} />
        <meshBasicMaterial
          color="#05070A"
          side={THREE.BackSide}
          transparent
          opacity={tunnelOpacity}
        />
      </mesh>

      {/* 8 Chamfered Dark Titanium (#1A1D24) Mechanical Rifling Fins */}
      {finGeometries.map((geo, idx) => (
        <mesh key={`fin-${idx}`} geometry={geo}>
          <meshPhysicalMaterial
            color="#1A1D24"
            metalness={0.96}
            roughness={0.12}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            envMapIntensity={1.15}
            side={THREE.DoubleSide}
            transparent
            opacity={tunnelOpacity}
          />
        </mesh>
      ))}

      {/* 8 Hairline Neon Cyan (#00F0FF) Laser Rails pulsing inward toward the core */}
      {laserRailGeometries.map((geo, idx) => (
        <mesh key={`rail-${idx}`} geometry={geo} material={laserRailMat} />
      ))}

      {/* Dark CNC-Machined Titanium Aperture Baffle Rings */}
      {apertureXPositions.map((ax, idx) => (
        <mesh
          key={`baffle-${idx}`}
          position={[ax, MUZZLE_LOCAL_Y, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <torusGeometry args={[0.204, 0.0085, 10, 36]} />
          <meshPhysicalMaterial
            color="#161A22"
            metalness={0.96}
            roughness={0.14}
            clearcoat={1.0}
            clearcoatRoughness={0.06}
            envMapIntensity={1.0}
            transparent
            opacity={tunnelOpacity}
          />
        </mesh>
      ))}

      {/* CNC Mechanical Aperture Iris Detent Lugs (x = 1.48 & 1.78) */}
      {[1.48, 1.78].map((irisX, ringIdx) => (
        <group key={`iris-${ringIdx}`} position={[irisX, 0, 0]}>
          {cncIrisLugs.map((lug, idx) => (
            <mesh
              key={idx}
              position={[0, lug.y, lug.z]}
              rotation={[lug.angle, 0, 0]}
            >
              <boxGeometry args={[0.022, 0.016, 0.026]} />
              <meshPhysicalMaterial
                color="#202632"
                metalness={0.96}
                roughness={0.12}
                clearcoat={1.0}
                envMapIntensity={1.25}
                transparent
                opacity={tunnelOpacity}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Subtle Razor-Thin Neon Cyan Muzzle Iris Accent */}
      <mesh
        position={[MUZZLE_LOCAL_X - 0.03, MUZZLE_LOCAL_Y, 0]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <ringGeometry args={[0.194, 0.202, 40]} />
        <meshBasicMaterial
          color="#00F0FF"
          side={THREE.DoubleSide}
          transparent
          opacity={tunnelOpacity * (0.25 + chargePulse * 0.25)}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Pure Void-Black (#000000) Abyssal Breech Backplate for Maximum HDR Contrast */}
      <mesh position={[0.04, MUZZLE_LOCAL_Y, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.22, 32]} />
        <meshBasicMaterial
          color="#000000"
          side={THREE.DoubleSide}
          transparent
          opacity={tunnelOpacity}
        />
      </mesh>

      {/* Compact Compressed Cyan (#00F0FF) Plasma Nucleus in Deep Abyss */}
      <group position={[0.1, MUZZLE_LOCAL_Y, 0]} name="BreechEnergyCore">
        {/* Obsidian containment collar creating a pitch-black contrast moat around the nucleus */}
        <mesh position={[0.01, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.088, 0.022, 12, 32]} />
          <meshStandardMaterial
            color="#05070A"
            metalness={0.95}
            roughness={0.22}
            envMapIntensity={0.2}
            transparent
            opacity={tunnelOpacity}
          />
        </mesh>

        {/* Pinpoint white-hot plasma singularity */}
        <mesh scale={[0.5, 1, 1]}>
          <sphereGeometry args={[0.012 + chargePulse * 0.004, 20, 20]} />
          <meshBasicMaterial
            color="#FFFFFF"
            toneMapped={false}
            transparent
            opacity={tunnelOpacity}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Compact compressed Cyan plasma nucleus (radius < 50% of previous) */}
        <mesh scale={[0.7, 1, 1]}>
          <sphereGeometry args={[0.024 + chargePulse * 0.007, 24, 24]} />
          <meshStandardMaterial
            color="#00F0FF"
            emissive="#00F0FF"
            emissiveIntensity={3.5 + chargePulse * 1.2}
            toneMapped={false}
            transparent
            opacity={Math.min(1, tunnelOpacity * 0.95)}
            depthWrite={false}
          />
        </mesh>

        {/* Tight HDR Cyan corona ring */}
        <mesh position={[0.015, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <ringGeometry args={[0.028, 0.044 + chargePulse * 0.008, 32]} />
          <meshBasicMaterial
            color="#00F0FF"
            side={THREE.DoubleSide}
            transparent
            opacity={Math.min(0.85, tunnelOpacity * (0.45 + chargePulse * 0.35))}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Razor-thin Cyan energy rings contracting inward into the breech core */}
        {plasmaRingPositions.map((rx, idx) => {
          const wave = 1.0 - ((frame * 0.085 + idx * 0.33) % 1.0);
          const ringX = rx * wave + 0.04;
          const ringScale = 0.28 + wave * 0.65;
          const ringAlpha = Math.sin(wave * Math.PI) * chargePulse * tunnelOpacity * 0.65;
          return (
            <mesh
              key={idx}
              position={[ringX, 0, 0]}
              rotation={[0, Math.PI / 2, 0]}
              scale={[ringScale, ringScale, 1]}
            >
              <ringGeometry args={[0.145, 0.151, 32]} />
              <meshBasicMaterial
                color="#00F0FF"
                side={THREE.DoubleSide}
                transparent
                opacity={ringAlpha}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          );
        })}
      </group>

      {/* Calibrated Low-Spill HDR Interior Lights (no washout, crisp specular glints only) */}
      <pointLight
        position={[0.2, MUZZLE_LOCAL_Y, 0]}
        color="#00F0FF"
        intensity={1.65 * chargePulse * tunnelOpacity}
        distance={1.5}
        decay={2.2}
      />
      <pointLight
        position={[1.55, MUZZLE_LOCAL_Y + 0.05, 0.04]}
        color="#8BA4B8"
        intensity={0.55 * tunnelOpacity}
        distance={1.6}
        decay={2.0}
      />
    </group>
  );
};

interface MuzzleExitLensFlashProps {
  intensity: number;
}

const MuzzleExitLensFlash: React.FC<MuzzleExitLensFlashProps> = ({
  intensity,
}) => {
  if (intensity <= 0.01) return null;

  const scale = 0.65 + (1 - intensity) * 1.4;
  return (
    <group
      position={[MUZZLE_LOCAL_X + 0.02, MUZZLE_LOCAL_Y, 0]}
      name="MuzzleExitLensFlash"
    >
      <mesh rotation={[0, Math.PI / 2, 0]} scale={[scale, scale, 1]}>
        <ringGeometry args={[0.14, 0.26, 24]} />
        <meshBasicMaterial
          color="#00F0FF"
          side={THREE.DoubleSide}
          transparent
          opacity={intensity * 0.75}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};

export const Act01GunBarrelIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [renderHandle] = useState(() =>
    delayRender("Act01GunBarrelIntro WebGL first-frame readiness"),
  );
  const handleWebGLReady = useMemo(
    () => () => continueRender(renderHandle),
    [renderHandle],
  );

  // Align deterministicTimeSec to 0.0 at LAST_FRAME (frame 44) so DigitalTriggerGun3D
  // floating oscillation & energy core rotation match Act01TriggerGunShot Frame 0 1:1.
  const alignedTimeSec = (frame - LAST_FRAME) / fps;

  // 1. 60Hz-feel Cyan Energy Charge (f0..f20 intense strobing -> f20..f44 converges to Act01TriggerGunShot f0 = 0.36)
  const chargeRamp = interpolate(frame, [0, 18, 22], [0.55, 1.25, 0.95], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // Avoid Nyquist aliasing of 60Hz @ 30fps (sin(4*pi*k)=0) with a crisp high-frequency strobe
  const strobeFlicker = 0.62 + 0.38 * Math.sin(frame * 2.75 + 0.6);
  const introChargePulse = chargeRamp * strobeFlicker;

  // Converge smoothly to exact Act01TriggerGunShot frame 0 values:
  // Act01TriggerGunShot f0: chargeBase = 0.45, flicker60Hz = 0.8 => chargeLevel = 0.36
  // Act01TriggerGunShot f0: barrelPlasmaIntensity = 0.55, phaseFrame = 0
  const settleT = interpolate(frame, [24, LAST_FRAME], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const chargeLevel = interpolate(settleT, [0, 1], [Math.min(1.15, introChargePulse * 0.85), 0.36]);
  const barrelPlasmaIntensity = interpolate(
    frame,
    [20, 26, LAST_FRAME],
    [0.0, 0.75, 0.55],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );
  // Phase frame converges cleanly to 0 at LAST_FRAME (frame 44)
  const plasmaPhaseFrame = frame >= LAST_FRAME ? 0 : frame - LAST_FRAME;

  // 2. Interior tunnel visibility & muzzle exit transition (f20..f25)
  const tunnelOpacity = interpolate(frame, [20, 22, 24], [1, 0.55, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const showGunModel = frame >= 22;
  const muzzleExitFlash = interpolate(frame, [20, 22, 24], [0, 0.9, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 3. Camera Trajectory:
  // - f0..f20: Interior barrel POV looking straight down the rifled bore toward the 60Hz Cyan breech core
  // - f20..f44: Rapid Spiral Pull-back (dolly out of muzzle) & 180° Orbit (Easing.out(Easing.cubic))
  // - f44: Exact 1:1 match with Act01TriggerGunShot Frame 0 ([0.85, 0.35, 3.65], lookAt [0, 0.05, 0], fov 34)
  const cameraState: IntroCameraState = useMemo(() => {
    const breechTarget = gunLocalToWorld(0.1, MUZZLE_LOCAL_Y, 0);

    if (frame <= 20) {
      const p0 = interpolate(frame, [0, 20], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.inOut(Easing.quad),
      });
      const camLocalX = interpolate(p0, [0, 1], [1.38, 1.62]);
      const position = gunLocalToWorld(camLocalX, MUZZLE_LOCAL_Y, 0);
      const fov = interpolate(p0, [0, 1], [52, 46]);
      // Start at 180° roll inside the symmetrical rifled bore, subtle twist building into the spiral exit
      const rollRad = Math.PI + p0 * (12 * DEG2RAD);

      return {
        position,
        lookAt: breechTarget,
        fov,
        near: 0.01,
        rollRad,
      };
    }

    const t = interpolate(frame, [20, LAST_FRAME], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });

    const p0 = gunLocalToWorld(1.62, MUZZLE_LOCAL_Y, 0);
    const p1: [number, number, number] = [0.95, -0.02, 0.55];
    const p2: [number, number, number] = [1.55, 0.18, 2.45];
    const position = evalCubicBezier3(t, p0, p1, p2, END_CAM_POS);

    const lookAt: [number, number, number] = [
      interpolate(t, [0, 1], [breechTarget[0], END_LOOK_AT[0]]),
      interpolate(t, [0, 1], [breechTarget[1], END_LOOK_AT[1]]),
      interpolate(t, [0, 1], [breechTarget[2], END_LOOK_AT[2]]),
    ];

    const fov = interpolate(t, [0, 1], [46, END_FOV]);
    // Unwind 180°+ spiral barrel-roll back to exact 0° upright at frame 44
    const rollRad = interpolate(t, [0, 1], [Math.PI + 12 * DEG2RAD, 0]);
    const near = frame >= 38 ? 0.05 : 0.01;

    return {
      position,
      lookAt,
      fov,
      near,
      rollRad,
    };
  }, [frame]);

  const shotOverride: GunShotOverride = useMemo(
    () => ({
      triggerPull: 0,
      chargeLevel,
      recoilZ: 0,
      recoilPitch: 0,
      boltSlideZ: 0,
    }),
    [chargeLevel],
  );

  return (
    <AbsoluteFill
      style={{
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        backgroundColor: "#000000",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          background: "#000000",
        }}
      >
        <Canvas
          shadows={STUDIO_CANVAS_CONFIG.shadows}
          dpr={1}
          resize={{ offsetSize: true }}
          gl={{
            alpha: false,
            antialias: true,
            preserveDrawingBuffer: true,
            toneMapping: STUDIO_CANVAS_CONFIG.gl.toneMapping,
            toneMappingExposure: 1.12,
          }}
          camera={{
            position: END_CAM_POS,
            fov: END_FOV,
            near: 0.01,
            far: 100,
          }}
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            background: "#000000",
          }}
        >
          <color attach="background" args={["#000000"]} />
          <IntroCamRig
            cameraState={cameraState}
            onWebGLReady={handleWebGLReady}
          />

          {/* Exact lighting rig from Act01TriggerGunShot.tsx (progress=0 matches Frame 0 1:1) */}
          <StudioLightingRig
            progress={0}
            accentColor="#00F0FF"
            intensityMultiplier={1.15}
            enableStudioEnvironment
            environmentIntensity={0.9}
          />

          <directionalLight
            position={[-2.5, 3.5, 4.0]}
            intensity={1.6}
            color="#E0E5EC"
          />
          <pointLight
            position={[-0.6, 0.2, 1.4]}
            intensity={1.4}
            color="#00E5FF"
            distance={6}
          />

          {/* Bottom-left scaled & tilted Gun Rig (1:1 with Act01TriggerGunShot.tsx) */}
          <group
            position={GUN_POSITION}
            rotation={[0, 0, GUN_TILT_Z]}
            scale={GUN_SCALE}
          >
            {/* Interior rifled chrome & glass barrel bore (f0..f25) */}
            <GunBarrelInteriorTunnel
              frame={frame}
              tunnelOpacity={tunnelOpacity}
              chargePulse={introChargePulse}
            />

            {/* Muzzle optical glass crossing flash (f20..f24) */}
            <MuzzleExitLensFlash intensity={muzzleExitFlash} />

            {/* Unmodified DigitalTriggerGun3D revealed upon muzzle exit (f21..f44) */}
            <group visible={showGunModel}>
              <DigitalTriggerGun3D
                position={[0, 0, 0]}
                rotation={[0, -Math.PI / 2, 0]}
                accentColor="#00F0FF"
                triggerColor="#E0E5EC"
                shellOpacity={0.95}
                floating
                interactive={false}
                deterministicTimeSec={alignedTimeSec}
                hideInternalProjectile
                shotOverride={shotOverride}
              />

              <BarrelPlasmaCharge
                phaseFrame={plasmaPhaseFrame}
                chargeIntensity={barrelPlasmaIntensity}
              />
            </group>
          </group>
        </Canvas>
      </div>
    </AbsoluteFill>
  );
};

export default Act01GunBarrelIntro;
