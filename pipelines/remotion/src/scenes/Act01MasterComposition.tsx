import React from "react";
import {
  AbsoluteFill,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Act01WoolMeadowStage } from "./Act01WoolMeadowStage";

const PIPELINE_DURATION_FRAMES = 540; // 18.00s @ 30fps (Unified 170f One-Shot + Scene 2 + Scene 3)
const MEADOW_START_FRAME = PIPELINE_DURATION_FRAMES; // 540
const MEADOW_DURATION_FRAMES = 360; // 8.00s biphasic stage + 4.00s 360° tour @ 30fps
const SEAM_TRANSITION_FRAMES = 12;

/**
 * Act01MasterComposition
 * 900-frame (30.00s @ 30fps) Master Seam Integration for Act 1:
 * - Sequence 00 (0..540): Unified HyperFrames pipeline render (act01_pipeline.mp4) with embedded
 *   170f 3D Gun One-Shot (Seam 0 at f44->f45 eliminated completely), ending on #0B0D11.
 * - Sequence 01 (540..900): Act01WoolMeadowStage emerging from #0B0D11 via a 12-frame
 *   luma/fade dissolve into morning mist #E3DFD5, followed by 4.0s 360° tour.
 */
export const Act01MasterComposition: React.FC = () => {
  const frame = useCurrentFrame();

  // 12-frame seam transition at frame 540: #0B0D11 -> #E3DFD5 morning mist reveal
  const darkVeilOpacity = interpolate(
    frame - MEADOW_START_FRAME,
    [0, SEAM_TRANSITION_FRAMES],
    [1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    },
  );

  const dawnMistGlowOpacity = interpolate(
    frame - MEADOW_START_FRAME,
    [0, SEAM_TRANSITION_FRAMES * 0.5, SEAM_TRANSITION_FRAMES, SEAM_TRANSITION_FRAMES + 18],
    [0, 0.28, 0.16, 0.08],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0D11" }}>
      <Sequence
        from={0}
        durationInFrames={PIPELINE_DURATION_FRAMES}
        name="Act01_Unified_Pipeline"
      >
        <OffthreadVideo
          src={staticFile("assets/act1/act01_pipeline.mp4")}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </Sequence>

      <Sequence
        from={MEADOW_START_FRAME}
        durationInFrames={MEADOW_DURATION_FRAMES}
      >
        <Act01WoolMeadowStage cameraMode="surface_skim" />

        {/* Morning mist #E3DFD5 ambient luma wash */}
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(ellipse at 50% 35%, rgba(227, 223, 213, 0.85) 0%, rgba(227, 223, 213, 0.25) 55%, transparent 85%)",
            opacity: dawnMistGlowOpacity,
            mixBlendMode: "screen",
            pointerEvents: "none",
          }}
        />

        {/* #0B0D11 seam veil dissolving over 12 frames (f540..552) */}
        {darkVeilOpacity > 0 && (
          <AbsoluteFill
            style={{
              backgroundColor: "#0B0D11",
              opacity: darkVeilOpacity,
              pointerEvents: "none",
            }}
          />
        )}
      </Sequence>
    </AbsoluteFill>
  );
};

export default Act01MasterComposition;
