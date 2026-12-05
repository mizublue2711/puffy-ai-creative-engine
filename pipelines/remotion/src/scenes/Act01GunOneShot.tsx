import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import {
  AbsoluteFill,
  Easing,
  continueRender,
  delayRender,
  interpolate,
  spring,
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
export const ACT01_GUN_ONESHOT_FRAMES = 170;
const DEG2RAD = Math.PI / 180;
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Exact 1:1 gun rig constants aligned with HyperFrames trigger button (680, 680) & CAD laser (430, 706)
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

const [MUZZLE_WORLD_X, MUZZLE_WORLD_Y] = gunLocalToWorld(
  MUZZLE_LOCAL_X,
  MUZZLE_LOCAL_Y,
  0,
);

// Heroic 3/4 lock framing (Phase 3: f115 -> f145)
const LOCK_CAM_POS: [number, number, number] = [0.85, 0.35, 3.65];
const LOCK_LOOK_AT: [number, number, number] = [0.0, 0.05, 0.0];
const LOCK_FOV = 34;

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

interface OneShotCameraState {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  near: number;
  rollRad: number;
}

const OneShotCamRig: React.FC<{
  cameraState: OneShotCameraState;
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
    float surge1 = pow(0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 15.0), 6.0);
    float surge2 = pow(0.5 + 0.5 * sin(vUv.x * 32.0 + uTime * 24.0 + 1.4), 10.0);
    float coreProximity = smoothstep(0.95, 0.0, vUv.x);

    vec3 cyan = vec3(0.0, 0.941, 1.0);
    vec3 white = vec3(1.0, 1.0, 1.0);
    float intensity = (0.38 + 0.45 * coreProximity + 0.95 * surge1 + 0.75 * surge2) * (0.75 + 0.35 * uCharge);
    vec3 col = mix(cyan, white, clamp(surge1 * 0.65 + surge2 * 0.5, 0.0, 0.92));

    gl_FragColor = vec4(col * intensity, clamp(intensity * uOpacity, 0.0, 1.0));
  }
`;

const TRAIL_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPosition.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const TRAIL_FRAGMENT_SHADER = `
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    float axial = clamp(vUv.y, 0.0, 1.0);
    float tailFade = smoothstep(0.0, 0.85, axial);
    float frontFeather = smoothstep(1.0, 0.90, axial);
    float coreGrad = tailFade * frontFeather;
    float tipHot = smoothstep(0.68, 0.94, axial);

    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 1.5);
    float ripple = 0.88 + 0.12 * sin(axial * 32.0 - uTime * 28.0);

    vec3 cyan = vec3(0.0, 0.941, 1.0);
    vec3 white = vec3(1.0, 1.0, 1.0);
    vec3 col = mix(cyan, white, tipHot * 0.88);

    float alpha = pow(coreGrad, 1.45) * fresnel * ripple * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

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

  const sampleProfile = (
    u: number,
  ): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] => {
    const x = xStart + u * (xEnd - xStart);
    const angle = baseAngle + u * totalTwist;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const ty = cosA;
    const tz = -sinA;

    const rBase = wallRadius;
    const rTop = wallRadius - finHeight;

    return [
      new THREE.Vector3(
        x,
        MUZZLE_LOCAL_Y + sinA * rBase - ty * baseHalfWidth,
        cosA * rBase - tz * baseHalfWidth,
      ),
      new THREE.Vector3(
        x,
        MUZZLE_LOCAL_Y + sinA * rTop - ty * topHalfWidth,
        cosA * rTop - tz * topHalfWidth,
      ),
      new THREE.Vector3(
        x,
        MUZZLE_LOCAL_Y + sinA * rTop + ty * topHalfWidth,
        cosA * rTop + tz * topHalfWidth,
      ),
      new THREE.Vector3(
        x,
        MUZZLE_LOCAL_Y + sinA * rBase + ty * baseHalfWidth,
        cosA * rBase + tz * baseHalfWidth,
      ),
    ];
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
    pushQuad(prev[0], prev[1], curr[1], curr[0]);
    pushQuad(prev[1], prev[2], curr[2], curr[1]);
    pushQuad(prev[2], prev[3], curr[3], curr[2]);
    prev = curr;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

const GunBarrelInteriorTunnel: React.FC<{
  frame: number;
  tunnelOpacity: number;
  chargePulse: number;
}> = ({ frame, tunnelOpacity, chargePulse }) => {
  const { finGeometries, laserRailGeometries } = useMemo(() => {
    const numGrooves = 8;
    const xStart = 0.08;
    const xEnd = 1.84;
    const wallRadius = 0.212;
    const finHeight = 0.024;
    const totalTwist = Math.PI;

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
      <mesh position={[0.96, MUZZLE_LOCAL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.215, 0.215, 1.84, 36, 1, true]} />
        <meshBasicMaterial
          color="#05070A"
          side={THREE.BackSide}
          transparent
          opacity={tunnelOpacity}
        />
      </mesh>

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

      {laserRailGeometries.map((geo, idx) => (
        <mesh key={`rail-${idx}`} geometry={geo} material={laserRailMat} />
      ))}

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

      <mesh position={[0.04, MUZZLE_LOCAL_Y, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.22, 32]} />
        <meshBasicMaterial
          color="#000000"
          side={THREE.DoubleSide}
          transparent
          opacity={tunnelOpacity}
        />
      </mesh>

      <group position={[0.1, MUZZLE_LOCAL_Y, 0]} name="BreechEnergyCore">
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

        {plasmaRingPositions.map((rx, idx) => {
          const wave = 1.0 - ((frame * 0.085 + idx * 0.33) % 1.0);
          const ringX = rx * wave + 0.04;
          const ringScale = 0.28 + wave * 0.65;
          const ringAlpha =
            Math.sin(wave * Math.PI) * chargePulse * tunnelOpacity * 0.65;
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

const MuzzleExitLensFlash: React.FC<{ intensity: number }> = ({ intensity }) => {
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

const BarrelPlasmaCharge: React.FC<{
  frame: number;
  chargeIntensity: number;
}> = ({ frame, chargeIntensity }) => {
  const flicker = 0.68 + 0.32 * Math.sin(frame * 2.4 + 0.3);
  const pulse = chargeIntensity * flicker;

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
        const t = frame / 30;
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

const CyanMuzzleFlash: React.FC<{ intensity: number }> = ({ intensity }) => {
  if (intensity <= 0.01) return null;

  const ringScale = 0.55 + (1 - intensity) * 2.2;

  return (
    <group
      position={[MUZZLE_LOCAL_X, MUZZLE_LOCAL_Y, 0]}
      name="CyanMuzzleFlash"
    >
      <pointLight
        color="#00F0FF"
        intensity={18 * intensity}
        distance={6}
        decay={2}
      />

      <mesh rotation={[0, Math.PI / 2, 0]} scale={[ringScale, ringScale, 1]}>
        <ringGeometry args={[0.08, 0.26, 16]} />
        <meshBasicMaterial
          color="#00F0FF"
          side={THREE.DoubleSide}
          transparent
          opacity={intensity * 0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <mesh position={[0.24, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry
          args={[
            0.16 * intensity,
            0.65 * (0.5 + intensity * 0.5),
            12,
            1,
            true,
          ]}
        />
        <meshBasicMaterial
          color="#FFFFFF"
          side={THREE.DoubleSide}
          transparent
          opacity={intensity * 0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <mesh position={[0.32, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.28 * intensity, 0.95, 16, 1, true]} />
        <meshBasicMaterial
          color="#00E5FF"
          side={THREE.DoubleSide}
          transparent
          opacity={intensity * 0.65}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};

const SlowMoDiamondBullet: React.FC<{
  position: [number, number, number];
  tiltZ: number;
  spinRad: number;
  trailLength: number;
  trailOpacity: number;
  timeSec: number;
  visible: boolean;
}> = ({
  position,
  tiltZ,
  spinRad,
  trailLength,
  trailOpacity,
  timeSec,
  visible,
}) => {
  const trailMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: TRAIL_VERTEX_SHADER,
        fragmentShader: TRAIL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    trailMat.uniforms.uOpacity.value = trailOpacity;
    trailMat.uniforms.uTime.value = timeSec;
  }, [trailMat, trailOpacity, timeSec]);

  useEffect(() => {
    return () => trailMat.dispose();
  }, [trailMat]);

  if (!visible) return null;

  return (
    <group
      position={position}
      rotation={[0, 0, tiltZ]}
      scale={0.54}
      name="SlowMoDiamondBullet"
    >
      <group rotation={[spinRad, 0, 0]}>
        <mesh rotation={[0, -Math.PI / 2, 0]} scale={[0.72, 0.72, 1.9]}>
          <octahedronGeometry args={[0.15, 0]} />
          <meshPhysicalMaterial
            color="#FFFFFF"
            transmission={0.96}
            transparent
            opacity={1}
            ior={2.42}
            dispersion={0.08}
            roughness={0.02}
            metalness={0.0}
            thickness={0.7}
            clearcoat={1.0}
            envMapIntensity={2.8}
          />
        </mesh>

        <mesh rotation={[0, Math.PI / 2, 0]}>
          <ringGeometry args={[0.095, 0.115, 8]} />
          <meshBasicMaterial
            color="#00F0FF"
            side={THREE.DoubleSide}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {trailLength > 0.05 && (
        <group position={[-trailLength * 0.5 - 0.1, 0, 0]}>
          <mesh rotation={[0, 0, -Math.PI / 2]} material={trailMat}>
            <cylinderGeometry args={[0.078, 0.01, trailLength, 20, 1, true]} />
          </mesh>

          <mesh rotation={[0, 0, -Math.PI / 2]} material={trailMat}>
            <cylinderGeometry
              args={[0.14, 0.018, trailLength * 0.94, 16, 1, true]}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};

/**
 * Act01GunOneShot (170 frames @ 30fps, 1920x1080)
 * Continuous 5-phase 3D One-Shot eliminating Seam 0 and locking trigger causality at Frame 145:
 * - Phase 1 (f0..f75):   Helical spiral pull-back inside dark titanium rifled barrel bore
 * - Phase 2 (f75..f115): Muzzle exit & smooth cubic Bezier 3/4 arc swoop
 * - Phase 3 (f115..f145): Heroic 3/4 camera lock + peak Cyan plasma charging state
 * - Phase 4 (f145):       EXACT TRIGGER CLICK -> triggerPull=1.0, recoil kick, Muzzle Flash, Diamond Bullet launch
 * - Phase 5 (f145..f170): Bullet Chase Cam + high-speed +X Whip-Pan into Scene 2 n8n Pipeline Canvas
 */
export const Act01GunOneShot: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;

  const [renderHandle] = useState(() =>
    delayRender("Act01GunOneShot WebGL first-frame readiness"),
  );
  const handleWebGLReady = useMemo(
    () => () => continueRender(renderHandle),
    [renderHandle],
  );

  // 1. Interior tunnel & muzzle exit (f0..f83)
  const tunnelOpacity = interpolate(frame, [75, 79, 83], [1, 0.5, 0], CLAMP);
  const showGunModel = frame >= 76;
  const muzzleExitFlash = interpolate(frame, [75, 78, 82], [0, 0.9, 0], CLAMP);

  // 2. Energy Charge state across all 170 frames (ramps to max during Phase 3 f115..f145)
  const strobeFlicker = 0.72 + 0.28 * Math.sin(frame * 2.75 + 0.6);
  const introChargePulse =
    interpolate(frame, [0, 45, 75], [0.55, 1.0, 1.2], CLAMP) * strobeFlicker;

  const chargeBase = interpolate(
    frame,
    [75, 115, 140, 145, 158],
    [0.45, 0.65, 1.15, 1.38, 0.28],
    CLAMP,
  );
  const chargeLevel = chargeBase * (0.82 + 0.18 * Math.sin(frame * 2.5));

  const barrelPlasmaIntensity = interpolate(
    frame,
    [76, 90, 115, 142, 146, 155],
    [0.0, 0.45, 0.65, 1.0, 0.85, 0.0],
    CLAMP,
  );

  // 3. Exact Causality at Frame 145: Trigger Pull, Recoil, Muzzle Flash
  const triggerPull = interpolate(
    frame,
    [142, 145, 149, 162],
    [0, 1.0, 0.9, 0],
    CLAMP,
  );

  const recoilRaw =
    frame >= 145
      ? spring({
          frame: frame - 144,
          fps,
          config: { stiffness: 380, damping: 14, mass: 1 },
        })
      : 0;
  const recoilDecay = interpolate(frame, [144, 147, 168], [0, 1, 0], {
    ...CLAMP,
    easing: Easing.out(Easing.quad),
  });
  const recoilImpulse = recoilRaw * recoilDecay;
  const recoilBackZ = 0.24 * recoilImpulse;
  const recoilPitchRad = 5.0 * DEG2RAD * recoilImpulse;

  const muzzleFlashIntensity = interpolate(
    frame,
    [144, 145, 147, 152],
    [0, 1.0, 0.8, 0],
    CLAMP,
  );

  // 4. Diamond Bullet launch at exact Frame 145 -> Bullet Chase & Whip-Pan (f145..f170)
  const bulletVisible = frame >= 145;
  const bulletDist = useMemo(() => {
    if (frame < 145) return -0.35;
    if (frame <= 158) {
      return interpolate(frame, [145, 158], [0.18, 4.2], {
        ...CLAMP,
        easing: Easing.out(Easing.quad),
      });
    }
    return interpolate(frame, [158, 169], [4.2, 15.5], {
      ...CLAMP,
      easing: Easing.in(Easing.cubic),
    });
  }, [frame]);

  const bulletPos: [number, number, number] = [
    MUZZLE_WORLD_X + bulletDist * COS_TILT,
    MUZZLE_WORLD_Y + bulletDist * SIN_TILT,
    0,
  ];

  const bulletSpinRad = interpolate(
    frame,
    [145, 158, 169],
    [0, Math.PI * 4.0, Math.PI * 8.0],
    CLAMP,
  );
  const trailLength = interpolate(
    frame,
    [145, 150, 158, 169],
    [0.55, 2.2, 2.8, 4.8],
    CLAMP,
  );
  const trailOpacity = interpolate(
    frame,
    [145, 147, 158, 169],
    [0.85, 0.98, 0.95, 1.0],
    CLAMP,
  );

  // 5. Continuous 5-Phase 3D Camera Trajectory (f0 -> f170)
  const cameraState: OneShotCameraState = useMemo(() => {
    const breechTarget = gunLocalToWorld(0.1, MUZZLE_LOCAL_Y, 0);

    // Phase 1 (f0 -> f75): Barrel Spiral pull-back inside rifling grooves
    if (frame <= 75) {
      const p1 = interpolate(frame, [0, 75], [0, 1], {
        ...CLAMP,
        easing: Easing.inOut(Easing.quad),
      });
      const camLocalX = interpolate(p1, [0, 1], [1.08, 1.66]);
      return {
        position: gunLocalToWorld(camLocalX, MUZZLE_LOCAL_Y, 0),
        lookAt: breechTarget,
        fov: interpolate(p1, [0, 1], [54, 46]),
        near: 0.01,
        rollRad: Math.PI + p1 * (36 * DEG2RAD),
      };
    }

    // Phase 2 (f75 -> f115): Exit muzzle & smooth 3/4 cubic Bezier arc swoop
    if (frame <= 115) {
      const t = interpolate(frame, [75, 115], [0, 1], {
        ...CLAMP,
        easing: Easing.inOut(Easing.cubic),
      });
      const p0 = gunLocalToWorld(1.66, MUZZLE_LOCAL_Y, 0);
      const p1: [number, number, number] = [1.05, -0.02, 0.65];
      const p2: [number, number, number] = [1.6, 0.22, 2.55];
      return {
        position: evalCubicBezier3(t, p0, p1, p2, LOCK_CAM_POS),
        lookAt: [
          interpolate(t, [0, 1], [breechTarget[0], LOCK_LOOK_AT[0]]),
          interpolate(t, [0, 1], [breechTarget[1], LOCK_LOOK_AT[1]]),
          interpolate(t, [0, 1], [breechTarget[2], LOCK_LOOK_AT[2]]),
        ],
        fov: interpolate(t, [0, 1], [46, LOCK_FOV]),
        near: frame >= 100 ? 0.05 : 0.01,
        rollRad: interpolate(t, [0, 1], [Math.PI + 36 * DEG2RAD, 0]),
      };
    }

    // Phase 3 & Phase 4 impact (f115 -> f146): Heroic 3/4 camera lock
    if (frame <= 146) {
      return {
        position: LOCK_CAM_POS,
        lookAt: LOCK_LOOK_AT,
        fov: LOCK_FOV,
        near: 0.05,
        rollRad: 0,
      };
    }

    // Phase 5a (f146 -> f158): Bullet Chase Cam accelerating onto diamond bullet
    if (frame <= 158) {
      const followT = interpolate(frame, [146, 158], [0, 1], {
        ...CLAMP,
        easing: Easing.out(Easing.quad),
      });
      const targetCamX = Math.max(LOCK_CAM_POS[0], bulletPos[0] - 0.25);
      return {
        position: [
          interpolate(followT, [0, 1], [LOCK_CAM_POS[0], targetCamX]),
          interpolate(followT, [0, 1], [LOCK_CAM_POS[1], bulletPos[1] + 0.12]),
          interpolate(followT, [0, 1], [LOCK_CAM_POS[2], 2.75]),
        ],
        lookAt: [
          interpolate(followT, [0, 1], [LOCK_LOOK_AT[0], bulletPos[0] - 0.2]),
          interpolate(followT, [0, 1], [LOCK_LOOK_AT[1], bulletPos[1]]),
          0,
        ],
        fov: LOCK_FOV,
        near: 0.05,
        rollRad: 0,
      };
    }

    // Phase 5b (f158 -> f170): High-speed +X Whip-Pan chasing diamond bullet into Scene 2
    const whipT = interpolate(frame, [158, 169], [0, 1], {
      ...CLAMP,
      easing: Easing.in(Easing.cubic),
    });
    const f158BulletX = MUZZLE_WORLD_X + 4.2 * COS_TILT;
    const f158BulletY = MUZZLE_WORLD_Y + 4.2 * SIN_TILT;
    const startX = Math.max(LOCK_CAM_POS[0], f158BulletX - 0.25);
    const startLookX = f158BulletX - 0.2;

    return {
      position: [
        interpolate(whipT, [0, 1], [startX, 13.8]),
        f158BulletY + 0.12,
        2.75,
      ],
      lookAt: [
        interpolate(whipT, [0, 1], [startLookX, 15.2]),
        f158BulletY,
        0,
      ],
      fov: interpolate(whipT, [0, 1], [LOCK_FOV, 39]),
      near: 0.05,
      rollRad: 0,
    };
  }, [frame, bulletPos]);

  // Directional horizontal Whip-Pan motion blur (f158..f170)
  const whipBlurPx = interpolate(frame, [158, 164, 169], [0, 16, 36], CLAMP);

  const shotOverride: GunShotOverride = useMemo(
    () => ({
      triggerPull,
      chargeLevel,
      recoilZ: recoilBackZ,
      recoilPitch: recoilPitchRad,
      boltSlideZ: recoilBackZ * 0.75,
    }),
    [triggerPull, chargeLevel, recoilBackZ, recoilPitchRad],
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
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <filter id="oneShotWhipBlur">
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={`${whipBlurPx.toFixed(2)} 0`}
            />
          </filter>
        </defs>
      </svg>

      <div
        style={{
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          background: "#000000",
          filter: whipBlurPx > 0.2 ? "url(#oneShotWhipBlur)" : "none",
          transform: whipBlurPx > 0.2 ? "scaleX(1.03)" : "none",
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
            position: LOCK_CAM_POS,
            fov: LOCK_FOV,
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
          <OneShotCamRig
            cameraState={cameraState}
            onWebGLReady={handleWebGLReady}
          />

          <StudioLightingRig
            progress={frame / ACT01_GUN_ONESHOT_FRAMES}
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

          <group
            position={GUN_POSITION}
            rotation={[0, 0, GUN_TILT_Z]}
            scale={GUN_SCALE}
          >
            <GunBarrelInteriorTunnel
              frame={frame}
              tunnelOpacity={tunnelOpacity}
              chargePulse={introChargePulse}
            />

            <MuzzleExitLensFlash intensity={muzzleExitFlash} />

            <group visible={showGunModel}>
              <DigitalTriggerGun3D
                position={[0, 0, 0]}
                rotation={[0, -Math.PI / 2, 0]}
                accentColor="#00F0FF"
                triggerColor="#E0E5EC"
                shellOpacity={0.95}
                floating
                interactive={false}
                deterministicTimeSec={timeSec}
                hideInternalProjectile
                shotOverride={shotOverride}
              />

              <BarrelPlasmaCharge
                frame={frame}
                chargeIntensity={barrelPlasmaIntensity}
              />

              <CyanMuzzleFlash intensity={muzzleFlashIntensity} />
            </group>
          </group>

          <SlowMoDiamondBullet
            position={bulletPos}
            tiltZ={GUN_TILT_Z}
            spinRad={bulletSpinRad}
            trailLength={trailLength}
            trailOpacity={trailOpacity}
            timeSec={timeSec}
            visible={bulletVisible}
          />
        </Canvas>
      </div>
    </AbsoluteFill>
  );
};

export default Act01GunOneShot;
