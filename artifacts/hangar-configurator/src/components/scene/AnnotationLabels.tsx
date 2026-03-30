import React from 'react';
import { Html } from '@react-three/drei';
import { useHangarStore } from '@/store/useHangarStore';

interface LabelProps {
  position: [number, number, number];
  title: string;
  lines?: string[];
  color?: string;
}

function Label({ position, title, lines = [], color = '#d4800a' }: LabelProps) {
  return (
    <Html position={position} center distanceFactor={18} zIndexRange={[0, 10]}>
      <div style={{
        background: 'rgba(0, 5, 16, 0.90)',
        border: `1px solid ${color}`,
        borderRadius: '7px',
        padding: lines.length > 0 ? '5px 12px 7px' : '4px 10px',
        color: color,
        fontSize: '12px',
        fontFamily: 'Arial, sans-serif',
        fontWeight: 700,
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
        userSelect: 'none',
        backdropFilter: 'blur(6px)',
        boxShadow: `0 2px 12px rgba(0,0,0,0.7), 0 0 6px ${color}33`,
        lineHeight: 1.4,
        minWidth: '88px',
        letterSpacing: '0.3px',
      }}>
        <div style={{ letterSpacing: '0.5px', color: '#ffffff', textShadow: `0 0 8px ${color}` }}>{title}</div>
        {lines.map((l, i) => (
          <div key={i} style={{ fontSize: '10px', color: '#c0ccd8', fontWeight: 400, marginTop: '3px' }}>{l}</div>
        ))}
      </div>
    </Html>
  );
}

export function AnnotationLabels() {
  const {
    showLabels, showExtendedLabels,
    width, length, height, ridgeHeight, type,
    baySpacing, cutawayEnabled, cutawayPercent, cutawayAxis,
    trussType, infillType, topChordThickness, bottomChordThickness,
    roofPurlinSpacing, wallPurlinSpacing, columnSection,
  } = useHangarStore();

  if (!showLabels) return null;

  const w2 = width / 2;
  const l2 = length / 2;
  const ridgeY = height + ridgeHeight;
  const bayCount = Math.max(1, Math.ceil(length / baySpacing));

  const infillLabels: Record<string, string> = {
    triangle: 'Треугольное', rhombus: 'Ромбическое', cross: 'Крестовое',
  };

  // Determine label Z position (prefer open zone in cutaway)
  let labelZ = l2 * 0.15;
  if (cutawayEnabled && cutawayAxis === 'z') {
    const cutZ = -l2 + length * (cutawayPercent / 100);
    labelZ = cutZ + (l2 - cutZ) * 0.4;
  }

  const frameZ = cutawayEnabled && cutawayAxis === 'z'
    ? Math.min(l2 - baySpacing, Math.max(-l2 + baySpacing, labelZ))
    : 0;

  return (
    <group>
      {/* ── Колонна ─────────────────────────────────────────────────────── */}
      <Label
        position={[-w2 - 1.5, height * 0.5, frameZ]}
        title="Колонна"
        color="#e8c060"
        lines={showExtendedLabels ? [
          `Высота: ${height} м`,
          `Сечение: ${columnSection}`,
        ] : []}
      />

      {/* ── Ферма ────────────────────────────────────────────────────────── */}
      <Label
        position={[0, ridgeY + 1.8, frameZ]}
        title="Ферма"
        color="#60b8e8"
        lines={showExtendedLabels ? [
          `Пролёт: ${width} м`,
          `Высота: ${ridgeHeight} м`,
          `Тип: ${trussType === 'triangular' ? 'Треугольная' : 'Параллельные пояса'}`,
          `Заполнение: ${infillLabels[infillType] || infillType}`,
          `В.пояс: ⌀${Math.round(topChordThickness * 1000)} мм`,
          `Н.пояс: ⌀${Math.round(bottomChordThickness * 1000)} мм`,
        ] : []}
      />

      {/* ── Нижний пояс ────────────────────────────────────────────────── */}
      <Label
        position={[w2 * 0.4, height + 0.4, frameZ]}
        title="Нижний пояс"
        color="#60b8e8"
        lines={showExtendedLabels ? [
          `⌀${Math.round(bottomChordThickness * 1000)} мм`,
        ] : []}
      />

      {/* ── Прогоны кровли (в зоне среза) ──────────────────────────────── */}
      {cutawayEnabled && (
        <Label
          position={[0, ridgeY * 0.7, labelZ * 0.5]}
          title="Прогон кровли"
          color="#88c870"
          lines={showExtendedLabels ? [
            `Шаг: ${roofPurlinSpacing} м`,
            `Тип: С-сечение`,
          ] : []}
        />
      )}

      {/* ── Прогоны стен (в зоне среза) ─────────────────────────────────── */}
      {cutawayEnabled && (
        <Label
          position={[-w2 - 1.8, height * 0.7, labelZ]}
          title="Прогон стен"
          color="#88c870"
          lines={showExtendedLabels ? [
            `Шаг: ${wallPurlinSpacing} м`,
            `Тип: Z-сечение`,
          ] : []}
        />
      )}

      {/* ── Связи ────────────────────────────────────────────────────────── */}
      {cutawayEnabled && (
        <Label
          position={[0, height * 0.5, -l2 + baySpacing * 1.5]}
          title="Связи"
          color="#cc88e0"
          lines={showExtendedLabels ? [
            `Шаг: ${baySpacing} м`,
            `Тип: Крестовые`,
          ] : []}
        />
      )}

      {/* ── Профлист (закрытая зона) ─────────────────────────────────────── */}
      {cutawayEnabled && cutawayAxis === 'z' && (
        <>
          <Label
            position={[w2 + 1.2, height * 0.6, -l2 * 0.5]}
            title="Профлист"
            color="#aab4be"
            lines={showExtendedLabels ? [
              `Тип: НС-35`,
            ] : []}
          />
          <Label
            position={[0, ridgeY + 0.6, -l2 * 0.4]}
            title="Кровельный профлист"
            color="#aab4be"
            lines={showExtendedLabels ? [
              `Тип: НС-35`,
              `Направление: вдоль ската`,
            ] : []}
          />
        </>
      )}

      {/* ── Конёк ───────────────────────────────────────────────────────── */}
      <Label
        position={[0, ridgeY + 0.5, -l2 * 0.2]}
        title="Конёк"
        color="#d4800a"
        lines={showExtendedLabels ? [
          `H=${ridgeHeight} м над колонной`,
        ] : []}
      />
    </group>
  );
}
