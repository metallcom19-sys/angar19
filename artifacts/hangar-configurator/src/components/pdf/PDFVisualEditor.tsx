import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useHangarStore, PDFVisualLayout } from '@/store/useHangarStore';
import { calculateStructure } from '@/lib/calculations';
import {
  PDF_W, PDF_H,
  P1_HERO_X_F, P1_HERO_Y_F, P1_HERO_W_F, P1_HERO_H_F,
  P1_FND_X_F, P1_FND_Y_F, P1_FND_W_F, P1_FND_H_F,
  P1_TRUSS_X_F, P1_TRUSS_Y_F, P1_TRUSS_W_F, P1_TRUSS_H_F,
  P1_KPI_X_F, P1_KPI_Y_F, P1_KPI_W_F, P1_KPI_H_F,
  P1_FND_H_FRAC, P1_BGAP_FRAC, P1_KPI_H_FRAC, P1_FND_W_FRAC,
  P1_HERO_ZOOM_DEF,
  computeAnchorFractions,
  computeLabelDefs,
  CARD_W, cardPdfHeight,
  Page1LabelLayout, Page1Layout, drawPage1,
  logDiagnosticLayout,
  buildCombinedHeroImage, computePdfCameraParams,
} from '@/lib/pdfDraw';
import { captureSceneForPDF } from '@/lib/pdfCameraRef';

// ─── Preview constants ────────────────────────────────────────────────────────
// All EditorState geometry is stored in PDF pixels (PDF_W × PDF_H = 1600 × 2263).
// `previewZoom` (state) is the *display* zoom — purely for rendering; never touches layout.
// The canvas CSS size = PDF_W×previewZoom × PDF_H×previewZoom (fits inside the container).
const HR = 6;   // handle radius in SCREEN pixels (constant — independent of zoom)

// ─── Types ────────────────────────────────────────────────────────────────────
interface Block { x: number; y: number; w: number; h: number }
interface HeroBlock extends Block { zoom: number; panX: number; panY: number }
interface LabelItem {
  id: string; key: string;
  cardX: number; cardY: number;    // card center in PDF PIXELS (same space as PDF_W × PDF_H)
  anchorX?: number; anchorY?: number; // manual anchor in PDF PIXELS; undefined = use auto
  autoAnchor: boolean;             // true = auto-compute anchor; false = use anchorX/Y
  title: string; lines: string[]; color: string; visible: boolean;
}
interface EditorState {
  hero:       HeroBlock;
  foundation: Block;
  truss:      Block;
  kpi:        Block;
  labels:     LabelItem[];
}
type HandleId = 'nw'|'n'|'ne'|'e'|'se'|'s'|'sw'|'w';
interface HitResult { id: string; kind: 'element'|'handle'|'anchor'; handle?: HandleId }
interface DragState {
  id: string; kind: 'move'|'resize'|'anchor'; handle?: HandleId;
  startPX: number; startPY: number; startEl: Block;
  startCardX?: number; startCardY?: number;
  startAnchorX?: number; startAnchorY?: number;
}

// heroCropParams is imported from pdfDraw — single source of truth.
// ─── Effective anchor helper ───────────────────────────────────────────────────
// Returns anchor position in SCREEN PIXELS.
// If autoAnchor=false and anchorX/Y are set, uses them directly (manual mode).
// Otherwise falls back to the auto-computed value from 3D geometry.
function getEffectiveAnchorPx(
  label: LabelItem,
  anchorsMap: Record<string, [number, number]>,
): [number, number] {
  if (!label.autoAnchor && label.anchorX !== undefined && label.anchorY !== undefined) {
    return [label.anchorX, label.anchorY];
  }
  return anchorsMap[label.key] ?? [label.cardX, label.cardY];
}

// ─── Coord helper ─────────────────────────────────────────────────────────────
// Returns card size in PDF PIXELS — the same space as EditorState geometry.
// Multiply by previewZoom to get screen px for overlay drawing.
const labelCardPdfSize = (lines: string[]) => ({
  w: CARD_W,
  h: cardPdfHeight(lines.length),
});

function getBlockBounds(id: string, s: EditorState): Block | null {
  if (id === 'hero')       return s.hero;
  if (id === 'foundation') return s.foundation;
  if (id === 'truss')      return s.truss;
  if (id === 'kpi')        return s.kpi;
  if (id.startsWith('label-')) {
    const l = s.labels.find(x => x.id === id);
    if (!l || !l.visible) return null;
    const { w, h } = labelCardPdfSize(l.lines);
    return { x: l.cardX - w / 2, y: l.cardY - h / 2, w, h };
  }
  return null;
}

function getHandles(el: Block): Record<HandleId, [number, number]> {
  const { x, y, w, h } = el, cx = x + w / 2, cy = y + h / 2;
  return { nw: [x, y], n: [cx, y], ne: [x+w, y], e: [x+w, cy], se: [x+w, y+h], s: [cx, y+h], sw: [x, y+h], w: [x, cy] };
}

// ─── Hit test ─────────────────────────────────────────────────────────────────
const BLOCK_IDS = ['kpi', 'truss', 'foundation', 'hero'] as const;
function hitTest(
  pdfX: number, pdfY: number,
  state: EditorState, selected: string | null,
  anchorsMap?: Record<string, [number, number]>,
): HitResult | null {
  // Priority 0: selected label's anchor dot (manual drag)
  if (selected && selected.startsWith('label-') && anchorsMap) {
    const selLabel = state.labels.find(l => l.id === selected && l.visible);
    if (selLabel) {
      const anc = getEffectiveAnchorPx(selLabel, anchorsMap);
      if (Math.hypot(pdfX - anc[0], pdfY - anc[1]) < HR * 3)
        return { id: selected, kind: 'anchor' };
    }
  }
  // Priority 1: resize handles of selected element
  if (selected) {
    const el = getBlockBounds(selected, state);
    if (el) {
      const hh = getHandles(el);
      for (const [hid, [hx, hy]] of Object.entries(hh)) {
        if (Math.hypot(pdfX - hx, pdfY - hy) < HR * 2.5)
          return { id: selected, kind: 'handle', handle: hid as HandleId };
      }
    }
  }
  // Priority 2: label cards
  for (const l of state.labels.slice().reverse()) {
    if (!l.visible) continue;
    const lb = getBlockBounds(l.id, state);
    if (lb && pdfX >= lb.x && pdfX <= lb.x + lb.w && pdfY >= lb.y && pdfY <= lb.y + lb.h)
      return { id: l.id, kind: 'element' };
  }
  // Priority 3: blocks
  for (const id of BLOCK_IDS) {
    const el = getBlockBounds(id, state);
    if (el && pdfX >= el.x && pdfX <= el.x + el.w && pdfY >= el.y && pdfY <= el.y + el.h)
      return { id, kind: 'element' };
  }
  return null;
}

// ─── Apply drag ───────────────────────────────────────────────────────────────
function applyDrag(state: EditorState, drag: DragState, curX: number, curY: number): EditorState {
  const dx = curX - drag.startPX, dy = curY - drag.startPY;
  const { id, kind, handle } = drag;
  const next = { ...state, labels: [...state.labels] };

  if (kind === 'move') {
    if (BLOCK_IDS.includes(id as any)) {
      const el = drag.startEl;
      const x = Math.max(0, Math.min(PDF_W - el.w, el.x + dx));
      const y = Math.max(0, Math.min(PDF_H - el.h, el.y + dy));
      if (id === 'hero') next.hero = { ...state.hero, x, y };
      else (next as any)[id] = { ...(state as any)[id], x, y };
    } else if (id.startsWith('label-')) {
      next.labels = state.labels.map(l => l.id !== id ? l : {
        ...l,
        cardX: Math.max(0, Math.min(PDF_W, drag.startCardX! + dx)),
        cardY: Math.max(0, Math.min(PDF_H, drag.startCardY! + dy)),
      });
    }
  } else if (kind === 'resize' && handle) {
    if (BLOCK_IDS.includes(id as any)) {
      const el = drag.startEl;
      let { x, y, w, h } = el;
      const minW = 100, minH = 70;  // min sizes in PDF px (≈ 30/20 screen px at 0.30 scale)
      if (handle.includes('e'))  w = Math.max(minW, el.w + dx);
      if (handle.includes('s'))  h = Math.max(minH, el.h + dy);
      if (handle.includes('w')) { const d = Math.min(el.w - minW, -dx); x = el.x + d; w = el.w - d; }
      if (handle.includes('n')) { const d = Math.min(el.h - minH, -dy); y = el.y + d; h = el.h - d; }
      x = Math.max(0, Math.min(PDF_W - w, x)); y = Math.max(0, Math.min(PDF_H - h, y));
      if (id === 'hero') next.hero = { ...state.hero, x, y, w, h };
      else (next as any)[id] = { x, y, w, h };
    }
  } else if (kind === 'anchor') {
    if (id.startsWith('label-')) {
      next.labels = state.labels.map(l => l.id !== id ? l : {
        ...l,
        anchorX: Math.max(0, Math.min(PDF_W, drag.startAnchorX! + dx)),
        anchorY: Math.max(0, Math.min(PDF_H, drag.startAnchorY! + dy)),
        autoAnchor: false,  // switching to manual mode on first drag
      });
    }
  }
  return next;
}

// ─── Auto-anchor helper ────────────────────────────────────────────────────────
// Returns anchor positions in PDF PIXELS (same space as EditorState).
// Multiply by PREVIEW_SCALE to get screen px for overlay drawing.
function computeAnchorsPdfPx(hs: any, hero: HeroBlock): Record<string, [number, number]> {
  const heroFrac = { x: hero.x / PDF_W, y: hero.y / PDF_H, w: hero.w / PDF_W, h: hero.h / PDF_H, zoom: hero.zoom, panX: hero.panX, panY: hero.panY };
  const fracs = computeAnchorFractions(hs, heroFrac);
  const result: Record<string, [number, number]> = {};
  for (const [k, [fx, fy]] of Object.entries(fracs)) {
    result[k] = [fx * PDF_W, fy * PDF_H];
  }
  return result;
}

// ─── Canvas renderer ──────────────────────────────────────────────────────────
// STATE IS IN PDF PIXELS (PDF_W × PDF_H = 1600 × 2263).
//
// The canvas fills the container (containerW × containerH CSS px).
// The PDF page is drawn INSIDE the canvas, scaled and centered:
//   ctx.setTransform(zoom*dpr, 0, 0, zoom*dpr, offsetX*dpr, offsetY*dpr)
//   → PDF px coordinate (px, py) maps to canvas CSS px (px*zoom+offsetX, py*zoom+offsetY)
//
// Overlay handles/borders are drawn in CSS px using the same affine mapping.
// zoom/offsetX/offsetY are display-only; EditorState coordinates are never modified.
function renderCanvas(
  canvas: HTMLCanvasElement, state: EditorState,
  heroImg: HTMLImageElement | null, hangarState: any, calc: any,
  hovered: string | null, selected: string | null, showGrid: boolean,
  zoom: number, containerW: number,
  offsetX: number, offsetY: number,
) {
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;

  // Canvas width = container width; canvas height = full PDF page height at zoom.
  // This lets the container scroll vertically to reveal the rest of the page.
  const pageH = Math.round(PDF_H * zoom);
  canvas.width        = Math.round(containerW * dpr);
  canvas.height       = Math.round(pageH * dpr);
  canvas.style.width  = containerW + 'px';
  canvas.style.height = pageH + 'px';

  // ── Build Page1Layout from PDF-px state — zero conversion ──────────────────
  const anchorsMap = computeAnchorsPdfPx(hangarState, state.hero);

  const layoutLabels: Record<string, Page1LabelLayout> = {};
  for (const l of state.labels) {
    const entry: Page1LabelLayout = { cardX: l.cardX, cardY: l.cardY, visible: l.visible };
    if (!l.autoAnchor && l.anchorX !== undefined && l.anchorY !== undefined) {
      entry.anchorX = l.anchorX; entry.anchorY = l.anchorY;
    }
    layoutLabels[l.key] = entry;
  }
  const layout: Page1Layout = {
    hero:       { x: state.hero.x, y: state.hero.y, w: state.hero.w, h: state.hero.h, zoom: state.hero.zoom, panX: state.hero.panX, panY: state.hero.panY },
    foundation: { x: state.foundation.x, y: state.foundation.y, w: state.foundation.w, h: state.foundation.h },
    truss:      { x: state.truss.x,      y: state.truss.y,      w: state.truss.w,      h: state.truss.h      },
    kpi:        { x: state.kpi.x,        y: state.kpi.y,        w: state.kpi.w,        h: state.kpi.h        },
    labels: layoutLabels,
  };

  // ── Page content: PDF px coord space, translated + scaled into the canvas ───
  ctx.save();
  // setTransform maps PDF px → physical canvas px:
  // physical_px = PDF_px * (zoom * dpr) + offset * dpr
  ctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, offsetX * dpr, offsetY * dpr);

  if (showGrid) {
    ctx.strokeStyle = 'rgba(255,255,255,0.04)'; ctx.lineWidth = 1 / zoom;
    const gs = Math.round(10 * PDF_W / 210);
    for (let x = 0; x <= PDF_W; x += gs) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, PDF_H); ctx.stroke(); }
    for (let y = 0; y <= PDF_H; y += gs) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(PDF_W, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    const ms = Math.round(50 * PDF_W / 210);
    for (let x = 0; x <= PDF_W; x += ms) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, PDF_H); ctx.stroke(); }
    for (let y = 0; y <= PDF_H; y += ms) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(PDF_H, y); ctx.stroke(); }
  }

  drawPage1(ctx, layout, heroImg, hangarState, calc, true, { showLabels: true });
  ctx.restore();

  // Keep window.__diag_editor fresh for compareLayouts() — no console noise on every render.
  logDiagnosticLayout(
    'editor', layout,
    heroImg?.naturalWidth  || (heroImg as any)?.width,
    heroImg?.naturalHeight || (heroImg as any)?.height,
    { silent: true, layoutSource: 'SAVED' },
  );

  // ── Editor UI overlays — CSS px coords ─────────────────────────────────────
  // Affine helpers: PDF px → CSS px
  // Positions:  spx(pdf_x) = pdf_x * zoom + offsetX
  // Sizes:      ssz(pdf_w) = pdf_w * zoom   (no offset for dimensions)
  const spx = (v: number) => v * zoom + offsetX;
  const spy = (v: number) => v * zoom + offsetY;
  const ssz = (v: number) => v * zoom;

  ctx.save();
  ctx.scale(dpr, dpr);  // overlay works in CSS px

  // Hover outline (non-selected elements)
  if (hovered && hovered !== selected) {
    const el = getBlockBounds(hovered, state);
    if (el) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
      ctx.setLineDash([8, 4]);
      ctx.strokeRect(spx(el.x) - 3, spy(el.y) - 3, ssz(el.w) + 6, ssz(el.h) + 6);
      ctx.setLineDash([]); ctx.restore();
    }
  }

  // Selection (block elements)
  if (selected && !selected.startsWith('label-')) {
    const el = getBlockBounds(selected, state);
    if (el) {
      ctx.save(); ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2;
      ctx.strokeRect(spx(el.x), spy(el.y), ssz(el.w), ssz(el.h));
      const hh = getHandles(el);
      for (const [, [hx, hy]] of Object.entries(hh)) {
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(spx(hx), spy(hy), HR, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Selection (label) — selection border + anchor ring
  if (selected?.startsWith('label-')) {
    const l = state.labels.find(x => x.id === selected);
    if (l?.visible) {
      const { w: cW, h: cH } = labelCardPdfSize(l.lines);
      ctx.save(); ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1.5;
      ctx.strokeRect(spx(l.cardX - cW/2), spy(l.cardY - cH/2), ssz(cW), ssz(cH));
      ctx.restore();

      const [aX, aY] = getEffectiveAnchorPx(l, anchorsMap);
      ctx.save();
      if (l.autoAnchor) {
        ctx.fillStyle = '#f59e0b'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(spx(aX), spy(aY), HR * 1.4, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#000'; ctx.font = `bold ${HR}px Arial`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('A', spx(aX), spy(aY)); ctx.textAlign = 'left';
      } else {
        ctx.fillStyle = '#22d3ee'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(spx(aX), spy(aY), HR * 1.4, 0, Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(spx(aX) - HR*0.6, spy(aY)); ctx.lineTo(spx(aX) + HR*0.6, spy(aY));
        ctx.moveTo(spx(aX), spy(aY) - HR*0.6); ctx.lineTo(spx(aX), spy(aY) + HR*0.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

// ─── Default state ────────────────────────────────────────────────────────────
// ALL coordinates in PDF PIXELS (PDF_W × PDF_H = 1600 × 2263).
function getDefaultEditorState(hs: any): EditorState {
  const heroX = Math.round(P1_HERO_X_F   * PDF_W);
  const heroY = Math.round(P1_HERO_Y_F   * PDF_H);
  const heroW = Math.round(P1_HERO_W_F   * PDF_W);
  const heroH = Math.round(P1_HERO_H_F   * PDF_H);
  const zoom  = P1_HERO_ZOOM_DEF;
  const hero: HeroBlock = { x: heroX, y: heroY, w: heroW, h: heroH, zoom, panX: 0, panY: 0 };

  const foundation: Block = {
    x: Math.round(P1_FND_X_F   * PDF_W), y: Math.round(P1_FND_Y_F   * PDF_H),
    w: Math.round(P1_FND_W_F   * PDF_W), h: Math.round(P1_FND_H_F   * PDF_H),
  };
  const truss: Block = {
    x: Math.round(P1_TRUSS_X_F * PDF_W), y: Math.round(P1_TRUSS_Y_F * PDF_H),
    w: Math.round(P1_TRUSS_W_F * PDF_W), h: Math.round(P1_TRUSS_H_F * PDF_H),
  };
  const kpi: Block = {
    x: Math.round(P1_KPI_X_F   * PDF_W), y: Math.round(P1_KPI_Y_F   * PDF_H),
    w: Math.round(P1_KPI_W_F   * PDF_W), h: Math.round(P1_KPI_H_F   * PDF_H),
  };

  // Offsets in PDF px (old screen px offsets × PDF_W/PV_W_OLD ≈ × 3.33 from 0.30 scale)
  const anchors = computeAnchorsPdfPx(hs, hero);
  const defs = computeLabelDefs(hs);
  const cardOffsets: Record<string, [number, number]> = {
    column: [-370, 0], truss: [0, -300], purlin: [-300, -200],
    roof: [230, -230], wall: [330, 0],
  };
  const labels: LabelItem[] = defs.map(d => {
    const anc = anchors[d.key] ?? [heroX + heroW/2, heroY + heroH/2];
    const [ox, oy] = cardOffsets[d.key] ?? [200, -200];
    return {
      id: `label-${d.key}`, key: d.key,
      cardX: Math.round(Math.max(173, Math.min(PDF_W - 173, anc[0] + ox))),
      cardY: Math.round(Math.max(67,  Math.min(PDF_H - 67,  anc[1] + oy))),
      anchorX: undefined, anchorY: undefined,
      autoAnchor: true,
      title: d.title, lines: d.lines, color: d.color, visible: true,
    };
  });
  return { hero, foundation, truss, kpi, labels };
}

// ─── EditorState ↔ PDFVisualLayout ────────────────────────────────────────────
// EditorState uses PDF PIXELS; PDFVisualLayout uses fractions [0..1] of PDF page.
function stateToLayout(s: EditorState): PDFVisualLayout {
  const toFrac = (b: Block) => ({ x: b.x/PDF_W, y: b.y/PDF_H, w: b.w/PDF_W, h: b.h/PDF_H });
  const labels: PDFVisualLayout['labels'] = {};
  for (const l of s.labels) {
    labels[l.key] = {
      cardX:      l.cardX / PDF_W,
      cardY:      l.cardY / PDF_H,
      anchorX:    l.anchorX !== undefined ? l.anchorX / PDF_W : undefined,
      anchorY:    l.anchorY !== undefined ? l.anchorY / PDF_H : undefined,
      autoAnchor: l.autoAnchor,
      visible:    l.visible,
    };
  }
  return {
    v: 4,
    hero:       { ...toFrac(s.hero), zoom: s.hero.zoom, panX: s.hero.panX, panY: s.hero.panY },
    foundation: toFrac(s.foundation),
    truss:      toFrac(s.truss),
    kpi:        toFrac(s.kpi),
    labels,
  };
}

function layoutToState(layout: PDFVisualLayout, def: EditorState): EditorState {
  const v = layout.v ?? 0;
  // fractions → PDF px
  const fromFrac = (b: { x: number; y: number; w: number; h: number }) =>
    ({ x: Math.round(b.x*PDF_W), y: Math.round(b.y*PDF_H), w: Math.round(b.w*PDF_W), h: Math.round(b.h*PDF_H) });
  // v0/v1 stored raw PDF px, convert to fractions first
  const normFrac = (b: { x: number; y: number; w: number; h: number }) =>
    (v === 0 || v === 1) ? { x: b.x/PDF_W, y: b.y/PDF_H, w: b.w/PDF_W, h: b.h/PDF_H } : b;

  const heroFrac = normFrac(layout.hero);
  const hero: HeroBlock = { ...fromFrac(heroFrac), zoom: layout.hero.zoom ?? P1_HERO_ZOOM_DEF, panX: layout.hero.panX ?? 0, panY: layout.hero.panY ?? 0 };

  let foundation: Block, truss: Block, kpi: Block;
  if (v >= 4 && layout.foundation && layout.truss && layout.kpi) {
    foundation = fromFrac(layout.foundation);
    truss      = fromFrac(layout.truss);
    kpi        = fromFrac(layout.kpi);
  } else if ((v === 3 || v === 2 || v === 0 || v === 1) && layout.diagrams) {
    const dg = normFrac(layout.diagrams);
    const fW = dg.w * P1_FND_W_FRAC, fH = dg.h * P1_FND_H_FRAC;
    const bg = dg.h * P1_BGAP_FRAC, kH = dg.h * P1_KPI_H_FRAC;
    foundation = fromFrac({ x: dg.x,        y: dg.y,          w: fW,         h: fH });
    truss      = fromFrac({ x: dg.x + fW,   y: dg.y,          w: dg.w - fW,  h: fH });
    kpi        = fromFrac({ x: dg.x,        y: dg.y + fH + bg, w: dg.w,       h: kH });
  } else {
    foundation = def.foundation; truss = def.truss; kpi = def.kpi;
  }

  const labels = def.labels.map(l => {
    const ld = layout.labels?.[l.key];
    if (!ld) return l;
    if (v >= 4) {
      return {
        ...l,
        cardX:      Math.round((ld.cardX ?? 0.5) * PDF_W),
        cardY:      Math.round((ld.cardY ?? 0.5) * PDF_H),
        anchorX:    ld.anchorX !== undefined ? Math.round(ld.anchorX * PDF_W) : undefined,
        anchorY:    ld.anchorY !== undefined ? Math.round(ld.anchorY * PDF_H) : undefined,
        autoAnchor: ld.autoAnchor ?? true,
        visible:    ld.visible,
      };
    } else {
      const cx = (ld as any).cardCX ?? ld.cardX ?? 0.5;
      const cy = (ld as any).cardCY ?? ld.cardY ?? 0.5;
      return {
        ...l,
        cardX: Math.round(hero.x + cx * hero.w),
        cardY: Math.round(hero.y + cy * hero.h),
        anchorX: undefined, anchorY: undefined, autoAnchor: true,
        visible: ld.visible,
      };
    }
  });

  return { hero, foundation, truss, kpi, labels };
}

// ─── Cursor ───────────────────────────────────────────────────────────────────
function getCursor(hit: HitResult | null): string {
  if (!hit) return 'default';
  if (hit.kind === 'anchor') return 'crosshair';
  if (hit.kind === 'element') return 'move';
  const h = hit.handle!;
  if (h === 'nw' || h === 'se') return 'nwse-resize';
  if (h === 'ne' || h === 'sw') return 'nesw-resize';
  if (h === 'n' || h === 's') return 'ns-resize';
  return 'ew-resize';
}

// ─── Element labels for UI ────────────────────────────────────────────────────
const ELEMENT_LABELS: Record<string, string> = {
  hero:       '3D ангар',
  foundation: 'Схема фундамента',
  truss:      'Схема фермы',
  kpi:        'Строка KPI',
  'label-column': 'Сноска: Колонна', 'label-truss': 'Сноска: Ферма',
  'label-purlin': 'Сноска: Прогон', 'label-roof': 'Сноска: Кровля', 'label-wall': 'Сноска: Стена',
};

// ─── Component ────────────────────────────────────────────────────────────────
export default function PDFVisualEditor() {
  const hangarState  = useHangarStore.getState();
  const calc         = calculateStructure(hangarState);
  const { setPdfVisualEditorOpen, setPdfVisualLayout, pdfVisualLayout,
          customLabels, updateCustomLabels } = useHangarStore();

  const defaultState = getDefaultEditorState(hangarState);
  const [editorState, setEditorState] = useState<EditorState>(
    pdfVisualLayout ? layoutToState(pdfVisualLayout, defaultState) : defaultState
  );
  const [heroImg,    setHeroImg]    = useState<HTMLImageElement | null>(null);
  const [hovered,    setHovered]    = useState<string | null>(null);
  const [selected,   setSelected]   = useState<string | null>(null);
  const [dragState,  setDragState]  = useState<DragState | null>(null);
  const [showGrid,   setShowGrid]   = useState(false);
  const [cursor,     setCursor]     = useState('default');

  // ── Container size tracking (zoom is always derived, never user-controlled) ──
  const [containerSize, setContainerSize] = useState({ w: 780, h: 800 });
  const containerRef = useRef<HTMLDivElement>(null);

  // previewZoom: width-only — page fills the container width exactly.
  // The page extends below the visible area; the container scrolls vertically.
  const previewZoom = Math.max(0.15, containerSize.w / PDF_W);

  // Page anchored to top-left — no centering, matches PDF viewer behaviour
  const offsetX = 0;
  const offsetY = 0;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef  = useRef(editorState);
  const dragRef   = useRef(dragState);
  stateRef.current = editorState;
  dragRef.current  = dragState;

  // Capture hero image on mount using the SAME camera and pipeline as PDF export:
  //   1. computePdfCameraParams → same fixed camera formula as exportPDF
  //   2. captureSceneForPDF(1600×900) → same resolution as PDF's heroImg source
  //   3. buildCombinedHeroImage → same cinematic post-processing
  // This guarantees the editor preview shows exactly what the PDF hero block will look like.
  useEffect(() => {
    const cam = computePdfCameraParams(hangarState);
    captureSceneForPDF(1600, 900, cam.camX, cam.camY, cam.camZ, cam.tgtX, cam.tgtY, cam.tgtZ, cam.fov)
      .then(({ dataURL }) => {
        const src = dataURL || (() => {
          // Fallback: live viewport canvas cover-cropped to 16:9
          const c = document.querySelector('#canvas-container canvas') as HTMLCanvasElement | null;
          return c ? c.toDataURL('image/png') : '';
        })();
        if (!src) return;
        return buildCombinedHeroImage(src, hangarState, true);
      })
      .then(composited => {
        if (!composited) return;
        const img = new Image();
        img.onload = () => setHeroImg(img);
        img.src = composited;
      })
      .catch(e => { console.warn('[editor] heroImg capture failed:', e); });
  }, []);

  // ── Container resize → update size (previewZoom derives automatically) ──────
  useEffect(() => {
    const el = containerRef.current; if (!el) return;
    const obs = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setContainerSize({ w: width, h: height });
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Render
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    renderCanvas(
      canvas, editorState, heroImg, hangarState, calc, hovered, selected, showGrid,
      previewZoom, containerSize.w, offsetX, offsetY,
    );
  }, [editorState, heroImg, hovered, selected, showGrid, previewZoom, containerSize.w, offsetX, offsetY]);

  // Mouse coords: convert CSS px → PDF px, accounting for centered page offset
  const toPdfCoords = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    return { pdfX: (relX - offsetX) / previewZoom, pdfY: (relY - offsetY) / previewZoom };
  }, [previewZoom, offsetX, offsetY]);


  const onMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const { pdfX, pdfY } = toPdfCoords(e);
    const drag = dragRef.current;
    if (drag) {
      setEditorState(prev => applyDrag(prev, drag, pdfX, pdfY));
    } else {
      const state = stateRef.current;
      const anchorsMap = computeAnchorsPdfPx(hangarState, state.hero);
      const hit = hitTest(pdfX, pdfY, state, selected, anchorsMap);
      setHovered(hit ? hit.id : null);
      setCursor(getCursor(hit));
    }
  }, [selected, toPdfCoords, hangarState]);

  const onMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const { pdfX, pdfY } = toPdfCoords(e);
    const state = stateRef.current;
    const anchorsMap = computeAnchorsPdfPx(hangarState, state.hero);
    const hit = hitTest(pdfX, pdfY, state, selected, anchorsMap);
    if (!hit) { setSelected(null); return; }
    setSelected(hit.id);

    const el = getBlockBounds(hit.id, state);
    const drag: DragState = {
      id: hit.id, kind: hit.kind === 'handle' ? 'resize' : hit.kind === 'anchor' ? 'anchor' : 'move',
      handle: hit.handle,
      startPX: pdfX, startPY: pdfY,
      startEl: el || { x: 0, y: 0, w: 0, h: 0 },
    };
    if (hit.id.startsWith('label-')) {
      const l = state.labels.find(x => x.id === hit.id);
      if (l) {
        drag.startCardX = l.cardX; drag.startCardY = l.cardY;
        if (hit.kind === 'anchor') {
          const [aX, aY] = getEffectiveAnchorPx(l, anchorsMap);
          drag.startAnchorX = aX; drag.startAnchorY = aY;
        }
      }
    }
    setDragState(drag);
    e.preventDefault();
  }, [selected, toPdfCoords, hangarState]);

  const onMouseUp = useCallback(() => { setDragState(null); }, []);

  // Helpers
  const sel = selected ? editorState.labels.find(l => l.id === selected) : null;
  const selBlock = selected ? getBlockBounds(selected, editorState) : null;
  const mmFrom = (v: number) => Math.round(v * 210 / PDF_W);

  const adjustHeroZoom = (delta: number) =>
    setEditorState(s => ({ ...s, hero: { ...s.hero, zoom: Math.max(0.5, Math.min(4, s.hero.zoom + delta)) } }));
  const adjustHeroPan = (axis: 'panX'|'panY', delta: number) =>
    setEditorState(s => ({ ...s, hero: { ...s.hero, [axis]: Math.max(-1, Math.min(1, s.hero[axis] + delta)) } }));
  const centerHero = () =>
    setEditorState(s => ({ ...s, hero: { ...s.hero, panX: 0, panY: 0 } }));
  const toggleLabel = (key: string) =>
    setEditorState(s => ({ ...s, labels: s.labels.map(l => l.key === key ? { ...l, visible: !l.visible } : l) }));

  // Reset label anchor to auto
  const resetAnchorToAuto = (id: string) =>
    setEditorState(s => ({ ...s, labels: s.labels.map(l => l.id !== id ? l : {
      ...l, anchorX: undefined, anchorY: undefined, autoAnchor: true,
    })}));

  const applyToStore = () => {
    const layout = stateToLayout(editorState);
    // Build a Page1Layout snapshot just for the diagnostic — reuse the current editorState directly.
    const diagLayout: import('@/lib/pdfDraw').Page1Layout = {
      hero:       { x: editorState.hero.x, y: editorState.hero.y, w: editorState.hero.w, h: editorState.hero.h, zoom: editorState.hero.zoom, panX: editorState.hero.panX, panY: editorState.hero.panY },
      foundation: { x: editorState.foundation.x, y: editorState.foundation.y, w: editorState.foundation.w, h: editorState.foundation.h },
      truss:      { x: editorState.truss.x,       y: editorState.truss.y,       w: editorState.truss.w,       h: editorState.truss.h       },
      kpi:        { x: editorState.kpi.x,         y: editorState.kpi.y,         w: editorState.kpi.w,         h: editorState.kpi.h         },
      labels:     Object.fromEntries(editorState.labels.map(l => [l.key, { cardX: l.cardX, cardY: l.cardY, anchorX: l.anchorX, anchorY: l.anchorY, visible: l.visible }])),
    };
    logDiagnosticLayout('editor', diagLayout, undefined, undefined, { silent: false, layoutSource: 'SAVED' });
    setPdfVisualLayout(layout);
    setPdfVisualEditorOpen(false);
  };
  const resetLayout = () => {
    setPdfVisualLayout(null);
    setEditorState(defaultState);
  };
  // Always auto-save on close — so the PDF always matches what was last seen in the editor.
  // The user should use "Сбросить" to discard changes, not ✕.
  const close = applyToStore;

  // ─── Render UI ─────────────────────────────────────────────────────────────
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        background: '#111827', borderRadius: 12, overflow: 'hidden',
        display: 'flex', flexDirection: 'column',
        width: 1040, maxWidth: '99vw', maxHeight: '97vh',
        boxShadow: '0 25px 60px rgba(0,0,0,0.7)',
      }}>

        {/* Header */}
        <div style={{ padding: '10px 16px', background: '#0a1020', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ color: '#c8a84b', fontWeight: 700, fontSize: 15, flexShrink: 0 }}>Редактор КП — страница 1</span>
          <span style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11, flex: 1, minWidth: 0 }}>
            Тяните карточку → переместить · Тяните ⊕ → переместить якорь
          </span>

          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'rgba(255,255,255,0.6)', cursor: 'pointer', flexShrink: 0 }}>
            <input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)} style={{ accentColor: '#3b82f6' }} />
            Сетка
          </label>
          <button onClick={close} style={{ background: 'none', border: 'none', color: '#888', fontSize: 20, cursor: 'pointer', padding: '0 4px', flexShrink: 0 }}>✕</button>
        </div>

        {/* Body */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

          {/* Canvas preview — scrollable vertically; canvas height = full page at zoom */}
          <div
            ref={containerRef}
            style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', background: '#0d1525' }}
          >
            <canvas
              ref={canvasRef}
              style={{ cursor, display: 'block' }}
              onMouseMove={onMouseMove}
              onMouseDown={onMouseDown}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
            />
          </div>

          {/* Properties panel */}
          <div style={{
            width: 260, background: '#0f1a2e', borderLeft: '1px solid rgba(255,255,255,0.06)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
          }}>
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 14px' }}>

              {selected ? (
                <>
                  <div style={{ color: '#c8a84b', fontWeight: 700, fontSize: 12, marginBottom: 12 }}>
                    {ELEMENT_LABELS[selected] || selected}
                  </div>

                  {selBlock && (
                    <div style={{ marginBottom: 16 }}>
                      <PropRow label="X" value={`${mmFrom(selBlock.x)} мм`} />
                      <PropRow label="Y" value={`${mmFrom(selBlock.y)} мм`} />
                      <PropRow label="Ш" value={`${mmFrom(selBlock.w)} мм`} />
                      <PropRow label="В" value={`${mmFrom(selBlock.h)} мм`} />
                    </div>
                  )}

                  {/* Hero controls */}
                  {selected === 'hero' && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ color: '#7dd3fc', fontSize: 11, fontWeight: 700, marginBottom: 10,
                        padding: '6px 8px', background: 'rgba(59,130,246,0.1)', borderRadius: 5,
                        borderLeft: '2px solid #3b82f6' }}>
                        Слой модели ангара
                      </div>
                      <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 10, marginBottom: 8, lineHeight: 1.5 }}>
                        Управляйте масштабом и позицией 3D-модели внутри блока.
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                        <StepRow label={`Масштаб: ${editorState.hero.zoom.toFixed(2)}×`}
                          onMinus={() => adjustHeroZoom(-0.1)} onPlus={() => adjustHeroZoom(0.1)} />
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button onClick={() => adjustHeroZoom(-0.3)} style={{ ...btnSmall, flex: 1 }}>−−</button>
                          <button onClick={() => setEditorState(s => ({ ...s, hero: { ...s.hero, zoom: 1 } }))}
                            style={{ ...btnSmall, flex: 2 }}>×1</button>
                          <button onClick={() => adjustHeroZoom(0.3)} style={{ ...btnSmall, flex: 1 }}>++</button>
                        </div>
                        <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', margin: '2px 0' }} />
                        <StepRow label={`Сдвиг X: ${editorState.hero.panX.toFixed(2)}`}
                          onMinus={() => adjustHeroPan('panX', -0.1)} onPlus={() => adjustHeroPan('panX', 0.1)} />
                        <StepRow label={`Сдвиг Y: ${editorState.hero.panY.toFixed(2)}`}
                          onMinus={() => adjustHeroPan('panY', -0.1)} onPlus={() => adjustHeroPan('panY', 0.1)} />
                        <button onClick={centerHero} style={btnStyle('#1e3050')}>По центру (сбросить сдвиг)</button>
                      </div>
                    </div>
                  )}

                  {/* Label controls */}
                  {selected.startsWith('label-') && sel && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, marginBottom: 8 }}>Карточка (координаты страницы)</div>
                      <PropRow label="X" value={`${Math.round(sel.cardX)} px`} />
                      <PropRow label="Y" value={`${Math.round(sel.cardY)} px`} />

                      <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', margin: '10px 0 8px' }} />
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>Якорь</span>
                        <span style={{
                          fontSize: 10, padding: '2px 7px', borderRadius: 4,
                          background: sel.autoAnchor ? 'rgba(245,158,11,0.2)' : 'rgba(34,211,238,0.2)',
                          color: sel.autoAnchor ? '#f59e0b' : '#22d3ee', fontWeight: 700,
                        }}>
                          {sel.autoAnchor ? 'Авто' : 'Ручной'}
                        </span>
                      </div>
                      {!sel.autoAnchor && sel.anchorX !== undefined && sel.anchorY !== undefined && (
                        <>
                          <PropRow label="X" value={`${Math.round(sel.anchorX)} px`} />
                          <PropRow label="Y" value={`${Math.round(sel.anchorY)} px`} />
                        </>
                      )}
                      <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 10, marginTop: 6, marginBottom: 8, lineHeight: 1.5 }}>
                        {sel.autoAnchor
                          ? 'Тяните ⊕ на превью чтобы установить якорь вручную.'
                          : 'Якорь установлен вручную. Линия идёт точно в указанную точку.'}
                      </div>
                      {!sel.autoAnchor && (
                        <button onClick={() => resetAnchorToAuto(selected)} style={btnStyle('#1e3050')}>
                          Сбросить якорь к авто
                        </button>
                      )}

                      {/* Text editing */}
                      <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', margin: '10px 0 8px' }} />
                      <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, marginBottom: 6 }}>Текст сноски</div>
                      <div style={{ marginBottom: 6 }}>
                        <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, marginBottom: 3 }}>Заголовок</div>
                        <input
                          value={customLabels[sel.key]?.title ?? sel.title}
                          onChange={e => updateCustomLabels({ [sel.key]: {
                            title: e.target.value,
                            detail: customLabels[sel.key]?.detail ?? sel.lines.join('\n'),
                          }})}
                          style={{
                            width: '100%', boxSizing: 'border-box',
                            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: 5, color: '#fff', fontSize: 11, padding: '5px 8px', outline: 'none',
                          }}
                        />
                      </div>
                      <div>
                        <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, marginBottom: 3 }}>Описание (каждая строка — отдельная)</div>
                        <textarea
                          rows={3}
                          value={customLabels[sel.key]?.detail ?? sel.lines.join('\n')}
                          onChange={e => updateCustomLabels({ [sel.key]: {
                            title: customLabels[sel.key]?.title ?? sel.title,
                            detail: e.target.value,
                          }})}
                          style={{
                            width: '100%', boxSizing: 'border-box', resize: 'vertical',
                            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: 5, color: '#fff', fontSize: 11, padding: '5px 8px', outline: 'none',
                            fontFamily: 'inherit', lineHeight: 1.5,
                          }}
                        />
                        <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 9, marginTop: 3 }}>
                          Изменения отражаются в КП сразу.
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 12, lineHeight: 1.6 }}>
                  Кликните на элемент<br/>для редактирования
                </div>
              )}

              <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', margin: '16px 0' }} />

              {/* Labels visibility + text editing */}
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, marginBottom: 8 }}>Сноски</div>
              {editorState.labels.map(l => (
                <div key={l.key} style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: l.color, flexShrink: 0 }} />
                    {!l.autoAnchor && (
                      <span style={{ fontSize: 9, color: '#22d3ee', fontWeight: 700 }}>М</span>
                    )}
                    <button
                      onClick={() => toggleLabel(l.key)}
                      style={{ marginLeft: 'auto', fontSize: 10, padding: '2px 8px', borderRadius: 4, cursor: 'pointer', border: 'none',
                        background: l.visible ? 'rgba(59,130,246,0.25)' : 'rgba(255,255,255,0.08)',
                        color: l.visible ? '#3b82f6' : '#555' }}
                    >{l.visible ? 'Вкл' : 'Выкл'}</button>
                  </div>
                  <input
                    placeholder={l.title}
                    value={customLabels[l.key]?.title ?? ''}
                    onChange={e => updateCustomLabels({ [l.key]: {
                      title: e.target.value,
                      detail: customLabels[l.key]?.detail ?? l.lines.join('\n'),
                    }})}
                    style={{
                      width: '100%', boxSizing: 'border-box',
                      background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: 4, color: '#fff', fontSize: 10, padding: '3px 7px', outline: 'none',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Footer buttons */}
            <div style={{ padding: '12px 14px', borderTop: '1px solid rgba(255,255,255,0.07)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button onClick={applyToStore} style={btnStyle('#1a4a8a', '#3b82f6', '#fff', 700)}>
                Применить к КП
              </button>
              <button onClick={resetLayout} style={btnStyle('#1a2030')}>
                Сбросить к авто
              </button>
              <button onClick={close} style={btnStyle('#1a2030')}>
                Закрыть
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Mini UI helpers ──────────────────────────────────────────────────────────
function PropRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
      <span style={{ color: 'rgba(255,255,255,0.4)' }}>{label}</span>
      <span style={{ color: 'rgba(255,255,255,0.8)', fontFamily: 'monospace' }}>{value}</span>
    </div>
  );
}

function StepRow({ label, onMinus, onPlus }: { label: string; onMinus: () => void; onPlus: () => void }) {
  const btnS: React.CSSProperties = {
    width: 24, height: 24, border: '1px solid rgba(255,255,255,0.12)', borderRadius: 4,
    background: '#1e3050', color: '#fff', cursor: 'pointer', fontSize: 14, lineHeight: 1,
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <button onClick={onMinus} style={btnS}>−</button>
      <span style={{ flex: 1, fontSize: 10, color: 'rgba(255,255,255,0.6)', fontFamily: 'monospace' }}>{label}</span>
      <button onClick={onPlus} style={btnS}>+</button>
    </div>
  );
}

function btnStyle(bg: string, border?: string, color = 'rgba(255,255,255,0.7)', fontWeight = 400): React.CSSProperties {
  return {
    width: '100%', padding: '8px 12px', border: `1px solid ${border || 'rgba(255,255,255,0.1)'}`,
    borderRadius: 6, background: bg, color, fontSize: 12, cursor: 'pointer', fontWeight,
  };
}

const btnSmall: React.CSSProperties = {
  height: 22, border: '1px solid rgba(255,255,255,0.12)', borderRadius: 4,
  background: '#1e3050', color: 'rgba(255,255,255,0.8)', cursor: 'pointer', fontSize: 11,
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px',
};

const hdrBtn: React.CSSProperties = {
  height: 24, minWidth: 24, border: '1px solid rgba(255,255,255,0.15)', borderRadius: 4,
  background: '#1a2c4a', color: 'rgba(255,255,255,0.8)', cursor: 'pointer', fontSize: 13,
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 6px',
};
