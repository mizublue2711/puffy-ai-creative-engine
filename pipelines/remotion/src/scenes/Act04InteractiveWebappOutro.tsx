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
 * Deterministic 3-Phase Camera Choreography (300 frames @ 30fps):
 * Calibrated to MacBookPro3DStage's actual 115° open screen center [0, 1.22, -1.77]
 * and lid top rim [0, 2.33, -2.29] so the screen is NEVER clipped at the top edge:
 * - Phase 1 (Frames 0..60): Smooth dolly-out from tight flat close-up to full Space Gray chassis centered.
 * - Phase 2 (Frames 60..190): Smooth dolly-in to screen filling ~75% frame height for cursor & magnifier showcase.
 * - Phase 3 (Frames 190..300): Artistic 3/4 orbit placing the laptop in the left ~55% with a clean right-half CTA Safe Zone.
 */
function computeAct04CameraState(frame: number, fps: number): Act04CameraState {
  // Phase 1 (f0..60): Dolly-out (spring-eased for organic studio slider feel)
  const p1Spring = spring({
    frame,
    fps,
    config: { damping: 24, stiffness: 55, mass: 1.2 },
    durationInFrames: 60,
  });
  const p1Smooth = interpolate(frame, [0, 60], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const p1 = clamp(lerp(p1Smooth, p1Spring, 0.35), 0, 1);

  // Phase 2 (f60..190): Dolly-in toward screen center (~75% frame height)
  const p2 = interpolate(frame, [60, 190], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  // Phase 3 (f190..300): Artistic 3/4 orbit & left-55% reframe for right-side CTA Safe Zone
  const p3Spring = spring({
    frame: Math.max(0, frame - 190),
    fps,
    config: { damping: 26, stiffness: 48, mass: 1.3 },
    durationInFrames: 110,
  });
  const p3Smooth = interpolate(frame, [190, 300], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const p3 = frame < 190 ? 0 : clamp(lerp(p3Smooth, p3Spring, 0.3), 0, 1);

  // Keyframe 0 (f0): Tight flat close-up on screen
  const k0Pos: [number, number, number] = [0, 1.78, 1.65];
  const k0Look: [number, number, number] = [0, 1.22, -1.77];

  // Keyframe 1 (f60): Full Space Gray MacBook Pro centered cleanly
  const k1Pos: [number, number, number] = [0, 2.05, 5.65];
  const k1Look: [number, number, number] = [0, 1.02, -0.55];

  // Keyframe 2 (f190): Dolly-in to screen (~75% frame height)
  const k2Pos: [number, number, number] = [0, 1.8, 2.65];
  const k2Look: [number, number, number] = [0, 1.22, -1.77];

  // Keyframe 3 (f300): 3/4 artistic orbit, laptop in left ~55%, clean right CTA Safe Zone
  const k3Pos: [number, number, number] = [-2.05, 2.05, 6.75];
  const k3Look: [number, number, number] = [1.55, 1.02, -0.55];

  // Piecewise smooth evaluation across the 3 phases
  let pos: [number, number, number];
  let look: [number, number, number];

  if (frame <= 60) {
    pos = [
      lerp(k0Pos[0], k1Pos[0], p1),
      lerp(k0Pos[1], k1Pos[1], p1),
      lerp(k0Pos[2], k1Pos[2], p1),
    ];
    look = [
      lerp(k0Look[0], k1Look[0], p1),
      lerp(k0Look[1], k1Look[1], p1),
      lerp(k0Look[2], k1Look[2], p1),
    ];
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
  } else {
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
  }

  return {
    position: pos,
    lookAt: look,
    fov: 34,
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
 * Projects a screen texture UV (u, v) + outward normal hover distance onto the
 * 3D world position on MacBookPro3DStage's 115° open Retina display.
 */
function projectScreenUvToWorld(
  u: number,
  v: number,
  hoverNormalDist: number,
): [number, number, number] {
  const localX = (u - 0.5) * SCREEN_WIDTH;
  const localY = -0.003 - hoverNormalDist;
  const localZ = SCREEN_Z_CENTER + (v - 0.5) * SCREEN_HEIGHT;

  const worldX = localX;
  const worldY = HINGE_Y + (localY * COS_LID - localZ * SIN_LID);
  const worldZ = HINGE_Z + (localY * SIN_LID + localZ * COS_LID);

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

  // Slide-down entrance at frames 20..60 (Y: -20px -> 0px, opacity: 0 -> 1)
  const revealSpring = spring({
    frame: Math.max(0, frame - 20),
    fps,
    config: { damping: 20, stiffness: 90, mass: 0.9 },
    durationInFrames: 40,
  });
  const revealLinear = interpolate(frame, [20, 60], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const revealProgress =
    frame < 20 ? 0 : clamp(lerp(revealLinear, revealSpring, 0.4), 0, 1);

  const slideY = interpolate(revealProgress, [0, 1], [-20, 0]);
  const barOpacity = interpolate(frame, [20, 48], [0, 1], {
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
            🔒 showroom.puffy.com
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
  const magPosition = projectScreenUvToWorld(
    tracked.u,
    tracked.v,
    hoverNormalDist,
  );

  // Subtle entrance fade-in on lens scale (f0..18)
  const magScale = interpolate(frame, [0, 18], [0.88, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  return (
    <AbsoluteFill
      style={{
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        backgroundColor: "#0B0D11",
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
            position: [0, 1.78, 1.65],
            fov: 34,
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
          <color attach="background" args={["#0B0D11"]} />

          <Act04CameraRig cameraState={cameraState} />

          <StudioLightingRig
            progress={timelineProgress}
            accentColor="#d8e8f8"
            intensityMultiplier={1.08}
            enableStudioEnvironment
            environmentIntensity={0.82}
          />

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
            position={magPosition}
            rotation={[SCREEN_TILT_X, 0, 0]}
            scale={magScale}
          />
        </Canvas>

        {/* 3D-Tracked VisionOS Safari Browser Chrome Bar (Slides in f20..60) */}
        <SafariBrowserChromeBar
          frame={frame}
          fps={fps}
          cameraState={cameraState}
        />
      </div>
    </AbsoluteFill>
  );
};

export default Act04InteractiveWebappOutro;
