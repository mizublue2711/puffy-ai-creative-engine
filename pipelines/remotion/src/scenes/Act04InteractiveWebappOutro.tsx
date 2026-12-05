import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  AbsoluteFill,
  Easing,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { BlackRockStage } from "../components/props-3d/BlackRockStage";
import { DigitalMagnifier3D } from "../components/props-3d/DigitalMagnifier3D";
import { MacBookPro3DStage } from "../components/props-3d/MacBookPro3DStage";
import {
  STUDIO_CANVAS_CONFIG,
  StudioLightingRig,
} from "../components/props-3d/StudioLightingRig";

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;

// MacBookPro3DStage 16" display geometry SSOT (openAngleDeg = 115)
const HINGE_Y = 0.08;
const HINGE_Z = -1.24;
const LID_ANGLE_RAD = (-115 * Math.PI) / 180;
const COS_LID = Math.cos(LID_ANGLE_RAD);
const SIN_LID = Math.sin(LID_ANGLE_RAD);
const SCREEN_WIDTH = 3.42;
const SCREEN_HEIGHT = 2.14;
const SCREEN_Z_CENTER = 1.24 + 0.016;
const SCREEN_TILT_X = (-25 * Math.PI) / 180; // Parallel to the 115-deg open display

// BlackRockStage spatial grounding SSOT: plateau at y = +0.35, rubber feet bottom at -0.012
const LAPTOP_POS_Y = 0.362;
const LAPTOP_ROT_Y = -0.18;
const COS_LAPTOP_Y = Math.cos(LAPTOP_ROT_Y);
const SIN_LAPTOP_Y = Math.sin(LAPTOP_ROT_Y);

// Safari Browser Chrome Bar logical dimensions (mapped cleanly onto MacBook 16:10 top strip)
const BROWSER_BAR_WIDTH = 960;
const BROWSER_BAR_HEIGHT = 34;
const BROWSER_BAR_V_FRAC =
  (BROWSER_BAR_HEIGHT / BROWSER_BAR_WIDTH) * (SCREEN_WIDTH / SCREEN_HEIGHT);

interface Act04CameraState {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

/**
 * Deterministic 4-Phase Camera Choreography (390 frames @ 30fps, 13.0s):
 * Calibrated for MacBookPro3DStage anchored flush on BlackRockStage (y = 0.362, rotY = -0.18):
 * - Phase 1 (Frames 0..65): CLIFF_TO_SCREEN_SWOOP — Worm's-eye view along weathered basalt cliff (f0..15),
 *   then spring-accelerated crane-up swoop (f15..65, damping: 22, stiffness: 120) to Hero 3D reveal.
 * - Phase 2 (Frames 65..190): TACTILE_INSPECT_AND_DOCK — Level head-on dolly-in to ~75.4% screen height.
 * - Phase 3 (Frames 190..295): OFF_AXIS_200PX_BEATS + 3/4 orbit placing pedestal & laptop in left ~55%.
 * - Phase 4 (Frames 295..390): LOCKDOWN_AND_3S_DRIFT — 3.0s damped slow micro-drift (~1.2° glide).
 */
function computeAct04CameraState(frame: number, fps: number): Act04CameraState {
  // Phase 1 (f0..65): Worm's-eye micro-glide (f0..15) -> Spring crane-up swoop (f15..65)
  const p1PreGlide = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });
  const p1SwoopSpring = spring({
    frame: Math.max(0, frame - 15),
    fps,
    config: { damping: 22, stiffness: 120, mass: 1.1 },
    durationInFrames: 50,
  });
  const p1SwoopSmooth = interpolate(frame, [15, 65], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const p1Swoop =
    frame < 15 ? 0 : clamp(lerp(p1SwoopSmooth, p1SwoopSpring, 0.45), 0, 1);

  // Phase 2 (f65..190): Head-on dolly-in to screen (~75.4% height)
  const p2 = interpolate(frame, [65, 190], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  // Phase 3 (f190..295): Artistic 3/4 orbit & left-55% reframe for right-side CTA Safe Zone
  const p3Spring = spring({
    frame: Math.max(0, frame - 190),
    fps,
    config: { damping: 26, stiffness: 48, mass: 1.3 },
    durationInFrames: 105,
  });
  const p3Smooth = interpolate(frame, [190, 295], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const p3 = frame < 190 ? 0 : clamp(lerp(p3Smooth, p3Spring, 0.3), 0, 1);

  // Phase 4 (f295..390): 3.0s damped slow micro-drift (~1.2° inertial glide)
  const p4Drift = interpolate(frame, [295, 390], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  // Keyframe 0A (f0): Worm's-eye view outside basalt cliff wall (r = 3.16)
  const k0StartPos: [number, number, number] = [-1.15, 0.2, 2.95];
  const k0StartLook: [number, number, number] = [0.1, 0.38, 0.0];

  // Keyframe 0B (f15): Subtle cliff-edge creep before crane-up burst
  const k0CreepPos: [number, number, number] = [-1.08, 0.24, 3.1];
  const k0CreepLook: [number, number, number] = [0.08, 0.44, -0.05];

  // Keyframe 1 (f65): Full BlackRockStage + Space Gray MacBook Pro Hero 3D reveal
  const k1Pos: [number, number, number] = [-0.55, 2.45, 7.1];
  const k1Look: [number, number, number] = [0.1, 1.18, -0.35];

  // Keyframe 2 (f190): Level head-on dolly-in to screen (~75.4% height)
  const k2Pos: [number, number, number] = [-0.46, 2.16, 2.6];
  const k2Look: [number, number, number] = [0.32, 1.58, -1.74];

  // Keyframe 3 (f295): 3/4 artistic orbit, pedestal + laptop in left ~55%, clean right CTA Safe Zone
  const k3Pos: [number, number, number] = [-2.35, 2.55, 7.65];
  const k3Look: [number, number, number] = [1.75, 1.18, -0.4];

  // Keyframe 4 (f390): Damped 3s slow micro-drift (~1.2° glide)
  const k4Pos: [number, number, number] = [-2.52, 2.62, 7.92];
  const k4Look: [number, number, number] = [1.78, 1.2, -0.4];

  let pos: [number, number, number];
  let look: [number, number, number];
  let fov = 34;

  if (frame < 15) {
    pos = [
      lerp(k0StartPos[0], k0CreepPos[0], p1PreGlide),
      lerp(k0StartPos[1], k0CreepPos[1], p1PreGlide),
      lerp(k0StartPos[2], k0CreepPos[2], p1PreGlide),
    ];
    look = [
      lerp(k0StartLook[0], k0CreepLook[0], p1PreGlide),
      lerp(k0StartLook[1], k0CreepLook[1], p1PreGlide),
      lerp(k0StartLook[2], k0CreepLook[2], p1PreGlide),
    ];
    fov = 42;
  } else if (frame <= 65) {
    pos = [
      lerp(k0CreepPos[0], k1Pos[0], p1Swoop),
      lerp(k0CreepPos[1], k1Pos[1], p1Swoop),
      lerp(k0CreepPos[2], k1Pos[2], p1Swoop),
    ];
    look = [
      lerp(k0CreepLook[0], k1Look[0], p1Swoop),
      lerp(k0CreepLook[1], k1Look[1], p1Swoop),
      lerp(k0CreepLook[2], k1Look[2], p1Swoop),
    ];
    fov = lerp(42, 34, p1Swoop);
  } else if (frame <= 190) {
    pos = [
      lerp(k1Pos[0], k2Pos[0], p2),
      lerp(k1Pos[1], k2Pos[1], p2),
      lerp(k1Pos[2], k2Pos[2], p2),
    ];
    look = [
      lerp(k1Look[0], k2Look[0], p2),
      lerp(k1Look[1], k2Look[1], p2),
      lerp(k1Look[2], k2Look[2], p2),
    ];
  } else if (frame <= 295) {
    pos = [
      lerp(k2Pos[0], k3Pos[0], p3),
      lerp(k2Pos[1], k3Pos[1], p3),
      lerp(k2Pos[2], k3Pos[2], p3),
    ];
    look = [
      lerp(k2Look[0], k3Look[0], p3),
      lerp(k2Look[1], k3Look[1], p3),
      lerp(k2Look[2], k3Look[2], p3),
    ];
  } else {
    pos = [
      lerp(k3Pos[0], k4Pos[0], p4Drift),
      lerp(k3Pos[1], k4Pos[1], p4Drift),
      lerp(k3Pos[2], k4Pos[2], p4Drift),
    ];
    look = [
      lerp(k3Look[0], k4Look[0], p4Drift),
      lerp(k3Look[1], k4Look[1], p4Drift),
      lerp(k3Look[2], k4Look[2], p4Drift),
    ];
  }

  return {
    position: pos,
    lookAt: look,
    fov,
  };
}

/**
 * Solves an 8x8 linear system (Gaussian elimination with partial pivoting)
 * to compute the exact CSS `matrix3d(...)` projective homography mapping
 * (0,0)-(srcW,srcH) onto 4 projected 2D screen corners [TL, TR, BR, BL].
 */
function computeHomographyMatrix3d(
  srcW: number,
  srcH: number,
  dst: [[number, number], [number, number], [number, number], [number, number]],
): string {
  const src: [number, number][] = [
    [0, 0],
    [srcW, 0],
    [srcW, srcH],
    [0, srcH],
  ];

  // Build augmented 8x9 matrix
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = src[i];
    const [x, y] = dst[i];
    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v, x]);
    A.push([0, 0, 0, u, v, 1, -y * u, -y * v, y]);
  }

  // Gaussian elimination with partial pivoting
  for (let col = 0; col < 8; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let r = col + 1; r < 8; r++) {
      const val = Math.abs(A[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }
    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-12) return "none";

    for (let c = col; c <= 8; c++) {
      A[col][c] /= pivot;
    }
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let c = col; c <= 8; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  const h0 = A[0][8];
  const h1 = A[1][8];
  const h2 = A[2][8];
  const h3 = A[3][8];
  const h4 = A[4][8];
  const h5 = A[5][8];
  const h6 = A[6][8];
  const h7 = A[7][8];

  // Column-major CSS matrix3d
  return `matrix3d(${h0}, ${h3}, 0, ${h6}, ${h1}, ${h4}, 0, ${h7}, 0, 0, 1, 0, ${h2}, ${h5}, 0, 1)`;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeInOutCubic = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/**
 * Exact macOS cursor trajectory matching `screen_tactile_rebound_demo.mp4` (1920x1080):
 * - f0..29: subtle idle near upper-right mattress
 * - f30..52: glides smoothly onto mattress center (960, 545)
 * - f52..89: holds click pressing 70mm local memory-foam dent
 * - f90..149: releases click & lifts to (1130, 395) while viscoelastic foam rebounds
 * - f150..179: glides to BedroomConfiguratorDock 'Milan (Royal)' button (815, 865) & clicks
 */
function sampleCursorUvAtFrame(f: number): { u: number; v: number; pressed: boolean } {
  const startX = 1360;
  const startY = 310;
  const hitX = 960;
  const hitY = 545;
  const liftX = 1130;
  const liftY = 395;
  const milanX = 815;
  const milanY = 865;

  let px = startX;
  let py = startY;
  let pressed = false;

  if (f < 30) {
    const t = easeInOutCubic(f / 29);
    px = lerp(startX + 40, startX, t);
    py = lerp(startY - 20, startY, t);
  } else if (f < 60) {
    const moveT = easeInOutCubic(clamp((f - 30) / 20, 0, 1));
    px = lerp(startX, hitX, moveT);
    py = lerp(startY, hitY, moveT);
    pressed = f >= 52;
  } else if (f < 90) {
    px = hitX;
    py = hitY;
    pressed = true;
  } else if (f < 150) {
    const liftT = easeInOutCubic(clamp((f - 90) / 28, 0, 1));
    px = lerp(hitX, liftX, liftT);
    py = lerp(hitY, liftY, liftT);
  } else {
    const dockT = easeInOutCubic(clamp((f - 150) / 14, 0, 1));
    px = lerp(liftX, milanX, dockT);
    py = lerp(liftY, milanY, dockT);
    pressed = f >= 164 && f <= 170;
  }

  return {
    u: clamp(px / CANVAS_WIDTH, 0.04, 0.96),
    v: clamp(1 - py / CANVAS_HEIGHT, 0.04, 0.96),
    pressed,
  };
}

/**
 * Deterministic spring-damped cursor tracker (scrubbing-safe in Remotion):
 * Smoothly averages recent cursor positions for authentic physical inertia.
 */
function sampleSpringTrackedCursor(frame: number): {
  u: number;
  v: number;
  clickDepth: number;
} {
  let sumU = 0;
  let sumV = 0;
  let sumPress = 0;
  let totalWeight = 0;
  const windowFrames = 9;

  for (let i = 0; i < windowFrames; i++) {
    const f = Math.max(0, frame - i);
    const weight = Math.exp(-i * 0.34);
    const s = sampleCursorUvAtFrame(f);
    sumU += s.u * weight;
    sumV += s.v * weight;
    sumPress += (s.pressed ? 1 : 0) * weight;
    totalWeight += weight;
  }

  return {
    u: sumU / totalWeight,
    v: sumV / totalWeight,
    clickDepth: sumPress / totalWeight,
  };
}

/**
 * Projects a screen texture UV (u, v) + outward normal hover distance onto
 * MacBookPro3DStage's 115° open Retina display (local or world space).
 */
function projectScreenUvToWorld(
  u: number,
  v: number,
  hoverNormalDist: number,
  applyLaptopTransform = true,
): [number, number, number] {
  const localX = (u - 0.5) * SCREEN_WIDTH;
  const localY = -0.003 - hoverNormalDist;
  const localZ = SCREEN_Z_CENTER + (v - 0.5) * SCREEN_HEIGHT;

  const macX = localX;
  const macY = HINGE_Y + (localY * COS_LID - localZ * SIN_LID);
  const macZ = HINGE_Z + (localY * SIN_LID + localZ * COS_LID);

  if (!applyLaptopTransform) {
    return [macX, macY, macZ];
  }

  const worldX = macX * COS_LAPTOP_Y + macZ * SIN_LAPTOP_Y;
  const worldY = macY + LAPTOP_POS_Y;
  const worldZ = -macX * SIN_LAPTOP_Y + macZ * COS_LAPTOP_Y;

  return [worldX, worldY, worldZ];
}

interface CameraRigProps {
  cameraState: Act04CameraState;
}

/**
 * Deterministic Remotion frame-driven camera & viewport lock:
 * - Forces WebGL renderer buffer to exact 1920x1080 regardless of Remotion Studio CSS zoom.
 * - Applies the shared 3-phase camera choreography state cleanly on every frame.
 */
const Act04CameraRig: React.FC<CameraRigProps> = ({ cameraState }) => {
  const { camera, gl } = useThree();

  useEffect(() => {
    gl.setPixelRatio(1);
    gl.setSize(CANVAS_WIDTH, CANVAS_HEIGHT, false);
  }, [gl]);

  useEffect(() => {
    const [camX, camY, camZ] = cameraState.position;
    const [lookX, lookY, lookZ] = cameraState.lookAt;

    camera.position.set(camX, camY, camZ);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = CANVAS_WIDTH / CANVAS_HEIGHT;
      camera.fov = cameraState.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(lookX, lookY, lookZ);
  }, [camera, cameraState]);

  return null;
};

interface SafariBrowserChromeBarProps {
  frame: number;
  fps: number;
  cameraState: Act04CameraState;
}

/**
 * VisionOS-inspired macOS / Safari Browser Chrome Bar:
 * - Perspective-tracked via exact 3D-to-2D homography onto the top edge of the 115° MacBook display.
 * - Slides down (Y: -20px -> 0px, opacity: 0 -> 1) during frames 20..60 as the camera dollies out.
 */
const SafariBrowserChromeBar: React.FC<SafariBrowserChromeBarProps> = ({
  frame,
  fps,
  cameraState,
}) => {
  const matrix3d = useMemo(() => {
    const cam = new THREE.PerspectiveCamera(
      cameraState.fov,
      CANVAS_WIDTH / CANVAS_HEIGHT,
      0.1,
      100,
    );
    cam.position.set(...cameraState.position);
    cam.lookAt(...cameraState.lookAt);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();

    const projectCorner = (u: number, v: number): [number, number] => {
      const [wx, wy, wz] = projectScreenUvToWorld(u, v, 0.004);
      const projected = new THREE.Vector3(wx, wy, wz).project(cam);
      return [
        (projected.x + 1) * 0.5 * CANVAS_WIDTH,
        (1 - projected.y) * 0.5 * CANVAS_HEIGHT,
      ];
    };

    const tl = projectCorner(0, 1);
    const tr = projectCorner(1, 1);
    const br = projectCorner(1, 1 - BROWSER_BAR_V_FRAC);
    const bl = projectCorner(0, 1 - BROWSER_BAR_V_FRAC);

    return computeHomographyMatrix3d(BROWSER_BAR_WIDTH, BROWSER_BAR_HEIGHT, [
      tl,
      tr,
      br,
      bl,
    ]);
  }, [cameraState]);

  // Slide-down entrance at frames 32..65 as camera crests the basalt cliff
  const revealSpring = spring({
    frame: Math.max(0, frame - 32),
    fps,
    config: { damping: 20, stiffness: 95, mass: 0.9 },
    durationInFrames: 33,
  });
  const revealLinear = interpolate(frame, [32, 65], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const revealProgress =
    frame < 32 ? 0 : clamp(lerp(revealLinear, revealSpring, 0.4), 0, 1);

  const slideY = interpolate(revealProgress, [0, 1], [-20, 0]);
  const barOpacity = interpolate(frame, [32, 54], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });

  if (barOpacity <= 0.001 || matrix3d === "none") {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: BROWSER_BAR_WIDTH,
        height: BROWSER_BAR_HEIGHT,
        transformOrigin: "0 0",
        transform: matrix3d,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          padding: "0 14px",
          boxSizing: "border-box",
          background: "rgba(20, 22, 28, 0.85)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          opacity: barOpacity,
          transform: `translateY(${slideY}px)`,
        }}
      >
        {/* Left: macOS Traffic Lights (10px diameter) */}
        <div
          style={{
            position: "absolute",
            left: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              backgroundColor: "#FF5F56",
              boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.22)",
              display: "block",
            }}
          />
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              backgroundColor: "#FFBD2E",
              boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.22)",
              display: "block",
            }}
          />
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              backgroundColor: "#27C93F",
              boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.22)",
              display: "block",
            }}
          />
        </div>

        {/* Center: Frosted Capsule URL Bar */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
            padding: "3px 22px",
            borderRadius: 999,
            background: "rgba(255, 255, 255, 0.07)",
            border: "1px solid rgba(255, 255, 255, 0.09)",
            boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.06)",
          }}
        >
          <span
            style={{
              fontFamily:
                "'SF Mono', ui-monospace, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              fontSize: 11,
              fontWeight: 500,
              letterSpacing: "0.02em",
              color: "#E0E2EC",
              lineHeight: 1.2,
              whiteSpace: "nowrap",
            }}
          >
            🔒 enter-to-dream.artificialcraft.space
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * Remotion-synced HTML5 VideoTexture hook:
 * Seeks video deterministically to `frame / fps` guarded by delayRender().
 */
function useRemotionVideoTexture(
  src: string,
  frame: number,
  fps: number,
  label: string,
): THREE.VideoTexture | null {
  const [texture, setTexture] = useState<THREE.VideoTexture | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const textureRef = useRef<THREE.VideoTexture | null>(null);

  useEffect(() => {
    const video = document.createElement("video");
    video.src = src;
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.loop = true;
    video.load();

    const tex = new THREE.VideoTexture(video);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;

    videoRef.current = video;
    textureRef.current = tex;
    setTexture(tex);

    return () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
      tex.dispose();
      videoRef.current = null;
      textureRef.current = null;
      setTexture(null);
    };
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    const tex = textureRef.current;
    if (!video || !tex) return;

    let cancelled = false;
    const handle = delayRender(`Syncing ${label} frame ${frame}`);

    const finish = () => {
      if (cancelled) return;
      cancelled = true;
      tex.needsUpdate = true;
      continueRender(handle);
    };

    const timeoutId = window.setTimeout(finish, 3000);

    const seekToTarget = () => {
      const dur =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : 6.0;
      const rawTime = frame / Math.max(1, fps);
      const targetTime = Math.min(
        Math.max(0, rawTime % dur),
        Math.max(0, dur - 0.001),
      );

      if (
        video.readyState >= 2 &&
        Math.abs(video.currentTime - targetTime) < 0.008
      ) {
        window.clearTimeout(timeoutId);
        finish();
        return;
      }

      const onSeeked = () => {
        video.removeEventListener("seeked", onSeeked);
        window.clearTimeout(timeoutId);
        finish();
      };
      video.addEventListener("seeked", onSeeked);
      try {
        video.currentTime = targetTime;
      } catch {
        video.removeEventListener("seeked", onSeeked);
        window.clearTimeout(timeoutId);
        finish();
      }
    };

    if (video.readyState >= 1) {
      seekToTarget();
    } else {
      const onLoaded = () => {
        video.removeEventListener("loadeddata", onLoaded);
        video.removeEventListener("loadedmetadata", onLoaded);
        seekToTarget();
      };
      video.addEventListener("loadeddata", onLoaded);
      video.addEventListener("loadedmetadata", onLoaded);
    }

    return () => {
      window.clearTimeout(timeoutId);
      if (!cancelled) {
        cancelled = true;
        continueRender(handle);
      }
    };
  }, [frame, fps, label, texture]);

  return texture;
}

interface Phase3BeatsProps {
  frame: number;
  fps: number;
}

/**
 * Phase 3 Beats 1..3 (Frames 190..275):
 * - Beat 1 (f190..220): 200px 'NOT A RENDER.' off-axis snap (-12deg / -16deg skew -> 0) + laser tag.
 * - Beat 2A (f220..235): 200px 'IT'S LIVE.' symmetric off-axis snap (+10deg / +14deg skew -> 0).
 * - Beat 2B (f235..250): 185px '3D SHOWROOM.' Z-slam with gradient & Cyan neon burst.
 * - Beat 3 (f250..275): 3 staggered 72px monospace neon capsule tags snapping in at f250, f258, f266.
 */
const Phase3KineticBeatsOverlay: React.FC<Phase3BeatsProps> = ({
  frame,
  fps,
}) => {
  if (frame < 190 || frame >= 276) {
    return null;
  }

  // Dynamic DoF contrast scrim (f190..275) so 200px typography pops over the orbiting 3D laptop
  const scrimOpacity =
    frame < 196
      ? interpolate(frame, [190, 196], [0, 0.54], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : frame > 271
        ? interpolate(frame, [271, 276], [0.54, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })
        : 0.54;

  // Beat 1: f190..220
  const b1Active = frame >= 190 && frame < 220;
  const b1Spring = spring({
    frame: Math.max(0, frame - 190),
    fps,
    config: { damping: 10, stiffness: 260, mass: 0.7 },
    durationInFrames: 12,
  });
  const b1Rot = lerp(-12, 0, b1Spring);
  const b1Skew = lerp(-16, 0, b1Spring);
  const b1Scale = lerp(1.45, 1.0, b1Spring);
  const b1Blur = Math.max(0, lerp(14, 0, clamp(b1Spring * 1.15, 0, 1)));
  const b1ExitOp =
    frame >= 216
      ? interpolate(frame, [216, 220], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  const b1Opacity = clamp(b1Spring * 2.2, 0, 1) * b1ExitOp;
  const b1Chroma = Math.max(0, 1 - clamp(b1Spring, 0, 1)) * 7;

  // Beat 2A: f220..235
  const b2aActive = frame >= 220 && frame < 235;
  const b2aSpring = spring({
    frame: Math.max(0, frame - 220),
    fps,
    config: { damping: 10, stiffness: 280, mass: 0.65 },
    durationInFrames: 10,
  });
  const b2aRot = lerp(10, 0, b2aSpring);
  const b2aSkew = lerp(14, 0, b2aSpring);
  const b2aScale = lerp(1.4, 1.0, b2aSpring);
  const b2aBlur = Math.max(0, lerp(12, 0, clamp(b2aSpring * 1.2, 0, 1)));
  const b2aExitOp =
    frame >= 232
      ? interpolate(frame, [232, 235], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  const b2aOpacity = clamp(b2aSpring * 2.4, 0, 1) * b2aExitOp;
  const b2aChroma = Math.max(0, 1 - clamp(b2aSpring, 0, 1)) * 6;

  // Beat 2B: f235..250
  const b2bActive = frame >= 235 && frame < 250;
  const b2bSpring = spring({
    frame: Math.max(0, frame - 235),
    fps,
    config: { damping: 11, stiffness: 260, mass: 0.7 },
    durationInFrames: 11,
  });
  const b2bScale = lerp(1.35, 1.0, b2bSpring);
  const b2bRot = lerp(-6, 0, b2bSpring);
  const b2bBlur = Math.max(0, lerp(10, 0, clamp(b2bSpring * 1.2, 0, 1)));
  const b2bExitOp =
    frame >= 247
      ? interpolate(frame, [247, 250], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  const b2bOpacity = clamp(b2bSpring * 2.4, 0, 1) * b2bExitOp;
  const b2bBurstOp =
    interpolate(frame, [235, 240, 250], [0, 0.72, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });

  // Beat 3: f250..275
  const b3Active = frame >= 250 && frame < 276;
  const b3ExitOp =
    frame >= 272
      ? interpolate(frame, [272, 276], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;

  const beat3Tags = [
    { startFrame: 250, text: "[ 🌐 360° SPATIAL ]" },
    { startFrame: 258, text: "[ ☁️ 70MM FOAM DENT ]" },
    { startFrame: 266, text: "[ 💥 10-LAYER EXPLODE ]" },
  ];

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 70,
        pointerEvents: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Dynamic DoF Contrast Scrim */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at center, rgba(11,13,17,0.72) 0%, rgba(11,13,17,0.42) 100%)",
          opacity: scrimOpacity,
        }}
      />

      {/* Beat 1: NOT A RENDER. */}
      {b1Active && (
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            opacity: b1Opacity,
            transform: `rotate(${b1Rot}deg) skewX(${b1Skew}deg) scale(${b1Scale})`,
            filter: b1Blur > 0.2 ? `blur(${b1Blur.toFixed(1)}px)` : "none",
          }}
        >
          <div
            style={{
              fontFamily:
                "'SF Mono', ui-monospace, Menlo, Consolas, monospace",
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: "0.2em",
              color: "#00F0FF",
              marginBottom: 22,
              textShadow: "0 0 14px rgba(0, 240, 255, 0.7)",
            }}
          >
            [ SYSTEM VERIFIED // ZERO VIDEO CODEC ]
          </div>
          <div
            style={{
              fontFamily:
                "'Space Grotesk', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
              fontSize: 200,
              fontWeight: 900,
              color: "#FFFFFF",
              letterSpacing: "-0.04em",
              lineHeight: 0.9,
              textAlign: "center",
              whiteSpace: "nowrap",
              textShadow:
                b1Chroma > 0.3
                  ? `${b1Chroma.toFixed(1)}px 0 0 rgba(0,240,255,0.85), -${b1Chroma.toFixed(1)}px 0 0 rgba(255,40,120,0.85), 0 18px 50px rgba(0,0,0,0.75)`
                  : "0 18px 50px rgba(0,0,0,0.75)",
            }}
          >
            NOT A RENDER.
          </div>
        </div>
      )}

      {/* Beat 2A: IT'S LIVE. */}
      {b2aActive && (
        <div
          style={{
            position: "relative",
            opacity: b2aOpacity,
            transform: `rotate(${b2aRot}deg) skewX(${b2aSkew}deg) scale(${b2aScale})`,
            filter: b2aBlur > 0.2 ? `blur(${b2aBlur.toFixed(1)}px)` : "none",
          }}
        >
          <div
            style={{
              fontFamily:
                "'Space Grotesk', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
              fontSize: 200,
              fontWeight: 900,
              color: "#FFFFFF",
              letterSpacing: "-0.04em",
              lineHeight: 0.9,
              textAlign: "center",
              whiteSpace: "nowrap",
              textShadow:
                b2aChroma > 0.3
                  ? `${b2aChroma.toFixed(1)}px 0 0 rgba(0,240,255,0.85), -${b2aChroma.toFixed(1)}px 0 0 rgba(255,40,120,0.85), 0 18px 50px rgba(0,0,0,0.75)`
                  : "0 18px 50px rgba(0,0,0,0.75)",
            }}
          >
            IT&apos;S LIVE.
          </div>
        </div>
      )}

      {/* Beat 2B: 3D SHOWROOM. */}
      {b2bActive && (
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: b2bOpacity,
            transform: `scale(${b2bScale}) rotate(${b2bRot}deg)`,
            filter: b2bBlur > 0.2 ? `blur(${b2bBlur.toFixed(1)}px)` : "none",
          }}
        >
          {/* Radial Cyan Neon Burst */}
          <div
            style={{
              position: "absolute",
              width: 1100,
              height: 360,
              borderRadius: "50%",
              background:
                "radial-gradient(ellipse at center, rgba(0,240,255,0.52) 0%, rgba(0,128,128,0.22) 45%, transparent 72%)",
              filter: "blur(36px)",
              opacity: b2bBurstOp,
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "relative",
              fontFamily:
                "'Space Grotesk', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
              fontSize: 185,
              fontWeight: 900,
              letterSpacing: "-0.04em",
              lineHeight: 0.92,
              textAlign: "center",
              whiteSpace: "nowrap",
              background: "linear-gradient(135deg, #FFFFFF 20%, #00F0FF 80%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 12px 36px rgba(0, 240, 255, 0.35))",
            }}
          >
            3D SHOWROOM.
          </div>
        </div>
      )}

      {/* Beat 3: 3x 72px Capsule Tags Snap-In */}
      {b3Active && (
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 24,
            opacity: b3ExitOp,
          }}
        >
          {beat3Tags.map((tag) => {
            if (frame < tag.startFrame) return null;
            const tagSpring = spring({
              frame: frame - tag.startFrame,
              fps,
              config: { damping: 11, stiffness: 260, mass: 0.7 },
              durationInFrames: 12,
            });
            const tagScale = lerp(0.3, 1.0, tagSpring);
            const tagOp = clamp(tagSpring * 2.2, 0, 1);
            return (
              <div
                key={tag.text}
                style={{
                  fontFamily:
                    "'SF Mono', ui-monospace, Menlo, Consolas, monospace",
                  fontSize: 72,
                  fontWeight: 800,
                  color: "#00F0FF",
                  textAlign: "center",
                  lineHeight: 1.08,
                  padding: "12px 42px",
                  borderRadius: 9999,
                  background: "rgba(10, 16, 26, 0.78)",
                  border: "1.5px solid rgba(0, 240, 255, 0.45)",
                  boxShadow:
                    "0 12px 40px rgba(0, 0, 0, 0.55), 0 0 28px rgba(0, 240, 255, 0.25)",
                  backdropFilter: "blur(16px)",
                  WebkitBackdropFilter: "blur(16px)",
                  opacity: tagOp,
                  transform: `scale(${tagScale})`,
                  whiteSpace: "nowrap",
                }}
              >
                {tag.text}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface Beat4LockdownProps {
  frame: number;
  fps: number;
}

/**
 * Beat 4 (Frames 275..390):
 * - Right-half Safe Zone lockdown (left: 54%, top: 22%, width: 42%).
 * - Compact 40px Headline + Subheadline.
 * - Redesigned Pill CTA with 3-Layer SVG Electric Neon Border Beam Tracer
 *   orbiting continuously around the perimeter + f295 click & Bloom Pulse Flash
 *   + 3.0s sustained Cyan/Ocean Teal radiant glow through frame 390.
 */
const Beat4NeonBeamLockdown: React.FC<Beat4LockdownProps> = ({
  frame,
  fps,
}) => {
  if (frame < 274) {
    return null;
  }

  const enterSpring = spring({
    frame: Math.max(0, frame - 275),
    fps,
    config: { damping: 16, stiffness: 150, mass: 0.85 },
    durationInFrames: 18,
  });
  const enterOpacity = clamp(enterSpring * 1.6, 0, 1);
  const enterY = lerp(24, 0, enterSpring);

  // Continuous Neon Border Beam Tracer offset (perimeter normalized to pathLength=100)
  const beamOffset = -((frame - 275) * 2.6);

  // Breathing Arrow Glow
  const arrowBreath = 0.5 + 0.5 * Math.sin((frame - 275) * 0.24);
  const arrowDropShadow = `drop-shadow(0 0 ${lerp(5, 14, arrowBreath).toFixed(1)}px #00F0FF)`;

  // Click interaction at f295 (scale 1.0 -> 0.96 @ f298 -> 1.0 @ f304)
  const clickDip = interpolate(frame, [295, 298], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });
  const clickRelease = interpolate(frame, [298, 304], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.back(1.5)),
  });
  const clickScale =
    frame < 295
      ? 1.0
      : frame <= 298
        ? lerp(1.0, 0.96, clickDip)
        : lerp(0.96, 1.0, clickRelease);

  // Bloom Pulse Flash at f295..312
  const bloomT = interpolate(frame, [295, 312], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const bloomActive = frame >= 295 && frame <= 312;
  const bloomScale = lerp(1.0, 1.35, bloomT);
  const bloomOpacity = bloomActive
    ? interpolate(bloomT, [0, 0.2, 1], [0, 0.95, 0])
    : 0;
  const borderFlashOpacity = bloomActive
    ? interpolate(bloomT, [0, 0.18, 0.75, 1], [0, 0.9, 0.25, 0])
    : 0;

  // Sustained 3.0s Radiant Cyan & Ocean Teal Glow (f295..390)
  const sustainedRamp = interpolate(frame, [295, 315], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const sustainedPulse =
    frame >= 295 ? 0.5 + 0.5 * Math.sin((frame - 295) * 0.14) : 0;
  const auraOpacity = sustainedRamp * lerp(0.48, 0.78, sustainedPulse);
  const auraScale = lerp(1.0, 1.07, sustainedPulse);
  const cyanShadowBlur = sustainedRamp * lerp(26, 42, sustainedPulse);
  const cyanShadowAlpha = sustainedRamp * lerp(0.28, 0.46, sustainedPulse);
  const tealShadowAlpha = sustainedRamp * lerp(0.32, 0.5, sustainedPulse);

  return (
    <div
      style={{
        position: "absolute",
        left: "54%",
        top: "22%",
        width: "42%",
        zIndex: 60,
        pointerEvents: "none",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        opacity: enterOpacity,
        transform: `translateY(${enterY}px)`,
      }}
    >
      {/* Eyebrow Tag */}
      <div
        style={{
          fontFamily: "'SF Mono', ui-monospace, Menlo, Consolas, monospace",
          fontSize: 13,
          fontWeight: 600,
          letterSpacing: "0.14em",
          color: "#00F0FF",
          marginBottom: 12,
        }}
      >
        [ REAL-TIME GPU ENGINE // 60 FPS ]
      </div>

      {/* Compact 40px Headline */}
      <h2
        style={{
          margin: 0,
          fontFamily:
            "'Space Grotesk', system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
          fontSize: 40,
          fontWeight: 800,
          lineHeight: 1.08,
          letterSpacing: "-0.02em",
          color: "#FFFFFF",
          textShadow: "0 4px 20px rgba(0,0,0,0.65)",
        }}
      >
        <span style={{ display: "block" }}>NOT A RENDER.</span>
        <span style={{ display: "block" }}>IT&apos;S A LIVE 3D SHOWROOM.</span>
      </h2>

      {/* Subheadline */}
      <p
        style={{
          margin: 0,
          marginTop: 14,
          maxWidth: 440,
          fontFamily:
            "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          fontSize: 16,
          fontWeight: 400,
          lineHeight: 1.5,
          color: "#94A3B8",
        }}
      >
        Configure materials, test viscoelastic memory foam rebound, and explore
        in 360° directly in your browser.
      </p>

      {/* Electric Neon Border Beam Tracer CTA Button */}
      <div
        style={{
          position: "relative",
          display: "inline-flex",
          marginTop: 28,
          transform: `scale(${clickScale})`,
          transformOrigin: "center center",
        }}
      >
        {/* Sustained 3s Radiant Cyan & Ocean Teal Aura (f295..390) */}
        {auraOpacity > 0.005 && (
          <div
            style={{
              position: "absolute",
              inset: -14,
              borderRadius: 9999,
              background:
                "radial-gradient(ellipse at center, rgba(0, 240, 255, 0.42) 0%, rgba(0, 128, 128, 0.34) 48%, transparent 74%)",
              filter: "blur(22px)",
              opacity: auraOpacity,
              transform: `scale(${auraScale})`,
              pointerEvents: "none",
            }}
          />
        )}

        {/* Bloom Pulse Shockwave Ring (f295..312) */}
        {bloomOpacity > 0.005 && (
          <div
            style={{
              position: "absolute",
              inset: -3,
              borderRadius: 9999,
              border: "2.5px solid #FFFFFF",
              boxShadow:
                "0 0 40px rgba(255, 255, 255, 0.9), 0 0 70px rgba(0, 240, 255, 0.75)",
              transform: `scale(${bloomScale})`,
              opacity: bloomOpacity,
              pointerEvents: "none",
            }}
          />
        )}

        {/* Button Base */}
        <div
          style={{
            position: "relative",
            overflow: "hidden",
            display: "inline-flex",
            alignItems: "center",
            gap: 14,
            padding: "18px 36px",
            borderRadius: 9999,
            background: "rgba(10, 16, 26, 0.92)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            boxShadow: `0 10px 40px rgba(0, 0, 0, 0.6), 0 0 ${cyanShadowBlur.toFixed(1)}px rgba(0, 240, 255, ${cyanShadowAlpha.toFixed(3)}), 0 0 ${(cyanShadowBlur * 1.6).toFixed(1)}px rgba(0, 128, 128, ${tealShadowAlpha.toFixed(3)}), inset 0 1px 0 rgba(255, 255, 255, 0.15)`,
          }}
        >
          {/* Click Surface Bloom Flash */}
          {borderFlashOpacity > 0.005 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "radial-gradient(circle at center, rgba(255,255,255,0.65) 0%, rgba(0,240,255,0.32) 55%, transparent 100%)",
                opacity: borderFlashOpacity,
                pointerEvents: "none",
              }}
            />
          )}

          {/* 3-Layer SVG Electric Neon Border Beam Tracer */}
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
                id="neonCometGrad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#008080" stopOpacity="0.25" />
                <stop offset="55%" stopColor="#00F0FF" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
              </linearGradient>
            </defs>

            {/* Layer 1: Fading Teal -> Cyan Comet Tail */}
            <rect
              x="1"
              y="1"
              width="calc(100% - 2px)"
              height="calc(100% - 2px)"
              rx="29"
              ry="29"
              fill="none"
              stroke="url(#neonCometGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="28 72"
              strokeDashoffset={beamOffset}
              style={{
                filter: "drop-shadow(0 0 8px rgba(0, 240, 255, 0.55))",
              }}
            />

            {/* Layer 2: Electric Cyan Core */}
            <rect
              x="1"
              y="1"
              width="calc(100% - 2px)"
              height="calc(100% - 2px)"
              rx="29"
              ry="29"
              fill="none"
              stroke="#00F0FF"
              strokeWidth="3"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="12 88"
              strokeDashoffset={beamOffset - 16}
              style={{
                filter:
                  "drop-shadow(0 0 10px #00F0FF) drop-shadow(0 0 20px #00F0FF)",
              }}
            />

            {/* Layer 3: White-Hot Leading Comet Head */}
            <rect
              x="1"
              y="1"
              width="calc(100% - 2px)"
              height="calc(100% - 2px)"
              rx="29"
              ry="29"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="3.5 96.5"
              strokeDashoffset={beamOffset - 24.5}
              style={{
                filter:
                  "drop-shadow(0 0 10px #FFFFFF) drop-shadow(0 0 20px #00F0FF)",
              }}
            />

            {/* Full-Border Electric Flash on Click (f290..299) */}
            {borderFlashOpacity > 0.005 && (
              <rect
                x="1"
                y="1"
                width="calc(100% - 2px)"
                height="calc(100% - 2px)"
                rx="29"
                ry="29"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3"
                opacity={borderFlashOpacity}
                style={{
                  filter:
                    "drop-shadow(0 0 14px #FFFFFF) drop-shadow(0 0 28px #00F0FF)",
                }}
              />
            )}
          </svg>

          {/* CTA Label */}
          <span
            style={{
              position: "relative",
              fontFamily:
                "'SF Mono', ui-monospace, Menlo, Consolas, monospace",
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#FFFFFF",
              textShadow: "0 0 12px rgba(0, 240, 255, 0.4)",
              whiteSpace: "nowrap",
            }}
          >
            LAUNCH INTERACTIVE 3D WEBAPP
          </span>

          {/* Breathing Cyan Arrow SVG */}
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            style={{
              position: "relative",
              flexShrink: 0,
              filter: arrowDropShadow,
            }}
          >
            <path
              d="M5.25 12.75L12.75 5.25M12.75 5.25H6.75M12.75 5.25V11.25"
              stroke="#00F0FF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      {/* Technical Footnote */}
      <div
        style={{
          marginTop: 18,
          fontFamily:
            "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          fontSize: 12,
          fontWeight: 400,
          color: "rgba(148, 163, 184, 0.65)",
        }}
      >
        Zero plugins or downloads · Runs instantly on modern desktop &amp;
        mobile browsers
      </div>

      {/* Puffy Cloudlet Outro Brand Lockdown */}
      <div
        style={{
          marginTop: 22,
          paddingTop: 14,
          width: "100%",
          maxWidth: 360,
          borderTop: "1px solid rgba(255, 255, 255, 0.08)",
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <svg
          width="24"
          height="16"
          viewBox="0 0 28 18"
          fill="none"
          style={{ flexShrink: 0 }}
        >
          <path
            d="M7.5 16.5H21.2C24.2 16.5 26.5 14.3 26.5 11.4C26.5 8.8 24.6 6.7 22.1 6.3C21.3 3.2 18.5 1 15.1 1C11.3 1 8.2 3.8 7.8 7.5C7.6 7.5 7.4 7.5 7.2 7.5C4.1 7.5 1.5 9.6 1.5 12.1C1.5 14.6 4.2 16.5 7.5 16.5Z"
            fill="rgba(0, 240, 255, 0.14)"
            stroke="#00F0FF"
            strokeWidth="1.4"
          />
        </svg>
        <span
          style={{
            fontFamily:
              "'SF Mono', ui-monospace, Menlo, Consolas, monospace",
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: "0.16em",
            color: "rgba(224, 226, 236, 0.72)",
          }}
        >
          PUFFY CLOUDLET™ · LIVE WEBGL SHOWROOM
        </span>
      </div>
    </div>
  );
};

const CYBER_GRID_VERTEX_SHADER = `
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const CYBER_GRID_FRAGMENT_SHADER = `
  uniform float uZOffset;
  uniform float uOpacity;
  uniform vec3 uMajorColor;
  uniform vec3 uMinorColor;
  varying vec3 vWorldPos;

  float gridLine(vec2 coord, float scale, float thickness) {
    vec2 p = coord * scale;
    vec2 grid = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0001));
    float line = min(grid.x, grid.y);
    return 1.0 - smoothstep(0.0, thickness, line);
  }

  void main() {
    vec2 coord = vec2(vWorldPos.x, vWorldPos.z + uZOffset);
    float major = gridLine(coord, 1.0, 1.25);
    float minor = gridLine(coord, 4.0, 1.0);

    float dist = length(vWorldPos.xz);
    float radialFade = 1.0 - smoothstep(2.4, 11.5, dist);

    vec3 col = mix(uMinorColor, uMajorColor, major);
    float alpha = clamp(major * 0.85 + minor * 0.35, 0.0, 1.0) * uOpacity * radialFade;
    if (alpha < 0.002) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

const HORIZON_GLOW_VERTEX_SHADER = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HORIZON_GLOW_FRAGMENT_SHADER = `
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - vec2(0.5, 0.36)) * vec2(1.15, 2.2);
    float d = length(centered);
    float halo = exp(-d * d * 2.6);
    vec3 deepCyan = vec3(0.031, 0.11, 0.149); // #081C26
    vec3 neonRim = vec3(0.0, 0.38, 0.45);
    vec3 col = mix(deepCyan, neonRim, halo * 0.35);
    gl_FragColor = vec4(col, halo * 0.85);
  }
`;

interface DigitalStageEnvironmentProps {
  frame: number;
}

/**
 * 3D Digital Stage Background:
 * - Dark Mirror reflective floor (MeshPhysicalMaterial #07090E, roughness 0.16, metalness 0.85, clearcoat 0.8).
 * - Cybernetic Wireframe Grid (#00F0FF / #004050, opacity 0.18, radial fade, subtle Z-drift).
 * - Volumetric Horizon Depth (#04060A -> #081C26) + low Cyan rim kicker separating the Space Gray spine.
 */
const DigitalStageEnvironment: React.FC<DigitalStageEnvironmentProps> = ({
  frame,
}) => {
  const gridMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uZOffset: { value: 0 },
        uOpacity: { value: 0.18 },
        uMajorColor: { value: new THREE.Color("#00F0FF") },
        uMinorColor: { value: new THREE.Color("#004050") },
      },
      vertexShader: CYBER_GRID_VERTEX_SHADER,
      fragmentShader: CYBER_GRID_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
  }, []);

  const horizonMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: HORIZON_GLOW_VERTEX_SHADER,
      fragmentShader: HORIZON_GLOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }, []);

  useEffect(() => {
    gridMaterial.uniforms.uZOffset.value = frame * 0.018;
  }, [frame, gridMaterial]);

  useEffect(() => {
    return () => {
      gridMaterial.dispose();
      horizonMaterial.dispose();
    };
  }, [gridMaterial, horizonMaterial]);

  return (
    <group name="DigitalStageEnvironment">
      {/* Dark Mirror Reflective Floor directly beneath MacBook Pro (y = -0.01) */}
      <mesh
        position={[0, -0.01, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[28, 28]} />
        <meshPhysicalMaterial
          color="#07090E"
          roughness={0.26}
          metalness={0.85}
          clearcoat={0.75}
          clearcoatRoughness={0.28}
          envMapIntensity={0.65}
        />
      </mesh>

      {/* Cybernetic Wireframe Coordinate Grid (y = 0.005) */}
      <mesh
        position={[0, 0.005, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={gridMaterial}
      >
        <planeGeometry args={[24, 24]} />
      </mesh>

      {/* Volumetric Horizon Glow (#04060A -> #081C26) */}
      <mesh position={[0, 1.8, -11.5]} material={horizonMaterial}>
        <planeGeometry args={[32, 12]} />
      </mesh>

      {/* Low Rear Cyan Rim Kicker grazing up onto Space Gray aluminum spine (zero floor hotspot) */}
      <directionalLight
        position={[-4.5, 1.1, -5.0]}
        color="#00F0FF"
        intensity={1.35}
      />

      {/* Low Grazing Basalt Facet Kicker highlighting weathered rock edges during cliff swoop */}
      <directionalLight
        position={[4.5, 0.55, 3.8]}
        color="#b8dcff"
        intensity={1.15}
      />
    </group>
  );
};

export const Act04InteractiveWebappOutro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const timelineProgress = frame / Math.max(1, durationInFrames - 1);
  const cameraState = useMemo(
    () => computeAct04CameraState(frame, fps),
    [frame, fps],
  );
  const screenVideoSrc = staticFile(
    "assets/act4/screen_tactile_rebound_demo.mp4",
  );

  // Single live VideoTexture shared directly between MacBook screen & DigitalMagnifier3D (Zero Frame Drift)
  const screenTexture = useRemotionVideoTexture(
    screenVideoSrc,
    frame,
    fps,
    "MacBook live screen",
  );

  // Exact live UV for shader focus + spring-damped 3D magnifier tracking
  const liveCursor = sampleCursorUvAtFrame(frame);
  const tracked = sampleSpringTrackedCursor(frame);

  // Tactile click depth: presses closer to screen glass (+0.02m) during click hold, floats +0.13m when gliding
  const hoverNormalDist = lerp(0.13, 0.02, tracked.clickDepth);
  const magLocalPosition = projectScreenUvToWorld(
    tracked.u,
    tracked.v,
    hoverNormalDist,
    false,
  );

  // DigitalMagnifier3D: reveals after cliff swoop (f55..75), inspects 70mm dent (f90..155), fades out on Milan dock click (f162..178)
  const magEnterScale = interpolate(frame, [55, 75], [0.0, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const magExitScale = interpolate(frame, [162, 178], [1.0, 0.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.cubic),
  });
  const magScale = frame < 162 ? magEnterScale : magExitScale;

  return (
    <AbsoluteFill
      style={{
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        backgroundColor: "#04060A",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          position: "absolute",
          inset: 0,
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
            toneMappingExposure: STUDIO_CANVAS_CONFIG.gl.toneMappingExposure,
          }}
          camera={{
            position: [-1.15, 0.2, 2.95],
            fov: 42,
            near: 0.1,
            far: 100,
          }}
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            position: "absolute",
            inset: 0,
          }}
        >
          <color attach="background" args={["#04060A"]} />
          <fog attach="fog" args={["#04060A", 8.5, 22]} />

          <Act04CameraRig cameraState={cameraState} />

          <StudioLightingRig
            progress={timelineProgress}
            accentColor="#d8e8f8"
            intensityMultiplier={1.08}
            enableStudioEnvironment
            environmentIntensity={0.82}
          />

          <DigitalStageEnvironment frame={frame} />

          {/* Basalt Monolith Pedestal planted solidly on Dark Mirror Floor */}
          <BlackRockStage
            position={[0, 0, 0]}
            rockColor="#101216"
            roughness={0.88}
            plateauRadius={2.15}
            emissiveFissures={false}
            floating={false}
          />

          {/* MacBook Pro + Transform-Synced Magnifier seated flush on plateau (y = 0.362, rotY = -0.18) */}
          <group position={[0, LAPTOP_POS_Y, 0]} rotation={[0, LAPTOP_ROT_Y, 0]}>
            <MacBookPro3DStage
              progress={1.0}
              floating={false}
              screenTexture={screenTexture}
              finish="space-gray"
              bezelColor="#050507"
              screenEmissive={0.45}
              openAngleDeg={115}
              position={[0, 0, 0]}
              rotation={[0, 0, 0]}
              scale={1}
            />

            {magScale > 0.01 && (
              <DigitalMagnifier3D
                progress={timelineProgress}
                zoomFactor={4.5}
                lensRadius={0.48}
                lensCenter={[liveCursor.u, liveCursor.v]}
                targetTexture={screenTexture}
                accentColor="#00F0FF"
                reticleOpacity={0.55}
                floating={false}
                fovDeg={18.4}
                position={magLocalPosition}
                rotation={[SCREEN_TILT_X, 0, 0]}
                scale={magScale}
              />
            )}
          </group>
        </Canvas>

        {/* 3D-Tracked VisionOS Safari Browser Chrome Bar (Slides in f20..60) */}
        <SafariBrowserChromeBar
          frame={frame}
          fps={fps}
          cameraState={cameraState}
        />

        {/* Phase 3 Beats 1..3 (f190..275): 200px Off-Axis Kinetic Typography & Capsule Tags */}
        <Phase3KineticBeatsOverlay frame={frame} fps={fps} />

        {/* Phase 3 Beat 4 (f275..300): Right-Half Lockdown + Electric Neon Border Beam CTA */}
        <Beat4NeonBeamLockdown frame={frame} fps={fps} />
      </div>
    </AbsoluteFill>
  );
};

export default Act04InteractiveWebappOutro;
