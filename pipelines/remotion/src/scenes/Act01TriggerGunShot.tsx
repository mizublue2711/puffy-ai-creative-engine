import React, { useEffect, useMemo } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import {
  AbsoluteFill,
  Easing,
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
const DEG2RAD = Math.PI / 180;

// Gun mounted at left-center, pointing +X (local -Z rotated -90deg around Y)
const GUN_POSITION: [number, number, number] = [-0.35, 0.37, 0];
const GUN_ROTATION: [number, number, number] = [0, -Math.PI / 2, 0];
const MUZZLE_WORLD_X = 1.5; // -0.35 + 1.85
const MUZZLE_WORLD_Y = 0.4; // 0.37 + 0.03

const START_CAM_POS: [number, number, number] = [2.1, 0.65, 2.85];
const START_LOOK_AT: [number, number, number] = [0.35, 0.4, 0.0];
const START_FOV = 32;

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
    // vUv.y = 1.0 at bullet tip (front), 0.0 at trailing tail
    float axial = clamp(vUv.y, 0.0, 1.0);
    float tailFade = smoothstep(0.0, 0.85, axial);
    float frontFeather = smoothstep(1.0, 0.90, axial);
    float coreGrad = tailFade * frontFeather;
    float tipHot = smoothstep(0.68, 0.94, axial);

    // Soft aerodynamic edge falloff
    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 1.5);

    // Subtle high-speed plasma ripple along trail
    float ripple = 0.88 + 0.12 * sin(axial * 32.0 - uTime * 28.0);

    vec3 cyan = vec3(0.0, 0.941, 1.0);   // #00F0FF
    vec3 white = vec3(1.0, 1.0, 1.0);    // #FFFFFF
    vec3 col = mix(cyan, white, tipHot * 0.88);

    float alpha = pow(coreGrad, 1.45) * fresnel * ripple * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

const BG_GRID_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BG_GRID_FRAGMENT = `
  uniform float uCameraX;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    float radial = 1.0 - smoothstep(0.1, 0.85, length(uv - vec2(0.5, 0.5)));
    float gx = abs(fract((uv.x * 24.0) + uCameraX * 0.35) - 0.5);
    float gy = abs(fract(uv.y * 14.0) - 0.5);
    float line = (1.0 - smoothstep(0.0, 0.035, gx)) + (1.0 - smoothstep(0.0, 0.035, gy));
    vec3 base = vec3(0.02, 0.028, 0.042);
    vec3 cyan = vec3(0.0, 0.941, 1.0);
    vec3 col = base + cyan * line * 0.055 * radial;
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface CameraState {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

const BulletCamRig: React.FC<{ cameraState: CameraState }> = ({
  cameraState,
}) => {
  const { camera, gl } = useThree();

  useEffect(() => {
    gl.setPixelRatio(1);
    gl.setSize(CANVAS_WIDTH, CANVAS_HEIGHT, false);
  }, [gl]);

  useEffect(() => {
    camera.position.set(...cameraState.position);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = CANVAS_WIDTH / CANVAS_HEIGHT;
      camera.fov = cameraState.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(...cameraState.lookAt);
  }, [camera, cameraState]);

  return null;
};

interface BarrelPlasmaChargeProps {
  frame: number;
  chargeIntensity: number;
}

/**
 * 60Hz Cyan (#00F0FF / #00E5FF) plasma charge filaments & particles inside the glass barrel (f0..f46).
 */
const BarrelPlasmaCharge: React.FC<BarrelPlasmaChargeProps> = ({
  frame,
  chargeIntensity,
}) => {
  const flicker60Hz = 0.65 + 0.35 * Math.sin((frame / 30) * Math.PI * 2 * 60);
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
      {/* Core plasma conduit along the glass barrel (+X) */}
      <mesh position={[0.55, MUZZLE_WORLD_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.024, 0.036, 1.55, 12]} />
        <meshBasicMaterial
          color="#00F0FF"
          transparent
          opacity={Math.min(0.95, 0.35 + pulse * 0.6)}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Secondary high-frequency plasma arc */}
      <mesh position={[0.62, MUZZLE_WORLD_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.01, 0.016, 1.48, 8]} />
        <meshBasicMaterial
          color="#FFFFFF"
          transparent
          opacity={Math.min(0.9, pulse * 0.75)}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Orbiting Cyan plasma charge motes inside barrel */}
      {particles.map((p, idx) => {
        const t = frame / 30;
        const xTravel = ((p.offsetX + t * p.speed) % 1.5) - 0.15;
        const angle = p.phase + t * 8.0;
        const y = MUZZLE_WORLD_Y + Math.sin(angle) * p.radius;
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

interface MuzzleFlashProps {
  intensity: number;
}

const CyanMuzzleFlash: React.FC<MuzzleFlashProps> = ({ intensity }) => {
  if (intensity <= 0.01) return null;

  const ringScale = 0.55 + (1 - intensity) * 2.2;

  return (
    <group position={[MUZZLE_WORLD_X, MUZZLE_WORLD_Y, 0]} name="CyanMuzzleFlash">
      <pointLight
        color="#00F0FF"
        intensity={18 * intensity}
        distance={6}
        decay={2}
      />

      {/* Primary shockwave ring facing +X */}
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

      {/* Inner white-hot plasma cone */}
      <mesh position={[0.24, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.16 * intensity, 0.65 * (0.5 + intensity * 0.5), 12, 1, true]} />
        <meshBasicMaterial
          color="#FFFFFF"
          side={THREE.DoubleSide}
          transparent
          opacity={intensity * 0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Outer Cyan plasma bloom */}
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

interface SlowMoDiamondBulletProps {
  bulletX: number;
  spinRad: number;
  trailLength: number;
  trailOpacity: number;
  timeSec: number;
  visible: boolean;
}

const SlowMoDiamondBullet: React.FC<SlowMoDiamondBulletProps> = ({
  bulletX,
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
    <group position={[bulletX, MUZZLE_WORLD_Y, 0]} name="SlowMoDiamondBullet">
      {/* Rotating faceted diamond projectile (720° axial spin around +X) */}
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

        {/* Precision Cyan magnetic guide ring */}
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

      {/* Aerodynamic Cyan Motion-Blur Tail (#FFFFFF -> #00F0FF -> transparent) */}
      {trailLength > 0.05 && (
        <group position={[-trailLength * 0.5 - 0.10, 0, 0]}>
          <mesh rotation={[0, 0, -Math.PI / 2]} material={trailMat}>
            <cylinderGeometry args={[0.078, 0.01, trailLength, 20, 1, true]} />
          </mesh>

          {/* Outer soft feathered aerodynamic wake */}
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

export const Act01TriggerGunShot: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;

  // 1. Trigger pull (f38..f42)
  const triggerPull = interpolate(frame, [38, 41, 46, 62], [0, 1, 0.9, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 2. Recoil spring (f40+): stiffness 380, damping 14 -> ~40px kickback & 4.5° pitch-up
  const recoilRaw =
    frame >= 40
      ? spring({
          frame: frame - 40,
          fps,
          config: { stiffness: 380, damping: 14, mass: 1 },
        })
      : 0;
  const recoilDecay = interpolate(frame, [40, 44, 72], [0, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });
  const recoilImpulse = recoilRaw * recoilDecay;
  const recoilBackZ = 0.22 * recoilImpulse; // local +Z = world -X (~40px screen kick)
  const recoilPitchRad = 4.5 * DEG2RAD * recoilImpulse;

  // 3. Barrel 60Hz Cyan plasma charge (f0..f46)
  const chargeBase = interpolate(frame, [0, 38, 42, 55], [0.45, 1.0, 1.35, 0.25], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const flicker60Hz = 0.8 + 0.2 * Math.sin(timeSec * Math.PI * 2 * 60);
  const chargeLevel = chargeBase * flicker60Hz;
  const barrelPlasmaIntensity = interpolate(frame, [0, 38, 46, 52], [0.55, 1.0, 0.7, 0.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 4. Muzzle flash (f40..f47)
  const muzzleFlashIntensity = interpolate(
    frame,
    [39, 41, 46],
    [0, 1.0, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  // 5. Slow-motion Diamond Bullet flight (f42..f90 @ 0.35x, then Whip Pan f90..f120)
  const bulletVisible = frame >= 42;
  const bulletX = useMemo(() => {
    if (frame < 42) return MUZZLE_WORLD_X - 0.8;
    if (frame <= 46) {
      return interpolate(frame, [42, 46], [MUZZLE_WORLD_X, MUZZLE_WORLD_X + 0.55], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.cubic),
      });
    }
    if (frame <= 90) {
      // Slow-motion (0.35x) glide along +X
      return interpolate(frame, [46, 90], [MUZZLE_WORLD_X + 0.55, 4.9], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });
    }
    // f90..f120: Rapid acceleration off right edge (X: 1920px+)
    return interpolate(frame, [90, 120], [4.9, 16.5], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.in(Easing.cubic),
    });
  }, [frame]);

  // 720° axial spin during slow-motion f46..f90, continuing smoothly through f120
  const bulletSpinRad =
    frame <= 46
      ? interpolate(frame, [42, 46], [0, Math.PI * 0.4], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : interpolate(frame, [46, 90, 120], [Math.PI * 0.4, Math.PI * 4.4, Math.PI * 8.0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  const trailLength = interpolate(frame, [42, 50, 90, 120], [0.2, 2.2, 2.5, 4.8], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const trailOpacity = interpolate(frame, [42, 46, 90, 118], [0, 0.95, 0.92, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // 6. Camera Trajectory: Start [2.10, 0.65, 2.85], lookAt [0.35, 0.40, 0.0], fov 32
  // Dolly/Pan locked to bullet X from f46..f90, then fast Whip Pan f90..f120
  const cameraState: CameraState = useMemo(() => {
    if (frame < 46) {
      return {
        position: START_CAM_POS,
        lookAt: START_LOOK_AT,
        fov: START_FOV,
      };
    }

    if (frame <= 90) {
      const followT = interpolate(frame, [46, 90], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.quad),
      });
      // Keep diamond bullet framed in right-center third with full Cyan trail behind it
      const targetCamX = Math.max(START_CAM_POS[0], bulletX - 0.25);
      const camX = interpolate(followT, [0, 1], [START_CAM_POS[0], targetCamX]);
      const lookX = interpolate(followT, [0, 1], [START_LOOK_AT[0], bulletX - 0.55]);
      const camZ = interpolate(followT, [0, 1], [START_CAM_POS[2], 2.55]);
      const camY = interpolate(followT, [0, 1], [START_CAM_POS[1], 0.52]);

      return {
        position: [camX, camY, camZ],
        lookAt: [lookX, 0.4, 0.0],
        fov: START_FOV,
      };
    }

    // f90..f120: Whip Pan along +X chasing the accelerating bullet toward X:1920px
    const whipT = interpolate(frame, [90, 120], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.in(Easing.cubic),
    });
    const camX = interpolate(whipT, [0, 1], [4.65, 13.5]);
    const lookX = interpolate(whipT, [0, 1], [4.35, 14.8]);
    const fov = interpolate(whipT, [0, 1], [START_FOV, 38]);

    return {
      position: [camX, 0.52, 2.55],
      lookAt: [lookX, 0.4, 0.0],
      fov,
    };
  }, [frame, bulletX]);

  // Directional horizontal Whip Pan motion blur (f90..f120)
  const whipBlurPx = interpolate(frame, [90, 102, 120], [0, 14, 34], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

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

  const bgGridMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uCameraX: { value: 0 },
        },
        vertexShader: BG_GRID_VERTEX,
        fragmentShader: BG_GRID_FRAGMENT,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    bgGridMat.uniforms.uCameraX.value = cameraState.position[0];
  }, [bgGridMat, cameraState.position]);

  useEffect(() => {
    return () => bgGridMat.dispose();
  }, [bgGridMat]);

  return (
    <AbsoluteFill
      style={{
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        backgroundColor: "#05070B",
        overflow: "hidden",
      }}
    >
      {/* SVG Horizontal Whip-Pan Motion Blur Filter */}
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <defs>
          <filter id="whipPanBlur">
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
          filter: whipBlurPx > 0.2 ? "url(#whipPanBlur)" : "none",
          transform: whipBlurPx > 0.2 ? "scaleX(1.03)" : "none",
        }}
      >
        <Canvas
          shadows={STUDIO_CANVAS_CONFIG.shadows}
          dpr={1}
          resize={{ offsetSize: true }}
          gl={{
            antialias: true,
            preserveDrawingBuffer: true,
            toneMapping: STUDIO_CANVAS_CONFIG.gl.toneMapping,
            toneMappingExposure: 1.12,
          }}
          camera={{
            position: START_CAM_POS,
            fov: START_FOV,
            near: 0.05,
            far: 100,
          }}
          style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}
        >
          <color attach="background" args={["#05070B"]} />
          <BulletCamRig cameraState={cameraState} />

          <StudioLightingRig
            progress={frame / 120}
            accentColor="#00F0FF"
            intensityMultiplier={1.15}
            enableStudioEnvironment
            environmentIntensity={0.9}
          />

          {/* Additional crisp silver-chrome specular rim light */}
          <directionalLight
            position={[-2.5, 3.5, 4.0]}
            intensity={1.6}
            color="#E0E5EC"
          />
          <pointLight
            position={[0.2, 0.5, 1.4]}
            intensity={1.4}
            color="#00E5FF"
            distance={6}
          />

          {/* Subtle dark cybernetic studio backdrop plane */}
          <mesh
            position={[cameraState.position[0], 0.4, -3.8]}
            material={bgGridMat}
          >
            <planeGeometry args={[28, 16]} />
          </mesh>

          <DigitalTriggerGun3D
            position={GUN_POSITION}
            rotation={GUN_ROTATION}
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

          <SlowMoDiamondBullet
            bulletX={bulletX}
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

export default Act01TriggerGunShot;
