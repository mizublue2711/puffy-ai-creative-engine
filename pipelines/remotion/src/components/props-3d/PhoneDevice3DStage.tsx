import React, { useMemo } from 'react';
import * as THREE from 'three';

export interface Pbr6Slot {
  albedo?: string;
  normal?: string;
  roughness?: string;
  metalness?: string;
  ao?: string;
  height?: string;
}

export interface PhoneDevice3DStageProps {
  /** Animation progress 0.0 -> 1.0 driving the floating tilt */
  progress?: number | { get(): number };
  /** Dynamic screen texture (render target, video, or canvas) */
  screenTexture?: THREE.Texture | null;
  /** Fallback color for screen display */
  screenColor?: string;
  /** Metal bezel / chassis color */
  bezelColor?: string;
  /** Enable subtle floating elevation and tilt physics */
  floating?: boolean;
  /** Standard PBR 6-File Texture Slot overrides */
  pbr?: Pbr6Slot;
  /** Optional group position */
  position?: [number, number, number];
  /** Optional group rotation in radians */
  rotation?: [number, number, number];
  /** Optional uniform or vector scale */
  scale?: number | [number, number, number];
}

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
 * PhoneDevice3DStage (Tier-1 Universal 3D Primitive)
 * High-fidelity 3D phone showcase stage with metallic chassis, dynamic screen,
 * front physical glass transmission, and contact shadow receiver.
 * 
 * SSOT Law Compliant: Zero Canvas encapsulation, 100% pure Three.js group primitive.
 */
export const PhoneDevice3DStage: React.FC<PhoneDevice3DStageProps> = ({
  progress = 0,
  screenTexture = null,
  screenColor = '#0b0c10',
  bezelColor = '#1a1c23',
  floating = true,
  pbr,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}) => {
  const p = typeof progress === 'number' ? progress : (progress?.get ? progress.get() : 0);
  const clampedProgress = Math.min(1, Math.max(0, p));

  const floatY = floating ? Math.sin(clampedProgress * Math.PI * 2) * 0.05 : 0;
  const floatRotZ = floating ? Math.sin(clampedProgress * Math.PI) * 0.03 : 0;
  const floatRotX = floating ? Math.cos(clampedProgress * Math.PI * 2) * 0.02 : 0;

  const phoneWidth = 1.0;
  const phoneHeight = 2.16;
  const phoneDepth = 0.1;
  const cornerRadius = 0.12;

  const chassisGeometry = useMemo(() => {
    const shape = createRoundedRectShape(phoneWidth, phoneHeight, cornerRadius);
    return new THREE.ExtrudeGeometry(shape, {
      depth: phoneDepth,
      bevelEnabled: true,
      bevelSegments: 5,
      steps: 1,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    });
  }, [phoneWidth, phoneHeight, phoneDepth, cornerRadius]);

  const screenGeometry = useMemo(() => {
    const shape = createRoundedRectShape(phoneWidth - 0.06, phoneHeight - 0.06, cornerRadius - 0.02);
    return new THREE.ShapeGeometry(shape);
  }, [phoneWidth, phoneHeight, cornerRadius]);

  const glassGeometry = useMemo(() => {
    const shape = createRoundedRectShape(phoneWidth - 0.02, phoneHeight - 0.02, cornerRadius - 0.01);
    return new THREE.ShapeGeometry(shape);
  }, [phoneWidth, phoneHeight, cornerRadius]);

  const shadowGeometry = useMemo(() => {
    return new THREE.PlaneGeometry(1.6, 2.8);
  }, []);


  return (
    <group position={position} rotation={rotation} scale={scale}>
      <group
        position={[0, 1.2 + floatY, 0]}
        rotation={[floatRotX, 0, floatRotZ]}
      >
        {/* 1. Metal Chassis / Bezel */}
        <mesh
          geometry={chassisGeometry}
          position={[0, 0, -phoneDepth / 2]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={bezelColor}
            metalness={0.9}
            roughness={0.15}
            envMapIntensity={1.2}
          />
        </mesh>

        {/* 2. Active Screen Display */}
        <mesh
          geometry={screenGeometry}
          position={[0, 0, phoneDepth / 2 + 0.016]}
        >
          <meshStandardMaterial
            map={screenTexture || undefined}
            color={screenTexture ? '#ffffff' : screenColor}
            roughness={0.3}
            metalness={0.05}
            emissive={screenTexture ? '#111115' : screenColor}
            emissiveIntensity={0.2}
          />
        </mesh>

        {/* 3. Front Physical Glass */}
        <mesh
          geometry={glassGeometry}
          position={[0, 0, phoneDepth / 2 + 0.022]}
        >
          <meshPhysicalMaterial
            roughness={0.05}
            metalness={0.1}
            transmission={0.95}
            ior={1.52}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            transparent={true}
            opacity={1.0}
          />
        </mesh>

        {/* 4. Top Speaker Anchor Visual */}
        <mesh position={[0, phoneHeight / 2 - 0.08, phoneDepth / 2 + 0.024]}>
          <boxGeometry args={[0.18, 0.016, 0.005]} />
          <meshBasicMaterial color="#050505" />
        </mesh>
      </group>

      {/* 5. Floating Contact Shadow Target Plane */}
      <mesh
        geometry={shadowGeometry}
        position={[0, -0.05, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <shadowMaterial opacity={0.35} />
      </mesh>
    </group>
  );
};

export default PhoneDevice3DStage;
