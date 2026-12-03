import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';

export interface MacBookPro3DStageProps {
  /** Animation progress 0.0 (closed) -> 1.0 (open ergonomically) */
  progress?: number | { get(): number };
  /** Enable subtle floating levitation physics */
  floating?: boolean;
  /** Direct video source URL (.webm, .mp4) */
  videoSrc?: string;
  /** Direct texture input (RenderTexture, CanvasTexture, or standard Texture) */
  screenTexture?: THREE.Texture | null;
  /** Aluminum unibody finish palette */
  finish?: 'space-gray' | 'silver' | 'midnight';
  /** Bezel color surrounding screen */
  bezelColor?: string;
  /** Screen emissive luminescence intensity (default: 0.15) */
  screenEmissive?: number;
  /** Maximum ergonomic clam opening angle in degrees (default: 115) */
  openAngleDeg?: number;
  /** Optional group position */
  position?: [number, number, number];
  /** Optional group rotation in radians */
  rotation?: [number, number, number];
  /** Optional uniform or vector scale */
  scale?: number | [number, number, number];
}

const FINISH_COLORS: Record<'space-gray' | 'silver' | 'midnight', string> = {
  'space-gray': '#24252a',
  'silver': '#d1d5db',
  'midnight': '#171a24',
};

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;

  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/**
 * MacBookPro3DStage (Tier-1 Universal 3D Primitive)
 * High-end physical laptop clamshell mockup stage with realistic hinge kinematics,
 * unibody aluminum casing, dual video/screen texture input, and PBR front glass.
 * 
 * SSOT Law Compliant: Zero Canvas encapsulation, 100% pure Three.js group primitive.
 */
export const MacBookPro3DStage: React.FC<MacBookPro3DStageProps> = ({
  progress = 1.0,
  floating = false,
  videoSrc,
  screenTexture = null,
  finish = 'space-gray',
  bezelColor = '#050507',
  screenEmissive = 0.15,
  openAngleDeg = 115,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}) => {
  const p = typeof progress === 'number' ? progress : (progress?.get ? progress.get() : 0);
  const clampedProgress = Math.min(1, Math.max(0, p));

  // Floating levitation physics
  const floatY = floating ? Math.sin(clampedProgress * Math.PI * 2) * 0.04 : 0;

  // Active finish tint
  const bodyColor = FINISH_COLORS[finish] || FINISH_COLORS['space-gray'];

  // Universal VideoTexture loader
  const [internalVideoTexture, setInternalVideoTexture] = useState<THREE.VideoTexture | null>(null);

  useEffect(() => {
    if (!videoSrc) {
      setInternalVideoTexture(null);
      return;
    }

    const video = document.createElement('video');
    video.src = videoSrc;
    video.crossOrigin = 'anonymous';
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;

    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Autoplay policy fallback: video remains ready for user interaction
      });
    }

    const texture = new THREE.VideoTexture(video);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.format = THREE.RGBAFormat;

    setInternalVideoTexture(texture);

    return () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
      texture.dispose();
      setInternalVideoTexture(null);
    };
  }, [videoSrc]);

  const activeTexture = screenTexture || internalVideoTexture;

  // Dimensions of standard 16" laptop stage
  const baseWidth = 3.56;
  const baseDepth = 2.48;
  const baseThickness = 0.16;
  const cornerRadius = 0.09;

  const lidThickness = 0.06;
  const screenWidth = 3.42;
  const screenHeight = 2.14; // 16:10 aspect ratio standard

  // Base geometries
  const baseChassisGeometry = useMemo(() => {
    const shape = createRoundedRectShape(baseWidth, baseDepth, cornerRadius);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: baseThickness,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.02,
      bevelThickness: 0.02,
    });
    geom.rotateX(Math.PI / 2);
    return geom;
  }, [baseWidth, baseDepth, baseThickness, cornerRadius]);

  const lidChassisGeometry = useMemo(() => {
    const shape = createRoundedRectShape(baseWidth, baseDepth, cornerRadius);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: lidThickness,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    });
    return geom;
  }, [baseWidth, baseDepth, lidThickness, cornerRadius]);

  // Hinge rotation angle: 0 deg (flat closed) -> openAngleDeg (open backwards)
  const openAngleRad = (openAngleDeg * Math.PI) / 180;
  const hingeRotationX = -clampedProgress * openAngleRad;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <group position={[0, floatY, 0]}>
        {/* ========================================================= */}
        {/* BASE GROUP: Lower Chassis, Keyboard Well, Trackpad, Feet   */}
        {/* ========================================================= */}
        <group name="BaseGroup" position={[0, baseThickness / 2, 0]}>
          {/* Main Unibody Aluminum Base Case */}
          <mesh
            geometry={baseChassisGeometry}
            position={[0, 0, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color={bodyColor}
              metalness={0.85}
              roughness={0.25}
              envMapIntensity={1.2}
            />
          </mesh>

          {/* Keyboard Recessed Well */}
          <mesh position={[0, baseThickness / 2 + 0.005, -0.42]}>
            <boxGeometry args={[2.82, 0.008, 1.16]} />
            <meshStandardMaterial
              color="#121316"
              metalness={0.7}
              roughness={0.5}
            />
          </mesh>

          {/* Keycap Matrix Block */}
          <mesh position={[0, baseThickness / 2 + 0.012, -0.42]}>
            <boxGeometry args={[2.78, 0.012, 1.12]} />
            <meshStandardMaterial
              color="#1c1d22"
              roughness={0.65}
              metalness={0.2}
            />
          </mesh>

          {/* Force Touch Matte Glass Trackpad */}
          <mesh position={[0, baseThickness / 2 + 0.01, 0.5]}>
            <boxGeometry args={[1.34, 0.006, 0.86]} />
            <meshStandardMaterial
              color={bodyColor}
              roughness={0.38}
              metalness={0.6}
            />
          </mesh>

          {/* Trackpad Accent Border Sub-mesh */}
          <mesh position={[0, baseThickness / 2 + 0.001, 0.5]}>
            <boxGeometry args={[1.36, 0.002, 0.88]} />
            <meshStandardMaterial
              color="#0f1015"
              roughness={0.8}
              metalness={0.2}
            />
          </mesh>

          {/* Base Bottom Rubber Feet (4 corners) */}
          <mesh position={[-1.4, -baseThickness / 2 - 0.01, -0.9]}>
            <cylinderGeometry args={[0.07, 0.07, 0.02, 16]} />
            <meshStandardMaterial color="#0a0a0c" roughness={0.9} />
          </mesh>
          <mesh position={[1.4, -baseThickness / 2 - 0.01, -0.9]}>
            <cylinderGeometry args={[0.07, 0.07, 0.02, 16]} />
            <meshStandardMaterial color="#0a0a0c" roughness={0.9} />
          </mesh>
          <mesh position={[-1.4, -baseThickness / 2 - 0.01, 0.9]}>
            <cylinderGeometry args={[0.07, 0.07, 0.02, 16]} />
            <meshStandardMaterial color="#0a0a0c" roughness={0.9} />
          </mesh>
          <mesh position={[1.4, -baseThickness / 2 - 0.01, 0.9]}>
            <cylinderGeometry args={[0.07, 0.07, 0.02, 16]} />
            <meshStandardMaterial color="#0a0a0c" roughness={0.9} />
          </mesh>
        </group>
        {/* ========================================================= */}
        {/* LID GROUP: Hinge Kinematics, Top Shell, Bezel & Screen   */}
        {/* Hinge Pivot SSOT: [0, 0.08, -1.24]                        */}
        {/* ========================================================= */}
        <group
          name="LidGroup"
          position={[0, baseThickness / 2, -baseDepth / 2]}
          rotation={[hingeRotationX, 0, 0]}
        >
          {/* Top Shell Lid Assembly (offset so bottom edge aligns with hinge pivot) */}
          <group position={[0, 0, baseDepth / 2]}>
            {/* Top Outer Aluminum Shell */}
            <mesh
              geometry={lidChassisGeometry}
              position={[0, lidThickness / 2, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              castShadow
            >
              <meshStandardMaterial
                color={bodyColor}
                metalness={0.85}
                roughness={0.25}
                envMapIntensity={1.2}
              />
            </mesh>

            {/* Internal Bezel Border Frame */}
            <mesh position={[0, -0.001, 0]}>
              <planeGeometry args={[baseWidth - 0.04, baseDepth - 0.04]} />
              <meshStandardMaterial
                color={bezelColor}
                roughness={0.2}
                metalness={0.3}
              />
            </mesh>

            {/* High-Luminance Active Screen Surface (16:10 Display) */}
            <mesh position={[0, -0.003, 0.016]}>
              <planeGeometry args={[screenWidth, screenHeight]} />
              <meshStandardMaterial
                map={activeTexture || undefined}
                color={activeTexture ? '#ffffff' : '#07080b'}
                roughness={0.25}
                metalness={0.05}
                emissive={activeTexture ? '#22222a' : '#030406'}
                emissiveIntensity={screenEmissive}
              />
            </mesh>

            {/* Front Anti-Reflective PBR Physical Glass Shield */}
            <mesh position={[0, -0.006, 0.018]}>
              <planeGeometry args={[screenWidth + 0.04, screenHeight + 0.04]} />
              <meshPhysicalMaterial
                roughness={0.05}
                metalness={0.05}
                transmission={0.96}
                ior={1.5}
                clearcoat={1.0}
                clearcoatRoughness={0.02}
                transparent={true}
                opacity={1.0}
              />
            </mesh>

            {/* Camera Notch Visual Housing */}
            <mesh position={[0, -0.004, -baseDepth / 2 + 0.14]}>
              <boxGeometry args={[0.24, 0.005, 0.06]} />
              <meshBasicMaterial color="#020203" />
            </mesh>

            {/* Camera Lens Indicator Dot */}
            <mesh position={[0, -0.005, -baseDepth / 2 + 0.14]}>
              <circleGeometry args={[0.012, 16]} />
              <meshBasicMaterial color="#112233" />
            </mesh>
          </group>
        </group>

        {/* ========================================================= */}
        {/* GROUND CONTACT SHADOW PLANE                                */}
        {/* ========================================================= */}
        <mesh
          position={[0, -0.02, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[4.8, 3.8]} />
          <shadowMaterial opacity={0.32} />
        </mesh>
      </group>
    </group>
  );
};

export default MacBookPro3DStage;

