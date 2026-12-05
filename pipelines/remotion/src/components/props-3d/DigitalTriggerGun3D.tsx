import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame } from '@react-three/fiber';

export interface GunShotOverride {
  triggerPull?: number;       // 0.0 -> 1.0
  chargeLevel?: number;       // 0.0 -> 1.0
  recoilZ?: number;           // Dịch chuyển giật lùi theo trục +Z
  recoilPitch?: number;       // Góc hếch nòng (radian)
  projectileZ?: number;       // Vị trí Z hiện tại của viên đạn kim cương
  projectileSpin?: number;    // Góc xoắn rãnh khương tuyến của đạn
  projectileScale?: number;   // Tỷ lệ thu phóng / mờ dần của đạn
  trailScaleZ?: number;       // Chiều dài vệt sáng tốc độ
  trailOpacity?: number;      // Độ sáng vệt tốc độ & tia chớp đầu nòng
  boltSlideZ?: number;        // Độ giật lùi khóa nòng cơ điện
}

export interface DigitalTriggerGun3DProps {
  progress?: number;                 // 0.0 -> 1.0 cho render video tất định
  interactive?: boolean;             // Bật/tắt tương tác chuột (mặc định: true)
  autoFire?: boolean;                // Tự động bắn lặp lại (dành cho preview loop)
  onFire?: () => void;               // Callback khi đạn bắn ra
  accentColor?: string;              // Màu mạch điện nội bộ (mặc định: #00F0FF)
  triggerColor?: string;             // Màu cò súng kim loại ánh bạc chrome (mặc định: #E0E5EC)
  shellOpacity?: number;             // Độ trong suốt vỏ kính (mặc định: 0.95)
  floating?: boolean;                // Dao động lơ lửng không trọng lực (mặc định: true)
  deterministicTimeSec?: number;     // Thời gian tất định (giây) cho render video Remotion
  hideInternalProjectile?: boolean;  // Ẩn đạn nội bộ khi scene điều khiển đạn riêng
  shotOverride?: GunShotOverride;    // Ghi đè trạng thái cơ học từng frame cho bullet-cam
  scale?: number | [number, number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
}

const DEG2RAD = Math.PI / 180;

/**
 * Resolver chuyển đổi an toàn chuỗi biến CSS (VD: var(--cap-accent-cyan, #00e5ff))
 * sang mã HEX hoặc màu hợp lệ cho WebGL / Three.js Material.
 */
function resolveSafeThreeColor(input: string | undefined, fallbackHex: string): string {
  if (!input || typeof input !== 'string') return fallbackHex;
  const trimmed = input.trim();

  if (trimmed.startsWith('var(')) {
    const inner = trimmed.slice(4, -1);
    const commaIdx = inner.indexOf(',');
    const varName = (commaIdx !== -1 ? inner.slice(0, commaIdx) : inner).trim();
    const rawFallback = commaIdx !== -1 ? inner.slice(commaIdx + 1).trim() : fallbackHex;

    if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.documentElement) {
      const computed = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
      if (computed) {
        return resolveSafeThreeColor(computed, fallbackHex);
      }
    }
    return resolveSafeThreeColor(rawFallback, fallbackHex);
  }

  try {
    const testColor = new THREE.Color(trimmed);
    return `#${testColor.getHexString()}`;
  } catch {
    return fallbackHex;
  }
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

interface InternalShotState {
  triggerPull: number;       // 0.0 -> 1.0
  chargeLevel: number;       // 0.0 -> 1.0
  recoilZ: number;           // Dịch chuyển giật lùi theo trục +Z
  recoilPitch: number;       // Góc hếch nòng (radian)
  projectileZ: number;       // Vị trí Z hiện tại của viên đạn kim cương
  projectileSpin: number;    // Góc xoắn rãnh khương tuyến của đạn
  projectileScale: number;   // Tỷ lệ thu phóng / mờ dần của đạn
  trailScaleZ: number;       // Chiều dài vệt sáng tốc độ
  trailOpacity: number;      // Độ sáng vệt tốc độ & tia chớp đầu nòng
  boltSlideZ: number;        // Độ giật lùi khóa nòng cơ điện
}

/**
 * Hàm tính toán trạng thái cơ học & quang học tất định theo progress [0.0 -> 1.0]
 */
function evaluateShotCycle(p: number, timeSec: number, hoverBoost: number): InternalShotState {
  const u = clamp01(p);

  let triggerPull = 0;
  let chargeLevel = 0.25 + 0.15 * Math.sin(timeSec * 3.5);
  let recoilZ = 0;
  let recoilPitch = 0;
  let projectileZ = -0.15; // Nằm trong buồng đạn (Chamber)
  let projectileSpin = timeSec * 1.4;
  let projectileScale = 1.0;
  let trailScaleZ = 0.001;
  let trailOpacity = 0.0;
  let boltSlideZ = 0.0;

  if (u <= 0.3) {
    // Giai đoạn 0.0 -> 0.3: Idle chờ lệnh, lõi năng lượng thở nhịp sin
    const idleWave = Math.sin(u * Math.PI * 3.333 + timeSec * 2.5);
    chargeLevel = 0.28 + 0.14 * idleWave;
    triggerPull = 0.0;
  } else if (u <= 0.5) {
    // Giai đoạn 0.3 -> 0.5: Siết cò, tụ điện ray gia tốc lên cực đại
    const t = smoothstep(0.3, 0.5, u);
    triggerPull = t;
    chargeLevel = 0.35 + 0.65 * t;
    boltSlideZ = -0.04 * t; // Khóa nòng nén nhẹ chuẩn bị phóng
    projectileZ = -0.15 + Math.sin(t * 36.0) * 0.006 * t; // Rung cao tần tích điện
    projectileSpin = timeSec * 1.4 + t * 3.5;
  } else if (u <= 0.6) {
    // Giai đoạn 0.5 -> 0.6: Khai hỏa! Đạn kim cương phóng xé gió, thân súng giật lùi cực đại
    const t = (u - 0.5) / 0.1;
    const easeOut = 1 - Math.pow(1 - t, 3);
    triggerPull = 1.0 - 0.15 * t;
    chargeLevel = 1.0 + 0.5 * (1.0 - t);

    recoilZ = 0.3 * Math.sin(t * (Math.PI * 0.5));
    recoilPitch = (8.0 * DEG2RAD) * Math.sin(t * (Math.PI * 0.5));
    boltSlideZ = 0.22 * Math.sin(t * Math.PI);

    projectileZ = -0.15 - easeOut * 3.8;
    projectileSpin = 4.0 + t * 18.0;
    trailScaleZ = 0.25 + easeOut * 2.6;
    trailOpacity = (1.0 - t * 0.25) * 0.95;
  } else {
    // Giai đoạn 0.6 -> 1.0: Đạn bay xa mờ dần, thân súng hồi phục theo hàm lò xo tắt dần (Damped Spring)
    const t = (u - 0.6) / 0.4;
    const springDecay = Math.exp(-6.2 * t) * Math.cos(13.5 * t);

    triggerPull = Math.max(0, (1 - smoothstep(0.0, 0.45, t)) * 0.85);
    chargeLevel = 0.28 + 0.72 * Math.exp(-5.0 * t);

    recoilZ = 0.3 * springDecay;
    recoilPitch = (8.0 * DEG2RAD) * springDecay;
    boltSlideZ = 0.14 * Math.exp(-7.0 * t) * Math.sin(16.0 * t);

    if (t < 0.82) {
      const flyT = t / 0.82;
      projectileZ = -3.95 - flyT * 8.5;
      projectileSpin = 22.0 + flyT * 30.0;
      projectileScale = Math.max(0.001, 1.0 - smoothstep(0.35, 0.82, flyT));
      trailScaleZ = (1.0 - flyT) * 2.8;
      trailOpacity = Math.max(0, (1.0 - flyT * 1.25) * 0.7);
    } else {
      // Nạp lại đạn kim cương mới từ lõi lượng tử trong buồng đạn
      const reloadT = smoothstep(0.82, 1.0, t);
      projectileZ = -0.15;
      projectileScale = reloadT;
      projectileSpin = reloadT * Math.PI;
      trailScaleZ = 0.001;
      trailOpacity = 0.0;
    }
  }

  // Tăng cường hiệu ứng khi người dùng Hover vào cụm cò súng
  if (hoverBoost > 0.001) {
    chargeLevel = Math.min(1.35, chargeLevel + hoverBoost * 0.42);
    if (u <= 0.5) {
      projectileZ += Math.sin(timeSec * 52.0) * 0.008 * hoverBoost;
    }
  }

  return {
    triggerPull,
    chargeLevel,
    recoilZ,
    recoilPitch,
    projectileZ,
    projectileSpin,
    projectileScale,
    trailScaleZ,
    trailOpacity,
    boltSlideZ,
  };
}

export const DigitalTriggerGun3D = forwardRef<THREE.Group, DigitalTriggerGun3DProps>(
  (
    {
      progress,
      interactive = true,
      autoFire = false,
      onFire,
      accentColor = '#00F0FF',
      triggerColor = '#E0E5EC',
      shellOpacity = 0.95,
      floating = true,
      deterministicTimeSec,
      hideInternalProjectile = false,
      shotOverride,
      scale = 1,
      position = [0, 0, 0],
      rotation = [0, 0, 0],
      ...restProps
    },
    ref
  ) => {
    const rootGroupRef = useRef<THREE.Group>(null!);
    const recoilRigRef = useRef<THREE.Group>(null!);
    const triggerPivotRef = useRef<THREE.Group>(null!);
    const projectileGroupRef = useRef<THREE.Group>(null!);
    const boltCarrierRef = useRef<THREE.Group>(null!);
    const speedTrailGroupRef = useRef<THREE.Group>(null!);
    const muzzleFlashRef = useRef<THREE.Mesh>(null!);
    const energyCoreRingRef = useRef<THREE.Mesh>(null!);

    // Refs tới vật liệu phát quang động để cập nhật trực tiếp trong useFrame (tránh re-render React)
    const coreEmissiveMatRef = useRef<THREE.MeshStandardMaterial>(null!);
    const triggerMatRef = useRef<THREE.MeshPhysicalMaterial>(null!);
    const fiberLineMatRef = useRef<THREE.LineBasicMaterial>(null!);
    const railGlowMatRef = useRef<THREE.MeshStandardMaterial>(null!);
    const trailMatRef = useRef<THREE.MeshBasicMaterial>(null!);
    const muzzleRingMatRef = useRef<THREE.MeshBasicMaterial>(null!);

    useImperativeHandle(ref, () => rootGroupRef.current);

    // State tương tác chuột
    const [hovered, setHovered] = useState(false);
    const pointerDownRef = useRef(false);
    const hoverSmoothRef = useRef(0);

    // Bộ đếm chu kỳ bắn nội bộ cho chế độ Web Interactive hoặc autoFire
    const manualCycleActiveRef = useRef(false);
    const manualCycleProgressRef = useRef(0);
    const autoFireClockRef = useRef(0);
    const prevProgressFireGateRef = useRef(false);

    // Đổi con trỏ chuột an toàn trên môi trường trình duyệt
    useEffect(() => {
      if (!interactive || typeof document === 'undefined') return;
      if (hovered) {
        document.body.style.cursor = 'pointer';
      } else {
        document.body.style.cursor = 'auto';
      }
      return () => {
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      };
    }, [hovered, interactive]);

    // Chuẩn hóa màu sắc an toàn với biến CSS
    const safeAccentHex = useMemo(
      () => resolveSafeThreeColor(accentColor, '#00F0FF'),
      [accentColor]
    );
    const safeTriggerHex = useMemo(
      () => resolveSafeThreeColor(triggerColor, '#E0E5EC'),
      [triggerColor]
    );
    const clampedShellTransmission = useMemo(
      () => clamp01(shellOpacity),
      [shellOpacity]
    );

    // Khởi tạo hình học LineSegments cho đường dẫn vi mạch (Fiber Optic Cables) & Speed Lines
    // Lưu ý: Toàn bộ vi mạch nằm sâu vào trong kính (|x| <= 0.16 so với thành kính ngoài 0.25 -> khoảng hở 0.09 > 0.02 chống Z-Fighting)
    const fiberOpticGeometry = useMemo(() => {
      const points: number[] = [];
      const addSegment = (
        x1: number,
        y1: number,
        z1: number,
        x2: number,
        y2: number,
        z2: number
      ) => {
        points.push(x1, y1, z1, x2, y2, z2);
      };

      // Mạch dẫn đối xứng trái & phải (-1 và +1) chạy từ đáy báng cầm nghiêng 105 độ lên buồng đạn và dọc nòng
      [-1, 1].forEach((side) => {
        const xInner = side * 0.125;
        const xMid = side * 0.145;

        // Tuyến năng lượng chính từ đáy báng cầm (Grip Core) lên khóa nòng
        addSegment(xInner, -1.18, 1.02, xInner, -0.62, 0.87);
        addSegment(xInner, -0.62, 0.87, xInner, -0.18, 0.75);
        addSegment(xInner, -0.18, 0.75, xMid, 0.06, 0.42);
        addSegment(xMid, 0.06, 0.42, xMid, 0.06, -0.35);
        addSegment(xMid, 0.06, -0.35, xInner, 0.11, -1.62);

        // Nhánh mạch phụ cấp điện cho cảm biến cò súng (Trigger Hotspot)
        addSegment(xInner, -0.45, 0.82, side * 0.08, -0.32, 0.42);
        addSegment(side * 0.08, -0.32, 0.42, side * 0.08, -0.14, 0.24);

        // Nhánh mạch dưới cấp áp cho thanh ray điện từ dưới
        addSegment(xMid, -0.08, 0.18, xInner, -0.11, -0.12);
        addSegment(xInner, -0.11, -0.12, xInner, -0.11, -1.62);
      });

      // Cầu nối ngang đồng bộ xung tại buồng đạn (Chamber Sync Bus)
      addSegment(-0.145, 0.14, 0.12, 0.145, 0.14, 0.12);
      addSegment(-0.145, 0.14, -0.32, 0.145, 0.14, -0.32);
      addSegment(-0.125, -0.11, -0.95, 0.125, -0.11, -0.95);

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      return geo;
    }, []);

    // Hình học khung viền cạnh kính Fresnel Wire-Accent tinh tế (nằm sát mép ngoài +0.003 tránh Z-fighting)
    const exoEdgeLinesGeometry = useMemo(() => {
      const box = new THREE.BoxGeometry(0.526, 0.506, 1.506);
      const edges = new THREE.EdgesGeometry(box);
      box.dispose();
      return edges;
    }, []);

    // Dọn dẹp bộ nhớ GPU khi unmount
    useEffect(() => {
      return () => {
        fiberOpticGeometry.dispose();
        exoEdgeLinesGeometry.dispose();
      };
    }, [fiberOpticGeometry, exoEdgeLinesGeometry]);

    // Danh sách vị trí đinh tán lục giác CNC (Hex Rivets) giữ khung vỏ trong suốt
    const cncRivets = useMemo(
      () => [
        // Cụm thân buồng đạn (Chamber)
        { pos: [0.265, 0.17, 0.52] as [number, number, number], side: 1 },
        { pos: [-0.265, 0.17, 0.52] as [number, number, number], side: -1 },
        { pos: [0.265, -0.16, 0.52] as [number, number, number], side: 1 },
        { pos: [-0.265, -0.16, 0.52] as [number, number, number], side: -1 },
        { pos: [0.265, 0.17, -0.22] as [number, number, number], side: 1 },
        { pos: [-0.265, 0.17, -0.22] as [number, number, number], side: -1 },
        // Cụm nòng trước (Barrel Shroud)
        { pos: [0.235, 0.13, -0.95] as [number, number, number], side: 1 },
        { pos: [-0.235, 0.13, -0.95] as [number, number, number], side: -1 },
        { pos: [0.235, -0.13, -1.55] as [number, number, number], side: 1 },
        { pos: [-0.235, -0.13, -1.55] as [number, number, number], side: -1 },
      ],
      []
    );

    // Xử lý sự kiện tương tác chuột trên Cò súng (Trigger Hotspot)
    const handleTriggerPointerOver = (e: ThreeEvent<PointerEvent>) => {
      if (!interactive) return;
      e.stopPropagation();
      setHovered(true);
    };

    const handleTriggerPointerOut = (e: ThreeEvent<PointerEvent>) => {
      if (!interactive) return;
      e.stopPropagation();
      setHovered(false);
      pointerDownRef.current = false;
    };

    const handleTriggerPointerDown = (e: ThreeEvent<PointerEvent>) => {
      if (!interactive) return;
      e.stopPropagation();
      pointerDownRef.current = true;

      // Kích hoạt chu kỳ bắn tương tác ngay lập tức (nhảy thẳng vào pha kéo cò cực đại -> khai hỏa)
      manualCycleActiveRef.current = true;
      manualCycleProgressRef.current = 0.34;
    };

    const handleTriggerPointerUp = (e: ThreeEvent<PointerEvent>) => {
      if (!interactive) return;
      e.stopPropagation();
      pointerDownRef.current = false;
    };

    const applyRigState = (
      effectiveProgress: number,
      timeSec: number,
      hoverBoost: number,
      isDeterministicTimeline: boolean
    ) => {
      const baseShot = evaluateShotCycle(effectiveProgress, timeSec, hoverBoost);
      const shot: InternalShotState = shotOverride
        ? {
            triggerPull: shotOverride.triggerPull ?? baseShot.triggerPull,
            chargeLevel: shotOverride.chargeLevel ?? baseShot.chargeLevel,
            recoilZ: shotOverride.recoilZ ?? baseShot.recoilZ,
            recoilPitch: shotOverride.recoilPitch ?? baseShot.recoilPitch,
            projectileZ: shotOverride.projectileZ ?? baseShot.projectileZ,
            projectileSpin: shotOverride.projectileSpin ?? baseShot.projectileSpin,
            projectileScale: shotOverride.projectileScale ?? baseShot.projectileScale,
            trailScaleZ: shotOverride.trailScaleZ ?? baseShot.trailScaleZ,
            trailOpacity: shotOverride.trailOpacity ?? baseShot.trailOpacity,
            boltSlideZ: shotOverride.boltSlideZ ?? baseShot.boltSlideZ,
          }
        : baseShot;

      // 1. Dao động không trọng lực (Zero-G Floating) + Giật lùi (Recoil)
      if (recoilRigRef.current) {
        const floatTime = isDeterministicTimeline
          ? (typeof deterministicTimeSec === 'number'
              ? deterministicTimeSec
              : (progress as number) * Math.PI * 4.0)
          : timeSec;

        const floatY = floating ? Math.sin(floatTime * 1.6) * 0.045 : 0;
        const floatRoll = floating ? Math.cos(floatTime * 1.15) * 0.018 : 0;
        const floatPitch = floating ? Math.sin(floatTime * 1.3) * 0.014 : 0;

        recoilRigRef.current.position.set(0, floatY, shot.recoilZ);
        recoilRigRef.current.rotation.set(
          shot.recoilPitch + floatPitch,
          0,
          floatRoll
        );
      }

      // 2. Xoay & Trượt Cụm Cò Súng quanh trục đỉnh cò (-22 độ & trượt nhẹ -Z)
      if (triggerPivotRef.current) {
        const extraHoverPull = hoverBoost * 0.08;
        const totalPull = clamp01(shot.triggerPull + extraHoverPull);
        triggerPivotRef.current.rotation.x = -22 * DEG2RAD * totalPull;
        triggerPivotRef.current.position.set(0, -0.14, 0.28 + 0.045 * totalPull);
      }

      // 3. Khóa nòng cơ điện tử (Bolt Carrier)
      if (boltCarrierRef.current) {
        boltCarrierRef.current.position.z = 0.28 + shot.boltSlideZ;
      }

      // 4. Đầu đạn Kim cương (Diamond Projectile)
      if (projectileGroupRef.current) {
        if (hideInternalProjectile) {
          projectileGroupRef.current.visible = false;
        } else {
          projectileGroupRef.current.position.set(0, 0.03, shot.projectileZ);
          projectileGroupRef.current.rotation.set(0, 0, shot.projectileSpin);
          const s = Math.max(0.0001, shot.projectileScale);
          projectileGroupRef.current.scale.set(s, s, s);
          projectileGroupRef.current.visible = s > 0.005;
        }
      }

      // 5. Vệt sáng xé gió (Speed Lines / Particle Trail) & Chớp đầu nòng (Muzzle Shockwave)
      if (speedTrailGroupRef.current) {
        speedTrailGroupRef.current.visible = !hideInternalProjectile && shot.trailOpacity > 0.01;
        speedTrailGroupRef.current.position.set(
          0,
          0.03,
          Math.min(-1.82, shot.projectileZ + shot.trailScaleZ * 0.45)
        );
        speedTrailGroupRef.current.scale.set(1, 1, Math.max(0.01, shot.trailScaleZ));
      }
      if (trailMatRef.current) {
        trailMatRef.current.opacity = hideInternalProjectile ? 0 : shot.trailOpacity;
      }
      if (muzzleFlashRef.current && muzzleRingMatRef.current) {
        const flashIntensity =
          !hideInternalProjectile && effectiveProgress >= 0.5 && effectiveProgress <= 0.64
            ? 1.0 - (effectiveProgress - 0.5) / 0.14
            : 0.0;
        muzzleFlashRef.current.visible = flashIntensity > 0.01;
        const ringScale = 0.5 + (1.0 - flashIntensity) * 2.4;
        muzzleFlashRef.current.scale.set(ringScale, ringScale, 1);
        muzzleRingMatRef.current.opacity = flashIntensity * 0.9;
      }

      // 6. Vòng xoay từ trường quanh Lõi năng lượng trong báng cầm
      if (energyCoreRingRef.current) {
        energyCoreRingRef.current.rotation.y = timeSec * (1.8 + shot.chargeLevel * 4.0);
      }

      // 7. Điều biến cường độ phát quang (Breathing Pulse + Charge Surge)
      if (coreEmissiveMatRef.current) {
        coreEmissiveMatRef.current.emissiveIntensity = 1.2 + shot.chargeLevel * 3.2;
      }
      if (railGlowMatRef.current) {
        railGlowMatRef.current.emissiveIntensity = 0.6 + shot.chargeLevel * 2.8;
      }
      if (fiberLineMatRef.current) {
        fiberLineMatRef.current.opacity = clamp01(0.45 + shot.chargeLevel * 0.55);
      }
      if (triggerMatRef.current) {
        triggerMatRef.current.emissiveIntensity =
          hoverBoost * 0.25 + shot.triggerPull * 0.15;
      }
    };

    // Đồng bộ tức thì khi render từng frame Remotion (deterministicTimeSec / shotOverride)
    useLayoutEffect(() => {
      if (typeof progress === 'number' || typeof deterministicTimeSec === 'number' || shotOverride) {
        const p = typeof progress === 'number' && !Number.isNaN(progress) ? clamp01(progress) : 0;
        const t = typeof deterministicTimeSec === 'number' ? deterministicTimeSec : p * 4.0;
        applyRigState(p, t, 0, true);
      }
    });

    // Vòng lặp tính toán tất định Dual-Mode Engine (Timeline Progress + Interactive WebGL)
    useFrame((state, delta) => {
      const safeDelta = Math.min(delta, 0.05);
      const elapsed =
        typeof deterministicTimeSec === 'number'
          ? deterministicTimeSec
          : state.clock.getElapsedTime();

      // Làm mượt hệ số Hover
      const targetHover = interactive && hovered ? 1.0 : 0.0;
      hoverSmoothRef.current = THREE.MathUtils.lerp(
        hoverSmoothRef.current,
        targetHover,
        1 - Math.exp(-12 * safeDelta)
      );

      let effectiveProgress = 0;
      const isDeterministicTimeline = typeof progress === 'number' && !Number.isNaN(progress);

      if (isDeterministicTimeline && !manualCycleActiveRef.current) {
        effectiveProgress = clamp01(progress as number);

        // Phát callback onFire đúng thời điểm vượt ngưỡng 0.5 trên timeline
        if (effectiveProgress >= 0.5 && !prevProgressFireGateRef.current) {
          prevProgressFireGateRef.current = true;
          onFire?.();
        } else if (effectiveProgress < 0.45) {
          prevProgressFireGateRef.current = false;
        }
      } else if (manualCycleActiveRef.current) {
        // Tiến trình bắn khi người dùng Click cò súng (tổng thời gian chu kỳ ~0.95 giây)
        const prevP = manualCycleProgressRef.current;
        const speed = prevP < 0.5 ? 2.4 : 0.92;
        const nextP = prevP + safeDelta * speed;

        if (prevP < 0.5 && nextP >= 0.5) {
          onFire?.();
        }

        if (nextP >= 1.0) {
          manualCycleActiveRef.current = false;
          manualCycleProgressRef.current = 0;
          effectiveProgress = 0;
        } else {
          manualCycleProgressRef.current = nextP;
          effectiveProgress = nextP;
        }
      } else if (autoFire) {
        // Chế độ tự động lặp lại chu kỳ bắn (Preview Loop 2.2 giây / phát)
        const prevLoop = autoFireClockRef.current;
        const nextLoop = (prevLoop + safeDelta * 0.45) % 1.0;
        if (prevLoop < 0.5 && nextLoop >= 0.5) {
          onFire?.();
        }
        autoFireClockRef.current = nextLoop;
        effectiveProgress = nextLoop;
      } else {
        // Trạng thái chờ tương tác mặc định
        effectiveProgress = 0.0;
      }

      applyRigState(effectiveProgress, elapsed, hoverSmoothRef.current, isDeterministicTimeline);
    });

    return (
      <group
        ref={rootGroupRef}
        position={position}
        rotation={rotation}
        scale={scale}
        name="DigitalTriggerGun3D"
        {...restProps}
      >
        {/* Cụm động lực học chịu tác động của Floating & Recoil */}
        <group ref={recoilRigRef} name="RecoilAndFloatingRig">
          {/* ==========================================================================
              1. VỎ NGOÀI TRONG SUỐT (TRANSPARENT OPTICAL EXOSKELETON)
              Độ dày thành lớn hơn nội thất bên trong tối thiểu 0.04 đơn vị (chống Z-Fighting)
             ========================================================================== */}
          <group name="TransparentExoskeleton">
            {/* Thân buồng đạn bát giác (Octagonal Upper Receiver / Chamber) */}
            <mesh position={[0, 0.03, 0.16]} rotation={[Math.PI / 2, Math.PI / 8, 0]}>
              <cylinderGeometry args={[0.31, 0.31, 1.48, 8, 1, false]} />
              <meshPhysicalMaterial
                color="#ffffff"
                transmission={clampedShellTransmission}
                transparent
                opacity={1}
                roughness={0.08}
                ior={1.52}
                thickness={0.8}
                clearcoat={1.0}
                clearcoatRoughness={0.04}
                attenuationColor="#e8faff"
                attenuationDistance={2.4}
                envMapIntensity={1.6}
              />
            </mesh>

            {/* Khung bao nòng trước lục giác vát cạnh (Hexagonal Barrel Shroud) */}
            <mesh position={[0, 0.03, -1.16]} rotation={[Math.PI / 2, Math.PI / 6, 0]}>
              <cylinderGeometry args={[0.24, 0.27, 1.24, 6, 1, false]} />
              <meshPhysicalMaterial
                color="#ffffff"
                transmission={clampedShellTransmission}
                transparent
                opacity={1}
                roughness={0.08}
                ior={1.52}
                thickness={0.8}
                clearcoat={1.0}
                clearcoatRoughness={0.04}
                attenuationColor="#e8faff"
                attenuationDistance={2.4}
                envMapIntensity={1.6}
              />
            </mesh>

            {/* Sống trượt quang học đỉnh súng (Top Picatinny / Cybernetic Sight Spine) */}
            <mesh position={[0, 0.335, -0.35]}>
              <boxGeometry args={[0.18, 0.055, 2.28]} />
              <meshPhysicalMaterial
                color="#ffffff"
                transmission={clampedShellTransmission}
                transparent
                opacity={1}
                roughness={0.08}
                ior={1.52}
                thickness={0.6}
                clearcoat={1.0}
              />
            </mesh>

            {/* Báng tay cầm công thái học nghiêng 105 độ (15 độ nghiêng lùi so với trục đứng) */}
            <group position={[0, -0.66, 0.88]} rotation={[15 * DEG2RAD, 0, 0]}>
              <mesh rotation={[0, Math.PI / 8, 0]}>
                <cylinderGeometry args={[0.23, 0.25, 1.26, 8, 1, false]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  transmission={clampedShellTransmission}
                  transparent
                  opacity={1}
                  roughness={0.06}
                  ior={1.52}
                  thickness={0.8}
                  clearcoat={1.0}
                  attenuationColor="#e8faff"
                  attenuationDistance={2.2}
                />
              </mesh>

              {/* Đế báng cầm kim loại CNC (Grip Magwell Baseplate) */}
              <mesh position={[0, -0.66, 0]}>
                <boxGeometry args={[0.42, 0.08, 0.52]} />
                <meshStandardMaterial
                  color="#181c24"
                  metalness={0.92}
                  roughness={0.24}
                />
              </mesh>
            </group>

            {/* Vành bảo vệ cò súng trong suốt (Transparent Trigger Guard) */}
            <group name="TriggerGuard">
              {/* Thanh đáy ngang bảo vệ cò */}
              <mesh position={[0, -0.47, 0.34]}>
                <boxGeometry args={[0.18, 0.055, 0.68]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  transmission={clampedShellTransmission}
                  transparent
                  opacity={1}
                  roughness={0.06}
                  ior={1.52}
                  thickness={0.5}
                  clearcoat={1.0}
                />
              </mesh>
              {/* Thanh vát trước nối lên gầm nòng */}
              <mesh position={[0, -0.33, -0.04]} rotation={[-38 * DEG2RAD, 0, 0]}>
                <boxGeometry args={[0.18, 0.055, 0.36]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  transmission={clampedShellTransmission}
                  transparent
                  opacity={1}
                  roughness={0.06}
                  ior={1.52}
                  thickness={0.5}
                  clearcoat={1.0}
                />
              </mesh>
            </group>

            {/* Viền bắt sáng lóe Fresnel Glare chạy dọc khung buồng đạn */}
            <lineSegments position={[0, 0.03, 0.16]} geometry={exoEdgeLinesGeometry}>
              <lineBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.28}
                blending={THREE.AdditiveBlending}
              />
            </lineSegments>

            {/* Cụm Vòng Chụp Đầu Nòng CNC (Muzzle Crown Bezel - Silver Chrome) */}
            <mesh position={[0, 0.03, -1.81]} rotation={[Math.PI / 2, Math.PI / 6, 0]}>
              <cylinderGeometry args={[0.21, 0.23, 0.07, 6]} />
              <meshPhysicalMaterial
                color="#E0E5EC"
                metalness={0.92}
                roughness={0.18}
                clearcoat={1.0}
              />
            </mesh>

            {/* Các đinh tán / ốc vít lục giác CNC kim loại ánh bạc chrome giữ khung kính */}
            <group name="CNCHexRivets">
              {cncRivets.map((rivet, idx) => (
                <group key={idx} position={rivet.pos} rotation={[0, 0, Math.PI / 2]}>
                  <mesh>
                    <cylinderGeometry args={[0.028, 0.028, 0.024, 6]} />
                    <meshPhysicalMaterial
                      color="#E0E5EC"
                      metalness={0.92}
                      roughness={0.18}
                      clearcoat={1.0}
                    />
                  </mesh>
                  {/* Lỗ lục giác chìm chính tâm đinh tán */}
                  <mesh position={[0, rivet.side * 0.008, 0]}>
                    <cylinderGeometry args={[0.013, 0.013, 0.014, 6]} />
                    <meshStandardMaterial
                      color="#12151c"
                      metalness={0.85}
                      roughness={0.4}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          </group>

          {/* ==========================================================================
              2. KHUNG XƯƠNG ĐIỆN TỬ BÊN TRONG (INTERNAL DIGITAL CHASSIS)
              Thụt sâu vào trong vỏ kính >= 0.05 đơn vị -> Không bao giờ bị Z-Fighting
             ========================================================================== */}
          <group name="InternalDigitalChassis">
            {/* Bộ đôi Thanh Ray Gia Tốc Điện Từ (Parallel Electromagnetic Rails - #0b0c10) */}
            <group name="ElectromagneticRails" position={[0, 0.03, -0.78]}>
              {/* Thanh ray trên (Upper Accelerator Rail) */}
              <mesh position={[0, 0.115, 0]}>
                <boxGeometry args={[0.17, 0.048, 1.92]} />
                <meshStandardMaterial
                  color="#0b0c10"
                  metalness={0.95}
                  roughness={0.2}
                />
              </mesh>
              {/* Thanh ray dưới (Lower Accelerator Rail) */}
              <mesh position={[0, -0.115, 0]}>
                <boxGeometry args={[0.17, 0.048, 1.92]} />
                <meshStandardMaterial
                  color="#0b0c10"
                  metalness={0.95}
                  roughness={0.2}
                />
              </mesh>

              {/* Dải dẫn plasma mặt trong của 2 thanh ray */}
              <mesh position={[0, 0.084, -0.08]}>
                <boxGeometry args={[0.09, 0.01, 1.72]} />
                <meshStandardMaterial
                  ref={railGlowMatRef}
                  color={safeAccentHex}
                  emissive={safeAccentHex}
                  emissiveIntensity={1.2}
                  roughness={0.15}
                />
              </mesh>
              <mesh position={[0, -0.084, -0.08]}>
                <boxGeometry args={[0.09, 0.01, 1.72]} />
                <meshStandardMaterial
                  color={safeAccentHex}
                  emissive={safeAccentHex}
                  emissiveIntensity={1.2}
                  roughness={0.15}
                />
              </mesh>

              {/* Các cổng khuếch đại từ trường dọc nòng (Magnetic Stage Gates) */}
              {[-0.78, -0.42, -0.06, 0.3].map((zOffset, i) => (
                <mesh key={i} position={[0, 0, zOffset - 0.35]}>
                  <boxGeometry args={[0.21, 0.21, 0.035]} />
                  <meshStandardMaterial
                    color="#11141b"
                    metalness={0.95}
                    roughness={0.22}
                  />
                </mesh>
              ))}
            </group>

            {/* Cụm Khóa Nòng Điện Tử (Reciprocating Digital Breech / Bolt Carrier) */}
            <group ref={boltCarrierRef} position={[0, 0.03, 0.28]} name="DigitalBoltCarrier">
              <mesh>
                <boxGeometry args={[0.22, 0.22, 0.48]} />
                <meshStandardMaterial
                  color="#0b0c10"
                  metalness={0.95}
                  roughness={0.2}
                />
              </mesh>
              {/* Kim hỏa xung quang học nhô về phía buồng đạn */}
              <mesh position={[0, 0, -0.28]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.035, 0.055, 0.12, 8]} />
                <meshStandardMaterial
                  color={safeAccentHex}
                  emissive={safeAccentHex}
                  emissiveIntensity={1.6}
                />
              </mesh>
            </group>

            {/* Lõi Pin Năng Lượng (Energy Core) đặt thụt sâu trong báng cầm 105 độ */}
            <group
              position={[0, -0.66, 0.88]}
              rotation={[15 * DEG2RAD, 0, 0]}
              name="EnergyCoreAssembly"
            >
              {/* Lõi trụ phát quang nhịp thở Laser Cyan */}
              <mesh>
                <cylinderGeometry args={[0.105, 0.105, 0.88, 20]} />
                <meshStandardMaterial
                  ref={coreEmissiveMatRef}
                  color={safeAccentHex}
                  emissive={safeAccentHex}
                  emissiveIntensity={2.0}
                  metalness={0.2}
                  roughness={0.15}
                />
              </mesh>

              {/* Khung lồng tản nhiệt bọc quanh lõi pin */}
              <mesh ref={energyCoreRingRef}>
                <cylinderGeometry args={[0.135, 0.135, 0.62, 6, 1, true]} />
                <meshStandardMaterial
                  color="#0b0c10"
                  metalness={0.95}
                  roughness={0.25}
                  wireframe
                />
              </mesh>

              {/* Hai nắp cực âm/dương của viên pin lượng tử */}
              <mesh position={[0, 0.47, 0]}>
                <cylinderGeometry args={[0.13, 0.13, 0.06, 12]} />
                <meshStandardMaterial color="#0b0c10" metalness={0.95} roughness={0.2} />
              </mesh>
              <mesh position={[0, -0.47, 0]}>
                <cylinderGeometry args={[0.13, 0.13, 0.06, 12]} />
                <meshStandardMaterial color="#0b0c10" metalness={0.95} roughness={0.2} />
              </mesh>
            </group>

            {/* Đường dẫn vi mạch sợi quang (Fiber Optic Cables) */}
            <lineSegments geometry={fiberOpticGeometry} name="FiberOpticCables">
              <lineBasicMaterial
                ref={fiberLineMatRef}
                color={safeAccentHex}
                transparent
                opacity={0.85}
                blending={THREE.AdditiveBlending}
              />
            </lineSegments>
          </group>

          {/* ==========================================================================
              3. CỤM CÒ SÚNG TƯƠNG TÁC (INTERACTIVE TRIGGER HOTSPOT)
              Pivot đặt chính xác tại trục xoay đỉnh cò: [0, -0.14, 0.28]
             ========================================================================== */}
          <group
            ref={triggerPivotRef}
            position={[0, -0.14, 0.28]}
            name="TriggerPivot"
            onPointerOver={handleTriggerPointerOver}
            onPointerOut={handleTriggerPointerOut}
            onPointerDown={handleTriggerPointerDown}
            onPointerUp={handleTriggerPointerUp}
          >
            {/* Chốt trục xoay đỉnh cò (Silver Chrome) */}
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.026, 0.026, 0.16, 12]} />
              <meshPhysicalMaterial color="#E0E5EC" metalness={0.92} roughness={0.18} clearcoat={1.0} />
            </mesh>

            {/* Thân cò móc vát cạnh kim loại ánh bạc chrome (#E0E5EC) */}
            <group position={[0, -0.13, -0.015]} rotation={[12 * DEG2RAD, 0, 0]}>
              <mesh>
                <boxGeometry args={[0.095, 0.24, 0.075]} />
                <meshPhysicalMaterial
                  ref={triggerMatRef}
                  color={safeTriggerHex}
                  metalness={0.92}
                  roughness={0.18}
                  clearcoat={1.0}
                  clearcoatRoughness={0.08}
                  envMapIntensity={1.6}
                  emissive={safeAccentHex}
                  emissiveIntensity={0.0}
                />
              </mesh>

              {/* Mỏ móc vát cạnh dưới chân cò (Silver Chrome) */}
              <mesh position={[0, -0.125, -0.022]} rotation={[-32 * DEG2RAD, 0, 0]}>
                <boxGeometry args={[0.092, 0.075, 0.065]} />
                <meshPhysicalMaterial
                  color={safeTriggerHex}
                  metalness={0.92}
                  roughness={0.18}
                  clearcoat={1.0}
                  clearcoatRoughness={0.08}
                  envMapIntensity={1.6}
                />
              </mesh>

              {/* 5 Vạch khía răng cưa chống trượt (Anti-Slip Tactical Serrations - Cool Gunmetal Chrome) */}
              {[-0.07, -0.035, 0.0, 0.035, 0.07].map((yPos, idx) => (
                <mesh key={idx} position={[0, yPos, -0.041]} rotation={[Math.PI / 4, 0, 0]}>
                  <boxGeometry args={[0.098, 0.014, 0.014]} />
                  <meshStandardMaterial
                    color="#252b36"
                    metalness={0.92}
                    roughness={0.22}
                  />
                </mesh>
              ))}
            </group>

            {/* Hitbox tàng hình mở rộng nhẹ quanh vùng cò để thao tác chuột nhạy và mượt hơn */}
            <mesh position={[0, -0.14, 0]} visible={false}>
              <boxGeometry args={[0.24, 0.34, 0.24]} />
              <meshBasicMaterial transparent opacity={0} />
            </mesh>
          </group>

          {/* ==========================================================================
              4. ĐẦU ĐẠN KIM CƯƠNG & HIỆU ỨNG XÉ GIÓ (DIAMOND PROJECTILE & TRAIL)
              octahedronGeometry args={[0.16, 0]}, IOR 2.42, Dispersion 0.08
             ========================================================================== */}
          <group
            ref={projectileGroupRef}
            position={[0, 0.03, -0.15]}
            name="DiamondProjectileGroup"
          >
            {/* Khối bát diện kim cương kéo dài theo trục Z */}
            <mesh scale={[0.68, 0.68, 1.85]}>
              <octahedronGeometry args={[0.16, 0]} />
              <meshPhysicalMaterial
                color="#ffffff"
                transmission={0.98}
                transparent
                opacity={1}
                ior={2.42}
                dispersion={0.08}
                roughness={0.02}
                metalness={0.0}
                thickness={0.65}
                clearcoat={1.0}
                envMapIntensity={2.5}
              />
            </mesh>

            {/* Đai dẫn hướng đồng bộ từ trường siêu mảnh quanh eo viên đạn */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.095, 0.112, 8]} />
              <meshBasicMaterial
                color={safeAccentHex}
                side={THREE.DoubleSide}
                transparent
                opacity={0.85}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>

          {/* Vệt sáng tốc độ (Speed Line / Ion Trail) khi đạn phóng ra khỏi nòng */}
          <group
            ref={speedTrailGroupRef}
            position={[0, 0.03, -1.82]}
            visible={false}
            name="ProjectileSpeedTrail"
          >
            {/* Tia lõi trung tâm */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.012, 0.055, 1.0, 8, 1, true]} />
              <meshBasicMaterial
                ref={trailMatRef}
                color={safeAccentHex}
                transparent
                opacity={0}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>

            {/* 4 tia xé gió phụ song song xung quanh viên đạn */}
            {[
              [0.09, 0.09],
              [-0.09, 0.09],
              [0.09, -0.09],
              [-0.09, -0.09],
            ].map(([ox, oy], idx) => (
              <mesh key={idx} position={[ox, oy, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.004, 0.004, 0.85, 6]} />
                <meshBasicMaterial
                  color="#ffffff"
                  transparent
                  opacity={0.65}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            ))}
          </group>

          {/* Vòng xung kích chớp sáng tại đầu nòng (Muzzle Shockwave Ring) */}
          <mesh
            ref={muzzleFlashRef}
            position={[0, 0.03, -1.85]}
            visible={false}
            name="MuzzleShockwaveRing"
          >
            <ringGeometry args={[0.08, 0.22, 6]} />
            <meshBasicMaterial
              ref={muzzleRingMatRef}
              color={safeAccentHex}
              side={THREE.DoubleSide}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      </group>
    );
  }
);

DigitalTriggerGun3D.displayName = 'DigitalTriggerGun3D';

export default DigitalTriggerGun3D;