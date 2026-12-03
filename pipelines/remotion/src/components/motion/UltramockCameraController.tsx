import React, { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type UltramockFocusId =
  | "OVERVIEW"
  | "FOCUS_TRIGGER"
  | "FOCUS_ANOMALY"
  | "FOCUS_ANOMALY_HOLD"
  | "FOCUS_QUESTION_WITH_CONTEXT"
  | "FOCUS_DILEMMA_AND_DIVE";

export interface UltramockFocusBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface UltramockFocusArea {
  id: Exclude<UltramockFocusId, "OVERVIEW">;
  bounds: UltramockFocusBounds;
  label: string;
}

/**
 * Normalized [0..1] Focus Areas of the 1920x1080 screen canvas
 * where (0,0) is top-left and (1,1) is bottom-right.
 */
export const ULTRAMOCK_FOCUS_AREAS: Record<
  Exclude<UltramockFocusId, "OVERVIEW">,
  UltramockFocusArea
> = {
  FOCUS_TRIGGER: {
    id: "FOCUS_TRIGGER",
    bounds: { x: 0.05, y: 0.08, width: 0.36, height: 0.24 },
    label: "Beat 0 (f0-90): Top-left Opening Hook & [⚡ TRIGGER] glass key",
  },
  FOCUS_ANOMALY: {
    id: "FOCUS_ANOMALY",
    bounds: { x: 0.35, y: 0.55, width: 0.56, height: 0.38 },
    label: "Beat 3 (f290-340): Track 3 Lux decoupled shadow anomaly (+50.2cm)",
  },
  FOCUS_ANOMALY_HOLD: {
    id: "FOCUS_ANOMALY_HOLD",
    bounds: { x: 0.48, y: 0.58, width: 0.68, height: 0.46 },
    label: "Beat 3 (f290-340): Lux +50.2cm ruler tape-stop freeze",
  },
  FOCUS_QUESTION_WITH_CONTEXT: {
    id: "FOCUS_QUESTION_WITH_CONTEXT",
    bounds: { x: 0.5, y: 0.45, width: 0.78, height: 0.65 },
    label: "Beat 3 (f340-425): Meta-Choice question + visible Lux anomaly",
  },
  FOCUS_DILEMMA_AND_DIVE: {
    id: "FOCUS_DILEMMA_AND_DIVE",
    bounds: { x: 0.5, y: 0.62, width: 0.6, height: 0.45 },
    label: "Beat 3 (f340-465): Delete hesitation -> Enter click f425 -> Macro Dive",
  },
};

export interface UltramockCameraState {
  /** Telephoto lens FOV in degrees (24°) */
  fov: number;
  /** 3D camera position [x, y, z] in meters */
  position: [number, number, number];
  /** 3D camera lookAt target [x, y, z] in meters */
  target: [number, number, number];
  /** Normalized 2D screen zoom factor (1.0 = full screen, >1 = macro zoom) */
  screenScale: number;
  /** Normalized 2D screen pan X in % of 1920px */
  screenPanX: number;
  /** Normalized 2D screen pan Y in % of 1080px */
  screenPanY: number;
  /** Virtual world X coordinate centered in viewport (px) */
  canvasX: number;
  /** Virtual world Y coordinate centered in viewport (px) */
  canvasY: number;
  /** Virtual world zoom scale */
  canvasZoom: number;
  /** Active semantic focus area */
  activeFocus: UltramockFocusId;
  /** 0..1 Macro Dive progress (frames 355..390) */
  diveProgress: number;
  /** 1..0 MacBook bezel/chassis opacity during Macro Dive */
  bezelOpacity: number;
}

/**
 * Exponential ease-in curve for the Macro Dive (Z: 1.5m -> 0.02m).
 */
function easeInExpo(t: number): number {
  return t <= 0 ? 0 : Math.pow(2, 10 * t - 10);
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * Pure deterministic Ultramock camera solver ("Hold to Read, Dash to Travel").
 * Calibrated for the 810-frame Act01MasterDraft progressive spatial canvas:
 * - Beat 0 (0-90): Zone A (-2400, 0) isolated 76px Opening Hook & [⚡ TRIGGER] (zoom 0.74)
 * - Beat 1 (90-160): Rapid pan (90-110) -> 30f static Overview dwell (110-140) -> Master Repo push (140-160)
 * - Beat 2 (160-290): Continuous 1.48x inspection dolly along Track 1 (160-225) & Track 2 (225-290)
 * - Beat 3 (290-465): Track 3 Lux +50.2cm anomaly (290-340) -> Zone C Dilemma (340-425) -> Macro Dive (425-465)
 */
export function computeUltramockCamera(
  frame: number,
  fps: number,
): UltramockCameraState {
  // Continuous slow push-in during Meta-Choice typing (frames 340..375: FOV 24° -> 22.8°)
  const pushInEase = smoothstep((frame - 340) / 35);
  const fov = interpolate(pushInEase, [0, 1], [24, 22.8], CLAMP);

  // Progressive virtual canvas camera (canvasX, canvasY, canvasZoom)
  let canvasX = -2400;
  let canvasY = 0;
  let canvasZoom = 0.9;

  if (frame < 90) {
    // Beat 0: Locked tightly on Zone A (-2400, 0) at 0.90x for staccato 118px typography
    canvasX = -2400;
    canvasY = 0;
    canvasZoom = 0.9;
  } else if (frame < 110) {
    // Beat 1A: Rapid pan from Zone A to Zone B Overview (0, 0)
    const t = smoothstep((frame - 90) / 20);
    canvasX = interpolate(t, [0, 1], [-2400, 0], CLAMP);
    canvasY = 0;
    canvasZoom = interpolate(t, [0, 1], [0.9, 0.96], CLAMP);
  } else if (frame < 140) {
    // Beat 1B: Exact 1.0s (30f) static Overview dwell
    canvasX = 0;
    canvasY = 0;
    canvasZoom = 0.96;
  } else if (frame < 160) {
    // Beat 1C: Push smoothly into Master Repo Node (-460, 0)
    const t = smoothstep((frame - 140) / 20);
    canvasX = interpolate(t, [0, 1], [0, -460], CLAMP);
    canvasY = 0;
    canvasZoom = interpolate(t, [0, 1], [0.96, 1.46], CLAMP);
  } else if (frame < 225) {
    // Beat 2A: Track 1 Cloud — glide into start (160-175), continuous L->R dolly (175-225)
    if (frame < 175) {
      const t = smoothstep((frame - 160) / 15);
      canvasX = interpolate(t, [0, 1], [-460, -80], CLAMP);
      canvasY = interpolate(t, [0, 1], [0, -220], CLAMP);
      canvasZoom = interpolate(t, [0, 1], [1.46, 1.48], CLAMP);
    } else {
      const t = smoothstep((frame - 175) / 50);
      canvasX = interpolate(t, [0, 1], [-80, 500], CLAMP);
      canvasY = -220;
      canvasZoom = 1.48;
    }
  } else if (frame < 290) {
    // Beat 2B: Track 2 Royal — glide to start (225-242), continuous L->R dolly (242-290)
    if (frame < 242) {
      const t = smoothstep((frame - 225) / 17);
      canvasX = interpolate(t, [0, 1], [500, -80], CLAMP);
      canvasY = interpolate(t, [0, 1], [-220, 0], CLAMP);
      canvasZoom = 1.48;
    } else {
      const t = smoothstep((frame - 242) / 48);
      canvasX = interpolate(t, [0, 1], [-80, 500], CLAMP);
      canvasY = 0;
      canvasZoom = 1.48;
    }
  } else if (frame < 340) {
    // Beat 3A: Track 3 Lux — glide to start (290-304), lock onto Result + decoupled shadow (304-340)
    if (frame < 304) {
      const t = smoothstep((frame - 290) / 14);
      canvasX = interpolate(t, [0, 1], [500, -40], CLAMP);
      canvasY = interpolate(t, [0, 1], [0, 220], CLAMP);
      canvasZoom = 1.48;
    } else {
      const t = smoothstep((frame - 304) / 20);
      canvasX = interpolate(t, [0, 1], [-40, 520], CLAMP);
      canvasY = interpolate(t, [0, 1], [220, 285], CLAMP);
      canvasZoom = interpolate(t, [0, 1], [1.48, 1.22], CLAMP);
    }
  } else {
    // Beat 3B & 3C (340-465): Tilt gently down to Zone C (420, 395) framing Lux anomaly + Dilemma + Buttons
    const t = smoothstep((frame - 340) / 24);
    canvasX = interpolate(t, [0, 1], [520, 420], CLAMP);
    canvasY = interpolate(t, [0, 1], [285, 395], CLAMP);
    canvasZoom = interpolate(t, [0, 1], [1.22, 1.04], CLAMP);
  }

  // 3D MacBook Hardware Stage choreography (critically damped springs to prevent micro-overshoot jitter)
  const sOverview =
    frame >= 90
      ? spring({ frame: frame - 90, fps, config: { damping: 26, stiffness: 110, mass: 1.0 } })
      : 0;
  const sDilemma =
    frame >= 340
      ? spring({ frame: frame - 340, fps, config: { damping: 26, stiffness: 115, mass: 1.0 } })
      : 0;

  const diveLinear = interpolate(frame, [425, 465], [0, 1], CLAMP);
  const diveProgress = easeInExpo(diveLinear);
  const bezelOpacity = interpolate(diveLinear, [0.32, 0.9], [1, 0], CLAMP);

  const posX =
    -0.25 +
    interpolate(sOverview, [0, 1], [0, 0.25], CLAMP) +
    interpolate(diveProgress, [0, 1], [0, -0.02], CLAMP);
  const posY =
    1.24 +
    interpolate(sDilemma, [0, 1], [0, -0.14], CLAMP) +
    interpolate(diveProgress, [0, 1], [0, 0.05], CLAMP);
  const baseZ =
    4.6 +
    interpolate(sOverview, [0, 1], [0, -0.8], CLAMP) +
    interpolate(sDilemma, [0, 1], [0, -2.1], CLAMP) +
    interpolate(pushInEase, [0, 1], [0, -0.18], CLAMP);
  const posZ = interpolate(diveProgress, [0, 1], [baseZ, 0.01], CLAMP);

  const tgtX = -0.18 + interpolate(sOverview, [0, 1], [0, 0.18], CLAMP);
  const tgtY =
    1.14 +
    interpolate(sDilemma, [0, 1], [0, -0.1], CLAMP) +
    interpolate(pushInEase, [0, 1], [0, 0.06], CLAMP);
  const tgtZ = -0.35;

  // Screen-space scale zooms into MacBook screen during Macro Dive (425..465)
  const screenScale =
    1.04 +
    interpolate(pushInEase, [0, 1], [0, 0.04], CLAMP) +
    interpolate(diveProgress, [0, 1], [0, 3.2], CLAMP);
  const screenPanX = 0;
  const screenPanY = interpolate(diveProgress, [0, 1], [0, -4], CLAMP);

  let activeFocus: UltramockFocusId = "OVERVIEW";
  if (frame >= 340) {
    activeFocus = "FOCUS_DILEMMA_AND_DIVE";
  } else if (frame >= 290) {
    activeFocus = "FOCUS_ANOMALY_HOLD";
  } else if (frame < 90) {
    activeFocus = "FOCUS_TRIGGER";
  }

  return {
    fov,
    position: [posX, posY, posZ],
    target: [tgtX, tgtY, tgtZ],
    screenScale,
    screenPanX,
    screenPanY,
    canvasX,
    canvasY,
    canvasZoom,
    activeFocus,
    diveProgress,
    bezelOpacity,
  };
}

export interface UltramockCameraControllerProps {
  /** Optional frame override (defaults to Remotion useCurrentFrame()) */
  frameOverride?: number;
}

/**
 * UltramockCameraController
 * R3F camera rig that binds Three.js PerspectiveCamera (FOV 24°) to
 * computeUltramockCamera() on every Remotion frame.
 */
export const UltramockCameraController: React.FC<
  UltramockCameraControllerProps
> = ({ frameOverride }) => {
  const remotionFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { camera } = useThree();

  const frame = frameOverride ?? remotionFrame;
  const state = computeUltramockCamera(frame, fps);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = state.fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(
      state.position[0],
      state.position[1],
      state.position[2],
    );
    camera.lookAt(state.target[0], state.target[1], state.target[2]);
  }, [camera, state]);

  return null;
};

export interface MeadowSkimKeyframe {
  /** Local frame within the 345-frame Meadow stage (0..345) */
  localFrame: number;
  /** Corresponding global frame in Act01MasterDraft (435..780) */
  globalFrame: number;
  name: string;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  rollDeg: number;
}

export const MEADOW_SKIM_KEYFRAMES: readonly MeadowSkimKeyframe[] = [
  {
    localFrame: 0,
    globalFrame: 435,
    name: "BEAT_1_FLAT_LANDING",
    cameraPos: [0.0, 1.2, 3.2],
    lookAt: [0.0, 0.2, 0.0],
    rollDeg: 0.0,
  },
  {
    localFrame: 50,
    globalFrame: 485,
    name: "BEAT_2_TILT_AND_EXPLODE",
    cameraPos: [0.0, 1.2, 3.2],
    lookAt: [0.0, 0.2, 0.0],
    rollDeg: 0.0,
  },
  {
    localFrame: 115,
    globalFrame: 550,
    name: "BEAT_3A_LEFT_SWEEP_START",
    cameraPos: [0.0, 1.2, 3.2],
    lookAt: [0.0, 0.2, 0.0],
    rollDeg: 0.0,
  },
  {
    localFrame: 140,
    globalFrame: 575,
    name: "BEAT_3A_LEFT_SWEEP_APEX",
    cameraPos: [-1.2, 0.85, 1.8],
    lookAt: [0.2, 0.45, 0.2],
    rollDeg: 4.5,
  },
  {
    localFrame: 190,
    globalFrame: 625,
    name: "BEAT_3B_RIGHT_SWEEP_APEX",
    cameraPos: [1.4, 0.42, 1.6],
    lookAt: [-0.3, 0.15, -0.2],
    rollDeg: -4.5,
  },
  {
    localFrame: 225,
    globalFrame: 660,
    name: "BEAT_4_MAGNETIC_SNAP_START",
    cameraPos: [0.0, 1.2, 3.2],
    lookAt: [0.0, 0.2, 0.0],
    rollDeg: 0.0,
  },
  {
    localFrame: 280,
    globalFrame: 715,
    name: "BEAT_5_TOUR_360_CROSSFADE",
    cameraPos: [0.0, 1.2, 3.2],
    lookAt: [0.0, 0.2, 0.0],
    rollDeg: 0.0,
  },
];

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export interface MeadowSkimCameraState {
  fov: number;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
  rollDeg: number;
  /** Derived CSS 3D stage transforms for 2.5D parallax */
  rotateX: number;
  rotateY: number;
  rotateZ: number;
  translateX: number;
  translateY: number;
  stageScale: number;
  /** 0 -> 1 Z-stack explosion factor (0 in Beat 1 & Beat 4+, 1 in Beat 2b..3) */
  stageFactor: number;
  /** 0 -> 1 HUD callout extension */
  calloutProgress: number;
  /** 0 -> 1 crossfade into cinematic_tour_360.webm (Beat 5: local 280..345 / global 715..780) */
  videoOpacity: number;
}

/**
 * Pure deterministic 5-Beat solver for Act01WoolMeadowStage
 * (local frames 0..345 / global frames 435..780, Telephoto FOV 24°):
 * - Beat 1 (0–50): Flat Landing (rotateX: 0, rotateZ: 0, Z: 0)
 * - Beat 2 (50–115): Isometric Tilt (50–78 -> 55°/-35°) & Layer Explode (74–115)
 * - Beat 3 (115–225): Stable Two-Way Surface Skim (Left +4.5° 115–165, Right -4.5° 165–215, Center 215–225)
 * - Beat 4 (225–280): Magnetic Snap to Z=0 & Return to Flat (0°, 0°)
 * - Beat 5 (280–345): Smooth 360° Tour Crossfade
 */
export function computeMeadowSurfaceSkimCamera(
  localFrame: number,
  fps: number,
): MeadowSkimCameraState {
  const clamped = Math.max(0, Math.min(345, localFrame));

  // Beat 2: Tilt (50..78 -> 0..1) and Explode (74..115 -> 0..1, 4f kinetic micro-overlap)
  const tiltIn = smoothstep01((clamped - 50) / 28);
  const explodeSpring =
    clamped >= 74
      ? spring({
          frame: clamped - 74,
          fps,
          config: { damping: 18, stiffness: 120, mass: 1.0 },
        })
      : 0;
  const calloutIn =
    clamped >= 85
      ? spring({
          frame: clamped - 85,
          fps,
          config: { damping: 18, stiffness: 115 },
        })
      : 0;

  // Beat 4 (225..280): Crisp magnetic snap & synchronous return to flat frontal (0°, 0°)
  const snapBackSpring =
    clamped >= 225
      ? spring({
          frame: clamped - 225,
          fps,
          config: { damping: 16, stiffness: 135, mass: 0.9 },
        })
      : 0;

  const orientationFactor = Math.max(0, Math.min(1, tiltIn - snapBackSpring));
  const stageFactor = Math.max(0, Math.min(1, explodeSpring - snapBackSpring));
  const calloutProgress = Math.max(0, Math.min(1, calloutIn - snapBackSpring));

  // Beat 3 (115..225): Stable Two-Way Surface Skim
  // Left sweep peaks at 140 (+1), reverses through 165 (0), Right sweep peaks at 190 (-1), returns to center by 225 (0)
  let skimX = 0; // -1 (right) .. +1 (left)
  if (clamped >= 115 && clamped < 165) {
    // 115 -> 140 -> 165: smooth half-sine pulse 0 -> +1 -> 0
    skimX = Math.sin(((clamped - 115) / 50) * Math.PI);
  } else if (clamped >= 165 && clamped < 225) {
    // 165 -> 190 -> 215 -> 225: smooth negative sweep 0 -> -1 -> 0
    const u = Math.min(1, (clamped - 165) / 50);
    skimX = -Math.sin(u * Math.PI);
  }

  const leftAmount = Math.max(0, skimX);
  const rightAmount = Math.max(0, -skimX);
  const skimMagnitude = Math.abs(skimX);

  const rollDeg = skimX * 4.5;

  const cameraPos: [number, number, number] = [
    leftAmount * -1.2 + rightAmount * 1.4,
    1.2 + leftAmount * (0.85 - 1.2) + rightAmount * (0.42 - 1.2),
    3.2 + leftAmount * (1.8 - 3.2) + rightAmount * (1.6 - 3.2),
  ];
  const lookAt: [number, number, number] = [
    leftAmount * 0.2 + rightAmount * -0.3,
    0.2 + leftAmount * (0.45 - 0.2) + rightAmount * (0.15 - 0.2),
    leftAmount * 0.2 + rightAmount * -0.2,
  ];

  // Derived CSS 3D stage transforms
  const baseRotateX = orientationFactor * 55;
  const baseRotateZ = orientationFactor * -35;
  const rotateX = baseRotateX + leftAmount * 5 + rightAmount * 7;
  const rotateY = leftAmount * -12 + rightAmount * 14;
  const rotateZ = baseRotateZ + rollDeg;

  const translateX = leftAmount * 250 + rightAmount * -270;
  const translateY = leftAmount * 90 + rightAmount * -45;

  const baseScale = interpolate(orientationFactor, [0, 1], [1.0, 0.8]);
  const stageScale = baseScale + skimMagnitude * 0.36;

  // Beat 5 (280..345 / global 715..780): Smooth dissolve crossfade into 360° tour
  const videoOpacity = interpolate(clamped, [280, 312], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return {
    fov: 24,
    cameraPos,
    lookAt,
    rollDeg,
    rotateX,
    rotateY,
    rotateZ,
    translateX,
    translateY,
    stageScale,
    stageFactor,
    calloutProgress,
    videoOpacity,
  };
}
