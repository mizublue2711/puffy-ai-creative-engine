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

const PIPELINE_DURATION_FRAMES = 465; // 15.50s @ 30fps
const MEADOW_DURATION_FRAMES = 420; // 10.00s biphasic stage + 4.00s 360° tour @ 30fps
const SEAM_TRANSITION_FRAMES = 12;

/**
 * Act01MasterComposition
 * 885-frame (29.50s @ 30fps) Master Seam Integration for Act 1:
 * - Sequence 01 (0..465): HyperFrames pipeline render (act01_pipeline.mp4), ending on #0B0D11.
 * - Sequence 02 (465..885): Act01WoolMeadowStage emerging from #0B0D11 via a 12-frame
 *   luma/fade dissolve into morning mist #E3DFD5, followed by 4.0s 360° tour.
 */
export const Act01MasterComposition: React.FC = () => {
  const frame = useCurrentFrame();

  // 12-frame seam transition at frame 465: #0B0D11 -> #E3DFD5 morning mist reveal
  const darkVeilOpacity = interpolate(
    frame - PIPELINE_DURATION_FRAMES,
    [0, SEAM_TRANSITION_FRAMES],
    [1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    },
  );

  const dawnMistGlowOpacity = interpolate(
    frame - PIPELINE_DURATION_FRAMES,
    [0, SEAM_TRANSITION_FRAMES * 0.5, SEAM_TRANSITION_FRAMES, SEAM_TRANSITION_FRAMES + 18],
    [0, 0.28, 0.16, 0.08],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0D11" }}>
      <Sequence from={0} durationInFrames={PIPELINE_DURATION_FRAMES}>
        <OffthreadVideo
          src={staticFile("assets/act1/act01_pipeline.mp4")}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </Sequence>

      <Sequence
        from={PIPELINE_DURATION_FRAMES}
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

        {/* #0B0D11 seam veil dissolving over 12 frames (f465..477) */}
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
