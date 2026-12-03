import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export type PipelineNodeId =
  | "trigger"
  | "remove_bg"
  | "crop_75"
  | "contour_shadow"
  | "layer_compositor"
  | "r2_publisher";

export interface PipelineFlowGraphProps {
  /** Highlights Node 3 (Contour Shadow) in anomaly/glitch state */
  glitchActive?: boolean;
  /** Activates Node 0 (TRIGGER) and fires photon pulse along Node 0 -> Node 1 Bezier spline */
  triggerActive?: boolean;
  /** Local frame when trigger strike occurs (default: 0) */
  triggerFrame?: number;
  /** Duration in frames for snappy Node 0 -> Node 1 photon pulse (default: 14) */
  triggerPulseFrames?: number;
  /** Optional 0..5 active node index override (defaults to frame-driven pulse) */
  activeNodeIndex?: number;
  /** Speed multiplier for electricity pulse stream (default: 1.0) */
  pulseSpeed?: number;
  /** SVG viewport width (default: 1380) */
  width?: number;
  /** SVG viewport height (default: 220) */
  height?: number;
  /** Optional container class */
  className?: string;
  /** Optional container style */
  style?: React.CSSProperties;
}

interface PipelineNodeSpec {
  id: PipelineNodeId;
  index: number;
  label: string;
  sublabel: string;
  cx: number;
  cy: number;
}

const NODE_WIDTH = 172;
const NODE_HEIGHT = 76;

/**
 * 6-node topology:
 * Node 0 (TRIGGER) anchored at top-left x: 50, center y: 140 (cx = 50 + 86 = 136, cy = 140),
 * flowing through staggered Cubic Bezier splines into Nodes 1..5.
 */
const PIPELINE_NODES: readonly PipelineNodeSpec[] = [
  { id: "trigger", index: 0, label: "TRIGGER", sublabel: "⚡ Manual Webhook", cx: 136, cy: 140 },
  { id: "remove_bg", index: 1, label: "Remove BG", sublabel: "01 // ALPHA_MASK", cx: 370, cy: 90 },
  { id: "crop_75", index: 2, label: "Crop 75%", sublabel: "02 // SAFE_FRAME", cx: 604, cy: 135 },
  { id: "contour_shadow", index: 3, label: "Contour Shadow", sublabel: "03 // AO_SOLVER", cx: 838, cy: 90 },
  { id: "layer_compositor", index: 4, label: "Layer Compositor", sublabel: "04 // Z_STACK", cx: 1072, cy: 135 },
  { id: "r2_publisher", index: 5, label: "R2 Publisher", sublabel: "05 // CDN_EDGE", cx: 1306, cy: 90 },
];

/**
 * PipelineFlowGraph
 * Kinetic 6-node SVG graph for the E2E AI Image Pipeline connected via smooth
 * Cubic Bezier splines, animated strokeDashoffset electricity streams, Node 0
 * trigger photon pulse, and deterministic glitch state on Node 3 (Contour Shadow).
 */
export const PipelineFlowGraph: React.FC<PipelineFlowGraphProps> = ({
  glitchActive = false,
  triggerActive = false,
  triggerFrame = 0,
  triggerPulseFrames = 14,
  activeNodeIndex,
  pulseSpeed = 1.0,
  width = 1380,
  height = 220,
  className,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const dashOffset = -(frame * 3.5 * pulseSpeed);
  const autoActiveIndex = Math.floor((frame / 18) % PIPELINE_NODES.length);
  const currentActive = activeNodeIndex ?? autoActiveIndex;

  // Snappy Bezier photon pulse traveling from Node 0 -> Node 1 (12-15f)
  const triggerElapsed = Math.max(0, frame - triggerFrame);
  const triggerPulseProgress = triggerActive
    ? interpolate(triggerElapsed, [0, Math.max(1, triggerPulseFrames)], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  return (
    <div
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        ...style,
      }}
    >
      <svg
        width={width}
        height={height}
        viewBox="0 0 1420 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id="pfgCyanGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#00E5FF" floodOpacity="0.55" />
          </filter>
          <filter id="pfgErrorGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#EF4444" floodOpacity="0.65" />
          </filter>
        </defs>

        {/* Smooth Cubic Bezier connectors */}
        {PIPELINE_NODES.slice(0, -1).map((node, i) => {
          const next = PIPELINE_NODES[i + 1];
          const x1 = node.cx + NODE_WIDTH / 2;
          const y1 = node.cy;
          const x2 = next.cx - NODE_WIDTH / 2;
          const y2 = next.cy;
          const dx = (x2 - x1) * 0.5;
          const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

          const isGlitchSegment = glitchActive && (i === 2 || i === 3);
          const isTriggerEdge = i === 0;
          const streamColor = isGlitchSegment ? "#EF4444" : "#00E5FF";

          // For Node 0 -> Node 1, animate a dedicated strokeDashoffset photon pulse on trigger activation
          const triggerDashOffset = isTriggerEdge && triggerActive
            ? interpolate(triggerPulseProgress, [0, 1], [160, -160])
            : dashOffset;

          return (
            <g key={`edge-${node.id}-${next.id}`}>
              <path
                d={pathD}
                stroke="rgba(148, 163, 184, 0.25)"
                strokeWidth={2}
                fill="none"
              />
              <path
                d={pathD}
                stroke={streamColor}
                strokeWidth={isTriggerEdge && triggerActive ? 3.5 : 2.5}
                strokeDasharray={isTriggerEdge && triggerActive ? "26 134" : "10 14"}
                strokeDashoffset={triggerDashOffset}
                strokeLinecap="round"
                fill="none"
                filter={isGlitchSegment ? "url(#pfgErrorGlow)" : "url(#pfgCyanGlow)"}
              />
              <polygon
                points={`${x2 - 6},${y2 - 4} ${x2},${y2} ${x2 - 6},${y2 + 4}`}
                fill={streamColor}
              />
            </g>
          );
        })}

        {/* 6 Pipeline Nodes */}
        {PIPELINE_NODES.map((node) => {
          const isTriggerNode = node.id === "trigger";
          const isContourGlitch = glitchActive && node.id === "contour_shadow";
          const isActive =
            currentActive === node.index || (isTriggerNode && triggerActive);
          const jitterX = isContourGlitch ? Math.sin(frame * 1.9) * 3 : 0;
          const jitterY = isContourGlitch ? Math.cos(frame * 2.3) * 2 : 0;

          const strokeColor = isContourGlitch
            ? "#EF4444"
            : isActive
              ? "#00E5FF"
              : "rgba(148, 163, 184, 0.45)";
          const fillColor = isContourGlitch
            ? "rgba(239, 68, 68, 0.18)"
            : isTriggerNode && triggerActive
              ? "rgba(0, 229, 255, 0.16)"
              : isActive
                ? "rgba(6, 122, 87, 0.22)"
                : "rgba(15, 23, 42, 0.85)";
          const titleColor = isContourGlitch ? "#FCA5A5" : "#F8FAFC";
          const subColor = isContourGlitch ? "#EF4444" : "#00E5FF";

          return (
            <g
              key={node.id}
              transform={`translate(${node.cx - NODE_WIDTH / 2 + jitterX}, ${node.cy - NODE_HEIGHT / 2 + jitterY})`}
              filter={
                isContourGlitch
                  ? "url(#pfgErrorGlow)"
                  : isActive
                    ? "url(#pfgCyanGlow)"
                    : undefined
              }
            >
              <rect
                x={0}
                y={0}
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={10}
                fill={fillColor}
                stroke={strokeColor}
                strokeWidth={isContourGlitch || isActive ? 2 : 1.25}
              />
              <text
                x={NODE_WIDTH / 2}
                y={28}
                textAnchor="middle"
                fill={subColor}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                fontSize={10}
                fontWeight={600}
                letterSpacing="0.06em"
              >
                {isContourGlitch ? "03 // GLITCH_DETECTED" : node.sublabel}
              </text>
              <text
                x={NODE_WIDTH / 2}
                y={50}
                textAnchor="middle"
                fill={titleColor}
                fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
                fontSize={14}
                fontWeight={700}
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
