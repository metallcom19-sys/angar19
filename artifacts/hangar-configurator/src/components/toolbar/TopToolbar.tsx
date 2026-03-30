import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/core';
import { useHangarStore, DisplayMode } from '@/store/useHangarStore';
import PDFLayoutEditor from '@/components/pdf/PDFLayoutEditor';
import PDFVisualEditor from '@/components/pdf/PDFVisualEditor';
import {
  PDF_W, PDF_H,
  P1_DIAG_X_F, P1_DIAG_Y_F, P1_DIAG_W_F, P1_DIAG_H_F,
  project3D, computeAnchorFractions,
  heroCropParams, computeLabelDefs, resolveLayoutToPdf, drawPage1,
  logDiagnosticLayout, compareLayouts,
  buildCombinedHeroImage, computePdfCameraParams,
} from '@/lib/pdfDraw';
import {
  Layers, Frame, LayoutGrid, Sun, Moon, Save,
  Cuboid, Grid3X3, Box, TriangleRight, Ruler,
  FileJson, Image as ImageIcon, FileText, Scissors, Camera
} from 'lucide-react';
import jsPDF from 'jspdf';
import { calculateStructure } from '@/lib/calculations';
import { formatNumber } from '@/lib/utils';
import { captureSceneForPDF } from '@/lib/pdfCameraRef';

function ToggleBtn({ active, onClick, title, children }: {
  active: boolean; onClick: () => void; title: string; children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-all ${active
        ? 'bg-primary/20 text-primary border border-primary/30'
        : 'text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent'
        }`}
    >
      {children}
    </button>
  );
}

// buildCombinedHeroImage and computePdfCameraParams are defined in pdfDraw.ts
// and imported above — both editor and PDF export share the same implementation.

// ── Premium PDF builder ────────────────────────────────────────────────────────
function buildProposalHTML(
  state: ReturnType<typeof useHangarStore.getState>,
  calc: ReturnType<typeof calculateStructure>,
  isDark: boolean,
  sceneImgData: string,
): string {
  const today = new Date();
  const dateStr = today.toLocaleDateString('ru-RU');
  const kpNum = `КП-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}-${String(Math.floor(Math.random() * 900) + 100)}`;

  // ── Colour palette ──────────────────────────────────────────────────────────
  const bg      = isDark ? '#0f1621' : '#f3f4f6';
  const hdrBg   = isDark ? '#0a0f1a' : '#ffffff';
  const cardBg  = isDark ? '#1a2333' : '#ffffff';
  const altRow  = isDark ? '#141d2b' : '#f9fafb';
  const border  = isDark ? '#2d3d54' : '#e5e7eb';
  const accent  = isDark ? '#3b82f6' : '#1d4ed8';
  const pText   = isDark ? '#f1f5f9' : '#111827';
  const sText   = isDark ? '#8ba0be' : '#6b7280';
  const totalBg = isDark ? '#1e3a5f' : '#eff6ff';
  const totalTx = isDark ? '#60a5fa' : '#1d4ed8';
  const greenBg = isDark ? '#0f2d1a' : '#f0fdf4';
  const greenTx = isDark ? '#4ade80' : '#166534';
  const font    = `font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif`;

  // ── Labels ──────────────────────────────────────────────────────────────────
  const typeLabels: Record<string, string> = {
    gable: 'Двускатный', 'lean-to': 'Односкатный', arch: 'Арочный', straight: 'Прямостенный',
  };
  const infillLabels: Record<string, string> = {
    triangle: 'Треугольное', rhombus: 'Ромбическое', cross: 'Крестовое',
  };
  const openingTypeLabels: Record<string, string> = {
    gate: 'Ворота', door: 'Дверь', window: 'Окно', ventilation: 'Вентиляция',
  };
  const wallLabels: Record<string, string> = {
    front: 'Торец передний', back: 'Торец задний', left: 'Стена левая', right: 'Стена правая',
  };

  // ── Section header helper ────────────────────────────────────────────────────
  const section = (num: string, title: string) => `
    <div style="display:flex;align-items:center;gap:14px;margin:28px 0 14px;padding:0 40px;">
      <div style="${font};font-size:11px;color:${accent};font-weight:800;letter-spacing:3px;min-width:24px;">${num}</div>
      <div style="flex:1;height:1px;background:${border};"></div>
      <div style="${font};font-size:11px;font-weight:800;color:${pText};letter-spacing:3px;white-space:nowrap;">${title}</div>
      <div style="flex:1;height:1px;background:${border};"></div>
    </div>`;

  // ── Param row helper ─────────────────────────────────────────────────────────
  const prow = (label: string, value: string, i: number) => `
    <tr style="background:${i % 2 === 0 ? cardBg : altRow};">
      <td style="${font};padding:10px 16px;font-size:12px;color:${sText};width:200px;border-bottom:1px solid ${border}22;">${label}</td>
      <td style="${font};padding:10px 16px;font-size:13px;font-weight:600;color:${pText};border-bottom:1px solid ${border}22;">${value}</td>
    </tr>`;

  // ── STAT CARDS ──────────────────────────────────────────────────────────────
  const stats = [
    { icon: '↔', label: 'ШИРИНА',  value: `${state.width} м` },
    { icon: '↕', label: 'ДЛИНА',   value: `${state.length} м` },
    { icon: '↑', label: 'ВЫСОТА',  value: `${state.height} м` },
    { icon: '▦', label: 'ПЛОЩАДЬ', value: `${formatNumber(calc.areas.floor)} м²` },
  ];

  // ── STEEL ROWS ───────────────────────────────────────────────────────────────
  const steelElems = [
    calc.steel.columns,
    calc.steel.trusses,
    calc.steel.roofPurlins,
    calc.steel.wallPurlins,
    calc.steel.bracing,
  ];

  // ── OPENINGS ─────────────────────────────────────────────────────────────────
  const openingRows = state.openings.map((o, i) =>
    prow(
      openingTypeLabels[o.type] || o.type,
      `${o.width} × ${o.height} м · ${wallLabels[o.wall] || o.wall}`,
      i,
    ),
  ).join('');

  // ── PRICE BLOCK ──────────────────────────────────────────────────────────────
  const area     = calc.areas.floor;
  const total    = state.pricePerM2 > 0 ? state.pricePerM2 * area : 0;
  const cashTotal = total * state.cashCoeff;
  const vatTotal  = total * state.vatCoeff;
  const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU') + ' ₽';
  const priceBlock = state.pricePerM2 > 0 ? `
  <!-- ══ ЦЕНА ═══════════════════════════════════════════════════════════════════ -->
  ${section('★', 'СТОИМОСТЬ')}
  <div style="margin:0 40px;">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
      <!-- Price per m² + total -->
      <div style="background:${totalBg};border:1px solid ${accent}44;border-radius:10px;padding:20px 24px;">
        <div style="${font};font-size:10px;color:${accent};font-weight:700;letter-spacing:2px;margin-bottom:8px;">РАСЧЁТ СТОИМОСТИ</div>
        <div style="display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:baseline;">
          <div style="${font};font-size:11px;color:${sText};">Цена за м²</div>
          <div style="${font};font-size:14px;font-weight:700;color:${totalTx};font-family:monospace;">${fmt(state.pricePerM2)}</div>
          <div style="${font};font-size:11px;color:${sText};">Площадь</div>
          <div style="${font};font-size:14px;font-weight:700;color:${pText};font-family:monospace;">${formatNumber(area)} м²</div>
        </div>
        <div style="margin-top:14px;padding-top:10px;border-top:1px solid ${accent}33;">
          <div style="${font};font-size:10px;color:${sText};letter-spacing:2px;margin-bottom:4px;">ИТОГО</div>
          <div style="${font};font-size:26px;font-weight:900;color:${totalTx};font-family:monospace;letter-spacing:-1px;">${fmt(total)}</div>
        </div>
      </div>
      <!-- Cash + VAT -->
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="background:${greenBg};border:1px solid ${greenTx}44;border-radius:10px;padding:16px 20px;flex:1;">
          <div style="${font};font-size:10px;color:${greenTx};font-weight:700;letter-spacing:2px;margin-bottom:6px;">💵 НАЛИЧНЫЙ РАСЧЁТ</div>
          <div style="${font};font-size:22px;font-weight:900;color:${greenTx};font-family:monospace;">${fmt(cashTotal)}</div>
          ${state.cashCoeff !== 1 ? `<div style="${font};font-size:10px;color:${sText};margin-top:4px;">коэф. ×${state.cashCoeff.toFixed(2)}</div>` : ''}
        </div>
        <div style="background:${cardBg};border:1px solid ${border};border-radius:10px;padding:16px 20px;flex:1;">
          <div style="${font};font-size:10px;color:${sText};font-weight:700;letter-spacing:2px;margin-bottom:6px;">🧾 БЕЗНАЛИЧНЫЙ (С НДС)</div>
          <div style="${font};font-size:22px;font-weight:900;color:${pText};font-family:monospace;">${fmt(vatTotal)}</div>
          <div style="${font};font-size:10px;color:${sText};margin-top:4px;">НДС ${Math.round((state.vatCoeff - 1) * 100)}%</div>
        </div>
      </div>
    </div>
  </div>` : '';

  // (Truss diagram is now embedded in the hero image overlay, not a separate section)

  // ── Section numbering ─────────────────────────────────────────────────────────
  let secN = 0;
  const ns = () => String(++secN).padStart(2, '0');

  return `
<div style="width:800px;background:${bg};${font};color:${pText};margin:0;padding:0;box-sizing:border-box;overflow:hidden;">

  <!-- ══ HEADER ══════════════════════════════════════════════════════════════ -->
  <div style="background:${hdrBg};padding:24px 40px;border-bottom:3px solid ${accent};">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:28px;font-weight:900;letter-spacing:6px;color:${pText};font-family:monospace,sans-serif;line-height:1;">АНГАРИ<span style="color:${accent};">УМ</span></div>
        <div style="font-size:11px;color:rgba(255,255,255,0.6);letter-spacing:0.08em;margin-top:7px;font-weight:400;">умные каркасные здания</div>
      </div>
      <div style="text-align:right;line-height:1.9;">
        <div style="font-size:15px;font-weight:700;color:${pText};">Коммерческое предложение</div>
        <div style="font-size:11px;color:${accent};font-weight:600;letter-spacing:1px;">${kpNum}</div>
        <div style="font-size:11px;color:${sText};">${dateStr}</div>
        ${state.managerName ? `<div style="font-size:11px;color:${sText};">Менеджер: <span style="color:${pText};font-weight:600;">${state.managerName}</span></div>` : ''}
      </div>
    </div>
    <!-- Object strip -->
    <div style="margin-top:14px;padding-top:12px;border-top:1px solid ${border};display:flex;align-items:center;gap:24px;">
      <div style="font-size:10px;color:${sText};letter-spacing:2px;text-transform:uppercase;flex-shrink:0;">Объект</div>
      <div style="font-size:14px;font-weight:700;color:${pText};">Быстровозводимый ангар · ${state.width}×${state.length}×${state.height} м</div>
      <div style="flex:1;height:1px;background:${border};"></div>
      <div style="font-size:13px;font-weight:700;color:${accent};">${typeLabels[state.type] || ''}</div>
    </div>
  </div>

  ${state.clientName ? `
  <!-- CLIENT STRIP -->
  <div style="background:${cardBg};padding:12px 40px;border-bottom:1px solid ${border};display:flex;align-items:center;gap:12px;">
    <div style="width:4px;height:28px;background:${accent};border-radius:2px;flex-shrink:0;"></div>
    <div>
      <div style="font-size:10px;color:${sText};letter-spacing:2px;text-transform:uppercase;">Заказчик</div>
      <div style="font-size:15px;font-weight:700;color:${pText};margin-top:2px;">${state.clientName}</div>
    </div>
  </div>` : ''}

  <!-- ══ HERO IMAGE 16:9 ════════════════════════════════════════════════════ -->
  ${sceneImgData ? `
  <div style="position:relative;overflow:hidden;width:800px;height:450px;background:#050910;line-height:0;flex-shrink:0;">
    <img src="${sceneImgData}" style="width:800px;height:450px;object-fit:contain;display:block;" />
  </div>` : `
  <div style="height:6px;background:linear-gradient(to right,${accent}88,${accent}22,${accent}88);"></div>`}

  <!-- ══ STAT CARDS ══════════════════════════════════════════════════════════ -->
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:${border};margin-bottom:0;">
    ${stats.map(s => `
    <div style="background:${cardBg};padding:18px 12px;text-align:center;">
      <div style="font-size:26px;margin-bottom:4px;color:${sText};">${s.icon}</div>
      <div style="font-size:23px;font-weight:800;color:${pText};font-family:monospace,sans-serif;letter-spacing:-1px;">${s.value}</div>
      <div style="font-size:10px;color:${accent};letter-spacing:2px;margin-top:6px;font-weight:700;">${s.label}</div>
    </div>`).join('')}
  </div>

  <!-- ══ ЦЕНА (если указана) ════════════════════════════════════════════════ -->
  ${priceBlock}

  <!-- ══ КОНСТРУКТИВНЫЕ ПАРАМЕТРЫ ═══════════════════════════════════════════ -->
  ${section(ns(), 'КОНСТРУКТИВНЫЕ ПАРАМЕТРЫ')}
  <div style="margin:0 40px;">
    <table style="width:100%;border-collapse:collapse;border-radius:8px;overflow:hidden;border:1px solid ${border};">
      ${[
        ['Тип конструкции',         `${typeLabels[state.type] || state.type} ангар`],
        ['Габариты (Ш × Д × В)',    `${state.width} × ${state.length} × ${state.height} м`],
        ['Высота конька',           `${state.ridgeHeight} м`],
        ['Площадь застройки',       `${formatNumber(calc.areas.floor)} м²`],
        ['Полезная площадь',        `${formatNumber(calc.areas.useful)} м²`],
        ['Строительный объём',      `${formatNumber(calc.areas.volume)} м³`],
        ['Шаг рам / Кол-во рам',   `${state.baySpacing} м / ${calc.frameCount} рам`],
      ].map((r, i) => prow(r[0], r[1], i)).join('')}
    </table>
  </div>

  <!-- ══ НЕСУЩИЕ ЭЛЕМЕНТЫ ════════════════════════════════════════════════════ -->
  ${section(ns(), 'НЕСУЩИЕ ЭЛЕМЕНТЫ')}
  <div style="margin:0 40px;">
    <table style="width:100%;border-collapse:collapse;border-radius:8px;overflow:hidden;border:1px solid ${border};">
      ${[
        ['Колонны (сечение)',        calc.steel.columns.section],
        ['Фермы (тип)',             `${state.trussType === 'triangular' ? 'Треугольные' : 'С парал. поясами'} · заполнение: ${infillLabels[state.infillType] || state.infillType}`],
        ['Высота фермы',            `${state.ridgeHeight} м`],
        ['Прогоны кровли (шаг)',    `${state.roofPurlinSpacing} м`],
        ['Прогоны стен (шаг)',      `${state.wallPurlinSpacing} м`],
        ['Кровля',                  state.roofInsulation ? 'Сэндвич-панель утеплённая' : 'Профнастил НС-35'],
        ['Стены',                   state.wallInsulation ? 'Сэндвич-панель утеплённая' : 'Профнастил'],
        ['Площадь кровли',         `${formatNumber(calc.areas.roof)} м²`],
        ['Площадь стен',           `${formatNumber(calc.areas.wall)} м²`],
      ].map((r, i) => prow(r[0], r[1], i)).join('')}
    </table>
  </div>

  <!-- ══ МЕТАЛЛОКОНСТРУКЦИИ ══════════════════════════════════════════════════ -->
  ${state.pdfShowSteelCalc ? `
  ${section(ns(), 'МЕТАЛЛОКОНСТРУКЦИИ')}
  <div style="margin:0 40px;">
    <table style="width:100%;border-collapse:collapse;border:1px solid ${border};border-radius:8px;overflow:hidden;">
      <tr style="background:${accent}22;">
        <td style="${font};padding:10px 16px;font-size:11px;color:${accent};font-weight:800;letter-spacing:2px;">ЭЛЕМЕНТ</td>
        <td style="${font};padding:10px 16px;font-size:11px;color:${accent};font-weight:800;letter-spacing:1px;text-align:center;">КОЛ-ВО</td>
        <td style="${font};padding:10px 16px;font-size:11px;color:${accent};font-weight:800;letter-spacing:1px;text-align:center;">СЕЧЕНИЕ</td>
        <td style="${font};padding:10px 16px;font-size:11px;color:${accent};font-weight:800;letter-spacing:1px;text-align:right;">МАССА</td>
      </tr>
      ${steelElems.map((el, i) => `
      <tr style="background:${i % 2 === 0 ? cardBg : altRow};">
        <td style="${font};padding:10px 16px;font-size:13px;color:${pText};font-weight:600;border-top:1px solid ${border}22;">${el.nameRu}</td>
        <td style="${font};padding:10px 16px;font-size:12px;color:${sText};text-align:center;border-top:1px solid ${border}22;">${el.count}&nbsp;шт</td>
        <td style="${font};padding:10px 16px;font-size:12px;color:${sText};text-align:center;font-family:monospace;border-top:1px solid ${border}22;">${el.section}</td>
        <td style="${font};padding:10px 16px;font-size:13px;font-weight:700;color:${pText};text-align:right;font-family:monospace;border-top:1px solid ${border}22;">${formatNumber(el.totalMass / 1000, 2)}&nbsp;т</td>
      </tr>`).join('')}
      <tr style="background:${totalBg};">
        <td colspan="3" style="${font};padding:12px 16px;font-size:13px;font-weight:800;color:${totalTx};letter-spacing:2px;border-top:2px solid ${accent}44;">ИТОГО МЕТАЛЛОКОНСТРУКЦИИ</td>
        <td style="${font};padding:12px 16px;font-size:18px;font-weight:900;color:${totalTx};text-align:right;font-family:monospace;border-top:2px solid ${accent}44;">${formatNumber(calc.steel.totalTons, 2)}&nbsp;т</td>
      </tr>
    </table>
  </div>` : ''}


  <!-- КОНСТРУКЦИЯ ОСНОВАНИЯ теперь часть hero-изображения (левый нижний угол) -->

  ${state.openings.length > 0 ? `
  <!-- ══ ПРОЁМЫ ══════════════════════════════════════════════════════════════ -->
  ${section(ns(), 'ПРОЁМЫ И ВОРОТА')}
  <div style="margin:0 40px;">
    <table style="width:100%;border-collapse:collapse;border:1px solid ${border};border-radius:8px;overflow:hidden;">
      ${openingRows}
    </table>
  </div>` : ''}


  ${state.comments ? `
  <!-- ══ ПРИМЕЧАНИЯ ══════════════════════════════════════════════════════════ -->
  ${section(ns(), 'ПРИМЕЧАНИЯ')}
  <div style="margin:0 40px;background:${cardBg};border:1px solid ${border};border-radius:8px;padding:16px 20px;">
    <p style="${font};font-size:13px;color:${pText};margin:0;line-height:1.7;">${state.comments}</p>
  </div>` : ''}

  <!-- ══ FOOTER ══════════════════════════════════════════════════════════════ -->
  <div style="margin-top:32px;padding:20px 40px;background:${hdrBg};border-top:1px solid ${border};">
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:20px;">
      <div style="${font};font-size:10px;color:${sText};line-height:1.8;max-width:480px;">
        Настоящий расчёт носит предварительный (ориентировочный) характер и <strong style="color:${pText};">не является рабочей документацией</strong>.<br>
        Точные характеристики определяются в ходе детального проектирования с учётом нагрузок и требований заказчика.<br>
        <strong style="color:${pText};">Предложение действительно 10 календарных дней</strong> с даты выдачи.
      </div>
      <div style="text-align:right;${font};font-size:10px;color:${sText};line-height:2;flex-shrink:0;">
        <div style="font-size:18px;font-weight:900;color:${pText};letter-spacing:4px;font-family:monospace;margin-bottom:4px;line-height:1;">АНГАРИ<span style="color:${accent};">УМ</span></div>
        <div style="color:${accent};letter-spacing:1px;font-size:11px;">angarium.ru</div>
        <div style="margin-top:4px;">${dateStr}</div>
        <div style="color:${accent};letter-spacing:1px;">${kpNum}</div>
      </div>
    </div>
    <div style="margin-top:14px;height:2px;background:linear-gradient(to right,${accent},${accent}33,transparent);border-radius:1px;"></div>
  </div>

</div>`;
}

// ── Pure Canvas 2D proposal renderer — 3-page A4 PDF ─────────────────────────
// Returns [page1, page2, page3] HTMLCanvasElement, each 1600×2263 (A4 portrait).
// NO DOM, NO html2canvas, NO cross-origin risk.
function buildProposalPages(
  state:   ReturnType<typeof useHangarStore.getState>,
  calc:    ReturnType<typeof calculateStructure>,
  isDark:  boolean,
  heroImg: HTMLImageElement,
): HTMLCanvasElement[] {
  // ── Constants ────────────────────────────────────────────────────────────────
  const CW  = 1600;
  const CH  = Math.round(CW * 297 / 210); // A4 portrait: 2263 px
  const PAD = 80;
  const IW  = CW - PAD * 2;
  const px  = (mm: number) => Math.round(mm * CW / 210);

  // ── Colour palette ────────────────────────────────────────────────────────
  const bg      = isDark ? '#0f1621' : '#f3f4f6';
  const surface = isDark ? '#162033' : '#ffffff';
  const surf2   = isDark ? '#1c2a40' : '#eef1f6';
  const text1   = isDark ? '#e8f4ff' : '#1a2332';
  const text2   = isDark ? '#8ca3be' : '#5a6a7a';
  const accent  = isDark ? '#c8a84b' : '#b8972e';
  const accentB = isDark ? '#3d8eff' : '#2065c8';
  const divider = isDark ? '#1e3050' : '#d8dfe8';

  // ── Safe helpers ──────────────────────────────────────────────────────────
  const safeNum = (v: unknown, def = 0): number =>
    (typeof v === 'number' && isFinite(v) ? v : def);
  const fix = (v: unknown, d = 1, def = '—') =>
    typeof v === 'number' && isFinite(v) ? v.toFixed(d) : def;
  const fmtNum = (v: unknown, def = '—') =>
    typeof v === 'number' && isFinite(v)
      ? Math.round(v).toLocaleString('ru-RU') : def;

  // ── Derived values ────────────────────────────────────────────────────────
  const frameCount     = safeNum(calc.frameCount, 1);
  const totalMassKg    = safeNum(calc.steel?.total, 0);
  const roofM2         = safeNum(calc.areas?.roof, 0);
  const wallM2         = safeNum(calc.areas?.wall, 0);
  const baySpacing     = safeNum(state.baySpacing, 6);
  const floorM2        = safeNum(calc.areas?.floor, state.width * state.length);
  const boltEstimate   = frameCount * 24;
  const anchorEstimate = frameCount * 4;
  const paintKg        = Math.round((roofM2 + wallM2) / 10);
  const priceTotal     = safeNum(state.pricePerM2, 0) * floorM2 * safeNum(state.cashCoeff, 1);
  const hasPrice       = priceTotal > 0;

  const today  = new Date().toLocaleDateString('ru-RU');
  const kpNum  = `КП-${today.replace(/\./g, '')}`;
  const projName = state.projectName || 'Коммерческое предложение';

  // ── Shared layout constants ───────────────────────────────────────────────
  const HEADER_H = px(17);
  const FOOT_H   = px(15);
  const GAP      = px(5);
  // Compact font sizes used throughout the combined page 2 layout
  const SFP2     = px(4.8); // section header ≈ 13.5pt on A4
  const RFP2     = px(4.2); // row content    ≈ 12pt on A4

  // ── Canvas factory ────────────────────────────────────────────────────────
  function makePage(): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const c = document.createElement('canvas');
    c.width = CW; c.height = CH;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CW, CH);
    return [c, ctx];
  }

  // ── Shared: header bar ────────────────────────────────────────────────────
  function drawHeader(ctx: CanvasRenderingContext2D) {
    const hBg = isDark
      ? (() => { const g = ctx.createLinearGradient(0, 0, CW, 0); g.addColorStop(0, '#0a1020'); g.addColorStop(1, '#162033'); return g; })()
      : '#1a2a42';
    ctx.fillStyle = hBg;
    ctx.fillRect(0, 0, CW, HEADER_H);
    // Logo: "АНГАРИ" white + "УМ" accent, subtitle below
    const logoY = Math.round(HEADER_H * 0.38);
    const subY  = Math.round(HEADER_H * 0.72);
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${px(7.5)}px "Arial", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('АНГАРИ', PAD, logoY);
    const bW = ctx.measureText('АНГАРИ').width;
    ctx.fillStyle = accent;
    ctx.fillText('УМ', PAD + bW, logoY);
    // Subtitle
    ctx.font = `${px(3.2)}px "Arial", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('умные каркасные здания', PAD, subY);
    // Right-side date/KP
    ctx.font = `${px(5)}px "Arial", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.textAlign = 'right';
    ctx.fillText(`${today}  ·  ${kpNum}  ·  angarium.ru`, CW - PAD, HEADER_H / 2);
    ctx.textAlign = 'left';
  }

  // ── Shared: footer bar ────────────────────────────────────────────────────
  function drawFooter(ctx: CanvasRenderingContext2D) {
    const fy = CH - FOOT_H;
    ctx.fillStyle = isDark ? '#0a1020' : '#1a2a42';
    ctx.fillRect(0, fy, CW, FOOT_H);
    ctx.font = `${px(3.2)}px "Arial", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.27)';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'Данное предложение носит информационный характер и не является публичной офертой.',
      PAD, fy + FOOT_H * 0.4,
    );
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.textAlign = 'right';
    ctx.fillText('АНГАРИУМ · angarium.ru', CW - PAD, fy + FOOT_H * 0.7);
    ctx.textAlign = 'left';
  }

  // ── Page 1: Hero — rendered by unified drawPage1() ───────────────────────
  const [page1, ctx1] = makePage();

  // Delegate entirely to the unified page-1 renderer — single source of truth.
  // resolveLayoutToPdf converts the stored pdfVisualLayout fractions back to PDF
  // pixels — the same values the editor showed when the user last closed it.
  const page1Layout = resolveLayoutToPdf(state.pdfVisualLayout, state);

  // Determine layout source: SAVED = user configured it; DEFAULT = never touched.
  const layoutSource: 'SAVED' | 'DEFAULT' = (state.pdfVisualLayout?.v >= 4) ? 'SAVED' : 'DEFAULT';

  // Diagnostic: compact one-liner + auto-diff against the editor snapshot.
  logDiagnosticLayout('pdf', page1Layout, heroImg.naturalWidth, heroImg.naturalHeight,
    { silent: false, layoutSource });
  compareLayouts();

  drawPage1(ctx1, page1Layout, heroImg, state, calc, isDark);

  // ── Page 2: Technical specs ───────────────────────────────────────────────
  // Use store-editable rows when available, else fall back to computed values
  const storedTechSpecs = (state as any).technicalSpecs as Array<{ label: string; value: string; enabled: boolean }> | undefined;
  const paramRows: { label: string; value: string }[] = storedTechSpecs && storedTechSpecs.length > 0
    ? storedTechSpecs
        .filter((r) => r.enabled !== false && r.label?.trim())
        .map((r) => ({ label: r.label, value: r.value || '—' }))
    : [
        { label: 'Ширина пролёта',           value: `${safeNum(state.width)} м` },
        { label: 'Длина здания',             value: `${safeNum(state.length)} м` },
        { label: 'Высота до низа ригеля',    value: `${safeNum(state.height)} м` },
        { label: 'Высота конька',            value: `${fix(state.height + state.ridgeHeight, 1)} м` },
        { label: 'Шаг рам',                  value: `${baySpacing} м` },
        { label: 'Количество рам',           value: `${frameCount} шт` },
        { label: 'Масса стали',              value: `${fix(totalMassKg / 1000, 1)} т (${fmtNum(totalMassKg)} кг)` },
        { label: 'Площадь кровли',           value: `${fix(roofM2, 0)} м²` },
        { label: 'Площадь стен',             value: `${fix(wallM2, 0)} м²` },
        { label: 'Площадь застройки',        value: `${fix(floorM2, 0)} м²` },
        { label: 'Фундамент',                value: state.foundation ? `Бетон ${state.foundationConcreteMark || 'B25'}` : 'Не включён' },
      ];

  const storedEquipmentSpecs = (state as any).equipmentSpecs as Array<{ label: string; value: string; enabled: boolean }> | undefined;
  const matRows: { label: string; value: string }[] = storedEquipmentSpecs && storedEquipmentSpecs.length > 0
    ? storedEquipmentSpecs
        .filter((r) => r.enabled !== false && r.label?.trim())
        .map((r) => ({ label: r.label, value: r.value || '—' }))
    : [
        { label: 'Профлист кровли',           value: `${fix(roofM2, 0)} м²` },
        { label: 'Профлист стен',             value: `${fix(wallM2, 0)} м²` },
        { label: 'Сэндвич-панели (опция)',     value: 'По запросу' },
        { label: 'Болтовые соединения',        value: `~${boltEstimate} шт ≈ ${Math.round(boltEstimate * 0.3)} кг` },
        { label: 'Анкерные болты',             value: `~${anchorEstimate} шт` },
        { label: 'Грунтовка (1 слой)',          value: `~${paintKg} кг` },
      ];
  const storedFrameSpecs = (state as any).frameSpecs as Array<{ label: string; value: string; enabled: boolean }> | undefined;
  const frameRows: { label: string; value: string }[] = storedFrameSpecs && storedFrameSpecs.length > 0
    ? storedFrameSpecs
        .filter((r) => r.enabled !== false && r.label?.trim())
        .map((r) => ({ label: r.label, value: r.value || '—' }))
    : [
        { label: 'Тип конструкции',  value: 'Металлический каркас' },
        { label: 'Поперечные рамы', value: `Двускатные, ${frameCount} шт` },
        { label: 'Колонны',         value: `${fix(safeNum(calc.steel?.columns, 0) / 1000, 2)} т` },
        { label: 'Фермы / ригели',  value: `${fix(safeNum(calc.steel?.trusses, 0) / 1000, 2)} т` },
        { label: 'Прогоны кровли',  value: `${fix(safeNum(calc.steel?.roofPurlins, 0) / 1000, 2)} т` },
        { label: 'Прогоны стен',    value: `${fix(safeNum(calc.steel?.wallPurlins, 0) / 1000, 2)} т` },
        { label: 'Связи жёсткости', value: `${fix(safeNum(calc.steel?.bracing, 0) / 1000, 2)} т` },
        { label: 'Итого сталь',     value: `${fix(totalMassKg / 1000, 1)} т` },
      ];

  // ── Managed page renderer — auto-creates new pages when content overflows ──
  const mPages: HTMLCanvasElement[] = [];
  // eslint-disable-next-line prefer-const
  let mCtx!: CanvasRenderingContext2D; // assigned in newManagedPage before any use
  let mY = 0;
  const SAFE_BOTTOM = CH - FOOT_H - GAP * 3;

  // Compute section height using the same formula as drawSection()
  // +1 extra row of buffer for any value that wraps to 2 lines
  const sectionH = (sfp: number, rfp: number, rows: number, mult: number) =>
    Math.ceil(sfp * 2.4) + Math.ceil(rfp * mult) * (rows + 1) + 8;

  function newManagedPage(subtitle: string): void {
    const [pg, ct] = makePage();
    drawHeader(ct);
    mPages.push(pg);
    mCtx = ct;
    mY = HEADER_H + px(8);
    ct.font = `${px(5.5)}px "Arial", sans-serif`;
    ct.fillStyle = text2;
    ct.textBaseline = 'alphabetic';
    ct.fillText(subtitle, PAD, mY + px(5));
    mY += px(10) + GAP;
  }

  function ensureRoom(neededH: number, subtitle: string): void {
    if (mY + neededH > SAFE_BOTTOM) {
      drawFooter(mCtx);
      newManagedPage(subtitle);
    }
  }

  function mSection(
    title: string, rows: { label: string; value: string }[],
    sfp: number, rfp: number, stripW: number, mult: number,
    postGap: number, subtitle: string,
  ): void {
    const h = sectionH(sfp, rfp, rows.length, mult);
    ensureRoom(h + postGap, subtitle);
    mY = drawSection(mCtx, title, mY, PAD, IW, sfp, rfp, stripW,
      accent, accentB, text1, text2, surf2, surface, divider, rows, mult);
    mY += postGap;
  }

  // ── Start page 2 ──────────────────────────────────────────────────────────
  newManagedPage(`ТЕХНИЧЕСКИЕ ХАРАКТЕРИСТИКИ  ·  ${projName}`);

  if (state.showTechSpecs !== false) {
    mSection('Конструктивные параметры', paramRows, SFP2, RFP2, px(3), 2.2, GAP,
      `ТЕХНИЧЕСКИЕ ХАРАКТЕРИСТИКИ  ·  ${projName}`);
  }
  if (state.showEquipmentSpecs !== false) {
    mSection('Комплектация (ориентировочно)', matRows, SFP2, RFP2, px(3), 2.2, GAP,
      `ТЕХНИЧЕСКИЕ ХАРАКТЕРИСТИКИ  ·  ${projName}`);
  }
  if (state.showFrameSpecs !== false) {
    mSection('Характеристики каркаса', frameRows, SFP2, RFP2, px(3), 2.2, GAP,
      `ТЕХНИЧЕСКИЕ ХАРАКТЕРИСТИКИ  ·  ${projName}`);
  }

  // ── Divider + price/notes header ──────────────────────────────────────────
  const priceHeaderH = GAP * 2 + px(12); // divider line + subtitle label area
  ensureRoom(priceHeaderH, `СТОИМОСТЬ И УСЛОВИЯ  ·  ${projName}`);
  mY += GAP;
  mCtx.strokeStyle = divider;
  mCtx.lineWidth = 1;
  mCtx.beginPath();
  mCtx.moveTo(PAD, mY);
  mCtx.lineTo(PAD + IW, mY);
  mCtx.stroke();
  mY += GAP;
  mCtx.font = `${px(5.5)}px "Arial", sans-serif`;
  mCtx.fillStyle = text2;
  mCtx.textBaseline = 'alphabetic';
  mCtx.fillText(`СТОИМОСТЬ И УСЛОВИЯ  ·  ${projName}`, PAD, mY + px(4));
  mY += px(8) + GAP;

  // ── Price block ────────────────────────────────────────────────────────────
  const customPriceText = ((state as any).priceText as string | undefined)?.trim() || '';
  const showFullPriceBlock = hasPrice || customPriceText.length > 0;
  if (state.showPriceBlock !== false && showFullPriceBlock) {
    const priceLabel = customPriceText || `${Math.round(priceTotal).toLocaleString('ru-RU')} ₽`;
    const priceBlockH = px(26);
    ensureRoom(priceBlockH + GAP * 2, `СТОИМОСТЬ И УСЛОВИЯ  ·  ${projName}`);
    mCtx.fillStyle = surface;
    roundRect(mCtx, PAD, mY, IW, priceBlockH, px(3));
    mCtx.fill();
    mCtx.fillStyle = accent;
    mCtx.fillRect(PAD, mY, px(3.5), priceBlockH);
    mCtx.strokeStyle = accent;
    mCtx.lineWidth = 2;
    roundRect(mCtx, PAD, mY, IW, priceBlockH, px(3));
    mCtx.stroke();
    mCtx.font = `${px(4.5)}px "Arial", sans-serif`;
    mCtx.fillStyle = text2;
    mCtx.textBaseline = 'alphabetic';
    mCtx.fillText('Ориентировочная стоимость строительства (без НДС, с монтажом)', PAD + px(9), mY + px(8));
    mCtx.font = `bold ${px(16)}px "Arial", sans-serif`;
    mCtx.fillStyle = accent;
    mCtx.fillText(priceLabel, PAD + px(9), mY + px(22));
    mY += priceBlockH + GAP * 2;
  } else if (state.showPriceBlock !== false) {
    const priceBlockH = px(22);
    ensureRoom(priceBlockH + GAP * 2, `СТОИМОСТЬ И УСЛОВИЯ  ·  ${projName}`);
    mCtx.fillStyle = surf2;
    roundRect(mCtx, PAD, mY, IW, priceBlockH, px(3));
    mCtx.fill();
    mCtx.strokeStyle = divider;
    mCtx.lineWidth = 1;
    roundRect(mCtx, PAD, mY, IW, priceBlockH, px(3));
    mCtx.stroke();
    mCtx.font = `${px(5)}px "Arial", sans-serif`;
    mCtx.fillStyle = text2;
    mCtx.textBaseline = 'middle';
    mCtx.fillText('Стоимость уточняется. Укажите цену за м² в настройках проекта.', PAD + px(8), mY + priceBlockH / 2);
    mY += priceBlockH + GAP * 2;
  }

  if (state.showPriceBlock !== false && hasPrice) {
    const vatCoeff = safeNum(state.vatCoeff, 1);
    const priceDetailRows: { label: string; value: string }[] = [
      { label: 'Цена за м² (базовая)',        value: `${fmtNum(state.pricePerM2)} ₽/м²` },
      { label: 'Наличный расчёт',              value: `${Math.round(priceTotal).toLocaleString('ru-RU')} ₽` },
      { label: 'Безналичный расчёт (с НДС)',   value: `${Math.round(priceTotal * vatCoeff).toLocaleString('ru-RU')} ₽` },
      { label: 'Площадь застройки',            value: `${fix(floorM2, 0)} м²` },
    ];
    mSection('Детализация стоимости', priceDetailRows, SFP2, RFP2, px(3), 2.2, GAP * 2,
      `СТОИМОСТЬ И УСЛОВИЯ  ·  ${projName}`);
  }

  const storedConditions = (state as any).conditions as Array<{ label: string; value: string; enabled: boolean }> | undefined;
  const noteRows: { label: string; value: string }[] = storedConditions && storedConditions.length > 0
    ? storedConditions
        .filter((r) => r.enabled !== false && r.label?.trim())
        .map((r) => ({ label: r.label, value: r.value || '—' }))
    : [
        { label: 'Срок изготовления',        value: '45–60 рабочих дней' },
        { label: 'Гарантия на конструкции',  value: '5 лет' },
        { label: 'Монтаж',                   value: 'Собственная бригада' },
        { label: 'Проект КМД',               value: 'Включён в стоимость' },
        { label: 'Условия оплаты',           value: '50% аванс, 50% по факту готовности' },
        { label: 'Доставка',                 value: 'По согласованию' },
      ];
  if (state.showNoteBlock !== false) {
    mSection('Условия и примечания', noteRows, SFP2, RFP2, px(3), 2.2, GAP * 2,
      `СТОИМОСТЬ И УСЛОВИЯ  ·  ${projName}`);
  }

  // ── Disclaimer block — pinned to the very bottom of the last page ──────────
  const disclaimerLines = [
    'Данное КП носит информационный характер и не является публичной офертой.',
    'Характеристики и стоимость ориентировочны, подлежат уточнению в рамках проектной документации.',
    'АНГАРИУМ оставляет за собой право изменять параметры в процессе проектирования.',
  ];
  const discFontSize = px(3.2);
  const discLineH    = discFontSize * 1.6;
  const discH        = px(3) + disclaimerLines.length * discLineH + px(3);
  // Pin to the very bottom of the current last page, just above the footer
  const discY = CH - FOOT_H - GAP - discH;
  mCtx.fillStyle = surf2;
  roundRect(mCtx, PAD, discY, IW, discH, px(2));
  mCtx.fill();
  mCtx.font = `${discFontSize}px "Arial", sans-serif`;
  mCtx.fillStyle = 'rgba(255,255,255,0.35)';
  mCtx.textBaseline = 'alphabetic';
  disclaimerLines.forEach((line, li) => {
    mCtx.fillText(line, PAD + px(5), discY + px(3) + (li + 1) * discLineH);
  });

  drawFooter(mCtx);

  return [page1, ...mPages];
}

/** Draw a rounded rectangle path (no fill/stroke — caller does that). */
function roundRect(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Wrap text into lines that fit within maxW at the current ctx font. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (ctx.measureText(text).width <= maxW) return [text];
  // Split on comma+space or space, try to build lines
  const tokens = text.split(/,\s*|\s+/);
  const separators: string[] = [];
  let tmp = text;
  for (const t of tokens.slice(0, -1)) {
    const idx = tmp.indexOf(t) + t.length;
    separators.push(tmp[idx] === ',' ? ', ' : ' ');
    tmp = tmp.slice(idx + 1);
  }
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < tokens.length; i++) {
    const sep = i > 0 ? (separators[i - 1] ?? ' ') : '';
    const candidate = cur ? cur + sep + tokens[i] : tokens[i];
    if (cur && ctx.measureText(candidate).width > maxW) {
      lines.push(cur);
      cur = tokens[i];
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [text];
}

function drawSection(
  ctx: CanvasRenderingContext2D,
  title: string, y: number,
  x: number, iw: number,
  sectionFontPx: number, rowFontPx: number, _labelFontPx: number,
  accent: string, _accentB: string,
  text1: string, text2: string,
  surf2: string, surface: string, divider: string,
  rows: { label: string; value: string }[],
  rowHMult = 2.8,
): number {
  const rowH     = rowFontPx * rowHMult;
  const valueFont = `bold ${rowFontPx}px "Arial", sans-serif`;
  // Right column max-width: 55% of IW
  const valueMaxW = iw * 0.55;

  // Pre-compute wrapped lines for each row's value
  ctx.font = valueFont;
  const rowLines = rows.map(r => wrapText(ctx, r.value, valueMaxW));
  // Each row's actual height: 1 line → rowH, 2 lines → rowH * 1.7, etc.
  const rowHeights = rowLines.map(lines => lines.length === 1 ? rowH : rowH * (0.9 + lines.length * 0.65));
  const totalH = sectionFontPx * 2.4 + rowHeights.reduce((a, b) => a + b, 0) + 8;

  // Section header background
  ctx.fillStyle = surface;
  roundRect(ctx, x, y, iw, totalH, 6);
  ctx.fill();

  // Title
  ctx.font = `bold ${sectionFontPx}px "Arial", sans-serif`;
  ctx.fillStyle = accent;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x + 16, y + sectionFontPx * 1.7);

  // Divider
  ctx.fillStyle = divider;
  ctx.fillRect(x + 16, y + sectionFontPx * 2.4, iw - 32, 1);

  let ry = y + sectionFontPx * 2.4 + 8;

  rows.forEach((row, i) => {
    const lines = rowLines[i];
    const rh    = rowHeights[i];
    if (i % 2 === 0) {
      ctx.fillStyle = surf2;
      ctx.fillRect(x + 1, ry, iw - 2, rh);
    }
    // Label — vertically centered
    ctx.font = `${rowFontPx}px "Arial", sans-serif`;
    ctx.fillStyle = text2;
    ctx.textBaseline = 'middle';
    ctx.fillText(row.label, x + 16, ry + rh / 2);
    // Value — right-aligned, wrapped if needed, NO maxWidth compression
    ctx.fillStyle = text1;
    ctx.font = valueFont;
    ctx.textAlign = 'right';
    if (lines.length === 1) {
      ctx.textBaseline = 'middle';
      ctx.fillText(lines[0], x + iw - 16, ry + rh / 2);
    } else {
      const lineH  = rowFontPx * 1.35;
      const totalLH = lineH * lines.length;
      const startY = ry + (rh - totalLH) / 2 + rowFontPx * 0.8;
      ctx.textBaseline = 'alphabetic';
      lines.forEach((ln, li) => ctx.fillText(ln, x + iw - 16, startY + li * lineH));
    }
    ctx.textAlign = 'left';
    ry += rh;
  });

  return y + totalH;
}

export function TopToolbar() {
  const {
    displayMode, setDisplay, theme, applyTemplate, saveProject, exportJSON,
    showTrusses, showPurlins, showColumns, showBracing, showTrussDetail,
    cutawayEnabled, setCutaway, triggerCameraPreset,
    projectName, pdfTheme, updateProjectInfo,
    showCutEdge,
    pdfLayoutMode, setPdfLayoutMode, pdfLayout,
    pdfVisualLayout, pdfVisualEditorOpen, setPdfVisualEditorOpen,
  } = useHangarStore();

  const [exporting, setExporting] = useState(false);
  const [previewData, setPreviewData] = useState<string | null>(null);
  const [previewCoverage, setPreviewCoverage] = useState<number>(0);
  // Stores the fully-composited hero image (scene + overlays) for actual PDF generation.
  // Preview modal shows the raw 3D base render so the user can verify the hangar is visible.
  const [heroForPDF, setHeroForPDF] = useState<string>('');

  const toggleTheme = () => setDisplay({ theme: theme === 'dark' ? 'light' : 'dark' });

  const exportPNG = async () => {
    setExporting(true);
    try {
      const canvas = document.querySelector('#canvas-container canvas') as HTMLCanvasElement;
      if (canvas) {
        const link = document.createElement('a');
        link.download = `${projectName}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      }
    } finally {
      setExporting(false);
    }
  };

  const exportPDF = async () => {
    setExporting(true);
    try {
      const state = useHangarStore.getState();

      // ── Step 1: Hide UI, capture BASE 3D render ───────────────────────────
      const wasGrid = state.showGrid;
      const wasCutEdge = state.showCutEdge;
      const wasLabels = state.showLabels;
      useHangarStore.setState({ showGrid: false, showCutEdge: false,
        showLabels: state.pdfShowLabels ? true : wasLabels });
      await new Promise(r => setTimeout(r, 150));

      // Camera computed by shared formula — same as the editor's heroImg capture
      const cam = computePdfCameraParams(state);
      console.log('[exportPDF] cam:', cam.camX.toFixed(1), cam.camY.toFixed(1), cam.camZ.toFixed(1));

      let baseImgData = '';
      let baseCoverage = 0;
      try {
        const result = await captureSceneForPDF(
          3200, 1800, cam.camX, cam.camY, cam.camZ, cam.tgtX, cam.tgtY, cam.tgtZ, cam.fov);
        baseImgData = result.dataURL;
        baseCoverage = result.coverage;
      } catch (e) {
        console.warn('[exportPDF] Base capture failed:', e);
      }

      useHangarStore.setState({ showGrid: wasGrid, showCutEdge: wasCutEdge, showLabels: wasLabels });

      // Fallback: live canvas
      if (!baseImgData) {
        try {
          const c = document.querySelector('#canvas-container canvas') as HTMLCanvasElement;
          if (c) baseImgData = c.toDataURL('image/png');
        } catch (_) { }
      }

      console.log('[exportPDF] Base render ok:', !!baseImgData,
        '| coverage:', (baseCoverage * 100).toFixed(1) + '%');

      if (!baseImgData) {
        alert('Не удалось захватить 3D-сцену.\nДождитесь полной загрузки ангара и повторите экспорт.');
        return;
      }
      if (baseCoverage < 0.005) {
        alert('Рендер ангара пустой (покрытие < 0.5%).\nПроверьте настройки отображения и повторите.');
        return;
      }

      // ── Step 2: Build OVERLAY canvas (labels + truss + foundation) ────────
      let heroImgData = baseImgData;
      let overlayOk = false;
      try {
        heroImgData = await buildCombinedHeroImage(baseImgData, state, true);
        overlayOk = true;
      } catch (e) {
        console.warn('[exportPDF] Overlay build failed, using raw base:', e);
      }
      console.log('[exportPDF] Overlay render ok:', overlayOk);

      // ── Step 3: Show PREVIEW of raw 3D render (before overlays) ─────────
      // Preview = baseImgData so the user can verify the hangar is actually rendered.
      // PDF generation will use heroImgData (with overlays, labels, diagrams).
      console.log('[exportPDF] Composite render ok: true');
      setPreviewCoverage(baseCoverage);
      setHeroForPDF(heroImgData);      // composited hero → stored for PDF
      setPreviewData(baseImgData);     // raw 3D render → shown in preview
    } catch (err) {
      console.error('[exportPDF] error:', err);
    } finally {
      setExporting(false);
    }
  };

  // ── Generate PDF: pure canvas pipeline, NO html2canvas, NO DOM ──────────────
  // Step A: load hero image (1600×900 composite with labels/diagrams)
  // Step B: build proposal text canvas via Canvas 2D API
  // Step C: composite hero + text into fullCanvas
  // Step D: toBlob → FileReader → base64 → jsPDF.addImage → save
  const generatePDFFromPreview = async () => {
    // Capture state refs BEFORE any setState clears them
    const heroImgData = heroForPDF || previewData || '';
    const pdfState    = useHangarStore.getState();

    setPreviewData(null);
    setHeroForPDF('');
    setExporting(true);

    try {
      // ── Validate inputs ───────────────────────────────────────────────────
      if (!heroImgData || !heroImgData.startsWith('data:')) {
        throw new Error('Hero image is empty — reopen PDF export and try again');
      }
      if (heroImgData.length < 1000) {
        throw new Error(`Hero image too small (${heroImgData.length} chars) — likely blank`);
      }

      // ── A. Load hero image ────────────────────────────────────────────────
      console.log('[generatePDF] A: loading hero image, length:', heroImgData.length);
      const heroImg = await new Promise<HTMLImageElement>((res, rej) => {
        const img = new Image();
        img.onload  = () => { console.log('[generatePDF] A: hero loaded', img.width, '×', img.height); res(img); };
        img.onerror = () => rej(new Error('hero-img-load-failed'));
        img.src = heroImgData;
      });

      // ── B. Build 3 A4 page canvases (Canvas 2D — no html2canvas) ─────────
      console.log('[generatePDF] B: building page canvases...');
      const calc   = calculateStructure(pdfState);
      const isDark = pdfState.pdfTheme === 'dark';
      const pages  = buildProposalPages(pdfState, calc, isDark, heroImg);
      console.log('[generatePDF] B: pages built:', pages.length,
        '| first page:', pages[0].width, '×', pages[0].height);

      // ── C-D-E. For each page: toBlob → FileReader → jsPDF ─────────────────
      const doc   = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();   // 210 mm
      const pageH = doc.internal.pageSize.getHeight();  // 297 mm

      // Helper: canvas → base64 data URL via toBlob+FileReader (memory-efficient)
      const canvasToBase64 = (c: HTMLCanvasElement): Promise<string> =>
        new Promise<Blob>((res, rej) =>
          c.toBlob(b => b ? res(b) : rej(new Error('toBlob null')), 'image/jpeg', 0.88)
        ).then(blob => new Promise<string>((res, rej) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const r = reader.result as string;
            if (r?.startsWith('data:')) res(r);
            else rej(new Error('FileReader bad result'));
          };
          reader.onerror = () => rej(new Error('FileReader error'));
          reader.readAsDataURL(blob);
        }));

      console.log('[generatePDF] C-E: encoding and adding pages to PDF...');
      for (let p = 0; p < pages.length; p++) {
        if (p > 0) doc.addPage();
        const b64 = await canvasToBase64(pages[p]);
        // Each canvas is exactly A4 proportions — fill the full page
        doc.addImage(b64, 'JPEG', 0, 0, pageW, pageH);
        console.log(`[generatePDF] page ${p + 1}/${pages.length} added, b64:`, b64.length);
      }

      const date = new Date().toLocaleDateString('ru-RU').replace(/\./g, '-');
      const name  = pdfState.projectName || 'КП';
      doc.save(`${name}_${date}.pdf`);
      console.log('[generatePDF] PDF saved OK:', pages.length, 'pages');

    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[generatePDF] FAILED:', msg, err);
      alert(`Ошибка создания PDF:\n${msg}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <header className="h-14 bg-card/90 backdrop-blur-lg border-b border-border flex items-center justify-between px-4 relative z-20 pointer-events-auto flex-shrink-0">
      {/* Left: Logo + Display mode */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={`${import.meta.env.BASE_URL}images/logo-abstract.png`}
            alt="Ангариум"
            className="w-7 h-7 object-contain flex-shrink-0"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          <div className="flex flex-col items-start leading-none flex-shrink-0">
            <h1 className="text-base font-black tracking-widest font-mono leading-none" style={{ color: '#ffffff' }}>
              АНГАРИ<span style={{ color: '#c8a84b' }}>УМ</span>
            </h1>
            <span className="tracking-wide" style={{ fontSize: '0.4em', color: 'rgba(255,255,255,0.6)', marginTop: 5, fontWeight: 400, letterSpacing: '0.08em' }}>
              умные каркасные здания
            </span>
          </div>
        </div>

        <div className="h-5 w-px bg-border mx-1" />

        {/* Display mode */}
        <div className="flex items-center bg-muted rounded-md p-0.5 gap-0.5">
          {([
            { mode: 'combined', icon: <Layers size={14} />, label: 'Сборка' },
            { mode: 'shell', icon: <Box size={14} />, label: 'Оболочка' },
            { mode: 'wireframe', icon: <Grid3X3 size={14} />, label: 'Каркас' },
          ] as { mode: DisplayMode; icon: React.ReactNode; label: string }[]).map(({ mode, icon, label }) => (
            <button
              key={mode}
              onClick={() => setDisplay({ displayMode: mode })}
              className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-all ${displayMode === mode
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
                }`}
            >
              {icon}
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="h-5 w-px bg-border mx-1" />

        {/* Cutaway mode toggle */}
        <button
          onClick={() => setCutaway({ cutawayEnabled: !cutawayEnabled })}
          title={cutawayEnabled ? 'Выключить режим среза' : 'Режим среза (половина профлист / половина каркас)'}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-all ${cutawayEnabled
            ? 'bg-primary text-primary-foreground border-primary shadow-md shadow-primary/30'
            : 'border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground'
            }`}
        >
          <Scissors size={13} />
          <span className="hidden sm:inline">Срез КП</span>
        </button>

        {/* Camera preset */}
        <button
          onClick={triggerCameraPreset}
          title="Оптимальный ракурс для коммерческого предложения"
          className="flex items-center gap-1 px-2 py-1.5 rounded-md text-xs border border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground transition-all"
        >
          <Camera size={13} />
        </button>

        <div className="h-5 w-px bg-border mx-1" />

        {/* Visibility toggles */}
        <div className="flex items-center gap-1">
          <ToggleBtn active={showColumns} onClick={() => setDisplay({ showColumns: !showColumns })} title="Колонны">
            <Frame size={12} /> <span className="hidden md:inline">Колонны</span>
          </ToggleBtn>
          <ToggleBtn active={showTrusses} onClick={() => setDisplay({ showTrusses: !showTrusses })} title="Фермы">
            <LayoutGrid size={12} /> <span className="hidden md:inline">Фермы</span>
          </ToggleBtn>
          <ToggleBtn active={showPurlins} onClick={() => setDisplay({ showPurlins: !showPurlins })} title="Прогоны">
            <Ruler size={12} /> <span className="hidden md:inline">Прогоны</span>
          </ToggleBtn>
          <ToggleBtn active={showBracing} onClick={() => setDisplay({ showBracing: !showBracing })} title="Связи">
            <Cuboid size={12} /> <span className="hidden md:inline">Связи</span>
          </ToggleBtn>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        {/* Truss detail */}
        <Button
          variant={showTrussDetail ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setDisplay({ showTrussDetail: !showTrussDetail })}
          className="text-xs gap-1.5"
          title="Показать детальную модель фермы"
        >
          <TriangleRight size={13} />
          <span className="hidden lg:inline">Ферма</span>
        </Button>

        {/* PDF Theme toggle */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => updateProjectInfo({ pdfTheme: pdfTheme === 'dark' ? 'light' : 'dark' })}
          className="text-xs gap-1"
          title={`Тема КП: ${pdfTheme === 'dark' ? 'тёмная' : 'светлая'}`}
        >
          {pdfTheme === 'dark' ? <Moon size={13} /> : <Sun size={13} />}
          <span className="hidden lg:inline">КП {pdfTheme === 'dark' ? 'Тёмное' : 'Светлое'}</span>
        </Button>

        {/* Export PNG */}
        <Button variant="outline" size="sm" onClick={exportPNG} disabled={exporting} className="text-xs gap-1.5">
          <ImageIcon size={13} />
          <span className="hidden lg:inline">PNG</span>
        </Button>

        {/* Export JSON */}
        <Button variant="outline" size="sm" onClick={exportJSON} className="text-xs gap-1.5">
          <FileJson size={13} />
          <span className="hidden lg:inline">JSON</span>
        </Button>

        {/* Save */}
        <Button variant="outline" size="sm" onClick={saveProject} className="text-xs gap-1.5">
          <Save size={13} />
          <span className="hidden lg:inline">Сохранить</span>
        </Button>

        {/* WYSIWYG Visual Editor */}
        <button
          onClick={() => setPdfVisualEditorOpen(true)}
          title="Редактор КП — настроить вид страницы 1 вручную"
          style={{
            display: 'flex', alignItems: 'center', gap: 4,
            padding: '5px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 12,
            background: pdfVisualLayout ? 'rgba(200,168,75,0.18)' : 'rgba(255,255,255,0.06)',
            border: pdfVisualLayout ? '1px solid rgba(200,168,75,0.4)' : '1px solid rgba(255,255,255,0.12)',
            color: pdfVisualLayout ? '#c8a84b' : 'rgba(255,255,255,0.55)',
            transition: 'all 0.2s',
          }}
        >
          <LayoutGrid size={13} />
          <span className="hidden lg:inline">Компоновка{pdfVisualLayout ? ' ✓' : ''}</span>
        </button>

        {/* Export PDF */}
        <Button variant="primary" size="sm" onClick={exportPDF} disabled={exporting} className="text-xs gap-1.5">
          <FileText size={13} />
          {exporting ? 'Генерация...' : 'КП / PDF'}
        </Button>

        {/* Theme */}
        <button
          onClick={toggleTheme}
          title="Сменить тему"
          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      {/* ── PDF Preview Modal (portal → renders at document.body, bypasses backdrop-filter) */}
      {previewData && createPortal(
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.92)',
            zIndex: 99999, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24,
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setPreviewData(null); }}
        >
          {/* Header */}
          <div style={{ color: '#8ba0be', fontSize: 11, letterSpacing: 3, fontFamily: 'monospace',
            textTransform: 'uppercase', textAlign: 'center' }}>
            Базовый 3D-рендер — убедитесь, что ангар виден
          </div>
          <div style={{ color: '#4a6080', fontSize: 10, fontFamily: 'monospace', textAlign: 'center' }}>
            В PDF будут добавлены подписи, схема фермы и фундамент поверх этого рендера
          </div>

          {/* Diagnostic badge */}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span style={{ background: previewCoverage > 0.05 ? '#0f2d1a' : '#2d1a0f',
              color: previewCoverage > 0.05 ? '#4ade80' : '#fb923c',
              fontSize: 11, padding: '3px 10px', borderRadius: 4, fontFamily: 'monospace',
              border: `1px solid ${previewCoverage > 0.05 ? '#166534' : '#92400e'}` }}>
              Ангар: {previewCoverage > 0.05 ? '✓ виден' : '⚠ слабый сигнал'} &nbsp;
              ({(previewCoverage * 100).toFixed(1)}% px)
            </span>
          </div>

          {/* Hero image */}
          <img
            src={previewData}
            alt="Предпросмотр КП"
            style={{
              maxWidth: '90vw', maxHeight: '60vh', objectFit: 'contain',
              borderRadius: 8, border: '1px solid #2d3d54',
              boxShadow: '0 0 40px rgba(0,0,0,0.8)',
            }}
          />

          {/* Buttons */}
          <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
            <button
              onClick={() => generatePDFFromPreview()}
              disabled={exporting}
              style={{
                background: '#3b82f6', color: '#fff', padding: '10px 28px',
                borderRadius: 6, fontWeight: 700, fontSize: 13, cursor: 'pointer',
                border: 'none', fontFamily: 'sans-serif', letterSpacing: 0.5,
                opacity: exporting ? 0.6 : 1,
              }}
            >
              {exporting ? 'Сохранение...' : 'Сохранить PDF'}
            </button>
            <button
              onClick={() => setPreviewData(null)}
              style={{
                background: '#1a2333', color: '#8ba0be', padding: '10px 20px',
                borderRadius: 6, fontSize: 13, cursor: 'pointer',
                border: '1px solid #2d3d54', fontFamily: 'sans-serif',
              }}
            >
              Закрыть
            </button>
          </div>

          <div style={{ color: '#4a5568', fontSize: 10, fontFamily: 'monospace',
            textAlign: 'center', maxWidth: 480, lineHeight: 1.6 }}>
            Если ангар не виден — закройте и нажмите «КП / PDF» ещё раз после загрузки сцены
          </div>
        </div>
      , document.body)}

      {/* ── PDF Layout Editor (simple block drag — kept for reference) */}
      {pdfLayoutMode && createPortal(<PDFLayoutEditor />, document.body)}

      {/* ── PDF Visual Editor (WYSIWYG) */}
      {pdfVisualEditorOpen && createPortal(<PDFVisualEditor />, document.body)}

    </header>
  );
}
