import React, { useEffect } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  AbsoluteFill,
  Easing,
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

interface CameraRigProps {
  frame: number;
  durationInFrames: number;
}

/**
 * Deterministic Remotion frame-driven camera rig:
 * - Frame 0..60: Tight close-up on the MacBook Pro 16" Retina display showing the live tactile foam dent.
 * - Frame 60..180: Smooth cinematic dolly-back revealing the 6-row keycap matrix, Force Touch trackpad,
 *   and Space Gray Unibody aluminum chassis under StudioLightingRig.
 */
const Act04CameraRig: React.FC<CameraRigProps> = ({
  frame,
  durationInFrames,
}) => {
  const { camera } = useThree();

  useEffect(() => {
    const closeUpT = interpolate(frame, [0, 60], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.quad),
    });

    const pullBackT = interpolate(
      frame,
      [60, Math.max(61, durationInFrames - 1)],
      [0, 1],
      {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.inOut(Easing.cubic),
      },
    );

    // Phase 1 (f0..60): subtle close-up drift across the display
    const closeX = interpolate(closeUpT, [0, 1], [-0.08, 0.14]);
    const closeY = interpolate(closeUpT, [0, 1], [1.62, 1.58]);
    const closeZ = interpolate(closeUpT, [0, 1], [1.45, 1.62]);

    // Phase 2 (f60..180): hero pull-back revealing full keyboard, trackpad & Space Gray chassis
    const camX = interpolate(pullBackT, [0, 1], [closeX, 1.32]);
    const camY = interpolate(pullBackT, [0, 1], [closeY, 2.28]);
    const camZ = interpolate(pullBackT, [0, 1], [closeZ, 4.18]);

    const lookX = interpolate(pullBackT, [0, 1], [0, 0.04]);
    const lookY = interpolate(pullBackT, [0, 1], [1.18, 0.72]);
    const lookZ = interpolate(pullBackT, [0, 1], [-1.72, -0.35]);

    camera.position.set(camX, camY, camZ);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = interpolate(pullBackT, [0, 1], [35, 38]);
      camera.updateProjectionMatrix();
    }
    camera.lookAt(lookX, lookY, lookZ);
  }, [camera, frame, durationInFrames]);

  return null;
};

export const Act04InteractiveWebappOutro: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const timelineProgress = frame / Math.max(1, durationInFrames - 1);

  // Subtle entrance reveal on the MacBook clamshell (already ergonomically open to 115 deg)
  const laptopRotationY = interpolate(frame, [60, 180], [0, -0.18], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  const screenVideoSrc = staticFile(
    "assets/act4/screen_tactile_rebound_demo.mp4",
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#0B0D11",
        overflow: "hidden",
      }}
    >
      <Canvas
        shadows={STUDIO_CANVAS_CONFIG.shadows}
        dpr={1}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: STUDIO_CANVAS_CONFIG.gl.toneMapping,
          toneMappingExposure: STUDIO_CANVAS_CONFIG.gl.toneMappingExposure,
        }}
        camera={{
          position: [0, 1.62, 1.45],
          fov: 35,
          near: 0.1,
          far: 100,
        }}
        style={{ width: "100%", height: "100%" }}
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
          videoSrc={screenVideoSrc}
          finish="space-gray"
          bezelColor="#050507"
          screenEmissive={0.18}
          openAngleDeg={115}
          position={[0, 0, 0]}
          rotation={[0, laptopRotationY, 0]}
          scale={1}
        />
      </Canvas>
    </AbsoluteFill>
  );
};

export default Act04InteractiveWebappOutro;
