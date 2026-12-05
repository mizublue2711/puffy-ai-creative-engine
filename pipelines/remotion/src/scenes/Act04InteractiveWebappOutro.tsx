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
import { MacBookPro3DStage } from "../components/props-3d/MacBookPro3DStage";
import {
  STUDIO_CANVAS_CONFIG,
  StudioLightingRig,
} from "../components/props-3d/StudioLightingRig";

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;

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

    // Phase 1 (f0..60): Front Showcase preset with gentle push-in
    const frontX = 0;
    const frontY = interpolate(introT, [0, 1], [1.44, 1.4]);
    const frontZ = interpolate(introT, [0, 1], [2.95, 2.8]);

    // Phase 2 (f60..180): Smooth transition to Hero 45° preset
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
 * Eliminates black frames / autoplay blocks / scrubbing freeze by seeking the video
 * deterministically to `frame / fps` and guarding frame readiness with delayRender().
 */
function useRemotionVideoTexture(
  src: string,
  frame: number,
  fps: number,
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
    const handle = delayRender(`Syncing MacBook screen video frame ${frame}`);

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
      const targetTime = Math.min(Math.max(0, rawTime % dur), Math.max(0, dur - 0.001));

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
  }, [frame, fps, texture]);

  return texture;
}

export const Act04InteractiveWebappOutro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const timelineProgress = frame / Math.max(1, durationInFrames - 1);
  const screenVideoSrc = staticFile(
    "assets/act4/screen_tactile_rebound_demo.mp4",
  );
  const screenTexture = useRemotionVideoTexture(screenVideoSrc, frame, fps);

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
        </Canvas>
      </div>
    </AbsoluteFill>
  );
};

export default Act04InteractiveWebappOutro;
