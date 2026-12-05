import React, { useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  AbsoluteFill,
  Easing,
  continueRender,
  delayRender,
  interpolate,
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
  frame: number;
  durationInFrames: number;
}

/**
 * Deterministic Remotion frame-driven camera & viewport lock:
 * - Forces WebGL renderer buffer to exact 1920x1080 regardless of Remotion Studio CSS zoom.
 * - Frame 0..60: Front Showcase preset (position [0, 1.4, 2.8], fov 32, lookAt [0, 0.8, 0]).
 * - Frame 60..180: Smooth eased pull-back to Hero 45° preset ([2.5, 2.0, 2.8], fov 35, lookAt [0, 0.6, 0]).
 */
const Act04CameraRig: React.FC<CameraRigProps> = ({
  frame,
  durationInFrames,
}) => {
  const { camera, gl } = useThree();

  useEffect(() => {
    gl.setPixelRatio(1);
    gl.setSize(CANVAS_WIDTH, CANVAS_HEIGHT, false);
  }, [gl]);

  useEffect(() => {
    const introT = interpolate(frame, [0, 60], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.quad),
    });

    const heroT = interpolate(
      frame,
      [60, Math.max(61, durationInFrames - 1)],
      [0, 1],
      {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.inOut(Easing.cubic),
      },
    );

    const frontX = 0;
    const frontY = interpolate(introT, [0, 1], [1.44, 1.4]);
    const frontZ = interpolate(introT, [0, 1], [2.95, 2.8]);

    const camX = interpolate(heroT, [0, 1], [frontX, 2.5]);
    const camY = interpolate(heroT, [0, 1], [frontY, 2.0]);
    const camZ = interpolate(heroT, [0, 1], [frontZ, 2.8]);

    const lookX = 0;
    const lookY = interpolate(heroT, [0, 1], [0.8, 0.6]);
    const lookZ = 0;

    camera.position.set(camX, camY, camZ);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = CANVAS_WIDTH / CANVAS_HEIGHT;
      camera.fov = interpolate(heroT, [0, 1], [32, 35]);
      camera.updateProjectionMatrix();
    }
    camera.lookAt(lookX, lookY, lookZ);
  }, [camera, frame, durationInFrames]);

  return null;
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
            position: [0, 1.4, 2.8],
            fov: 32,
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

          <Act04CameraRig frame={frame} durationInFrames={durationInFrames} />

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
      </div>
    </AbsoluteFill>
  );
};

export default Act04InteractiveWebappOutro;
