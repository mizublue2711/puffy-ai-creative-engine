import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type SymmetricalHookVariant = "opening" | "meta_echo";

export interface SymmetricalHookTypographyProps {
  /** Selects Variant A ('opening') or Variant B ('meta_echo') */
  variant?: SymmetricalHookVariant;
  /** Optional override for lead text (use '/' for line break) */
  textLead?: string;
  /** Optional override for the interactive key label */
  keyLabel?: string;
  /** Local frame when the key click compression fires */
  triggerClickFrame?: number;
  /** Local frame when typewriter starts (default: 0) */
  startFrame?: number;
  /** Duration in frames for typewriter reveal (default: 35) */
  typeDurationFrames?: number;
  /** Optional local frame override for morph start (defaults to startFrame + typeDurationFrames) */
  morphStartFrame?: number;
  /** Font size in pixels (default: 34) */
  fontSize?: number;
  /** Optional container style */
  style?: React.CSSProperties;
  /** Activates high-contrast emissive glow when background is dimmed in Beat 2A */
  isDimmedActive?: boolean;
}

const VARIANT_DEFAULTS: Record<
  SymmetricalHookVariant,
  { textLead: string; keyLabel: string; triggerClickFrame: number }
> = {
  opening: {
    textLead: "What happens in the millisecond / after you hit ",
    keyLabel: "⚡ TRIGGER",
    triggerClickFrame: 45,
  },
  meta_echo: {
    textLead: "What happens when you don't hit Delete... / but dare to press ",
    keyLabel: "✨ Enter to Dream",
    triggerClickFrame: 195,
  },
};

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

/**
 * SymmetricalHookTypography
 * Typewriter lead text with blinking cursor + in-place 550ms expo ease-out
 * glass key morphing for both Variant A (opening ⚡ TRIGGER) and Variant B
 * (meta_echo ✨ Enter to Dream).
 */
export const SymmetricalHookTypography: React.FC<SymmetricalHookTypographyProps> = ({
  variant = "opening",
  textLead,
  keyLabel,
  triggerClickFrame,
  startFrame = 0,
  typeDurationFrames = 35,
  morphStartFrame,
  fontSize = 34,
  style,
  isDimmedActive = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const defaults = VARIANT_DEFAULTS[variant];

  const resolvedLead = textLead ?? defaults.textLead;
  const resolvedKey = keyLabel ?? defaults.keyLabel;
  const resolvedClickFrame = triggerClickFrame ?? defaults.triggerClickFrame;

  const fullPlainText = resolvedLead + resolvedKey;
  const elapsed = Math.max(0, frame - startFrame);

  // Typewriter completes over typeDurationFrames (default: 35 frames)
  const typedCount = Math.floor(
    interpolate(elapsed, [0, typeDurationFrames], [0, fullPlainText.length], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );

  const leadTyped = resolvedLead.slice(0, Math.min(typedCount, resolvedLead.length));
  const keyCharsTyped = Math.max(0, typedCount - resolvedLead.length);
  const keyTyped = resolvedKey.slice(0, keyCharsTyped);

  // In-place glass key morph over 550ms (~16f) with expo ease-out
  const morphDurationFrames = Math.max(1, Math.round(fps * 0.55));
  const resolvedMorphStart = morphStartFrame !== undefined ? Math.max(0, morphStartFrame - startFrame) : typeDurationFrames;
  const morphLinear = interpolate(
    elapsed,
    [resolvedMorphStart, resolvedMorphStart + morphDurationFrames],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const morphEase = easeOutExpo(morphLinear);

  // Click press compression at triggerClickFrame
  const clickPress =
    frame >= resolvedClickFrame
      ? spring({
          frame: frame - resolvedClickFrame,
          fps,
          config: { damping: 12, stiffness: 260, mass: 0.6 },
        })
      : 0;
  const clickRelease =
    frame >= resolvedClickFrame + 6
      ? spring({
          frame: frame - (resolvedClickFrame + 6),
          fps,
          config: { damping: 14, stiffness: 200, mass: 0.7 },
        })
      : 0;
  const netClick = Math.max(0, clickPress - clickRelease);

  const keyScale = interpolate(morphEase, [0, 1], [0.9, 1.0]) - netClick * 0.08;
  const cursorVisible = Math.floor(frame / 6) % 2 === 0;

  const isOpening = variant === "opening";
  const leadColor = isDimmedActive
    ? "#F8FAFC"
    : isOpening
      ? "#0F172A"
      : "#1E293B";
  const leadTextShadow = isDimmedActive
    ? "0 0 28px rgba(0, 229, 255, 0.42), 0 4px 18px rgba(15, 23, 42, 0.85)"
    : undefined;
  const keyBg = isOpening
    ? `rgba(255, 255, 255, ${(0.82 * morphEase).toFixed(3)})`
    : `rgba(6, 122, 87, ${(0.32 * morphEase).toFixed(3)})`;
  const keyTextColor = isOpening ? "#0F172A" : morphEase > 0.4 ? "#ECFEFF" : "#0F172A";
  const keyBorderColor = `rgba(0, 229, 255, ${(0.95 * morphEase).toFixed(3)})`;
  const keyShadow =
    morphEase > 0.05
      ? `0 0 ${(18 * morphEase).toFixed(1)}px rgba(0, 229, 255, ${(0.45 * morphEase).toFixed(3)}), 0 8px 24px rgba(15, 23, 42, ${(0.12 * morphEase).toFixed(3)})`
      : "none";

  const leadLines = leadTyped.split("/");
  const showKeySlot = keyCharsTyped > 0;

  return (
    <div
      style={{
        fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
        fontSize,
        fontWeight: 700,
        lineHeight: 1.38,
        letterSpacing: "-0.02em",
        color: leadColor,
        textShadow: leadTextShadow,
        textAlign: "center",
        userSelect: "none",
        ...style,
      }}
    >
      {leadLines.map((line, idx) => {
        const isLastLine = idx === leadLines.length - 1;
        return (
          <div key={idx}>
            <span>{line}</span>
            {isLastLine && showKeySlot && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginLeft: 6,
                  padding: `${Math.round(4 * morphEase)}px ${Math.round(14 * morphEase)}px`,
                  borderRadius: 10,
                  backgroundColor: keyBg,
                  backdropFilter: morphEase > 0.1 ? `blur(${(10 * morphEase).toFixed(1)}px)` : undefined,
                  border: `1.5px solid ${keyBorderColor}`,
                  boxShadow: keyShadow,
                  color: keyTextColor,
                  fontFamily:
                    morphEase > 0.3
                      ? "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                      : "inherit",
                  fontSize: morphEase > 0.3 ? Math.round(fontSize * 0.78) : fontSize,
                  fontWeight: 700,
                  transform: `scale(${keyScale.toFixed(4)})`,
                  transformOrigin: "center center",
                  verticalAlign: "middle",
                }}
              >
                {keyTyped}
              </span>
            )}
            {isLastLine && morphEase < 0.2 && (
              <span
                style={{
                  display: "inline-block",
                  marginLeft: 2,
                  color: "#00E5FF",
                  opacity: cursorVisible ? 1 : 0,
                }}
              >
                |
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};
