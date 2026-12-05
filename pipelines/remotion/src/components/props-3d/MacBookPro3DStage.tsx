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

const TRACKPAD_COLORS: Record<'space-gray' | 'silver' | 'midnight', string> = {
  'space-gray': '#2e3037',
  'silver': '#dce0e6',
  'midnight': '#202533',
};

interface KeycapPlacement {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  isTouchId?: boolean;
}

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const r = Math.min(radius, width / 2, height / 2);
  const x = -width / 2;
  const y = -height / 2;

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function createCapsuleShape(length: number, height: number): THREE.Shape {
  return createRoundedRectShape(length, height, height / 2);
}

function createHdmiShape(width: number, height: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const chamferX = width * 0.14;
  const chamferY = height * 0.34;

  shape.moveTo(-hw + chamferX, -hh);
  shape.lineTo(hw - chamferX, -hh);
  shape.lineTo(hw, -hh + chamferY);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.lineTo(-hw, -hh + chamferY);
  shape.closePath();
  return shape;
}

/**
 * Generates a 6-row ANSI laptop keycap matrix (14.5U per row) including
 * half-height Function row with TouchID and an Inverted-T arrow cluster.
 */
function buildProceduralKeyboardLayout(
  innerWidth: number,
  centerZ: number,
  keyGap: number
): KeycapPlacement[] {
  const ROW_UNITS = 14.5;
  const fnRowHeight = 0.08;
  const stdRowHeight = 0.152;
  const rowHeights = [
    fnRowHeight,
    stdRowHeight,
    stdRowHeight,
    stdRowHeight,
    stdRowHeight,
    stdRowHeight,
  ];

  const totalHeight =
    rowHeights.reduce((acc, h) => acc + h, 0) + keyGap * (rowHeights.length - 1);
  let cursorZ = centerZ - totalHeight / 2;

  // Rows 1 through 5 (each sums to 14.5U)
  const standardRows: number[][] = [
    // Row 1: Function Row (14 keys: Esc 1.5U, F1-F12 1U, TouchID 1U)
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    // Row 2: Number Row (14 keys: Tilde, 1-0, -, =, Delete 1.5U)
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
    // Row 3: QWERTY (Tab 1.5U, 12 keys, Backslash 1U)
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    // Row 4: ASDF (Caps Lock 1.75U, 11 keys, Return 1.75U)
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75],
    // Row 5: ZXCV (Left Shift 2.25U, 10 keys, Right Shift 2.25U)
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
  ];

  const placements: KeycapPlacement[] = [];
  const leftEdge = -innerWidth / 2;
  const unitWidth = innerWidth / ROW_UNITS;

  standardRows.forEach((rowUnits, rowIdx) => {
    const rHeight = rowHeights[rowIdx];
    const rowCenterZ = cursorZ + rHeight / 2;
    let cursorU = 0;

    rowUnits.forEach((u, keyIdx) => {
      const w = u * unitWidth - keyGap;
      const x = leftEdge + (cursorU + u / 2) * unitWidth;
      placements.push({
        id: `r${rowIdx}-k${keyIdx}`,
        x,
        z: rowCenterZ,
        w,
        h: rHeight,
        isTouchId: rowIdx === 0 && keyIdx === rowUnits.length - 1,
      });
      cursorU += u;
    });

    cursorZ += rHeight + keyGap;
  });

  // Row 6: Bottom/Spacebar + Inverted-T Arrow Cluster (sums to 14.5U)
  const row6Height = rowHeights[5];
  const row6CenterZ = cursorZ + row6Height / 2;
  const bottomMainUnits = [1.0, 1.0, 1.25, 6.0, 1.25, 1.0]; // Ctrl, Opt, Cmd, Space, Cmd, Opt = 11.5U
  let cursorU = 0;

  bottomMainUnits.forEach((u, keyIdx) => {
    const w = u * unitWidth - keyGap;
    const x = leftEdge + (cursorU + u / 2) * unitWidth;
    placements.push({
      id: `r5-k${keyIdx}`,
      x,
      z: row6CenterZ,
      w,
      h: row6Height,
    });
    cursorU += u;
  });

  // Inverted-T Arrow Keys (remaining 3.0U: Left, Up/Down stacked, Right)
  const arrowHalfHeight = (row6Height - keyGap * 0.65) / 2;
  const arrowUpperZ = row6CenterZ - row6Height / 2 + arrowHalfHeight / 2;
  const arrowLowerZ = row6CenterZ + row6Height / 2 - arrowHalfHeight / 2;
  const arrowW = 1.0 * unitWidth - keyGap;

  // Left Arrow (lower half)
  placements.push({
    id: 'r5-arrow-left',
    x: leftEdge + (cursorU + 0.5) * unitWidth,
    z: arrowLowerZ,
    w: arrowW,
    h: arrowHalfHeight,
  });
  // Up Arrow (upper half)
  placements.push({
    id: 'r5-arrow-up',
    x: leftEdge + (cursorU + 1.5) * unitWidth,
    z: arrowUpperZ,
    w: arrowW,
    h: arrowHalfHeight,
  });
  // Down Arrow (lower half)
  placements.push({
    id: 'r5-arrow-down',
    x: leftEdge + (cursorU + 1.5) * unitWidth,
    z: arrowLowerZ,
    w: arrowW,
    h: arrowHalfHeight,
  });
  // Right Arrow (lower half)
  placements.push({
    id: 'r5-arrow-right',
    x: leftEdge + (cursorU + 2.5) * unitWidth,
    z: arrowLowerZ,
    w: arrowW,
    h: arrowHalfHeight,
  });

  return placements;
}

const SPEAKER_GRILLE_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SPEAKER_GRILLE_FRAGMENT_SHADER = `
  uniform vec3 uBodyColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    // Inner margin so CNC micro-perforations sit cleanly inside the grille plate
    vec2 margin = vec2(0.08, 0.025);
    vec2 inside = step(margin, vUv) * step(vUv, 1.0 - margin);
    float inMask = inside.x * inside.y;

    // 14 x 68 CNC micro-dot acoustic perforation grid
    vec2 gridDims = vec2(14.0, 68.0);
    vec2 localUv = (vUv - margin) / (1.0 - 2.0 * margin);
    vec2 cellId = floor(localUv * gridDims);
    vec2 cell = fract(localUv * gridDims) - 0.5;
    float dist = length(cell);

    // Anti-aliased micro-hole mask + chamfered aluminum rim ring
    float holeMask = (1.0 - smoothstep(0.24, 0.33, dist)) * inMask;
    float bevelRing = (smoothstep(0.28, 0.36, dist) - smoothstep(0.36, 0.46, dist)) * inMask;

    // Subtle per-hole metallic micro-grain variation (pure procedural hash)
    float microGrain = fract(sin(dot(cellId, vec2(12.9898, 78.233))) * 43758.5453);

    // Analytical studio lighting (Key, Overhead Softbox, Grazing Rim Kicker)
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec3 keyDir = normalize(vec3(4.0, 6.0, 5.0));
    vec3 overheadDir = normalize(vec3(0.0, 8.0, 0.5));
    vec3 rimDir = normalize(vec3(-5.0, 2.5, -4.0));

    float keySpec = pow(max(dot(N, normalize(keyDir + V)), 0.0), 42.0);
    float overheadSpec = pow(max(dot(N, normalize(overheadDir + V)), 0.0), 28.0);
    float rimSpec = pow(max(dot(N, normalize(rimDir + V)), 0.0), 36.0);

    // Anodized aluminum bridge response (brightens chamfers without clipping)
    vec3 specTint = mix(uBodyColor * 1.4, vec3(0.86, 0.91, 0.98), 0.55);
    float specEnergy = (keySpec * 0.45 + overheadSpec * 0.55 + rimSpec * 0.65)
      * (0.85 + 0.3 * microGrain);
    float rimBevelGlint = bevelRing * (0.35 + specEnergy * 0.95);

    vec3 holeColor = vec3(0.025, 0.027, 0.033);
    vec3 litAluminum = uBodyColor * (0.88 + 0.14 * max(dot(N, overheadDir), 0.0))
      + specTint * (specEnergy * 0.38 + rimBevelGlint * 0.28);
    vec3 finalColor = mix(litAluminum, holeColor, holeMask * 0.94);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

/**
 * MacBookPro3DStage (Tier-1 Universal 3D Primitive)
 * High-end physical laptop clamshell mockup stage with realistic hinge kinematics,
 * industrial-spec unibody aluminum chassis, procedural 6-row keycap matrix,
 * GLSL CNC speaker grilles, micro-gap Force Touch trackpad, clutch hinge barrel,
 * physical side I/O ports, dual video/screen texture input, and PBR front glass.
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

  // Active finish tints
  const bodyColor = FINISH_COLORS[finish] || FINISH_COLORS['space-gray'];
  const trackpadColor = TRACKPAD_COLORS[finish] || TRACKPAD_COLORS['space-gray'];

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
    texture.colorSpace = THREE.SRGBColorSpace;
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

  // Dimensions of standard 16" laptop stage (exact outer bounding box: 3.56 x 0.16 x 2.48)
  const baseWidth = 3.56;
  const baseDepth = 2.48;
  const baseThickness = 0.16;
  const cornerRadius = 0.09;

  const lidThickness = 0.06;
  const screenWidth = 3.42;
  const screenHeight = 2.14; // 16:10 aspect ratio standard

  // 1. Unibody Base Chassis Geometry (bevel-compensated and centered so y ∈ [-0.08, +0.08])
  const baseChassisGeometry = useMemo(() => {
    const bevelSize = 0.02;
    const bevelThickness = 0.02;
    const shape = createRoundedRectShape(
      baseWidth - bevelSize * 2,
      baseDepth - bevelSize * 2,
      cornerRadius - bevelSize
    );
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: baseThickness - bevelThickness * 2,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize,
      bevelThickness,
    });
    geom.rotateX(Math.PI / 2);
    geom.center();
    return geom;
  }, [baseWidth, baseDepth, baseThickness, cornerRadius]);

  // Thumb Notch Lip Geometry (soft beveled ergonomic front cutout [0.52, 0.03, 0.04])
  const thumbNotchGeometry = useMemo(() => {
    const shape = createRoundedRectShape(0.504, 0.022, 0.01);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.004,
      bevelThickness: 0.004,
    });
    geom.center();
    return geom;
  }, []);

  // Lid Chassis Geometry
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

  // 2. Procedural 6-Row Keycap Matrix
  const keycaps = useMemo(
    () => buildProceduralKeyboardLayout(2.54, -0.48, 0.016),
    []
  );

  // 3. Pure GLSL Speaker Grille ShaderMaterial (Zero-Canvas CNC Micro-Dot Perforation)
  const speakerGrilleMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uBodyColor: { value: new THREE.Color(bodyColor) },
      },
      vertexShader: SPEAKER_GRILLE_VERTEX_SHADER,
      fragmentShader: SPEAKER_GRILLE_FRAGMENT_SHADER,
    });
  }, [bodyColor]);

  // 6. Side I/O Port Geometries (Capsule & Trapezoidal HDMI with Metallic Chamfer Rims)
  const portGeometries = useMemo(() => {
    const extrudeFlat = (shape: THREE.Shape, depth: number) => {
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
      g.center();
      return g;
    };

    return {
      magSafeRim: extrudeFlat(createCapsuleShape(0.118, 0.036), 0.004),
      magSafeCavity: extrudeFlat(createCapsuleShape(0.11, 0.03), 0.006),
      tb4Rim: extrudeFlat(createCapsuleShape(0.076, 0.03), 0.004),
      tb4Cavity: extrudeFlat(createCapsuleShape(0.07, 0.024), 0.006),
      hdmiRim: extrudeFlat(createHdmiShape(0.128, 0.042), 0.004),
      hdmiCavity: extrudeFlat(createHdmiShape(0.12, 0.034), 0.006),
      sdxcRim: extrudeFlat(createCapsuleShape(0.228, 0.024), 0.004),
      sdxcCavity: extrudeFlat(createCapsuleShape(0.22, 0.018), 0.006),
    };
  }, []);

  // GPU Resource Cleanup
  useEffect(() => {
    return () => {
      baseChassisGeometry.dispose();
      thumbNotchGeometry.dispose();
      lidChassisGeometry.dispose();
      speakerGrilleMaterial.dispose();
      Object.values(portGeometries).forEach((g) => g.dispose());
    };
  }, [
    baseChassisGeometry,
    thumbNotchGeometry,
    lidChassisGeometry,
    speakerGrilleMaterial,
    portGeometries,
  ]);

  // Hinge rotation angle: 0 deg (flat closed) -> openAngleDeg (open backwards)
  const openAngleRad = (openAngleDeg * Math.PI) / 180;
  const hingeRotationX = -clampedProgress * openAngleRad;

  const rubberFeetPositions: [number, number, number][] = [
    [-1.42, -baseThickness / 2 - 0.006, -0.92],
    [1.42, -baseThickness / 2 - 0.006, -0.92],
    [-1.42, -baseThickness / 2 - 0.006, 0.92],
    [1.42, -baseThickness / 2 - 0.006, 0.92],
  ];

  const magSafePinOffsets = [-0.032, -0.016, 0, 0.016, 0.032];

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <group position={[0, floatY, 0]}>
        {/* ========================================================= */}
        {/* BASE GROUP: Industrial Unibody Spec Modular Assembly      */}
        {/* ========================================================= */}
        <group name="BaseGroup" position={[0, baseThickness / 2, 0]}>
          {/* 1. UNIBODY CHASSIS, THUMB NOTCH LIP & RUBBER FEET */}
          <group name="UnibodyChassisGroup">
            {/* Main Unibody Aluminum Base Case (exact 3.56 x 0.16 x 2.48) */}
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

            {/* Ergonomic Thumb Notch Lip Cutout */}
            <mesh
              name="ThumbNotchLip"
              geometry={thumbNotchGeometry}
              position={[0, baseThickness / 2 - 0.015, baseDepth / 2 - 0.01]}
            >
              <meshStandardMaterial
                color="#0d0e11"
                metalness={0.78}
                roughness={0.34}
              />
            </mesh>

            {/* 4 Bottom Rubber Feet */}
            <group name="RubberFeetGroup">
              {rubberFeetPositions.map((pos, idx) => (
                <mesh key={`foot-${idx}`} position={pos}>
                  <cylinderGeometry args={[0.08, 0.08, 0.012, 16]} />
                  <meshStandardMaterial
                    color="#151619"
                    roughness={0.9}
                    metalness={0.05}
                  />
                </mesh>
              ))}
            </group>
          </group>

          {/* 2. PROCEDURAL 6-ROW KEYCAP MATRIX & ANODIZED WELL */}
          <group name="KeyboardMatrixGroup">
            {/* Recessed Keyboard Well (0.015 deep matte black anodized deck) */}
            <mesh position={[0, baseThickness / 2 - 0.0065, -0.48]}>
              <boxGeometry args={[2.64, 0.015, 1.0]} />
              <meshStandardMaterial
                color="#090a0d"
                roughness={0.7}
                metalness={0.25}
              />
            </mesh>

            {/* Procedural Keycap Array (6 rows + Inverted-T arrows) */}
            {keycaps.map((key) => (
              <group key={key.id} position={[key.x, baseThickness / 2 + 0.008, key.z]}>
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[key.w, 0.014, key.h]} />
                  <meshStandardMaterial
                    color="#131417"
                    roughness={0.52}
                    metalness={0.12}
                  />
                </mesh>
                {key.isTouchId && (
                  <mesh
                    position={[0, 0.0075, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                  >
                    <ringGeometry args={[0.022, 0.029, 24]} />
                    <meshStandardMaterial
                      color="#262830"
                      roughness={0.35}
                      metalness={0.65}
                    />
                  </mesh>
                )}
              </group>
            ))}
          </group>

          {/* 3. DUAL SPEAKER GRILLES (ZERO-CANVAS PURE GLSL CNC MICRO-DOTS) */}
          <group name="SpeakerGrillesGroup">
            <mesh
              name="LeftSpeakerGrille"
              position={[-1.48, baseThickness / 2 + 0.001, -0.28]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={speakerGrilleMaterial}
            >
              <planeGeometry args={[0.22, 1.18]} />
            </mesh>
            <mesh
              name="RightSpeakerGrille"
              position={[1.48, baseThickness / 2 + 0.001, -0.28]}
              rotation={[-Math.PI / 2, 0, 0]}
              material={speakerGrilleMaterial}
            >
              <planeGeometry args={[0.22, 1.18]} />
            </mesh>
          </group>

          {/* 4. FORCE TOUCH TRACKPAD WITH 0.6MM MICRO-GAP */}
          <group name="TrackpadGroup">
            {/* Micro-Gap Dark Chamfer Border ([1.352, 0.001, 0.872]) */}
            <mesh position={[0, baseThickness / 2 + 0.0005, 0.52]}>
              <boxGeometry args={[1.352, 0.001, 0.872]} />
              <meshStandardMaterial
                color="#08090a"
                roughness={0.85}
                metalness={0.1}
              />
            </mesh>

            {/* Matte Glass Force Touch Surface ([1.34, 0.003, 0.86]) */}
            <mesh position={[0, baseThickness / 2 + 0.002, 0.52]} receiveShadow>
              <boxGeometry args={[1.34, 0.003, 0.86]} />
              <meshStandardMaterial
                color={trackpadColor}
                roughness={0.35}
                metalness={0.2}
              />
            </mesh>
          </group>

          {/* 5. BLACK CLUTCH HINGE BARREL */}
          <mesh
            name="ClutchHingeBarrel"
            position={[0, baseThickness / 2 + 0.01, -baseDepth / 2 + 0.04]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.045, 0.045, 3.2, 32]} />
            <meshStandardMaterial
              color="#0a0b0e"
              roughness={0.32}
              metalness={0.18}
            />
          </mesh>

          {/* 6. PHYSICAL SIDE I/O PORTS */}
          <group name="SideIOPortsGroup">
            {/* LEFT EDGE PORTS (x = -baseWidth / 2 - 0.001) */}
            <group
              name="LeftEdgePorts"
              position={[-baseWidth / 2 - 0.001, 0, 0]}
              rotation={[0, -Math.PI / 2, 0]}
            >
              {/* MagSafe 3 Magnetic Power Port (capsule 0.11 x 0.03 + 5 brass pins) */}
              <group name="MagSafe3Port" position={[-0.84, 0, 0]}>
                <mesh geometry={portGeometries.magSafeRim} position={[0, 0, -0.001]}>
                  <meshStandardMaterial
                    color={bodyColor}
                    metalness={0.95}
                    roughness={0.16}
                  />
                </mesh>
                <mesh geometry={portGeometries.magSafeCavity} position={[0, 0, 0.001]}>
                  <meshStandardMaterial
                    color="#07080a"
                    roughness={0.85}
                    metalness={0.15}
                  />
                </mesh>
                {magSafePinOffsets.map((pinX, idx) => (
                  <mesh key={`magsafe-pin-${idx}`} position={[pinX, 0, 0.0045]}>
                    <boxGeometry args={[0.007, 0.008, 0.003]} />
                    <meshStandardMaterial
                      color="#c9a659"
                      metalness={0.92}
                      roughness={0.22}
                    />
                  </mesh>
                ))}
              </group>

              {/* 2x Thunderbolt 4 / USB-C Ports (capsule 0.07 x 0.024) */}
              {[-0.62, -0.46].map((portZ, idx) => (
                <group key={`left-tb4-${idx}`} position={[portZ, 0, 0]}>
                  <mesh geometry={portGeometries.tb4Rim} position={[0, 0, -0.001]}>
                    <meshStandardMaterial
                      color={bodyColor}
                      metalness={0.95}
                      roughness={0.16}
                    />
                  </mesh>
                  <mesh geometry={portGeometries.tb4Cavity} position={[0, 0, 0.001]}>
                    <meshStandardMaterial
                      color="#060709"
                      roughness={0.85}
                      metalness={0.15}
                    />
                  </mesh>
                  {/* Internal USB-C Contact Tongue */}
                  <mesh position={[0, 0, 0.0042]}>
                    <boxGeometry args={[0.048, 0.005, 0.003]} />
                    <meshStandardMaterial
                      color="#16181e"
                      roughness={0.5}
                      metalness={0.4}
                    />
                  </mesh>
                </group>
              ))}

              {/* 3.5mm Audio Jack (cylinder radius 0.02 + metallic bevel ring) */}
              <group name="AudioJack35mm" position={[-0.3, 0, 0]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.0005]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.004, 24]} />
                  <meshStandardMaterial
                    color={bodyColor}
                    metalness={0.95}
                    roughness={0.16}
                  />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.0015]}>
                  <cylinderGeometry args={[0.02, 0.02, 0.006, 24]} />
                  <meshStandardMaterial
                    color="#050608"
                    roughness={0.9}
                    metalness={0.1}
                  />
                </mesh>
              </group>
            </group>

            {/* RIGHT EDGE PORTS (x = baseWidth / 2 + 0.001) */}
            <group
              name="RightEdgePorts"
              position={[baseWidth / 2 + 0.001, 0, 0]}
              rotation={[0, Math.PI / 2, 0]}
            >
              {/* HDMI Port (rounded trapezoidal recess width 0.12) */}
              <group name="HdmiPort" position={[0.8, 0, 0]}>
                <mesh geometry={portGeometries.hdmiRim} position={[0, 0, -0.001]}>
                  <meshStandardMaterial
                    color={bodyColor}
                    metalness={0.95}
                    roughness={0.16}
                  />
                </mesh>
                <mesh geometry={portGeometries.hdmiCavity} position={[0, 0, 0.001]}>
                  <meshStandardMaterial
                    color="#060709"
                    roughness={0.85}
                    metalness={0.15}
                  />
                </mesh>
                {/* HDMI Internal Contact Bar */}
                <mesh position={[0, 0.003, 0.0042]}>
                  <boxGeometry args={[0.084, 0.007, 0.003]} />
                  <meshStandardMaterial
                    color="#1a1c22"
                    roughness={0.45}
                    metalness={0.5}
                  />
                </mesh>
              </group>

              {/* 1x Thunderbolt 4 / USB-C Port */}
              <group name="RightTb4Port" position={[0.58, 0, 0]}>
                <mesh geometry={portGeometries.tb4Rim} position={[0, 0, -0.001]}>
                  <meshStandardMaterial
                    color={bodyColor}
                    metalness={0.95}
                    roughness={0.16}
                  />
                </mesh>
                <mesh geometry={portGeometries.tb4Cavity} position={[0, 0, 0.001]}>
                  <meshStandardMaterial
                    color="#060709"
                    roughness={0.85}
                    metalness={0.15}
                  />
                </mesh>
                <mesh position={[0, 0, 0.0042]}>
                  <boxGeometry args={[0.048, 0.005, 0.003]} />
                  <meshStandardMaterial
                    color="#16181e"
                    roughness={0.5}
                    metalness={0.4}
                  />
                </mesh>
              </group>

              {/* SDXC Card Slot (flat slot 0.22 x 0.018) */}
              <group name="SdxcSlot" position={[0.32, 0, 0]}>
                <mesh geometry={portGeometries.sdxcRim} position={[0, 0, -0.001]}>
                  <meshStandardMaterial
                    color={bodyColor}
                    metalness={0.95}
                    roughness={0.16}
                  />
                </mesh>
                <mesh geometry={portGeometries.sdxcCavity} position={[0, 0, 0.001]}>
                  <meshStandardMaterial
                    color="#050608"
                    roughness={0.9}
                    metalness={0.1}
                  />
                </mesh>
              </group>
            </group>
          </group>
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
            <mesh position={[0, -0.001, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <planeGeometry args={[baseWidth - 0.04, baseDepth - 0.04]} />
              <meshStandardMaterial
                color={bezelColor}
                roughness={0.2}
                metalness={0.3}
              />
            </mesh>

            {/* High-Luminance Active Screen Surface (16:10 Display) */}
            <mesh position={[0, -0.003, 0.016]} rotation={[Math.PI / 2, 0, 0]}>
              <planeGeometry args={[screenWidth, screenHeight]} />
              <meshStandardMaterial
                map={activeTexture || undefined}
                color={activeTexture ? '#ffffff' : '#07080b'}
                roughness={0.22}
                metalness={0.04}
                emissive={activeTexture ? '#ffffff' : '#030406'}
                emissiveMap={activeTexture || undefined}
                emissiveIntensity={screenEmissive}
              />
            </mesh>

            {/* Front Anti-Reflective PBR Physical Glass Shield */}
            <mesh position={[0, -0.006, 0.018]} rotation={[Math.PI / 2, 0, 0]}>
              <planeGeometry args={[screenWidth + 0.04, screenHeight + 0.04]} />
              <meshPhysicalMaterial
                color="#ffffff"
                roughness={0.06}
                metalness={0.05}
                clearcoat={1.0}
                clearcoatRoughness={0.04}
                transparent={true}
                opacity={0.08}
                depthWrite={false}
              />
            </mesh>

            {/* Camera Notch Visual Housing */}
            <mesh position={[0, -0.004, -baseDepth / 2 + 0.14]}>
              <boxGeometry args={[0.24, 0.005, 0.06]} />
              <meshBasicMaterial color="#020203" />
            </mesh>

            {/* Camera Lens Indicator Dot */}
            <mesh position={[0, -0.005, -baseDepth / 2 + 0.14]} rotation={[Math.PI / 2, 0, 0]}>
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
