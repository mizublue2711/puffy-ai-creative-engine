import React from "react";
import {
  AbsoluteFill,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { DustField } from "../../components/motion/DustField";
import type { UniversalWebAppProps } from "../../schemas/templates/universalWebAppSchema";

const MONO_FONT =
  "'JetBrains Mono', 'SF Mono', 'Fira Code', ui-monospace, Menlo, Monaco, Consolas, monospace";

export interface TemplateAct03BentoFeaturesStageProps {
  brand: UniversalWebAppProps["brand"];
  features: UniversalWebAppProps["act3Features"];
}

const formatMetricValue = (value: string, progress: number): string => {
  const match = value.match(/^(.*?)(\d[\d,.]*)(.*)$/);
  if (!match) return value;

  const numericText = match[2].replace(/,/g, "");
  const numericValue = Number(numericText);
  if (!Number.isFinite(numericValue)) return value;

  const decimalPlaces = numericText.includes(".")
    ? numericText.split(".")[1].length
    : 0;
  const animatedValue = (numericValue * progress).toLocaleString("en-US", {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  });
  return `${match[1]}${animatedValue}${match[3]}`;
};

export const TemplateAct03BentoFeaturesStage: React.FC<
  TemplateAct03BentoFeaturesStageProps
> = ({ brand, features }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const {
    name: brandName,
    domain: brandDomain,
    primaryColor,
    accentNeonColor: accentColor,
    bgDarkColor,
  } = brand;

  const cycleFrames = durationInFrames / features.length;
  const activeIndex = Math.min(
    features.length - 1,
    Math.floor(frame / cycleFrames),
  );
  const activeFeature = features[activeIndex];
  const activeCycleFrame = frame - activeIndex * cycleFrames;
  const metricProgress = interpolate(activeCycleFrame, [0, 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const scannerX = interpolate(frame, [0, durationInFrames - 1], [4, 96], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const scannerOpacity = interpolate(
    frame,
    [0, 12, durationInFrames - 12, durationInFrames - 1],
    [0.2, 0.9, 0.9, 0.2],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );
  const cardsOpacity = interpolate(frame, [0, 18], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const threeCardLayout = features.length === 3;

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        backgroundColor: bgDarkColor,
        color: "#F8FAFC",
        fontFamily: MONO_FONT,
      }}
    >
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(color-mix(in srgb, ${accentColor} 23%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, ${primaryColor} 9%, transparent) 1px, transparent 1px), linear-gradient(color-mix(in srgb, ${primaryColor} 9%, transparent) 1px, transparent 1px), radial-gradient(ellipse at 50% 45%, color-mix(in srgb, ${accentColor} 12%, transparent), transparent 68%)`,
          backgroundSize: "28px 28px, 112px 112px, 112px 112px, 100% 100%",
          opacity: 0.72,
        }}
      />

      <DustField
        progress={frame / Math.max(1, durationInFrames - 1)}
        count={38}
        spread={1.05}
        seed={3030}
        tint={`color-mix(in srgb, ${accentColor} 38%, transparent)`}
        style={{ zIndex: 1 }}
      />

      <div
        style={{
          position: "absolute",
          top: 54,
          left: 92,
          right: 92,
          zIndex: 5,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 48,
        }}
      >
        <div>
          <div
            style={{
              color: primaryColor,
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: "0.16em",
            }}
          >
            {brandName.toUpperCase()}
          </div>
          <h1
            style={{
              margin: "12px 0 0",
              color: "#F8FAFC",
              fontFamily: "'Space Grotesk', system-ui, sans-serif",
              fontSize: 52,
              lineHeight: 1.05,
              letterSpacing: "-0.04em",
            }}
          >
            {activeFeature.title}
          </h1>
        </div>

        <div
          style={{
            minWidth: 280,
            padding: "16px 20px",
            border: `1px solid color-mix(in srgb, ${accentColor} 52%, transparent)`,
            borderRadius: 12,
            backgroundColor: "rgba(8, 12, 19, 0.82)",
            boxShadow: `0 0 28px color-mix(in srgb, ${accentColor} 18%, transparent)`,
          }}
        >
          <div
            style={{
              color: accentColor,
              fontSize: 12,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
            }}
          >
            {activeFeature.metricLabel}
          </div>
          <div
            style={{
              marginTop: 6,
              color: primaryColor,
              fontSize: 34,
              fontWeight: 800,
            }}
          >
            {formatMetricValue(activeFeature.metricValue, metricProgress)}
          </div>
          <div
            style={{
              marginTop: 8,
              color: "#CBD5E1",
              fontSize: 13,
            }}
          >
            {brandDomain}
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          top: 250,
          bottom: 116,
          left: 92,
          right: 92,
          zIndex: 4,
          display: "grid",
          gridTemplateColumns: threeCardLayout
            ? "1.15fr 1fr"
            : "repeat(2, minmax(0, 1fr))",
          gridTemplateRows: "repeat(2, minmax(0, 1fr))",
          gap: 22,
          opacity: cardsOpacity,
        }}
      >
        {features.map((feature, index) => {
          const isActive = index === activeIndex;
          const cardProgress = isActive ? metricProgress : 1;
          const accent = index % 2 === 0 ? accentColor : primaryColor;
          return (
            <article
              key={`${feature.title}-${index}`}
              style={{
                gridRow: threeCardLayout && index === 0 ? "span 2" : undefined,
                position: "relative",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                minWidth: 0,
                padding: isActive ? "34px 38px" : "28px 32px",
                border: `1px solid color-mix(in srgb, ${accent} ${isActive ? 82 : 34}%, transparent)`,
                borderRadius: 18,
                background: `linear-gradient(145deg, color-mix(in srgb, ${accent} ${isActive ? 14 : 7}%, ${bgDarkColor}), ${bgDarkColor} 82%)`,
                boxShadow: isActive
                  ? `0 0 36px color-mix(in srgb, ${accent} 22%, transparent), inset 0 1px 0 color-mix(in srgb, ${accent} 24%, transparent)`
                  : "0 18px 48px rgba(0, 0, 0, 0.26)",
                opacity: isActive ? 1 : 0.82,
                transform: isActive ? "translateY(-4px)" : "translateY(0)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  color: accent,
                  fontSize: 13,
                  letterSpacing: "0.12em",
                }}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <span>{brandDomain}</span>
              </div>
              <div>
                <div
                  style={{
                    color: accent,
                    fontSize: threeCardLayout && index === 0 ? 104 : 78,
                    fontWeight: 800,
                    lineHeight: 1,
                    letterSpacing: "-0.06em",
                    textShadow: isActive ? `0 0 26px ${accent}` : "none",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {formatMetricValue(feature.metricValue, cardProgress)}
                </div>
                <div
                  style={{
                    marginTop: 14,
                    color: "#F8FAFC",
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  {feature.metricLabel}
                </div>
                <h2
                  style={{
                    margin: "18px 0 8px",
                    color: "#F8FAFC",
                    fontFamily: "'Space Grotesk', system-ui, sans-serif",
                    fontSize: threeCardLayout && index === 0 ? 34 : 26,
                    lineHeight: 1.12,
                  }}
                >
                  {feature.title}
                </h2>
                <p
                  style={{
                    margin: 0,
                    color: "#CBD5E1",
                    fontSize: 16,
                    lineHeight: 1.5,
                    maxWidth: 650,
                  }}
                >
                  {feature.description}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: `${scannerX}%`,
          width: 3,
          zIndex: 8,
          opacity: scannerOpacity,
          background: `linear-gradient(180deg, transparent, ${accentColor}, ${primaryColor}, transparent)`,
          boxShadow: `0 0 16px ${accentColor}, 0 0 40px color-mix(in srgb, ${accentColor} 70%, transparent)`,
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          position: "absolute",
          left: 92,
          right: 92,
          bottom: 46,
          zIndex: 6,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        {features.map((feature, index) => (
          <div
            key={`${feature.title}-telemetry-${index}`}
            style={{
              height: 3,
              flex: 1,
              borderRadius: 999,
              backgroundColor:
                index === activeIndex
                  ? accentColor
                  : "color-mix(in srgb, currentColor 20%, transparent)",
              boxShadow:
                index === activeIndex ? `0 0 14px ${accentColor}` : "none",
            }}
          />
        ))}
      </div>
    </AbsoluteFill>
  );
};

export default TemplateAct03BentoFeaturesStage;
