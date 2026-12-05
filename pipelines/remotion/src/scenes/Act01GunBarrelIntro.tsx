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

interface GunBarrelInteriorTunnelProps {
  frame: number;
  tunnelOpacity: number;
  chargePulse: number;
}

/**
 * High-detail hollow optical-glass & silver-chrome (#E0E5EC) rifled barrel bore
 * with 60Hz Cyan (#00F0FF) breech energy charging for the interior POV (f0..f25).
 * Unmounts completely by f26 so f26..f44 renders solely the unmodified DigitalTriggerGun3D.
 */
const GunBarrelInteriorTunnel: React.FC<GunBarrelInteriorTunnelProps> = ({
  frame,
  tunnelOpacity,
  chargePulse,
}) => {
  const riflingGeometries = useMemo(() => {
    const numGrooves = 8;
    const xStart = 0.08;
    const xEnd = 1.84;
    const radius = 0.19;
    const totalTwist = Math.PI; // 180° helical rifling twist
    const segments = 32;

    return Array.from({ length: numGrooves }, (_, g) => {
      const baseAngle = (g / numGrooves) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= segments; s++) {
        const u = s / segments;
        const x = xStart + u * (xEnd - xStart);
        const angle = baseAngle + u * totalTwist;
        pts.push(
          new THREE.Vector3(
            x,
            MUZZLE_LOCAL_Y + Math.sin(angle) * radius,
            Math.cos(angle) * radius,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(curve, 48, 0.012, 8, false);
    });
  }, []);

  useEffect(() => {
    return () => {
      riflingGeometries.forEach((g) => g.dispose());
    };
  }, [riflingGeometries]);

  if (tunnelOpacity <= 0.005) return null;

  const apertureXPositions = [0.32, 0.68, 1.04, 1.4, 1.76];
  const plasmaRingPositions = [0.18, 0.36, 0.56];

  return (
    <group name="GunBarrelInteriorTunnel">
      {/* Optical glass inner bore sleeve reflecting Cyan breech light */}
      <mesh position={[0.96, MUZZLE_LOCAL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.215, 0.215, 1.84, 32, 1, true]} />
        <meshPhysicalMaterial
          color="#0a1622"
          metalness={0.25}
          roughness={0.06}
          clearcoat={1.0}
          clearcoatRoughness={0.03}
          envMapIntensity={1.8}
          side={THREE.BackSide}
          transparent
          opacity={tunnelOpacity * 0.94}
        />
      </mesh>

      {/* Outer translucent glass barrel rim */}
      <mesh position={[0.96, MUZZLE_LOCAL_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.235, 0.235, 1.84, 24, 1, true]} />
        <meshPhysicalMaterial
          color="#c8f4ff"
          metalness={0.1}
          roughness={0.08}
          clearcoat={1.0}
          side={THREE.DoubleSide}
          transparent
          opacity={tunnelOpacity * 0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 8 Helical Silver-Chrome (#E0E5EC) Rifling Grooves */}
      {riflingGeometries.map((geo, idx) => (
        <mesh key={idx} geometry={geo}>
          <meshPhysicalMaterial
            color="#E0E5EC"
            metalness={0.95}
            roughness={0.14}
            clearcoat={1.0}
            clearcoatRoughness={0.06}
            envMapIntensity={2.2}
            transparent
            opacity={tunnelOpacity}
          />
        </mesh>
      ))}

      {/* Precision Silver-Chrome Bore Aperture Rings */}
      {apertureXPositions.map((ax, idx) => (
        <mesh
          key={idx}
          position={[ax, MUZZLE_LOCAL_Y, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <torusGeometry args={[0.198, 0.01, 12, 32]} />
          <meshPhysicalMaterial
            color="#E0E5EC"
            metalness={0.94}
            roughness={0.16}
            clearcoat={1.0}
            transparent
            opacity={tunnelOpacity}
          />
        </mesh>
      ))}

      {/* Optical Glass Muzzle Lens Ring */}
      <mesh
        position={[MUZZLE_LOCAL_X - 0.03, MUZZLE_LOCAL_Y, 0]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <ringGeometry args={[0.168, 0.212, 36]} />
        <meshBasicMaterial
          color="#00F0FF"
          side={THREE.DoubleSide}
          transparent
          opacity={tunnelOpacity * (0.28 + chargePulse * 0.35)}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Breech Backplate (Dark gunmetal sealing the rear of the bore) */}
      <mesh position={[0.04, MUZZLE_LOCAL_Y, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.22, 32]} />
        <meshStandardMaterial
          color="#070a10"
          metalness={0.9}
          roughness={0.25}
          side={THREE.DoubleSide}
          transparent
          opacity={tunnelOpacity}
        />
      </mesh>

      {/* 60Hz Cyan (#00F0FF) Breech Energy Charging Core */}
      <group position={[0.11, MUZZLE_LOCAL_Y, 0]} name="BreechEnergyCore">
        {/* Hot white-cyan core sphere */}
        <mesh scale={[0.6, 1, 1]}>
          <sphereGeometry args={[0.065 + chargePulse * 0.035, 20, 20]} />
          <meshBasicMaterial
            color="#FFFFFF"
            transparent
            opacity={Math.min(1, tunnelOpacity * (0.55 + chargePulse * 0.45))}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Outer Cyan plasma bloom */}
        <mesh scale={[0.85, 1.35, 1.35]}>
          <sphereGeometry args={[0.11 + chargePulse * 0.045, 20, 20]} />
          <meshBasicMaterial
            color="#00F0FF"
            transparent
            opacity={Math.min(0.95, tunnelOpacity * (0.4 + chargePulse * 0.55))}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Expanding Cyan charge rings pulsing along the bore */}
        {plasmaRingPositions.map((rx, idx) => {
          const wave = ((frame * 0.09 + idx * 0.33) % 1.0);
          const ringX = rx + wave * 0.45;
          const ringScale = 0.55 + wave * 0.65;
          const ringAlpha = (1 - wave) * chargePulse * tunnelOpacity * 0.85;
          return (
            <mesh
              key={idx}
              position={[ringX, 0, 0]}
              rotation={[0, Math.PI / 2, 0]}
              scale={[ringScale, ringScale, 1]}
            >
              <ringGeometry args={[0.09, 0.135, 24]} />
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

      {/* Interior Dynamic Lights illuminating silver-chrome rifling & glass walls */}
      <pointLight
        position={[0.24, MUZZLE_LOCAL_Y, 0]}
        color="#00F0FF"
        intensity={10.5 * chargePulse * tunnelOpacity}
        distance={3.5}
        decay={2}
      />
      <pointLight
        position={[0.92, MUZZLE_LOCAL_Y + 0.04, 0.02]}
        color="#00F0FF"
        intensity={4.2 * chargePulse * tunnelOpacity}
        distance={2.8}
        decay={2}
      />
      <pointLight
        position={[1.45, MUZZLE_LOCAL_Y - 0.03, -0.02]}
        color="#E0E5EC"
        intensity={3.0 * tunnelOpacity}
        distance={2.4}
        decay={2}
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
