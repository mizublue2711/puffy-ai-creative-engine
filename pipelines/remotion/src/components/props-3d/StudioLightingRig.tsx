import React, { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

export interface StudioLightingRigProps {
  /** Timeline progress 0.0 -> 1.0 driving a subtle specular sweep highlight */
  progress?: number | { get(): number };
  /** Grazing rim/kicker light tint (default: studio cool ice '#d8e8f8') */
  accentColor?: string;
  /** Master exposure intensity multiplier across all studio fixtures (default: 1.0) */
  intensityMultiplier?: number;
  /** Enable procedural zero-canvas PMREM studio softbox IBL environment (default: true) */
  enableStudioEnvironment?: boolean;
  /** Intensity of the procedural IBL environment map (default: 0.75) */
  environmentIntensity?: number;
}

/**
 * Recommended cinematic ACESFilmic Canvas configuration for pairing
 * StudioLightingRig with metallic PBR 3D device stages.
 */
export const STUDIO_CANVAS_CONFIG = {
  shadows: true,
  gl: {
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.05,
  },
  camera: {
    position: [0, 2.2, 3.8] as [number, number, number],
    fov: 38,
  },
} as const;

/**
 * Builds an offscreen procedural studio softbox room (overhead diffuser,
 * cool grazing rim strip, warm-neutral side bounce, and dark studio cyclorama)
 * for offline PMREM CubeUV reflection baking with zero Canvas or external HDRs.
 */
function buildProceduralSoftboxRoom(accentColor: string): {
  roomScene: THREE.Scene;
  dispose: () => void;
} {
  const roomScene = new THREE.Scene();
  roomScene.background = new THREE.Color('#090b10');

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const addPanel = (
    size: [number, number],
    position: [number, number, number],
    lookAt: [number, number, number],
    color: string,
    intensity: number
  ) => {
    const geom = new THREE.PlaneGeometry(size[0], size[1]);
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({
      color: c,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    roomScene.add(mesh);
    geometries.push(geom);
    materials.push(mat);
  };

  // Overhead rectangular studio softbox (creates smooth reflection band on glass & palm rest)
  addPanel([10, 5.5], [0, 7.5, 0.5], [0, 0, 0], '#f0f4ff', 2.4);

  // Rear low-angle grazing kicker strip (highlights keycap chamfers & hinge barrel)
  addPanel([9, 2.2], [-4.5, 2.8, -5.5], [0, 0.2, 0], accentColor, 2.6);

  // Front-right key softbox card
  addPanel([5.5, 4.0], [5.5, 4.5, 5.0], [0, 0, 0], '#ffffff', 1.8);

  // Front-left cool fill card (keeps dark aluminum & port recesses readable)
  addPanel([6.0, 3.0], [-6.0, 1.8, 4.0], [0, 0, 0], '#9aa4b2', 0.85);

  // Subtle studio floor bounce card
  addPanel([12, 12], [0, -4.0, 0], [0, 0, 0], '#1d222c', 0.55);

  return {
    roomScene,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * StudioLightingRig (Tier-1 Universal 3D Lighting Primitive)
 * Cinematic 4-point studio lighting rig + ambient base + procedural PMREM softbox IBL
 * calibrated for high-metalness anodized aluminum (0.85) and satin ABS keycaps (0.52)
 * without blowing out specular highlights or crushing keyboard-well shadows.
 *
 * SSOT Law Compliant: Zero Canvas encapsulation, zero GSAP, 100% pure Three.js primitive.
 */
export const StudioLightingRig: React.FC<StudioLightingRigProps> = ({
  progress = 0,
  accentColor = '#d8e8f8',
  intensityMultiplier = 1.0,
  enableStudioEnvironment = true,
  environmentIntensity = 0.75,
}) => {
  const { gl, scene } = useThree();

  const p = typeof progress === 'number' ? progress : (progress?.get ? progress.get() : 0);
  const clampedProgress = Math.min(1, Math.max(0, p));

  // Subtle horizontal sweep of the key light across the timeline
  const sweepX = Math.sin(clampedProgress * Math.PI) * 1.5;

  // Bake procedural studio softbox environment map into scene.environment
  useEffect(() => {
    if (!enableStudioEnvironment) {
      return;
    }

    const previousEnvironment = scene.environment;
    const previousEnvIntensity = scene.environmentIntensity;

    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();

    const { roomScene, dispose: disposeRoom } = buildProceduralSoftboxRoom(accentColor);
    const envRenderTarget = pmremGenerator.fromScene(roomScene, 0.04);

    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = environmentIntensity * intensityMultiplier;

    disposeRoom();

    return () => {
      scene.environment = previousEnvironment;
      scene.environmentIntensity = previousEnvIntensity;
      envRenderTarget.dispose();
      pmremGenerator.dispose();
    };
  }, [gl, scene, accentColor, enableStudioEnvironment, environmentIntensity, intensityMultiplier]);

  return (
    <group name="StudioLightingRig">
      {/* 1. KEY LIGHT: Primary sculpting directional light from front-right */}
      <directionalLight
        position={[4 + sweepX * 0.5, 6, 5]}
        intensity={1.8 * intensityMultiplier}
        color="#ffffff"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0001}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
        shadow-camera-left={-3.2}
        shadow-camera-right={3.2}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-3.2}
      />

      {/* 2. OVERHEAD SOFTBOX: Top-down studio diffuser over keyboard & trackpad */}
      <directionalLight
        position={[0, 8, 0.5]}
        intensity={2.2 * intensityMultiplier}
        color="#f0f4ff"
      />

      {/* 3. RIM / GRAZING KICKER: Low rear angle catching keycap chamfers & hinge */}
      <directionalLight
        position={[-5, 2.5, -4]}
        intensity={2.5 * intensityMultiplier}
        color={accentColor}
      />

      {/* 4. FILL LIGHT: Soft lift for under-chassis & side I/O port cavities */}
      <directionalLight
        position={[-4, 1.5, 3]}
        intensity={0.6 * intensityMultiplier}
        color="#9aa4b2"
      />

      {/* 5. AMBIENT BASE: Prevents deep shadows from crushing to zero */}
      <ambientLight intensity={0.35 * intensityMultiplier} color="#1a1d24" />
    </group>
  );
};

export default StudioLightingRig;
