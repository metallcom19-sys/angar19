/**
 * HangarSkin — Обшивка ангара
 *
 * ГЕОМЕТРИЯ (НЕ текстуры):
 * - Профлист: BufferGeometry с синусоидальной гофрой (12мм амплитуда, 120мм шаг)
 * - Сэндвич: BoxGeometry с толщиной 80мм и зазором 5мм между панелями
 *
 * ПЕРЕКРЫТИЕ КАРКАСА:
 * - Стены на SKIN_OFFSET=8мм снаружи от осей колонн + толщина панелей
 * - renderOrder=4 для обшивки, 5/6 для доборных элементов
 *
 * СВЕС КРОВЛИ:
 * - roofOverhang расширяет скаты ТОЛЬКО по XY (slopeLen — карниз по ширине); по Z кровля всегда ровно ±l2
 *
 * CUTAWAY:
 * - Стены и кровля делятся на PANEL_STEP=0.5м секции по Z
 * - Секции с center >= cutZ скрываются
 */

import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useHangarStore, Opening } from '@/store/useHangarStore';
import { getRoofProfile } from './GeometryHelpers';

const PANEL_STEP    = 0.5;   // шаг нарезки по Z для cutaway
// colThickness=0.3м → полуширина колонны=0.150м;
// SKIN_OFFSET > 0.150 + PROF_AMP=0.020 → 0.175 (колонна полностью скрыта)
const SKIN_OFFSET   = 0.175;

// Параметры профлиста
const PROF_PITCH    = 0.11;  // 110мм шаг гофры (ближе к С-10/С-21)
const PROF_AMP      = 0.020; // 20мм амплитуда → хорошо читается на свету
const PROF_SAMP     = 8;     // семплов на волну для mesh

// Параметры сэндвич-панелей
const SAND_DEPTH    = 0.100; // 100мм толщина (стандарт для ангаров)
const SAND_GAP      = 0.003; // 3мм зазор стыка (аккуратная читаемость)

// ─── Профлист: гофрированная геометрия стеновой панели ───────────────────────
// Гофра варьируется по абсолютному Z или Y (в зависимости от ориентации)
// normalDir: +1 = правая стена, -1 = левая
function makeCorrugatedWallGeo(
  zStart: number, zEnd: number,
  wallHeight: number,
  normalDir: number,
  orient: 'vertical' | 'horizontal',
): THREE.BufferGeometry {
  // vertical: гофра по высоте (Y), горизонтальный лист
  // horizontal: гофра вдоль длины (Z), вертикальный лист
  const ZN = orient === 'horizontal'
    ? Math.max(4, Math.round((zEnd - zStart) / PROF_PITCH * PROF_SAMP))
    : 2;
  const YN = orient === 'vertical'
    ? Math.max(4, Math.round(wallHeight / PROF_PITCH * PROF_SAMP))
    : 2;

  const positions: number[] = [];
  const uvs: number[] = [];

  for (let j = 0; j <= YN; j++) {
    const y = (j / YN) * wallHeight;
    for (let i = 0; i <= ZN; i++) {
      const z = zStart + (i / ZN) * (zEnd - zStart);
      const t  = orient === 'horizontal' ? z / PROF_PITCH : y / PROF_PITCH;
      const x  = normalDir * PROF_AMP * Math.sin(t * Math.PI * 2);
      positions.push(x, y, z);
      uvs.push(i / ZN, j / YN);
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < YN; j++) {
    for (let i = 0; i < ZN; i++) {
      const a = j * (ZN + 1) + i;
      const b = a + 1;
      const c = a + (ZN + 1);
      const d = c + 1;
      // Обмотка: нормаль наружу от здания
      if (normalDir > 0) { indices.push(a, c, b,  b, c, d); }
      else               { indices.push(a, b, c,  b, d, c); }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ─── Профлист: гофрированная геометрия панели кровли ─────────────────────────
// Гофра вдоль ската (X), один шаблон на весь скат — переиспользуется всеми Z-секциями
function makeCorrugatedRoofGeo(slopeLen: number, stepLen: number): THREE.BufferGeometry {
  const XN = Math.max(4, Math.round(slopeLen / PROF_PITCH * PROF_SAMP));
  const YN = 1;

  const positions: number[] = [];
  const uvs: number[] = [];

  for (let j = 0; j <= YN; j++) {
    const y = (j / YN - 0.5) * stepLen;
    for (let i = 0; i <= XN; i++) {
      const x = (i / XN - 0.5) * slopeLen;
      const z = PROF_AMP * Math.sin((x / PROF_PITCH) * Math.PI * 2);
      positions.push(x, y, z);
      uvs.push(i / XN, j / YN);
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < YN; j++) {
    for (let i = 0; i < XN; i++) {
      const a = j * (XN + 1) + i;
      const b = a + 1;
      const c = a + XN + 1;
      const d = c + 1;
      indices.push(a, b, c,  b, d, c); // нормаль +Z (наружу от кровли)
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ─── Утилита: скорректировать яркость цвета ──────────────────────────────────
function tint(hexColor: string, factor: number): string {
  const c = new THREE.Color(hexColor);
  c.r = Math.max(0, Math.min(1, c.r * factor));
  c.g = Math.max(0, Math.min(1, c.g * factor));
  c.b = Math.max(0, Math.min(1, c.b * factor));
  return '#' + c.getHexString();
}

// ─── Панели БОКОВЫХ СТЕН ──────────────────────────────────────────────────────
// xPos: ось x стены; normalDir: +1=правая, -1=левая
function WallPanels({ l2, xPos, height, normalDir, cutZ, visible, isProfiled, panelOrientation, wallColor, opacity, isOpaque }: {
  l2: number; xPos: number; height: number; normalDir: number;
  cutZ: number; visible: boolean;
  isProfiled: boolean; panelOrientation: 'vertical' | 'horizontal';
  wallColor: string; opacity: number; isOpaque: boolean;
}) {
  if (!visible) return null;

  const totalLen = l2 * 2;
  const n     = Math.ceil(totalLen / PANEL_STEP);
  const step  = totalLen / n;
  const SIGN  = normalDir > 0 ? 1 : -1;

  // Гофрированные геометрии для профлиста (каждая секция уникальна — abs. Z)
  const profiledGeos = useMemo(() => {
    if (!isProfiled) return null;
    return Array.from({ length: n }, (_, i) => {
      const zS = -l2 + step * i;
      return makeCorrugatedWallGeo(zS, zS + step, height, normalDir, panelOrientation);
    });
  }, [n, step, l2, height, normalDir, isProfiled, panelOrientation]);

  // Профлист: металлический, блестящий, FrontSide, depthWrite=true
  const profMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: wallColor,
    side: THREE.FrontSide,
    opacity, transparent: !isOpaque, depthWrite: true,
    metalness: 0.82, roughness: 0.16,
  }), [wallColor, opacity, isOpaque]);

  // Сэндвич: гладкий, матовый, depthWrite=true
  const sandMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: wallColor,
    side: THREE.FrontSide,
    opacity, transparent: !isOpaque, depthWrite: true,
    metalness: 0.30, roughness: 0.60,
  }), [wallColor, opacity, isOpaque]);

  // Материал швов: полупрозрачный тёмный
  const seamMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#000000', opacity: 0.20, transparent: true, depthWrite: true,
    metalness: 0.1, roughness: 0.9,
  }), []);

  // Наружная грань стены (для размещения швов)
  const outerFaceX = xPos + SIGN * (isProfiled ? PROF_AMP : SAND_DEPTH);

  // Позиции вертикальных швов по Z (каждые 1 м)
  const seamZPositions = useMemo(() => {
    const pts: number[] = [];
    const start = Math.ceil(-l2);
    for (let z = start; z <= l2; z += 1.0) pts.push(z);
    return pts;
  }, [l2]);

  // Позиции горизонтальных швов по Y (каждые 1 м)
  const seamYPositions = useMemo(() => {
    const pts: number[] = [];
    for (let y = 1.0; y < height; y += 1.0) pts.push(y);
    return pts;
  }, [height]);

  return (
    <>
      {/* ── Панели обшивки ─────────────────────────────────────────────── */}
      {Array.from({ length: n }, (_, i) => {
        const center = -l2 + step * (i + 0.5);
        if (center >= cutZ) return null;

        if (isProfiled && profiledGeos) {
          return (
            <mesh key={i} position={[xPos, 0, 0]}
              renderOrder={2} castShadow receiveShadow>
              <primitive object={profiledGeos[i]} attach="geometry" />
              <primitive object={profMat} attach="material" />
            </mesh>
          );
        } else {
          return (
            <mesh key={i}
              position={[xPos + SIGN * SAND_DEPTH / 2, height / 2, center]}
              renderOrder={2} castShadow receiveShadow>
              <boxGeometry args={[SAND_DEPTH, height, step - SAND_GAP]} />
              <primitive object={sandMat} attach="material" />
            </mesh>
          );
        }
      })}

      {/* ── Вертикальные швы (каждые 1 м по Z) ───────────────────────── */}
      {panelOrientation === 'vertical' && seamZPositions.map((zPos, i) => {
        if (zPos >= cutZ) return null;
        return (
          <mesh key={`sv${i}`}
            position={[outerFaceX + SIGN * 0.005, height / 2, zPos]}
            renderOrder={3}>
            <boxGeometry args={[0.01, height, 0.05]} />
            <primitive object={seamMat} attach="material" />
          </mesh>
        );
      })}

      {/* ── Горизонтальные швы (каждые 1 м по Y) ─────────────────────── */}
      {panelOrientation === 'horizontal' && seamYPositions.map((yPos, i) => {
        const visLen = Math.max(0, Math.min(cutZ, l2) + l2);
        if (visLen < 0.1) return null;
        return (
          <mesh key={`sh${i}`}
            position={[outerFaceX + SIGN * 0.005, yPos, -l2 + visLen / 2]}
            renderOrder={3}>
            <boxGeometry args={[0.01, 0.05, visLen]} />
            <primitive object={seamMat} attach="material" />
          </mesh>
        );
      })}
    </>
  );
}

// ─── Панели КРОВЛИ ───────────────────────────────────────────────────────────
function RoofPanels({ l2, slopeLen, angle, midX, midY, cutZ, visible, isProfiled, roofColor, opacity, isOpaque }: {
  l2: number; slopeLen: number; angle: number; midX: number; midY: number;
  cutZ: number; visible: boolean;
  isProfiled: boolean; roofColor: string; opacity: number; isOpaque: boolean;
}) {
  if (!visible) return null;

  const totalLen = l2 * 2;
  const n    = Math.ceil(totalLen / PANEL_STEP);
  const step = totalLen / n;

  // Профлист: геометрия на каждую секцию с учётом реального actualStep
  const roofProfileGeos = useMemo(() => {
    if (!isProfiled) return null;
    return Array.from({ length: n }, (_, i) => {
      const zStart = -l2 + step * i;
      const zEnd   = Math.min(l2, zStart + step);
      const actualStep = zEnd - zStart;
      return makeCorrugatedRoofGeo(slopeLen, actualStep);
    });
  }, [n, l2, step, slopeLen, isProfiled]);

  const profMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: roofColor,
    side: THREE.DoubleSide,
    opacity, transparent: !isOpaque, depthWrite: isOpaque,
    metalness: 0.82, roughness: 0.14,
  }), [roofColor, opacity, isOpaque]);

  const sandMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: roofColor,
    side: THREE.DoubleSide,
    opacity, transparent: !isOpaque, depthWrite: isOpaque,
    metalness: 0.35, roughness: 0.52,
  }), [roofColor, opacity, isOpaque]);

  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const zStart     = -l2 + step * i;
        const zEnd       = Math.min(l2, zStart + step);
        const actualStep = zEnd - zStart;
        const center     = (zStart + zEnd) / 2;
        if (center >= cutZ) return null;

        if (isProfiled && roofProfileGeos) {
          return (
            <mesh key={i}
              position={[midX, midY, center]}
              rotation={[Math.PI / 2, angle, 0]}
              renderOrder={2} castShadow receiveShadow>
              <primitive object={roofProfileGeos[i]} attach="geometry" />
              <primitive object={profMat} attach="material" />
            </mesh>
          );
        } else {
          // Сэндвич кровля: actualStep вместо step, с зазором
          return (
            <mesh key={i}
              position={[midX, midY, center]}
              rotation={[Math.PI / 2, angle, 0]}
              renderOrder={2} castShadow receiveShadow>
              <boxGeometry args={[slopeLen, actualStep - SAND_GAP, 0.06]} />
              <primitive object={sandMat} attach="material" />
            </mesh>
          );
        }
      })}
    </>
  );
}

// ─── Доборные элементы ────────────────────────────────────────────────────────
function HangarTrimElements() {
  const {
    width, length, height, ridgeHeight, type,
    roofColor, wallColor, shellOpacity, displayMode,
    wallMaterial, panelOrientation, roofOverhang,
    cutawayEnabled,
  } = useHangarStore();

  if (displayMode === 'wireframe') return null;
  if (cutawayEnabled) return null;

  const w2 = width / 2;
  const l2 = length / 2;
  const opacity  = Math.min(1, Math.max(0, shellOpacity / 100));
  const isOpaque = opacity >= 0.999;

  const CORNER_W = 0.10;
  const BASE_H   = 0.18;
  const RIDGE_W  = 0.26;
  const RIDGE_H  = 0.08;
  const SEAM_W   = 0.008;
  const SEAM_D   = 0.009;

  // Наружная грань обшивки (зависит от типа материала)
  const isSand = wallMaterial === 'sandwich-panel';
  const outerOffset = isSand ? SKIN_OFFSET + SAND_DEPTH : SKIN_OFFSET + PROF_AMP;
  // Нейтральная ось (для цоколя/базы)
  const faceOffset  = isSand ? SKIN_OFFSET + SAND_DEPTH * 0.5 : SKIN_OFFSET;

  const roofLightColor = tint(roofColor, 1.18);
  const cornerColor    = tint(wallColor, 1.22);
  const baseColor      = tint(wallColor, 0.75);
  const seamColor      = tint(wallColor, 0.65);

  const hasRidge = type === 'gable' || type === 'arch';
  const ridgeY   = height + ridgeHeight;
  const zo       = roofOverhang;

  const SEAM_STEP = 1.0;
  const nSeams    = Math.ceil(length / SEAM_STEP) + 1;
  const seamZPositions = useMemo(() =>
    Array.from({ length: nSeams }, (_, i) => -l2 + i * SEAM_STEP).filter(z => z <= l2 + 0.01),
    [nSeams, l2]
  );
  const nHSeams = Math.ceil(height / SEAM_STEP) + 1;
  const seamYPositions = useMemo(() =>
    Array.from({ length: nHSeams }, (_, i) => i * SEAM_STEP).filter(y => y > 0 && y < height),
    [nHSeams, height]
  );

  const mat = (color: string, metalness = 0.75, roughness = 0.22) => (
    <meshStandardMaterial color={color}
      opacity={opacity} transparent={!isOpaque} depthWrite={isOpaque}
      metalness={metalness} roughness={roughness} />
  );

  return (
    <group>
      {/* ── Конёк (двускатный / арочный) — Z = length, вровень с торцами ── */}
      {hasRidge && (
        <mesh position={[0, ridgeY + RIDGE_H * 0.5, 0]} renderOrder={6} castShadow>
          <boxGeometry args={[RIDGE_W, RIDGE_H, length]} />
          {mat(roofLightColor, 0.80, 0.18)}
        </mesh>
      )}
      {type === 'lean-to' && (
        <mesh position={[w2 + outerOffset + 0.01, ridgeY + RIDGE_H * 0.5, 0]} renderOrder={6} castShadow>
          <boxGeometry args={[RIDGE_H, RIDGE_H, length]} />
          {mat(roofLightColor, 0.80, 0.18)}
        </mesh>
      )}

      {/* ── Угловые планки (4 угла) — на наружной грани обшивки ──────── */}
      {([[-1, -1], [-1, 1], [1, -1], [1, 1]] as [number, number][]).map(([sx, sz]) => (
        <mesh key={`c${sx}${sz}`}
          position={[sx * (w2 + outerOffset), height / 2, sz * l2]}
          renderOrder={6} castShadow>
          <boxGeometry args={[CORNER_W, height + 0.02, CORNER_W]} />
          {mat(cornerColor, 0.72, 0.25)}
        </mesh>
      ))}

      {/* ── Цоколь — боковые стены ────────────────────────────────────── */}
      {[{ xp: -(w2 + faceOffset), rotY: Math.PI / 2 },
        { xp:  (w2 + faceOffset), rotY: -Math.PI / 2 }].map(({ xp, rotY }, i) => (
        <mesh key={`base-s${i}`} position={[xp, BASE_H / 2, 0]}
          rotation={[0, rotY, 0]} renderOrder={5}>
          <planeGeometry args={[length, BASE_H]} />
          {mat(baseColor, 0.38, 0.72)}
        </mesh>
      ))}
      {/* ── Цоколь — торцы ────────────────────────────────────────────── */}
      {[{ zp: l2,  rotY: 0       },
        { zp: -l2, rotY: Math.PI }].map(({ zp, rotY }, i) => (
        <mesh key={`base-g${i}`} position={[0, BASE_H / 2, zp]}
          rotation={[0, rotY, 0]} renderOrder={5}>
          <planeGeometry args={[width + outerOffset * 2, BASE_H]} />
          {mat(baseColor, 0.38, 0.72)}
        </mesh>
      ))}

      {/* ── Геометрические стыки сэндвич-панелей ─────────────────────── */}
      {isSand && panelOrientation === 'vertical' &&
        seamZPositions.map((zPos, i) => (
          <React.Fragment key={`sv${i}`}>
            <mesh position={[-(w2 + outerOffset + SEAM_W * 0.5), height / 2, zPos]} renderOrder={5}>
              <boxGeometry args={[SEAM_W, height - BASE_H * 1.1, SEAM_D]} />
              {mat(seamColor, 0.50, 0.55)}
            </mesh>
            <mesh position={[w2 + outerOffset + SEAM_W * 0.5, height / 2, zPos]} renderOrder={5}>
              <boxGeometry args={[SEAM_W, height - BASE_H * 1.1, SEAM_D]} />
              {mat(seamColor, 0.50, 0.55)}
            </mesh>
          </React.Fragment>
        ))
      }
      {isSand && panelOrientation === 'horizontal' &&
        seamYPositions.map((yPos, i) => (
          <React.Fragment key={`sh${i}`}>
            <mesh position={[-(w2 + outerOffset + SEAM_W * 0.5), yPos, 0]} renderOrder={5}>
              <boxGeometry args={[SEAM_W, SEAM_D, length]} />
              {mat(seamColor, 0.50, 0.55)}
            </mesh>
            <mesh position={[w2 + outerOffset + SEAM_W * 0.5, yPos, 0]} renderOrder={5}>
              <boxGeometry args={[SEAM_W, SEAM_D, length]} />
              {mat(seamColor, 0.50, 0.55)}
            </mesh>
          </React.Fragment>
        ))
      }
    </group>
  );
}

// ─── Подшивка карниза и торцевые кромки кровли ───────────────────────────────
// EaveClosure: закрывает область под свесом (не видно ферм/прогонов сбоку)
// GableRoofFascia: вертикальная планка по контуру ската на торцах
function RoofClosures({ slopes, roofL2, roofColor, opacity, isOpaque, cutawayEnabled, cutZ }: {
  slopes: { slopeLen: number; angle: number; midX: number; midY: number }[];
  roofL2: number; roofColor: string; opacity: number; isOpaque: boolean;
  cutawayEnabled: boolean; cutZ: number;
}) {
  const { width, height } = useHangarStore();
  const w2 = width / 2;

  const soffitColor  = tint(roofColor, 0.82); // темнее — в тени
  const fasciaColor  = tint(roofColor, 1.10); // чуть светлее

  const soffitMat = (
    <meshStandardMaterial color={soffitColor} side={THREE.DoubleSide}
      opacity={opacity} transparent={!isOpaque} depthWrite={isOpaque}
      metalness={0.40} roughness={0.65} />
  );
  const fasciaMat = (
    <meshStandardMaterial color={fasciaColor} side={THREE.DoubleSide}
      opacity={opacity} transparent={!isOpaque} depthWrite={isOpaque}
      metalness={0.78} roughness={0.20} />
  );

  return (
    <group>
      {slopes.map((s, si) => {
        // Оба конца ската
        const leftX  = s.midX - (s.slopeLen / 2) * Math.cos(s.angle);
        const leftY  = s.midY - (s.slopeLen / 2) * Math.sin(s.angle);
        const rightX = s.midX + (s.slopeLen / 2) * Math.cos(s.angle);
        const rightY = s.midY + (s.slopeLen / 2) * Math.sin(s.angle);
        // Нижний (карнизный) конец ската с учётом свеса
        const tipX = leftY <= rightY ? leftX : rightX;
        const tipY = leftY <= rightY ? leftY : rightY;
        // Ось стены рядом с этим скатом
        const wallX = tipX < 0 ? -(w2 + SKIN_OFFSET) : (w2 + SKIN_OFFSET);
        // Горизонтальная ширина подшивки (от стены до кончика свеса)
        const soffitW = Math.abs(tipX - wallX);
        const soffitCX = (tipX + wallX) / 2;

        // Обрезаем подшивку по cutZ: показываем только там, где есть кровля
        const effEnd = Math.min(roofL2, cutZ);        // ближний конец по +Z
        const effLen = roofL2 + effEnd;               // от -roofL2 до effEnd
        const effCZ  = (-roofL2 + effEnd) / 2;        // центр по Z

        return (
          <React.Fragment key={`rc${si}`}>
            {/* Подшивка карниза — горизонтальная плоскость снизу свеса */}
            {soffitW > 0.01 && effLen > 0.01 && (
              <mesh
                position={[soffitCX, tipY, effCZ]}
                rotation={[Math.PI / 2, 0, 0]}
                renderOrder={5} castShadow
              >
                <planeGeometry args={[soffitW, effLen]} />
                {soffitMat}
              </mesh>
            )}

            {/* Торцевые кромки убраны — торцы полностью закрыты GableWall */}
          </React.Fragment>
        );
      })}
    </group>
  );
}

// ─── Торцевая стена (фронтон) ─────────────────────────────────────────────────
// Всегда непрозрачная; несёт швы панелей поверх
function GableWall({ profile, w2, height, z, mat, flipNormal, panelOrientation, isProfiled }: {
  profile: [number,number][]; w2: number; height: number;
  z: number; mat: THREE.MeshStandardMaterial; flipNormal?: boolean;
  panelOrientation: 'vertical' | 'horizontal'; isProfiled: boolean;
}) {
  // Геометрия с небольшим запасом по краям чтобы полностью перекрыть колонны и фермы
  const MX = w2 + 0.05;  // запас по ширине
  const geo = useMemo(() => {
    const shape = new THREE.Shape();
    // Левая нижняя точка → вверх до уровня карниза (левый конец профиля)
    shape.moveTo(-MX, -0.05);
    shape.lineTo(-MX, profile[0][1]);
    // Трассировка профиля кровли слева-направо (profile[1..last])
    for (let i = 1; i < profile.length; i++) {
      shape.lineTo(profile[i][0], profile[i][1]);
    }
    // Правый карниз → вниз
    shape.lineTo(MX, profile[profile.length - 1][1]);
    shape.lineTo(MX, -0.05);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, [profile, MX]);

  const rot: [number, number, number] = flipNormal ? [0, Math.PI, 0] : [0, 0, 0];
  // Швы выступают наружу от торца
  const seamSign = flipNormal ? -1 : 1;
  // z уже сдвинуто наружу в вызове; швы выступают ещё чуть дальше
  const seamZ    = z + seamSign * 0.008;
  const outerD   = isProfiled ? PROF_AMP : SAND_DEPTH;

  const seamMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#000000', opacity: 0.20, transparent: true, depthWrite: true,
    metalness: 0.1, roughness: 0.9,
  }), []);

  // Вертикальные швы по ширине (каждые 1 м по X)
  const vSeamXs = useMemo(() => {
    const pts: number[] = [];
    const start = Math.ceil(-w2);
    for (let x = start; x <= w2; x += 1.0) pts.push(x);
    return pts;
  }, [w2]);

  // Горизонтальные швы по высоте (каждые 1 м по Y)
  const hSeamYs = useMemo(() => {
    const pts: number[] = [];
    for (let y = 1.0; y < height; y += 1.0) pts.push(y);
    return pts;
  }, [height]);

  return (
    <group>
      {/* renderOrder=3: поверх стен (2) и под швами (4) */}
      <mesh position={[0, 0, z]} rotation={rot} geometry={geo} material={mat}
        renderOrder={3} receiveShadow castShadow />

      {/* ── Вертикальные швы торца (каждые 1 м по X) ─────────────────── */}
      {panelOrientation === 'vertical' && vSeamXs.map((xPos, i) => (
        <mesh key={`gv${i}`} position={[xPos, height / 2, seamZ + seamSign * outerD * 0.5]}
          renderOrder={3}>
          <boxGeometry args={[0.05, height, 0.01]} />
          <primitive object={seamMat} attach="material" />
        </mesh>
      ))}

      {/* ── Горизонтальные швы торца (каждые 1 м по Y) ───────────────── */}
      {panelOrientation === 'horizontal' && hSeamYs.map((yPos, i) => (
        <mesh key={`gh${i}`} position={[0, yPos, seamZ + seamSign * outerD * 0.5]}
          renderOrder={3}>
          <boxGeometry args={[w2 * 2, 0.05, 0.01]} />
          <primitive object={seamMat} attach="material" />
        </mesh>
      ))}
    </group>
  );
}

// ─── Янтарная полоса на линии среза ──────────────────────────────────────────
function CutEdge({ w2, l2, height, ridgeHeight, cutawayAxis, cutawayPercent }: {
  w2: number; l2: number; height: number; ridgeHeight: number;
  cutawayAxis: 'z'|'x'; cutawayPercent: number;
}) {
  const E = 0.09;
  const rH = height + ridgeHeight;
  const mat = (
    <meshStandardMaterial
      color="#e08020" metalness={0.85} roughness={0.15}
      emissive="#7a3d00" emissiveIntensity={0.6}
    />
  );
  if (cutawayAxis === 'z') {
    const cutZ = -l2 + l2*2*(cutawayPercent/100);
    return (
      <group position={[0,0,cutZ]}>
        <mesh position={[-w2, height/2, 0]}><boxGeometry args={[E, height, E]}/>{mat}</mesh>
        <mesh position={[w2, height/2, 0]}><boxGeometry args={[E, height, E]}/>{mat}</mesh>
        <mesh position={[0, rH+E, 0]}><boxGeometry args={[w2*2+E*2, E, E]}/>{mat}</mesh>
        <mesh position={[0, E/2, 0]}><boxGeometry args={[w2*2+E*2, E, E]}/>{mat}</mesh>
      </group>
    );
  } else {
    const cutX = -w2 + w2*2*(cutawayPercent/100);
    return (
      <group position={[cutX,0,0]}>
        <mesh position={[0, height/2, l2]}><boxGeometry args={[E, height, E]}/>{mat}</mesh>
        <mesh position={[0, height/2, -l2]}><boxGeometry args={[E, height, E]}/>{mat}</mesh>
        <mesh position={[0, E/2, 0]}><boxGeometry args={[E, E, l2*2+E*2]}/>{mat}</mesh>
        <mesh position={[0, rH+E, 0]}><boxGeometry args={[E, E, l2*2+E*2]}/>{mat}</mesh>
      </group>
    );
  }
}

// ─── Проём ────────────────────────────────────────────────────────────────────
function OpeningMesh({ op, w2, l2, height }: {
  op: Opening; w2: number; l2: number; height: number;
}) {
  const WO = 0.08, FW = 0.1, FD = 0.12;
  const cy = (op.height / 2) + (op.offsetY ?? 0);
  let pos: [number, number, number];
  let rot: [number, number, number];
  switch (op.wall) {
    case 'front':  pos = [op.offsetX, cy, l2 + WO];        rot = [0, 0, 0]; break;
    case 'back':   pos = [op.offsetX, cy, -(l2 + WO)];     rot = [0, Math.PI, 0]; break;
    case 'left':   pos = [-(w2 + WO), cy, op.offsetX];     rot = [0, Math.PI / 2, 0]; break;
    default:       pos = [w2 + WO, cy, op.offsetX];        rot = [0, -Math.PI / 2, 0]; break;
  }
  const fw = Math.max(0.3, op.width);
  const fh = Math.max(0.3, op.height);
  const frameColor = op.type === 'window' ? '#e8e8e8' : op.type === 'ventilation' ? '#7a8c96' : '#d4800a';
  const fillColor  = op.type === 'gate' ? '#1a1a1a' : op.type === 'door' ? '#8b6914' : op.type === 'window' ? '#5bb8f5' : '#555e66';
  const fillTransp = op.type === 'window';
  const fillOp     = op.type === 'window' ? 0.45 : 1.0;
  return (
    <group position={pos} rotation={rot}>
      <mesh renderOrder={5}>
        <planeGeometry args={[fw, fh]} />
        <meshStandardMaterial color={fillColor} transparent={fillTransp} opacity={fillOp}
          metalness={op.type === 'gate' ? 0.6 : 0.3} roughness={0.6} depthWrite={!fillTransp} />
      </mesh>
      {([
        [[0, fh/2-FW/2, FD/2], [fw+FW*0.5, FW, FD]],
        [[0, -(fh/2-FW/2), FD/2], [fw+FW*0.5, FW, FD]],
        [[-(fw/2-FW/2), 0, FD/2], [FW, fh, FD]],
        [[fw/2-FW/2, 0, FD/2], [FW, fh, FD]],
      ] as [[number,number,number],[number,number,number]][]).map(([p,s],i)=>(
        <mesh key={i} position={p} renderOrder={6}>
          <boxGeometry args={s} />
          <meshStandardMaterial color={frameColor} metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
      {op.type === 'gate' && (
        <mesh position={[0,0,FD/2]} renderOrder={6}>
          <boxGeometry args={[FW,fh,FD]}/><meshStandardMaterial color={frameColor} metalness={0.7} roughness={0.3}/>
        </mesh>
      )}
      {op.type === 'door' && <>
        <mesh position={[0,-fh*0.15,0.02]} renderOrder={6}>
          <boxGeometry args={[fw-FW*2,0.05,0.04]}/><meshStandardMaterial color={frameColor} metalness={0.8} roughness={0.2}/>
        </mesh>
        <mesh position={[fw/4,-fh*0.15,0.06]} renderOrder={6}>
          <sphereGeometry args={[0.06,8,8]}/><meshStandardMaterial color="#e8b400" metalness={0.9} roughness={0.1}/>
        </mesh>
      </>}
      {op.type === 'window' && <>
        <mesh position={[0,0,0.02]} renderOrder={6}><boxGeometry args={[fw-FW*2,0.05,0.05]}/><meshStandardMaterial color="#e8e8e8"/></mesh>
        <mesh position={[0,0,0.02]} renderOrder={6}><boxGeometry args={[0.05,fh-FW*2,0.05]}/><meshStandardMaterial color="#e8e8e8"/></mesh>
      </>}
      {op.type === 'ventilation' && <>
        <mesh position={[0,0,FD*0.8]} renderOrder={6}>
          <boxGeometry args={[fw-FW,fh-FW,FD*0.8]}/><meshStandardMaterial color="#3a4650" metalness={0.5} roughness={0.5}/>
        </mesh>
        {Array.from({length: Math.max(3,Math.floor(fh/0.12))}).map((_,i,arr)=>{
          const ly = ((i+0.5)/arr.length - 0.5)*(fh-FW*2);
          return (
            <mesh key={i} position={[0,ly,FD*1.4]} rotation={[0.35,0,0]} renderOrder={7}>
              <boxGeometry args={[fw-FW*2.5,0.035,0.07]}/><meshStandardMaterial color="#8aa0aa" metalness={0.6} roughness={0.4}/>
            </mesh>
          );
        })}
      </>}
    </group>
  );
}

// ─── Главный компонент ────────────────────────────────────────────────────────
export function HangarSkin() {
  const {
    width, length, height, ridgeHeight, type,
    roofColor, wallColor, displayMode, openings, shellOpacity,
    cutawayEnabled, cutawayPercent, cutawayAxis,
    cutawayShowRoof, cutawayShowWalls, cutawayShowGables,
    showCutEdge,
    wallMaterial, roofMaterial, panelOrientation, roofOverhang,
  } = useHangarStore();

  if (displayMode === 'wireframe') return null;

  const w2 = width / 2;
  const l2 = length / 2;
  const rH = type === 'lean-to' ? height + ridgeHeight : height;

  const opacity  = Math.min(1, Math.max(0, shellOpacity / 100));
  const isOpaque = opacity >= 0.999;

  const isWallProfiled = wallMaterial === 'profiled-sheet';
  const isRoofProfiled = roofMaterial === 'profiled-sheet';

  // ── Профиль кровли ────────────────────────────────────────────────────────
  const profile = useMemo(
    () => getRoofProfile(type, width, height, ridgeHeight),
    [type, width, height, ridgeHeight]
  );

  // Материал для торцов — ВСЕГДА непрозрачный, DoubleSide (виден изнутри и снаружи)
  const gableMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: wallColor, side: THREE.DoubleSide,
    opacity: 1.0, transparent: false, depthWrite: true,
    metalness: isWallProfiled ? 0.80 : 0.30,
    roughness: isWallProfiled ? 0.18 : 0.60,
  }), [wallColor, isWallProfiled]);

  // ── Скаты с учётом свеса ──────────────────────────────────────────────────
  const slopes = useMemo(() =>
    profile.slice(0,-1).map((p1, i) => {
      const p2     = profile[i+1];
      const dx     = p2[0] - p1[0];
      const dy     = p2[1] - p1[1];
      const basLen = Math.hypot(dx, dy);
      const angle  = Math.atan2(dy, dx);
      const cosA   = Math.cos(angle);
      const sinA   = Math.sin(angle);
      const isFirst = i === 0;
      const isLast  = i === profile.length - 2;
      // Свес откладывается от внешней грани стены (w2 + SKIN_OFFSET),
      // поэтому к roofOverhang добавляем SKIN_OFFSET чтобы видимый
      // выступ за стену был равен roofOverhang
      const ohStart = isFirst ? roofOverhang + SKIN_OFFSET : 0;
      const ohEnd   = isLast  ? roofOverhang + SKIN_OFFSET : 0;
      const slopeLen = basLen + ohStart + ohEnd;
      const midX = (p1[0] + p2[0]) / 2 + (ohEnd - ohStart) / 2 * cosA;
      const midY = (p1[1] + p2[1]) / 2 + (ohEnd - ohStart) / 2 * sinA;
      return { slopeLen, angle, midX, midY };
    }),
    [profile, roofOverhang]
  );

  // ── Позиции среза ─────────────────────────────────────────────────────────
  const cutZ = (!cutawayEnabled || cutawayAxis !== 'z')
    ? l2 + 1
    : -l2 + length * (cutawayPercent / 100);
  const cutX = (!cutawayEnabled || cutawayAxis !== 'x')
    ? w2 + 1
    : -w2 + width * (cutawayPercent / 100);

  // ── Видимость ──────────────────────────────────────────────────────────────
  const showFrontGable = cutawayShowGables && (
    !cutawayEnabled || (cutawayAxis === 'z' && l2 < cutZ) || (cutawayAxis === 'x')
  );
  const showBackGable = cutawayShowGables && (
    !cutawayEnabled || (cutawayAxis === 'z' && -l2 < cutZ) || (cutawayAxis === 'x')
  );
  const showLeftWall  = !cutawayEnabled || cutawayAxis === 'z' || -w2 < cutX;
  const showRightWall = !cutawayEnabled || cutawayAxis === 'z' ||  w2 < cutX;
  const slopesVisible = slopes.map(s =>
    !cutawayEnabled || cutawayAxis === 'z' || s.midX < cutX
  );

  // Свес только боковой (по X); по Z кровля вровень с торцами
  const roofL2 = l2;

  // Смещение стены: для профлиста = SKIN_OFFSET (гофра выступает на PROF_AMP)
  // для сэндвича = SKIN_OFFSET (центр коробки смещается внутри WallPanels)
  const wallXLeft  = -(w2 + SKIN_OFFSET);
  const wallXRight =   w2 + SKIN_OFFSET;

  return (
    <group>

      {/* ─── Левая стена ─────────────────────────────────────────────── */}
      {cutawayShowWalls && (
        <WallPanels
          l2={l2} xPos={wallXLeft} height={height} normalDir={-1}
          cutZ={cutZ} visible={showLeftWall}
          isProfiled={isWallProfiled} panelOrientation={panelOrientation}
          wallColor={wallColor} opacity={opacity} isOpaque={isOpaque}
        />
      )}

      {/* ─── Правая стена ────────────────────────────────────────────── */}
      {cutawayShowWalls && (
        <WallPanels
          l2={l2} xPos={wallXRight} height={rH} normalDir={1}
          cutZ={cutZ} visible={showRightWall}
          isProfiled={isWallProfiled} panelOrientation={panelOrientation}
          wallColor={wallColor} opacity={opacity} isOpaque={isOpaque}
        />
      )}

      {/* ─── Кровля ──────────────────────────────────────────────────── */}
      {cutawayShowRoof && slopes.map((s, si) => (
        <RoofPanels
          key={si}
          l2={roofL2}
          slopeLen={s.slopeLen} angle={s.angle}
          midX={s.midX} midY={s.midY}
          cutZ={cutZ}
          visible={slopesVisible[si]}
          isProfiled={isRoofProfiled}
          roofColor={roofColor} opacity={opacity} isOpaque={isOpaque}
        />
      ))}

      {/* ─── Подшивка карниза + торцевые кромки кровли ──────────────── */}
      <RoofClosures
        slopes={slopes} roofL2={roofL2}
        roofColor={roofColor} opacity={opacity} isOpaque={isOpaque}
        cutawayEnabled={cutawayEnabled} cutZ={cutZ}
      />

      {/* ─── Торцевые стены ──────────────────────────────────────────── */}
      {/* z сдвинут на 0.05 наружу — устраняет z-fighting с каркасом на ±l2 */}
      {showFrontGable && (
        <GableWall profile={profile} w2={w2} height={height} z={l2 + 0.05} mat={gableMat}
          panelOrientation={panelOrientation} isProfiled={isWallProfiled} />
      )}
      {showBackGable && (
        <GableWall profile={profile} w2={w2} height={height} z={-l2 - 0.05} mat={gableMat} flipNormal
          panelOrientation={panelOrientation} isProfiled={isWallProfiled} />
      )}

      {/* ─── Янтарная рамка среза ────────────────────────────────────── */}
      {cutawayEnabled && showCutEdge && (
        <CutEdge
          w2={w2} l2={l2} height={height} ridgeHeight={ridgeHeight}
          cutawayAxis={cutawayAxis} cutawayPercent={cutawayPercent}
        />
      )}

      {/* ─── Проёмы ──────────────────────────────────────────────────── */}
      {openings.map(op => {
        try { return <OpeningMesh key={op.id} op={op} w2={w2} l2={l2} height={height}/>; }
        catch { return null; }
      })}

      {/* ─── Доборные элементы (конёк, углы, цоколь, карниз, стыки) ─── */}
      <HangarTrimElements />

    </group>
  );
}
