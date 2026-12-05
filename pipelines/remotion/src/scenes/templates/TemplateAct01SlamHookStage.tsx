import React from "react";
import {
  AbsoluteFill,
  Easing,
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const DEFAULT_SLAM_LINES = ["WHAT HAPPENS", "IN THE MILLISECOND", "AFTER YOU HIT"];

const HEADER_STYLE: React.CSSProperties = {
  fontFamily:
    "'Cabinet Grotesk', 'Syne', 'Clash Display', 'Space Grotesk', sans-serif",
  fontWeight: 900,
  fontSize: 170,
  lineHeight: 0.9,
  letterSpacing: "0.06em",
  color: "#FFFFFF",
  textAlign: "center",
};

const StylizedQuestionMark: React.FC<{
  frame: number;
  fps: number;
  visibleOpacity: number;
  accentColor: string;
}> = ({ frame, fps, visibleOpacity, accentColor }) => {
  const floatSpring = spring({
    frame: Math.max(0, frame - 45),
    fps,
    config: { damping: 12, stiffness: 90 },
  });
  const floatY = (1 - floatSpring) * 18 + Math.sin(frame * 0.14) * 6;

  return (
    <span
      style={{
        display: "inline-block",
        fontFamily: "'Space Grotesk', 'Syne', sans-serif",
        fontWeight: 900,
        fontSize: 130,
        lineHeight: 1,
        color: accentColor,
        opacity: visibleOpacity,
        transform: `translateY(${floatY.toFixed(1)}px)`,
        textShadow: `0 0 50px ${accentColor}, 0 0 100px ${accentColor}`,
      }}
    >
      ?
    </span>
  );
};

const CinematicBeat0Header: React.FC<{
  frame: number;
  fps: number;
  triggerClickFrame: number;
  slamLines: readonly string[];
  triggerButtonText: string;
  accentColor: string;
}> = ({
  frame,
  fps,
  triggerClickFrame,
  slamLines,
  triggerButtonText,
  accentColor,
}) => {
  if (frame < 45) {
    const chunkIndex = frame < 15 ? 0 : frame < 30 ? 1 : 2;
    const frameInChunk = frame - chunkIndex * 15;
    const slamScale = interpolate(frameInChunk, [0, 5, 14], [2.1, 1.0, 0.98], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    });
    const blurPx = interpolate(frameInChunk, [0, 4], [18, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const opacity = interpolate(frameInChunk, [0, 2], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const isImpactFrame = frameInChunk === 3;
    const rumbleX = isImpactFrame ? 3 : 0;
    const rumbleY = isImpactFrame ? -3 : 0;

    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: 1680,
          opacity,
          filter: blurPx > 0.1 ? `blur(${blurPx.toFixed(1)}px)` : "none",
          transform: `translate3d(${rumbleX}px, ${rumbleY}px, 0px) scale(${slamScale.toFixed(4)})`,
          backfaceVisibility: "hidden",
        }}
      >
        <div
          style={{
            ...HEADER_STYLE,
            textShadow: isImpactFrame
              ? `0 0 95px ${accentColor}, 0 0 40px rgba(255,255,255,0.65), 0 10px 30px rgba(0,0,0,0.95)`
              : `0 0 60px ${accentColor}, 0 10px 30px rgba(0,0,0,0.95)`,
          }}
        >
          <div>{slamLines[chunkIndex]}</div>
        </div>
      </div>
    );
  }

  const keySpring = spring({
    frame: frame - 45,
    fps,
    config: { damping: 14, stiffness: 120 },
  });
  const clickPress =
    frame >= triggerClickFrame
      ? spring({
          frame: frame - triggerClickFrame,
          fps,
          config: { damping: 14, stiffness: 280, mass: 0.6 },
        })
      : 0;
  const clickRelease =
    frame >= triggerClickFrame + 6
      ? spring({
          frame: frame - (triggerClickFrame + 6),
          fps,
          config: { damping: 16, stiffness: 210, mass: 0.7 },
        })
      : 0;
  const netPress = Math.max(0, clickPress - clickRelease);
  const btnScale = keySpring * (1 - netPress * 0.08);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 36,
        backfaceVisibility: "hidden",
      }}
    >
      <div
        style={{
          width: 680,
          height: 128,
          borderRadius: 24,
          background: `linear-gradient(135deg, color-mix(in srgb, ${accentColor} 22%, transparent) 0%, rgba(11,13,17,0.92) 100%)`,
          border: `2px solid ${accentColor}`,
          boxShadow: `0 0 60px ${accentColor}, inset 0 0 24px ${accentColor}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          backdropFilter: frame < 88 ? "blur(12px)" : "none",
          WebkitBackdropFilter: frame < 88 ? "blur(12px)" : "none",
          transform: `scale(${btnScale.toFixed(4)})`,
        }}
      >
        <span
          style={{
            fontFamily: "'Space Grotesk', 'Syne', 'JetBrains Mono', sans-serif",
            fontWeight: 900,
            fontSize: 58,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: accentColor,
            textShadow: `0 0 30px ${accentColor}`,
            whiteSpace: "nowrap",
          }}
        >
          {triggerButtonText}
        </span>
      </div>
      <StylizedQuestionMark
        frame={frame}
        fps={fps}
        visibleOpacity={keySpring}
        accentColor={accentColor}
      />
    </div>
  );
};

export interface TemplateAct01SlamHookStageProps {
  slamLines?: string;
  triggerButtonText?: string;
  accentColor?: string;
  bgDarkColor?: string;
}

export const TemplateAct01SlamHookStage: React.FC<
  TemplateAct01SlamHookStageProps
> = ({
  slamLines = DEFAULT_SLAM_LINES.join("\n"),
  triggerButtonText = "TRIGGER",
  accentColor = "#00E5FF",
  bgDarkColor = "#0B0D11",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const parsedLines = slamLines
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const lines = parsedLines.length === 3 ? parsedLines : DEFAULT_SLAM_LINES;

  return (
    <AbsoluteFill style={{ backgroundColor: bgDarkColor, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `radial-gradient(${accentColor}33 1.4px, transparent 1.4px)`,
          backgroundSize: "32px 32px",
          opacity: 0.55,
        }}
      />
      <OffthreadVideo
        src={staticFile("assets/act1/act01_gun_oneshot.mp4")}
        muted
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          mixBlendMode: "screen",
          opacity: 0.72,
        }}
      />
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <CinematicBeat0Header
          frame={frame}
          fps={fps}
          triggerClickFrame={76}
          slamLines={lines}
          triggerButtonText={triggerButtonText}
          accentColor={accentColor}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export default TemplateAct01SlamHookStage;
