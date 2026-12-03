import React from "react";
import { Canvas } from "@react-three/fiber";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { MacBookPro3DStage } from "../props-3d/MacBookPro3DStage";
import {
  UltramockCameraController,
  computeUltramockCamera,
} from "../motion/UltramockCameraController";

export interface MacBookWorkspaceStageProps {
  /** Live 2D React canvas (Beats 0–3: f0–465) projected onto the MacBook screen */
  children: React.ReactNode;
  /** Ambient studio background color (default: Dark Tech Studio '#0B0D11') */
  ambientBackground?: string;
  /** Aluminum finish passed to locked MacBookPro3DStage */
  finish?: "space-gray" | "silver" | "midnight";
}

/**
 * MacBookWorkspaceStage
 * Wraps the locked MacBookPro3DStage untouched inside a moody dark tech studio
 * (#0B0D11) with overhead spotlight cone, #00E5FF screen bounce rim, and
 * multi-layer directional contact shadow, driven by UltramockCameraController.
 */
export const MacBookWorkspaceStage: React.FC<MacBookWorkspaceStageProps> = ({
  children,
  ambientBackground = "#0B0D11",
  finish = "space-gray",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cam = computeUltramockCamera(frame, fps);

  const tiltDegY = interpolate(cam.screenScale, [0.92, 1.16], [-4, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const tiltDegX = interpolate(cam.screenScale, [0.92, 1.16], [2, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const bezelBorderOpacity = cam.bezelOpacity;
  const screenRadius = Math.round(18 * bezelBorderOpacity);

  return (
    <AbsoluteFill style={{ backgroundColor: ambientBackground, overflow: "hidden" }}>
      {/* Moody Dark Studio Wall Gradient + Top-Down Spotlight Cone */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at 50% 15%, #1F242D 0%, #0B0D11 75%)",
          opacity: bezelBorderOpacity,
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill
        style={{
          background:
            "conic-gradient(from 180deg at 50% -8%, rgba(243,244,246,0) 152deg, rgba(243,244,246,0.09) 180deg, rgba(243,244,246,0) 208deg)",
          opacity: bezelBorderOpacity,
          pointerEvents: "none",
        }}
      />

      {/* Ambient R3F 3D Hardware Stage (Locked MacBookPro3DStage untouched) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: bezelBorderOpacity,
          pointerEvents: "none",
        }}
      >
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ fov: cam.fov, near: 0.01, far: 100, position: cam.position }}
          gl={{ antialias: true, alpha: true }}
          style={{ width: "100%", height: "100%" }}
        >
          <ambientLight intensity={0.35} color="#11141A" />
          {/* Top-Down Spotlight (Overhead Keylight) */}
          <spotLight
            position={[0, 6.5, -0.5]}
            angle={(38 * Math.PI) / 180}
            penumbra={0.85}
            intensity={2.2}
            color="#F3F4F6"
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          {/* Screen Ambient Bounce (Subtle Blue Rim) */}
          <pointLight position={[0, 0.4, 0.8]} intensity={0.4} color="#00E5FF" />
          <UltramockCameraController frameOverride={frame} />
          <MacBookPro3DStage
            finish={finish}
            progress={1.0}
            openAngleDeg={105}
            position={[0, -0.35, 0]}
            screenEmissive={0.22}
          />
        </Canvas>
      </div>

      {/* Synced Live React 2D Screen Projection + Multi-layer Directional Contact Shadow */}
      <AbsoluteFill
        style={{
          perspective: "1800px",
          perspectiveOrigin: "50% 50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            position: "relative",
            width: 1920,
            height: 1080,
            transformStyle: "preserve-3d",
            transform: `translate(${cam.screenPanX.toFixed(2)}%, ${cam.screenPanY.toFixed(2)}%) scale(${cam.screenScale.toFixed(4)}) rotateX(${tiltDegX.toFixed(2)}deg) rotateY(${tiltDegY.toFixed(2)}deg)`,
            transformOrigin: "center center",
            borderRadius: screenRadius,
            overflow: "hidden",
            boxShadow:
              bezelBorderOpacity > 0.02
                ? `0 0 0 ${Math.round(14 * bezelBorderOpacity)}px rgba(11, 13, 18, ${bezelBorderOpacity.toFixed(3)}), 0 -4px 16px 2px rgba(0, 0, 0, ${(0.75 * bezelBorderOpacity).toFixed(3)}), 0 28px 64px rgba(0, 0, 0, ${(0.65 * bezelBorderOpacity).toFixed(3)}), 0 0 42px rgba(0, 229, 255, ${(0.12 * bezelBorderOpacity).toFixed(3)})`
                : "none",
          }}
        >
          {children}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
