// ── Shared PDF drawing utilities ─────────────────────────────────────────────
// Used by both TopToolbar (PDF export) and PDFVisualEditor (WYSIWYG preview).
import type { FoundationDim } from '../store/useHangarStore';

// ── Unit helpers ──────────────────────────────────────────────────────────────
export const PDF_W = 1600;
export const PDF_H = 2263;
export const pxPdf = (mm: number) => Math.round(mm * PDF_W / 210);

// ── Page 1 layout fractions (0..1 of page) ───────────────────────────────────
// Single source of truth for preview ↔ PDF 1:1 correspondence.
// Both PDFVisualEditor (preview) and buildProposalPages (PDF) derive all
// default block positions from these constants.
//
// Reference geometry (PDF px):
//   CW=1600, HEADER_H=px(17)=130, TITLE_GAP=px(6)=46, TITLE_H=px(42)=320
//   heroW=Math.round(CW*0.90)=1440, heroH=970 (+20% vs original 810)
//   FOOTER_H=px(15)=114
//   HERO_TOP = 130+46+320 = 496, HERO_BOT = 496+970 = 1466
//   DIAG_TOP = 1466+40 = 1506, DIAG_BOT = 2263-114 = 2149
//   DIAG_H = 2149-1506 = 643

/** page left/right margin as fraction of page width  (=80/1600) */
export const P1_MARGIN_F   = 80   / 1600;   // 0.0500
/** hero top Y as fraction of page height             (=496/2263) */
export const P1_HERO_Y_F   = 496  / 2263;   // 0.2192
/** hero left X = margin                              (=80/1600) */
export const P1_HERO_X_F   = 80   / 1600;   // 0.0500
/** hero width as fraction of page width              (=1440/1600) */
export const P1_HERO_W_F   = 1440 / 1600;   // 0.9000
/** hero height as fraction of page height (+20% from original 810px) (=970/2263) */
export const P1_HERO_H_F   = 970  / 2263;   // 0.4288

/** diagrams container top Y as fraction of page height (=1506/2263) */
export const P1_DIAG_Y_F   = 1506 / 2263;   // 0.6655
/** diagrams container left X = margin                (=80/1600) */
export const P1_DIAG_X_F   = 80   / 1600;   // 0.0500
/** diagrams container width = hero width             (=1440/1600) */
export const P1_DIAG_W_F   = 1440 / 1600;   // 0.9000
/** diagrams container height as fraction of page height (=643/2263) */
export const P1_DIAG_H_F   = 643  / 2263;   // 0.2841

/** default hero zoom (1.2 = subtle fill, no cropping of main structure) */
export const P1_HERO_ZOOM_DEF = 1.2;

// ── Individual diagram blocks as absolute PAGE fractions [0..1] ──────────────
// v:4 system: each block is positioned independently on the page (no shared container).
// Reference: diagrams area y=1506..2149 (h=643), x=80..1520 (w=1440) in PDF px
//   foundation row: h=477 (≈643×549/739), foundation col: w=475 (≈1440×0.33)
//   gap: 33px (≈643×38/739), kpi strip: h=132 (≈643×152/739)

/** foundation block — left ~33% of diagrams area */
export const P1_FND_X_F    = 80   / 1600;  // 0.0500  (= page left margin)
export const P1_FND_Y_F    = 1506 / 2263;  // 0.6655
export const P1_FND_W_F    = 475  / 1600;  // 0.2969  (≈ 1440 × 0.33)
export const P1_FND_H_F    = 477  / 2263;  // 0.2108  (≈ 643 × 549/739)
/** truss block — right ~67% of diagrams area */
export const P1_TRUSS_X_F  = 555  / 1600;  // 0.3469  (= 80 + 475)
export const P1_TRUSS_Y_F  = 1506 / 2263;  // 0.6655
export const P1_TRUSS_W_F  = 965  / 1600;  // 0.6031  (= 1440 - 475)
export const P1_TRUSS_H_F  = 477  / 2263;  // 0.2108
/** kpi strip — below foundation/truss, full width */
export const P1_KPI_X_F    = 80   / 1600;  // 0.0500
export const P1_KPI_Y_F    = 2016 / 2263;  // 0.8909  (= 1506 + 477 + 33)
export const P1_KPI_W_F    = 1440 / 1600;  // 0.9000
export const P1_KPI_H_F    = 132  / 2263;  // 0.0583  (≈ 643 × 152/739)
/** inner padding as fraction of block width (2.5%) */
export const P1_PAD_FRAC    = 0.025;

// Legacy constants kept for migration of v:0..3 layouts only:
export const P1_FND_H_FRAC  = 549 / 739;
export const P1_BGAP_FRAC   = 38  / 739;
export const P1_KPI_H_FRAC  = 152 / 739;
export const P1_FND_W_FRAC  = 0.33;

// ── Canvas rounded-rect path helper ──────────────────────────────────────────
export function canvasRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── Compute anchor page fractions from 3D geometry ────────────────────────────
// Returns page-fraction [0..1] positions for each callout label anchor,
// derived from 3D projection through the hero image + zoom/pan crop.
// Both editor (PV_W/PV_H) and PDF (CW/CH) multiply by page size to get pixels.
export function computeAnchorFractions(
  hs: { width: number; length: number; height: number; ridgeHeight: number; baySpacing: number | string },
  heroFrac: { x: number; y: number; w: number; h: number; zoom?: number; panX?: number; panY?: number },
): Record<string, [number, number]> {
  const HERO_W = 1600, HERO_H = 900;
  const lTopH  = hs.height + hs.ridgeHeight;
  const target: [number, number, number] = [0, lTopH / 2, 0];
  const sR   = Math.sqrt((hs.width/2)**2 + (lTopH/2)**2 + (hs.length/2)**2);
  const cDist = sR / Math.sin(0.65 * 22.5 * Math.PI / 180);
  const dM   = Math.sqrt(0.55**2 + 0.24**2 + 0.80**2);
  const cam: [number, number, number] = [
    target[0] + (0.55/dM)*cDist,
    target[1] + (0.24/dM)*cDist,
    target[2] + (0.80/dM)*cDist,
  ];
  const bS = hs.length / Math.max(1, Math.round(hs.length / (parseFloat(String(hs.baySpacing)) || 6)));

  const pts3D: Record<string, [number, number, number]> = {
    column: [-hs.width/2,           hs.height*0.50,               hs.length/2 - bS*0.3],
    truss:  [0,                      lTopH*0.98,                   Math.max(0, hs.length/2 - bS)],
    purlin: [-hs.width*0.30,         hs.height + hs.ridgeHeight*0.55, 0],
    roof:   [ hs.width*0.26,         hs.height + hs.ridgeHeight*0.52, hs.length*0.18],
    wall:   [ hs.width*0.28,         hs.height*0.48,               hs.length/2],
  };

  const zoom  = heroFrac.zoom ?? P1_HERO_ZOOM_DEF;
  const panX  = heroFrac.panX ?? 0;
  const panY  = heroFrac.panY ?? 0;
  const srcW  = 1 / zoom;
  const srcH  = 1 / zoom;
  const srcXBase = (1 - srcW) / 2;
  const srcYBase = (1 - srcH) / 2;
  const srcX  = Math.max(0, Math.min(srcXBase + panX * 0.25, 1 - srcW));
  const srcY  = Math.max(0, Math.min(srcYBase + panY * 0.25, 1 - srcH));

  const cx = heroFrac.x + heroFrac.w / 2;
  const cy = heroFrac.y + heroFrac.h / 2;

  const result: Record<string, [number, number]> = {};
  for (const [key, pt] of Object.entries(pts3D)) {
    const proj = project3D(pt, cam, target, 45, HERO_W, HERO_H);
    if (!proj) { result[key] = [cx, cy]; continue; }
    const hxf = proj[0] / HERO_W;
    const hyf = proj[1] / HERO_H;
    const rx  = Math.max(-0.05, Math.min(1.05, (hxf - srcX) / srcW));
    const ry  = Math.max(-0.05, Math.min(1.05, (hyf - srcY) / srcH));
    result[key] = [heroFrac.x + rx * heroFrac.w, heroFrac.y + ry * heroFrac.h];
  }
  return result;
}

// ── Truss layout geometry ─────────────────────────────────────────────────────
// Reduced margins (+40% effective drawing area) and larger fonts (+15%)
export function computeTrussLayout(span: number, ridgeH: number) {
  void span; void ridgeH;
  // Returns a VH/VW ratio for callers that pre-compute block height.
  // The actual drawing is fully pixel-based — see drawTrussOnCanvas.
  // ratio = 0.50 → ensures hero-image cap of 200px is hit for any span.
  const VW = 100, VH = 50;
  return { VW, VH, ML: 4, MR: 2, MT: 3, MB: 26, dW: 94, dH: 20 };
}

// ── Draw full truss scheme ────────────────────────────────────────────────────
// Fully pixel-based layout — ALL dimensions derived from bw / bh.
// No virtual coordinate system: 1 unit = 1 PDF pixel.
export function drawTrussOnCanvas(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, bw: number, bh: number,
  span: number, ridgeH: number, infillType: string,
  wallHeight: number,
  topChordSection = '120×8',
  bottomChordSection = '160×8',
  infillSection = '80×5',
  hangarType = 'gable',
  labelTop = 'ВП: труба',
  labelBottom = 'НП: труба',
  labelInfill = 'Заполнение: профиль',
  fontScale = 1.0,
  halfSegments = 4,
  centerStyle: 'single' | 'double' = 'single',
  centerGap = 0.12,
): void {
  ctx.save();

  // ── Background ───────────────────────────────────────────────────────────
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(5,12,25,0.97)';
  ctx.strokeStyle = 'rgba(59,130,246,0.27)'; ctx.lineWidth = 1;
  canvasRoundRect(ctx, bx, by, bw, bh, 8); ctx.fill(); ctx.stroke();
  ctx.shadowColor = 'transparent';

  // ── Clip to panel ────────────────────────────────────────────────────────
  ctx.beginPath(); ctx.rect(bx + 1, by + 1, bw - 2, bh - 2); ctx.clip();

  // ── Layout zones (all in actual pixels) ──────────────────────────────────
  // Title | truss geometry | dim line | legend rows
  const padL  = Math.round(bw * 0.050);   // left pad (h-dim label lives here)
  const padR  = Math.round(bw * 0.018);   // right pad
  const titH  = Math.round(bh * 0.082);   // title zone
  const legH  = Math.round(bh * 0.340);   // legend + dim zone at bottom
  const trssH = bh - titH - legH;         // truss geometry zone height
  const trssW = bw - padL - padR;         // truss geometry zone width
  const tX0   = bx + padL;
  const tX1   = tX0 + trssW;
  const midX  = (tX0 + tX1) / 2;
  const tTop  = by + titH;                // y of ridge (highest point)
  const tBot  = tTop + trssH;             // y of bottom chord

  // ── Title ────────────────────────────────────────────────────────────────
  const titSz = Math.max(14, Math.round(bh * 0.056));
  ctx.fillStyle = '#7dd3fc'; ctx.font = `bold ${titSz}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const titleText = hangarType === 'lean-to' ? 'СХЕМА ОДНОСКАТНОЙ ФЕРМЫ' : 'ПОПЕРЕЧНАЯ СХЕМА ФЕРМЫ';
  ctx.fillText(titleText, bx + bw / 2, by + titH * 0.55);

  // ── Truss geometry ───────────────────────────────────────────────────────
  const actualHalf = Math.max(2, Math.min(8, halfSegments));
  const panelCount = actualHalf * 2;
  const isGable    = hangarType !== 'lean-to';
  const isDouble   = isGable && centerStyle === 'double';
  const centerGapPx = isDouble ? Math.max(3, Math.round((centerGap / span) * trssW)) : 0;

  // Evenly-spaced panel nodes (used for chord drawing and lean-to infill)
  const topX: number[] = [], topY: number[] = [];
  for (let i = 0; i <= panelCount; i++) {
    const f = i / panelCount;
    topX.push(tX0 + f * trssW);
    topY.push(hangarType === 'lean-to' ? tTop + trssH * f : tTop + trssH * Math.abs(2 * f - 1));
  }

  // Gable helpers — half-truss node positions matching 3D geometry
  const gNodeX = (i: number, right: boolean): number => {
    const lx = tX0 + (i / actualHalf) * (trssW / 2 - centerGapPx / 2);
    return right ? tX1 - (lx - tX0) : lx;
  };
  // Y on gable V-chord at a given x
  const gTopY = (x: number): number =>
    tTop + trssH * Math.abs(2 * (x - tX0) / trssW - 1);

  const chordT = Math.max(2, Math.round(trssH * 0.048));
  const webT   = Math.max(1, Math.round(trssH * 0.028));
  const dotR   = Math.max(2, chordT * 0.52);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = webT;

  // ── Infill members ────────────────────────────────────────────────────────
  if (infillType === 'triangle') {
    if (!isGable) {
      // Lean-to: verticals + alternating diagonals (unchanged)
      ctx.strokeStyle = '#64748b'; ctx.globalAlpha = 1;
      for (let i = 1; i < panelCount; i++) {
        if (topY[i] < tBot - 1) {
          ctx.beginPath(); ctx.moveTo(topX[i], topY[i]); ctx.lineTo(topX[i], tBot); ctx.stroke();
        }
      }
      ctx.strokeStyle = '#60a5fa'; ctx.globalAlpha = 0.9;
      for (let i = 0; i < panelCount; i++) {
        if (i % 2 === 0) {
          if (topY[i + 1] < tBot - 1) {
            ctx.beginPath(); ctx.moveTo(topX[i], tBot); ctx.lineTo(topX[i + 1], topY[i + 1]); ctx.stroke();
          }
        } else {
          if (topY[i] < tBot - 1) {
            ctx.beginPath(); ctx.moveTo(topX[i], topY[i]); ctx.lineTo(topX[i + 1], tBot); ctx.stroke();
          }
        }
      }
    } else {
      // ── Gable triangle — two explicit half-trusses ───────────────────────
      // Diagonals — left half
      ctx.strokeStyle = '#60a5fa'; ctx.globalAlpha = 0.9;
      for (let i = 0; i < actualHalf; i++) {
        const xA = gNodeX(i, false), xB = gNodeX(i + 1, false);
        if (i % 2 === 0) {
          ctx.beginPath(); ctx.moveTo(xA, tBot); ctx.lineTo(xB, gTopY(xB)); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.moveTo(xA, gTopY(xA)); ctx.lineTo(xB, tBot); ctx.stroke();
        }
      }
      // Diagonals — right half (mirror)
      for (let i = 0; i < actualHalf; i++) {
        const xA = gNodeX(i, true), xB = gNodeX(i + 1, true); // xA > xB
        if (i % 2 === 0) {
          ctx.beginPath(); ctx.moveTo(xB, tBot); ctx.lineTo(xA, gTopY(xA)); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.moveTo(xB, gTopY(xB)); ctx.lineTo(xA, tBot); ctx.stroke();
        }
      }
      // Verticals — inner nodes (skip eave=0 and centre post=actualHalf)
      ctx.strokeStyle = '#64748b'; ctx.globalAlpha = 1;
      for (let i = 1; i < actualHalf; i++) {
        const xL = gNodeX(i, false), xR = gNodeX(i, true);
        ctx.beginPath(); ctx.moveTo(xL, tBot); ctx.lineTo(xL, gTopY(xL)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xR, tBot); ctx.lineTo(xR, gTopY(xR)); ctx.stroke();
      }
      // Centre post(s)
      if (isDouble) {
        const xL = gNodeX(actualHalf, false), xR = gNodeX(actualHalf, true);
        ctx.beginPath(); ctx.moveTo(xL, tBot); ctx.lineTo(xL, gTopY(xL)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xR, tBot); ctx.lineTo(xR, gTopY(xR)); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(midX, tBot); ctx.lineTo(midX, tTop); ctx.stroke();
      }
    }
  } else if (infillType === 'rhombus') {
    ctx.strokeStyle = '#60a5fa'; ctx.globalAlpha = 0.9;
    if (!isGable) {
      // Lean-to rhombus (unchanged)
      for (let i = 0; i < panelCount; i++) {
        const tmx = (topX[i] + topX[i+1]) / 2, tmy = (topY[i] + topY[i+1]) / 2;
        ctx.beginPath(); ctx.moveTo(topX[i],   tBot); ctx.lineTo(tmx, tmy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(topX[i+1], tBot); ctx.lineTo(tmx, tmy); ctx.stroke();
      }
    } else {
      // ── Gable rhombus — two explicit half-trusses ────────────────────────
      // Left half
      for (let i = 0; i < actualHalf; i++) {
        const xA = gNodeX(i, false), xB = gNodeX(i + 1, false);
        const mx = (xA + xB) / 2, my = gTopY(mx);
        ctx.beginPath(); ctx.moveTo(xA, tBot); ctx.lineTo(mx, my); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xB, tBot); ctx.lineTo(mx, my); ctx.stroke();
      }
      // Right half (mirror)
      for (let i = 0; i < actualHalf; i++) {
        const xA = gNodeX(i, true), xB = gNodeX(i + 1, true);
        const mx = (xA + xB) / 2, my = gTopY(mx);
        ctx.beginPath(); ctx.moveTo(xA, tBot); ctx.lineTo(mx, my); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xB, tBot); ctx.lineTo(mx, my); ctx.stroke();
      }
      // Centre post(s)
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = webT; ctx.globalAlpha = 1;
      if (isDouble) {
        const xL = gNodeX(actualHalf, false), xR = gNodeX(actualHalf, true);
        ctx.beginPath(); ctx.moveTo(xL, tBot); ctx.lineTo(xL, gTopY(xL)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xR, tBot); ctx.lineTo(xR, gTopY(xR)); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(midX, tBot); ctx.lineTo(midX, tTop); ctx.stroke();
      }
    }
  } else {
    // Cross infill (unchanged)
    ctx.strokeStyle = '#60a5fa'; ctx.globalAlpha = 0.85;
    for (let i = 0; i < panelCount; i++) {
      ctx.beginPath(); ctx.moveTo(topX[i], tBot); ctx.lineTo(topX[i+1], topY[i+1]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(topX[i], topY[i]); ctx.lineTo(topX[i+1], tBot); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Bottom chord
  ctx.strokeStyle = '#2563eb'; ctx.lineWidth = chordT;
  ctx.beginPath(); ctx.moveTo(tX0, tBot); ctx.lineTo(tX1, tBot); ctx.stroke();

  // Top chord (continuous V for gable, slope for lean-to)
  ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = chordT;
  ctx.beginPath();
  for (let i = 0; i <= panelCount; i++) {
    if (i === 0) ctx.moveTo(topX[i], topY[i]); else ctx.lineTo(topX[i], topY[i]);
  }
  ctx.stroke();

  // ── Joint dots ────────────────────────────────────────────────────────────
  ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = Math.max(1, chordT * 0.25);
  if (!isGable || infillType === 'cross') {
    // Lean-to or cross: regular evenly-spaced dots
    for (let i = 1; i < panelCount; i++) {
      if (topY[i] < tBot - 1) {
        ctx.beginPath(); ctx.arc(topX[i], topY[i], dotR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(topX[i], tBot, dotR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  } else {
    // Gable triangle or rhombus: dots at half-truss node positions
    for (let i = 1; i <= actualHalf; i++) {
      for (const right of [false, true]) {
        if (right && i === actualHalf && !isDouble) continue; // single post — drawn once at midX
        const xN = right ? gNodeX(i, true) : gNodeX(i, false);
        ctx.beginPath(); ctx.arc(xN, gTopY(xN), dotR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(xN, tBot,       dotR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    // For rhombus: also draw midpoint top dots
    if (infillType === 'rhombus') {
      for (let i = 0; i < actualHalf; i++) {
        for (const right of [false, true]) {
          const xA = gNodeX(i, right), xB = gNodeX(i + 1, right);
          const mx = (xA + xB) / 2;
          ctx.beginPath(); ctx.arc(mx, gTopY(mx), dotR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
    }
  }
  // Eave dots (larger)
  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath(); ctx.arc(tX0, tBot, dotR * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(tX1, tBot, dotR * 1.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Ridge dot
  ctx.fillStyle = '#1d4ed8';
  const ridgeDotX = hangarType === 'lean-to' ? tX0 : midX;
  ctx.beginPath(); ctx.arc(ridgeDotX, tTop, dotR * 1.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // ── Height dimension — left side ─────────────────────────────────────────
  const dimXL = tX0 - Math.round(bw * 0.026);
  const tick   = Math.round(bh * 0.006);
  const dimLW  = Math.max(1, Math.round(bh * 0.003));
  ctx.strokeStyle = '#475569'; ctx.lineWidth = dimLW; ctx.globalAlpha = 0.75;
  ctx.setLineDash([Math.round(bh * 0.009), Math.round(bh * 0.009)]);
  ctx.beginPath(); ctx.moveTo(dimXL, tTop); ctx.lineTo(dimXL, tBot); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(dimXL - tick, tTop); ctx.lineTo(dimXL + tick, tTop);
  ctx.moveTo(dimXL - tick, tBot); ctx.lineTo(dimXL + tick, tBot);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.save();
  const hlx = dimXL - Math.round(bw * 0.013);
  ctx.translate(hlx, (tTop + tBot) / 2); ctx.rotate(-Math.PI / 2);
  const hSz = Math.max(13, Math.round(bh * 0.042));
  ctx.fillStyle = '#cbd5e1'; ctx.font = `bold ${hSz}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`h = ${ridgeH} м`, 0, 0);
  ctx.restore();

  // ── Span dimension — bottom ──────────────────────────────────────────────
  const dimYB = tBot + Math.round(bh * 0.020);
  ctx.strokeStyle = '#475569'; ctx.lineWidth = dimLW; ctx.globalAlpha = 0.75;
  ctx.setLineDash([Math.round(bh * 0.009), Math.round(bh * 0.009)]);
  ctx.beginPath(); ctx.moveTo(tX0, dimYB); ctx.lineTo(tX1, dimYB); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(tX0, dimYB - tick); ctx.lineTo(tX0, dimYB + tick);
  ctx.moveTo(tX1, dimYB - tick); ctx.lineTo(tX1, dimYB + tick);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const spanSz = Math.max(13, Math.round(bh * 0.044));
  const infoSz = Math.max(13, Math.round(bh * 0.040));
  ctx.fillStyle = '#e2e8f0'; ctx.font = `bold ${spanSz}px monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(`Пролёт: ${span} м`, midX, dimYB + Math.round(bh * 0.006));
  ctx.fillStyle = '#94a3b8'; ctx.font = `bold ${infoSz}px Arial`;
  ctx.textBaseline = 'top';
  ctx.fillText(
    `h фермы: ${ridgeH} м · до карниза: ${wallHeight} м`,
    midX, dimYB + spanSz + Math.round(bh * 0.009),
  );

  // ── Legend rows ──────────────────────────────────────────────────────────
  const legSz  = Math.max(12, Math.round(bh * 0.040 * fontScale));
  const bullet = Math.max(3, Math.round(bh * 0.013));
  const legX   = tX0 + Math.round(bw * 0.065);
  const legY0  = dimYB + spanSz + infoSz + Math.round(bh * 0.030);
  const legSpc = Math.max(legSz + 6, Math.round(bh * 0.060 * fontScale));
  const ar     = Math.max(3, Math.round(bh * 0.008));

  function drawLegRow(
    ly: number, color: string, arwX: number, arwY: number, label: string,
  ) {
    const bxl = legX - Math.round(bullet * 0.9);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(bxl, ly, bullet, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2e8f0'; ctx.font = `bold ${legSz}px Arial`;
    ctx.textAlign = 'start'; ctx.textBaseline = 'middle';
    ctx.fillText(label, legX + bullet + 3, ly);
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, Math.round(bh * 0.002));
    ctx.globalAlpha = 0.40; ctx.setLineDash([bh * 0.005, bh * 0.008]);
    ctx.beginPath();
    ctx.moveTo(bxl, ly); ctx.lineTo(bxl, arwY); ctx.lineTo(arwX, arwY);
    ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.fillStyle = color; ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(arwX, arwY);
    ctx.lineTo(arwX + ar, arwY - ar * 0.6);
    ctx.lineTo(arwX + ar, arwY + ar * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }

  const topChordY  = topY[Math.floor(panelCount * 3 / 4)] ?? tTop;
  drawLegRow(legY0,           '#60a5fa', tX1 - Math.round(bw * 0.022), topChordY,          `${labelTop} ${topChordSection} мм`);
  drawLegRow(legY0 + legSpc,  '#3b82f6', midX,                          tBot,               `${labelBottom} ${bottomChordSection} мм`);
  drawLegRow(legY0 + legSpc*2,'#64748b', tX0 + Math.round(trssW * 0.70),(tTop + tBot) / 2, `${labelInfill} ${infillSection} мм`);

  ctx.restore();
}

// ── Draw foundation cross-section ─────────────────────────────────────────────
// Fully pixel-based — all dimensions derived from bw / bh.
export function drawFoundationOnCanvas(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, bw: number, bh: number,
  dims: FoundationDim[],
  concreteMark: string, hasRebar: boolean,
): void {
  const getDim = (id: string, fallback: number): FoundationDim =>
    dims.find(d => d.id === id) ?? { id, label: id, value: fallback, visible: true, step: 10 };

  const dConcrete = getDim('concrete', 300);
  const dBaseSize = getDim('baseSize', 600);
  const dHoleDiam = getDim('holeDiam', 400);
  const dDepth    = getDim('depth',    1500);

  const concrete = dConcrete.value;
  const baseSize = dBaseSize.value;
  const holeDiam = dHoleDiam.value;
  const depth    = dDepth.value;

  ctx.save();

  // ── Background ───────────────────────────────────────────────────────────
  ctx.fillStyle = 'rgba(6,14,28,0.95)';
  ctx.strokeStyle = 'rgba(59,130,246,0.3)'; ctx.lineWidth = 1;
  canvasRoundRect(ctx, bx, by, bw, bh, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.rect(bx + 1, by + 1, bw - 2, bh - 2); ctx.clip();

  // ── Layout zones ─────────────────────────────────────────────────────────
  const ipad = Math.round(Math.min(bw, bh) * 0.044);
  const hdrH = Math.round(bh * 0.186);
  const geoY = by + hdrH;
  const geoH = bh - hdrH - ipad;
  const cx   = bx + bw / 2;

  // ── Header ───────────────────────────────────────────────────────────────
  const titSz  = Math.max(14, Math.round(bh * 0.066));
  const markSz = Math.max(12, Math.round(bh * 0.054));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dd3fc'; ctx.font = `bold ${titSz}px Arial`;
  ctx.fillText('СХЕМА ФУНДАМЕНТА', cx, by + hdrH * 0.28);
  ctx.fillStyle = '#94a3b8'; ctx.font = `${markSz}px Arial`;
  ctx.fillText(`Бетон ${concreteMark}`, cx, by + hdrH * 0.64);
  if (hasRebar) {
    ctx.fillText('армированный', cx, by + hdrH * 0.90);
  }

  // ── Geometry ─────────────────────────────────────────────────────────────
  const holeFrac  = Math.min(1, Math.max(0, (holeDiam - 100) / 900));
  const thickFrac = Math.min(1, Math.max(0, (concrete  -  50) / 950));

  const holeW     = Math.round(bw * (0.20 + holeFrac * 0.22));
  const eH        = Math.round(holeW * 0.26);               // ellipse semi-height (perspective)
  const padH      = Math.round(geoH * (0.10 + thickFrac * 0.13));
  const holeDepth = Math.round(geoH * 0.45);                // reduced so bottom ellipse stays inside clip

  const colW    = Math.round(holeW * 0.36);
  const gndY    = geoY + Math.round(geoH * 0.44);           // ground lowered
  const colTopY = geoY + Math.round(geoH * 0.08);
  const colH    = gndY - colTopY;

  const holeBotY = gndY + holeDepth;
  const padTopY  = holeBotY - padH;

  const lw    = Math.max(1.5, Math.round(bw * 0.006));
  const ldrW  = Math.max(0.8, Math.round(bw * 0.002));
  const dimSz = Math.max(10, Math.round(bh * 0.054));

  // ── Column above ground ───────────────────────────────────────────────────
  ctx.fillStyle = 'rgba(148,163,184,0.13)';
  ctx.fillRect(cx - colW / 2, colTopY, colW, colH);
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = lw;
  ctx.strokeRect(cx - colW / 2, colTopY, colW, colH);
  const colFSz = Math.max(9, Math.round(bh * 0.032));
  ctx.fillStyle = '#94a3b8'; ctx.font = `${colFSz}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(cx, colTopY + colH * 0.5); ctx.rotate(-Math.PI / 2);
  ctx.fillText('КОЛОННА', 0, 0);
  ctx.restore();

  // ── Soil fill inside bore ─────────────────────────────────────────────────
  ctx.fillStyle = 'rgba(22, 38, 58, 0.72)';
  ctx.fillRect(cx - holeW / 2, gndY, holeW, holeDepth);

  // ── Bore walls ────────────────────────────────────────────────────────────
  ctx.strokeStyle = '#4a6480'; ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(cx - holeW / 2, gndY); ctx.lineTo(cx - holeW / 2, holeBotY);
  ctx.moveTo(cx + holeW / 2, gndY); ctx.lineTo(cx + holeW / 2, holeBotY);
  ctx.stroke();

  // ── Bottom half-ellipse (closed bottom) ──────────────────────────────────
  ctx.strokeStyle = '#4a6480'; ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.ellipse(cx, holeBotY, holeW / 2, eH / 2, 0, 0, Math.PI);
  ctx.stroke();
  // fill below the bottom to mask the soil rect corners
  ctx.fillStyle = 'rgba(6,14,28,0.95)';
  ctx.beginPath();
  ctx.ellipse(cx, holeBotY, holeW / 2, eH / 2, 0, 0, Math.PI);
  ctx.fill();

  // ── Concrete pad at bottom ────────────────────────────────────────────────
  ctx.fillStyle = 'rgba(59,130,246,0.20)';
  ctx.fillRect(cx - holeW / 2 + lw, padTopY, holeW - lw * 2, padH);
  // pad bottom ellipse fill
  ctx.beginPath();
  ctx.ellipse(cx, holeBotY, holeW / 2 - lw, eH / 2 - lw * 0.5, 0, 0, Math.PI);
  ctx.fillStyle = 'rgba(59,130,246,0.20)';
  ctx.fill();
  // pad top separator line
  ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(cx - holeW / 2 + lw, padTopY);
  ctx.lineTo(cx + holeW / 2 - lw, padTopY);
  ctx.stroke();

  // ── Rebar in pad ──────────────────────────────────────────────────────────
  if (hasRebar) {
    const rbIx = Math.round(holeW * 0.16);
    const rbY  = padTopY + padH * 0.42;
    const rbDt = Math.max(2, Math.round(bw * 0.007));
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = Math.max(1, Math.round(bw * 0.003));
    ctx.beginPath();
    ctx.moveTo(cx - holeW / 2 + rbIx, rbY);
    ctx.lineTo(cx + holeW / 2 - rbIx, rbY);
    ctx.stroke();
    ctx.fillStyle = '#60a5fa';
    [cx - holeW / 2 + rbIx, cx + holeW / 2 - rbIx].forEach(rx => {
      ctx.beginPath(); ctx.arc(rx, rbY, rbDt, 0, Math.PI * 2); ctx.fill();
    });
  }

  // ── Column continuation inside bore (dashed) ─────────────────────────────
  ctx.strokeStyle = '#7a8fa8'; ctx.lineWidth = lw * 0.65;
  ctx.setLineDash([Math.round(bw * 0.014), Math.round(bw * 0.007)]);
  ctx.strokeRect(cx - colW / 2, gndY + eH * 0.1, colW, padTopY - gndY - eH * 0.1);
  ctx.setLineDash([]);

  // ── Top ellipse (opening at ground level) ────────────────────────────────
  ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.ellipse(cx, gndY, holeW / 2, eH / 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Re-fill upper half of ellipse with "above ground" color so walls don't poke through
  ctx.fillStyle = 'rgba(6,14,28,0.95)';
  ctx.beginPath();
  ctx.ellipse(cx, gndY, holeW / 2 - lw * 0.5, eH / 2 - lw * 0.5, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // ── Ground line ───────────────────────────────────────────────────────────
  const glx0 = bx + ipad;
  const glx1 = bx + bw - ipad;
  ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = Math.max(1.5, Math.round(bw * 0.005));
  ctx.beginPath(); ctx.moveTo(glx0, gndY); ctx.lineTo(glx1, gndY); ctx.stroke();
  const hStep = (glx1 - glx0) / 8;
  ctx.strokeStyle = '#475569'; ctx.lineWidth = Math.max(0.8, Math.round(bw * 0.002));
  for (let i = 0; i <= 7; i++) {
    const hx = glx0 + i * hStep;
    ctx.beginPath();
    ctx.moveTo(hx, gndY);
    ctx.lineTo(hx - Math.round(bh * 0.020), gndY + Math.round(bh * 0.028));
    ctx.stroke();
  }
  const gndSz = Math.max(9, Math.round(bh * 0.032));
  ctx.fillStyle = '#64748b'; ctx.font = `${gndSz}px Arial`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('Грунт', glx0, gndY + Math.round(bh * 0.005));

  // ── Dim: DEPTH — vertical line right of hole, text right-aligned ─────────
  {
    const tk      = Math.round(bw * 0.012);
    const vdX     = cx + Math.round(holeW / 2) + Math.round(bw * 0.055);
    const midY    = Math.round((gndY + holeBotY) / 2);
    const txtX    = bx + bw - ipad - 3;
    const lnColor = '#60a5fa';
    // vertical line gndY → holeBotY
    ctx.strokeStyle = lnColor; ctx.lineWidth = Math.max(1.5, ldrW);
    ctx.beginPath(); ctx.moveTo(vdX, gndY); ctx.lineTo(vdX, holeBotY); ctx.stroke();
    // tick marks at top and bottom
    ctx.lineWidth = Math.max(1, ldrW);
    ctx.beginPath();
    ctx.moveTo(vdX - tk, gndY);     ctx.lineTo(vdX + tk, gndY);
    ctx.moveTo(vdX - tk, holeBotY); ctx.lineTo(vdX + tk, holeBotY);
    ctx.stroke();
    // horizontal shelf from line to right edge at mid
    ctx.strokeStyle = '#475569'; ctx.lineWidth = Math.max(0.8, ldrW * 0.8);
    ctx.setLineDash([Math.round(bw * 0.012), Math.round(bw * 0.006)]);
    ctx.beginPath(); ctx.moveTo(vdX, midY); ctx.lineTo(txtX, midY); ctx.stroke();
    ctx.setLineDash([]);
    // value  (e.g. "1500 мм")
    ctx.fillStyle = '#e2e8f0'; ctx.font = `bold ${dimSz}px Arial`;
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText(`${depth} мм`, txtX, midY - Math.round(bh * 0.003));
    // sub-label  (e.g. "Глубина")
    ctx.font = `${Math.round(dimSz * 0.84)}px Arial`;
    ctx.fillStyle = '#94a3b8'; ctx.textBaseline = 'top';
    ctx.fillText(dDepth.label, txtX, midY + Math.round(bh * 0.003));
  }

  // ── Dim: BASE SIZE — leader left from left hole wall ──────────────────────
  if (dBaseSize.visible) {
    const ancY     = padTopY + Math.round(padH * 0.35);
    const diagDX   = -Math.round(bw * 0.038);
    const shelfX   = bx + ipad + 4;
    const shelfY   = ancY - Math.round(geoH * 0.028);
    const dotR     = Math.max(2, Math.round(bw * 0.005));
    // line: dot → diagonal → shelf
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = ldrW;
    ctx.beginPath();
    ctx.moveTo(cx - holeW / 2, ancY);
    ctx.lineTo(cx - holeW / 2 + diagDX, shelfY);
    ctx.lineTo(shelfX, shelfY);
    ctx.stroke();
    // dot
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(cx - holeW / 2, ancY, dotR, 0, Math.PI * 2); ctx.fill();
    // value "600 мм"
    ctx.font = `bold ${dimSz}px Arial`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(`${baseSize} мм`, shelfX, shelfY - Math.round(bh * 0.002));
    // sub-label line1 "Размер" — shifted lower than the value
    const subSz   = Math.round(dimSz * 0.83);
    const subOffY = 6;   // 6px gap below shelf line
    ctx.font = `${subSz}px Arial`;
    ctx.fillStyle = '#94a3b8'; ctx.textBaseline = 'top';
    ctx.fillText('Размер',    shelfX, shelfY + subOffY);
    // sub-label line2 "основания"
    ctx.fillText('основания', shelfX, shelfY + subOffY + subSz + Math.round(bh * 0.006));
  }

  ctx.restore();
}

// ── 3D → 2D projection (replicates THREE.js PerspectiveCamera math) ──────────
export function project3D(
  pt: [number, number, number],
  camPos: [number, number, number],
  target: [number, number, number],
  fovDeg: number,
  W: number, H: number,
): [number, number] | null {
  let fx = target[0]-camPos[0], fy = target[1]-camPos[1], fz = target[2]-camPos[2];
  const fl = Math.sqrt(fx*fx + fy*fy + fz*fz);
  fx /= fl; fy /= fl; fz /= fl;
  let rx = fz, ry = 0, rz = -fx;
  const rl = Math.sqrt(rx*rx + ry*ry + rz*rz);
  rx /= rl; ry /= rl; rz /= rl;
  const ux = fy*rz - fz*ry;
  const uy = fz*rx - fx*rz;
  const uz = fx*ry - fy*rx;
  const dx = pt[0]-camPos[0], dy = pt[1]-camPos[1], dz = pt[2]-camPos[2];
  const cx = rx*dx + ry*dy + rz*dz;
  const cy = ux*dx + uy*dy + uz*dz;
  const cz = fx*dx + fy*dy + fz*dz;
  if (cz <= 0.01) return null;
  const tanHalf = Math.tan(fovDeg * Math.PI / 360);
  const aspect  = W / H;
  const ndcX =  cx / (cz * tanHalf * aspect);
  const ndcY =  cy / (cz * tanHalf);
  const sx = (ndcX + 1) / 2 * W;
  const sy = (1 - ndcY) / 2 * H;
  return [sx, sy];
}

// ─────────────────────────────────────────────────────────────────────────────
// UNIFIED PAGE-1 RENDERER
// Both PDFVisualEditor (preview) and buildProposalPages (PDF export) call
// drawPage1() through this module.  All coordinates are in PDF pixels
// (1600 × 2263 = A4 portrait at 96 dpi-equivalent).
//
// Callers set up the canvas and ctx.scale BEFORE calling drawPage1:
//   • Preview:  ctx.scale(S * dpr, S * dpr)  where S = PV_W / PDF_W ≈ 0.30
//   • PDF:      no additional scale  (canvas is already 1600 × 2263)
//
// This guarantees preview === PDF by construction — there is only one
// rendering code-path.
// ─────────────────────────────────────────────────────────────────────────────

// ── Shared cover-crop + zoom/pan helper ───────────────────────────────────────
// Computes drawImage source rectangle so that:
//   1. Source is cover-cropped to match dest AR (no distortion)
//   2. Editor zoom/pan is applied within that normalised region
// Identical for any source resolution → preview === PDF.
export function heroCropParams(
  imgW: number, imgH: number,
  destW: number, destH: number,
  zoom: number, panX: number, panY: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const destAR = destW / destH;
  const srcAR  = imgW / imgH;
  let coverW: number, coverH: number, coverX: number, coverY: number;
  if (srcAR > destAR) {
    coverH = imgH; coverW = imgH * destAR;
    coverX = (imgW - coverW) / 2; coverY = 0;
  } else {
    coverW = imgW; coverH = imgW / destAR;
    coverX = 0; coverY = (imgH - coverH) / 2;
  }
  const sw = coverW / zoom;
  const sh = coverH / zoom;
  const sx = Math.max(coverX, Math.min(coverX + coverW - sw,
    coverX + (coverW - sw) / 2 + panX * coverW * 0.25));
  const sy = Math.max(coverY, Math.min(coverY + coverH - sh,
    coverY + (coverH - sh) / 2 + panY * coverH * 0.25));
  return { sx, sy, sw, sh };
}

// ── resolveHeroImagePlacement ─────────────────────────────────────────────────
// Single helper used by BOTH the editor preview and PDF export to compute
// exactly how the hero image is positioned inside heroRect.
// Returns the full drawImage parameters plus human-readable fractions.
export interface HeroImagePlacement {
  // Source image info
  imgW: number; imgH: number;
  // Cover-crop region within the source (before zoom/pan)
  coverX: number; coverY: number; coverW: number; coverH: number;
  // Actual drawImage source rect (after zoom/pan)
  sx: number; sy: number; sw: number; sh: number;
  // Dest rect on the page canvas
  destX: number; destY: number; destW: number; destH: number;
  // Pan/zoom applied
  zoom: number; panX: number; panY: number;
  // Normalised fractions (for cross-resolution comparison)
  normX: number; normY: number; normW: number; normH: number;
}

export function resolveHeroImagePlacement(
  heroRect: { x: number; y: number; w: number; h: number; zoom: number; panX: number; panY: number },
  imgW: number,
  imgH: number,
): HeroImagePlacement {
  const { x: destX, y: destY, w: destW, h: destH, zoom, panX, panY } = heroRect;
  const { sx, sy, sw, sh } = heroCropParams(imgW, imgH, destW, destH, zoom, panX, panY);

  // Cover region (used to compute normalised fractions, independent of image resolution)
  const destAR = destW / destH;
  const srcAR  = imgW / imgH;
  let coverW: number, coverH: number, coverX: number, coverY: number;
  if (srcAR > destAR) {
    coverH = imgH; coverW = imgH * destAR; coverX = (imgW - coverW) / 2; coverY = 0;
  } else {
    coverW = imgW; coverH = imgW / destAR; coverX = 0; coverY = (imgH - coverH) / 2;
  }

  // Normalised: where in the 16:9 source does the visible crop start/end?
  const normX = (sx - coverX) / coverW;
  const normY = (sy - coverY) / coverH;
  const normW = sw / coverW;
  const normH = sh / coverH;

  return { imgW, imgH, coverX, coverY, coverW, coverH, sx, sy, sw, sh,
           destX, destY, destW, destH, zoom, panX, panY, normX, normY, normW, normH };
}

// ── buildCombinedHeroImage ────────────────────────────────────────────────────
// Composites the 3D scene into a cinematic 1600×900 hero image.
// Used by BOTH PDF export (TopToolbar) and editor preview (PDFVisualEditor)
// so that both paths show identical image content inside the hero block.
//
// skipDiagramOverlays=true  → truss/foundation drawn separately on the PDF page
// skipDiagramOverlays=false → overlay diagrams are burned into the hero image
export async function buildCombinedHeroImage(
  sceneBase64: string,
  state: any,
  skipDiagramOverlays = false,
): Promise<string> {
  const OUT_W = 3200, OUT_H = 1800;
  const canvas = document.createElement('canvas');
  canvas.width = OUT_W; canvas.height = OUT_H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Dark cinematic background
  const bgGrad = ctx.createLinearGradient(0, 0, OUT_W * 0.6, OUT_H);
  bgGrad.addColorStop(0, '#070d1a');
  bgGrad.addColorStop(0.5, '#0a1322');
  bgGrad.addColorStop(1, '#05090f');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, OUT_W, OUT_H);

  // 2. Draw 3D scene — cover-crop to 16:9 then fill OUT_W×OUT_H
  if (sceneBase64) {
    try {
      const sceneImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = sceneBase64;
      });
      const outRatio = OUT_W / OUT_H;
      let sx = 0, sy = 0, sw = sceneImg.width, sh = sceneImg.height;
      if (sw / sh > outRatio) { sw = sh * outRatio; sx = (sceneImg.width  - sw) / 2; }
      else                    { sh = sw / outRatio; sy = (sceneImg.height - sh) / 2; }
      ctx.drawImage(sceneImg, sx, sy, sw, sh, 0, 0, OUT_W, OUT_H);
      try {
        const id = ctx.getImageData(0, 0, OUT_W, OUT_H);
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const c = 1.12, b = 8;
          d[i]   = Math.min(255, Math.max(0, (d[i]   - 128) * c + 128 + b));
          d[i+1] = Math.min(255, Math.max(0, (d[i+1] - 128) * c + 128 + b));
          d[i+2] = Math.min(255, Math.max(0, (d[i+2] - 128) * c + 128 + b));
          const avg = (d[i] + d[i+1] + d[i+2]) / 3, s = 1.08;
          d[i]   = Math.min(255, Math.max(0, avg + (d[i]   - avg) * s));
          d[i+1] = Math.min(255, Math.max(0, avg + (d[i+1] - avg) * s));
          d[i+2] = Math.min(255, Math.max(0, avg + (d[i+2] - avg) * s));
        }
        ctx.putImageData(id, 0, 0);
      } catch (_) { }
    } catch (_) { }
  }

  // 3. Vignettes
  const vB = ctx.createLinearGradient(0, OUT_H * 0.65, 0, OUT_H);
  vB.addColorStop(0, 'rgba(5,9,15,0)'); vB.addColorStop(0.6, 'rgba(5,9,15,0.30)'); vB.addColorStop(1, 'rgba(5,9,15,0.55)');
  ctx.fillStyle = vB; ctx.fillRect(0, 0, OUT_W, OUT_H);
  const vT = ctx.createLinearGradient(0, 0, 0, OUT_H * 0.20);
  vT.addColorStop(0, 'rgba(5,9,15,0.28)'); vT.addColorStop(1, 'rgba(5,9,15,0)');
  ctx.fillStyle = vT; ctx.fillRect(0, 0, OUT_W, OUT_H);
  const vL = ctx.createLinearGradient(0, 0, OUT_W * 0.14, 0);
  vL.addColorStop(0, 'rgba(5,9,15,0.32)'); vL.addColorStop(1, 'rgba(5,9,15,0)');
  ctx.fillStyle = vL; ctx.fillRect(0, 0, OUT_W, OUT_H);
  const vR = ctx.createLinearGradient(OUT_W, 0, OUT_W * 0.86, 0);
  vR.addColorStop(0, 'rgba(5,9,15,0.32)'); vR.addColorStop(1, 'rgba(5,9,15,0)');
  ctx.fillStyle = vR; ctx.fillRect(0, 0, OUT_W, OUT_H);
  const vG = ctx.createLinearGradient(OUT_W * 0.25, 0, OUT_W * 0.75, 0);
  vG.addColorStop(0, 'rgba(59,130,246,0)'); vG.addColorStop(0.5, 'rgba(59,130,246,0.14)'); vG.addColorStop(1, 'rgba(59,130,246,0)');
  ctx.fillStyle = vG; ctx.fillRect(0, 0, OUT_W, 3);

  // 4. Optional diagram overlays (skipped when drawn separately on page 1)
  if (!skipDiagramOverlays && state.pdfShowTrussSection) {
    const { VW, VH } = computeTrussLayout(state.width, state.ridgeHeight);
    const trussW = Math.round(OUT_W * 0.57);
    const trussH = Math.min(Math.round(trussW * VH / VW), 400);
    const tcMm = Math.round(state.topChordThickness * 1000);
    const bcMm = Math.round(state.bottomChordThickness * 1000);
    const wallT = Math.max(5, Math.round(tcMm / 15));
    drawTrussOnCanvas(ctx, OUT_W - trussW - 8, OUT_H - trussH - 8, trussW, trussH,
      state.width, state.ridgeHeight, state.infillType, state.height,
      state.trussTopSectionLabel    || `${tcMm}×${wallT}`,
      state.trussBottomSectionLabel || `${bcMm}×${wallT + 1}`,
      state.trussInfillSectionLabel || `${Math.round(tcMm * 0.6)}×5`,
      state.type,
      state.trussLabelTop, state.trussLabelBottom, state.trussLabelInfill, state.trussLegendFontScale,
      state.infillType === 'rhombus' ? state.rhombusSegments    : state.trussSegments,
      state.infillType === 'rhombus' ? state.rhombusCenterStyle : state.trussCenterStyle,
      state.infillType === 'rhombus' ? state.rhombusCenterGap   : state.trussCenterGap);
  }
  if (!skipDiagramOverlays && state.pdfShowFoundation) {
    const fndW = Math.round(OUT_W * 0.43);
    const fndH = Math.round(fndW * 200 / 560);
    drawFoundationOnCanvas(ctx, 8, OUT_H - fndH - 8, fndW, fndH,
      state.foundationDims, state.foundationConcreteMark, state.foundationHasRebar);
  }

  // 5. Watermark (scaled with canvas — OUT_W is 3200 so font/position ×2)
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('АНГАРИУМ · angarium.ru · 3D-визуализация объекта', 64, OUT_H - 36);
  ctx.restore();

  return canvas.toDataURL('image/png');
}

// ── PDF camera formula (single source of truth) ───────────────────────────────
// Used by exportPDF in TopToolbar AND by PDFVisualEditor heroImg capture.
// Both must use this identical formula so they see the same scene framing.
export function computePdfCameraParams(state: {
  width: number; length: number; height: number; ridgeHeight: number;
}): { camX: number; camY: number; camZ: number; tgtX: number; tgtY: number; tgtZ: number; fov: number } {
  const topH  = state.height + state.ridgeHeight;
  const tgtX = 0, tgtY = topH / 2, tgtZ = 0;
  const sR    = Math.sqrt((state.width / 2) ** 2 + (topH / 2) ** 2 + (state.length / 2) ** 2);
  const cDist = sR / Math.sin(0.65 * (45 / 2) * (Math.PI / 180));
  const dX = 0.55, dY = 0.24, dZ = 0.80;
  const dM = Math.sqrt(dX * dX + dY * dY + dZ * dZ);
  return {
    camX: tgtX + (dX / dM) * cDist,
    camY: tgtY + (dY / dM) * cDist,
    camZ: tgtZ + (dZ / dM) * cDist,
    tgtX, tgtY, tgtZ, fov: 45,
  };
}

// ── Unified label definitions (single source of truth) ───────────────────────
export interface LabelDef { key: string; title: string; lines: string[]; color: string; }

export function computeLabelDefs(state: any): LabelDef[] {
  const infillMap: Record<string, string> = {
    triangle: 'Треугольное', rhombus: 'Ромбическое', cross: 'Крестовое',
  };
  const cl  = state.customLabels || {};
  const sec = (state.customColumnSection || state.columnSection || '').toString().trim();
  const base: LabelDef[] = [
    { key: 'column', color: '#e8c060', title: 'Колонна',
      lines: [`H: ${state.height} м`, sec].filter(Boolean) },
    { key: 'truss',  color: '#60b8e8', title: 'Ферма',
      lines: [`Пролёт: ${state.width} м`, `h: ${state.ridgeHeight} м`,
              infillMap[state.infillType] || ''].filter(Boolean) },
    { key: 'purlin', color: '#88c870', title: 'Прогон кровли',
      lines: [`Шаг: ${state.roofPurlinSpacing || 1.5} м`] },
    { key: 'roof',   color: '#c0ccd6', title: 'Кровля',
      lines: [state.roofInsulation ? 'Сэндвич-панель' : 'Профлист НС-35'] },
    { key: 'wall',   color: '#c0ccd6', title: 'Стена',
      lines: [state.wallInsulation ? 'Сэндвич-панель' : 'Профлист НС-35'] },
  ];
  return base.map(def => {
    const c = cl[def.key];
    return {
      ...def,
      title: c?.title?.trim() ? c.title.trim() : def.title,
      lines: c?.detail?.trim()
        ? c.detail.split('\n').map((l: string) => l.trim()).filter(Boolean)
        : def.lines,
    };
  });
}

// ── Label card geometry in PDF pixels (CARD_* = screen px / 0.30 scale) ──────
export const CARD_W  = 347;  // 104 screen px / 0.30
export const CARD_SH = 93;   // 28  screen px / 0.30 (title + top/bottom padding)
export const CARD_LH = 43;   // 13  screen px / 0.30 (per-line height increment)
export const CARD_SCALE = 0.30; // preview / PDF ratio
export function cardPdfHeight(nLines: number): number { return CARD_SH + nLines * CARD_LH; }

// ── Page 1 unified layout (all coords in PDF pixels) ─────────────────────────
export interface Page1LabelLayout {
  cardX: number; cardY: number;       // PDF px — card centre
  anchorX?: number; anchorY?: number; // PDF px — manual anchor; undefined = auto from 3D
  visible: boolean;
}
export interface Page1Layout {
  hero:       { x: number; y: number; w: number; h: number; zoom: number; panX: number; panY: number };
  foundation: { x: number; y: number; w: number; h: number };
  truss:      { x: number; y: number; w: number; h: number };
  kpi:        { x: number; y: number; w: number; h: number };
  labels:     Record<string, Page1LabelLayout>;
}

// ── Diagnostic helpers ────────────────────────────────────────────────────────
// logDiagnosticLayout — snapshots a Page1Layout for later comparison.
//   silent=true  → only updates window.__diag_<source>, no console output
//   silent=false → logs a compact one-liner summary to the console
//   layoutSource → 'SAVED' | 'DEFAULT' — logged so the user can see which path was used
export function logDiagnosticLayout(
  source: 'editor' | 'pdf',
  layout: Page1Layout,
  heroImgW?: number,
  heroImgH?: number,
  opts?: { silent?: boolean; layoutSource?: 'SAVED' | 'DEFAULT' },
): void {
  const { hero, foundation, truss, kpi, labels } = layout;
  const silent = opts?.silent ?? false;

  let heroImageSrcCrop: Record<string, number> | string = 'no heroImg';
  if (heroImgW && heroImgH) {
    const { sx, sy, sw, sh } = heroCropParams(heroImgW, heroImgH, hero.w, hero.h, hero.zoom, hero.panX, hero.panY);
    heroImageSrcCrop = {
      imgW: heroImgW, imgH: heroImgH,
      srcX: Math.round(sx), srcY: Math.round(sy),
      srcW: Math.round(sw), srcH: Math.round(sh),
    };
  }

  const callouts: Record<string, object> = {};
  for (const [key, ll] of Object.entries(labels)) {
    callouts[key] = {
      cardX:   Math.round(ll.cardX),
      cardY:   Math.round(ll.cardY),
      anchorX: ll.anchorX !== undefined ? Math.round(ll.anchorX) : 'auto',
      anchorY: ll.anchorY !== undefined ? Math.round(ll.anchorY) : 'auto',
      visible: ll.visible,
    };
  }

  const snap = {
    pageWidth: PDF_W, pageHeight: PDF_H,
    layoutSource: opts?.layoutSource ?? 'unknown',
    heroRect: { x: hero.x, y: hero.y, w: hero.w, h: hero.h, zoom: hero.zoom, panX: hero.panX, panY: hero.panY },
    heroImageSrcCrop,
    foundationDiagramRect: { x: foundation.x, y: foundation.y, w: foundation.w, h: foundation.h },
    trussDiagramRect:      { x: truss.x,      y: truss.y,      w: truss.w,      h: truss.h      },
    kpiRowRect:            { x: kpi.x,        y: kpi.y,        w: kpi.w,        h: kpi.h        },
    callouts,
  };

  // Always update window store for compareLayouts()
  if (typeof window !== 'undefined') (window as any)[`__diag_${source}`] = snap;

  if (!silent) {
    const visibleLabels = Object.values(callouts).filter((c: any) => c.visible).length;
    const srcTag = opts?.layoutSource ? ` [${opts.layoutSource}]` : '';
    console.log(
      `[p1-layout ${source.toUpperCase()}]${srcTag}`,
      `hero: {x:${hero.x} y:${hero.y} w:${hero.w} h:${hero.h} zoom:${hero.zoom}}`,
      `| labels: ${visibleLabels} visible`,
    );
  }
}

// compareLayouts — diffs last editor vs last pdf snapshot.
// Runs automatically after PDF export; also callable from the browser console.
export function compareLayouts(): void {
  if (typeof window === 'undefined') return;
  const editor = (window as any).__diag_editor;
  const pdf    = (window as any).__diag_pdf;
  if (!editor || !pdf) {
    console.warn('[p1-compare] No data — open editor then generate PDF first.');
    return;
  }

  const diffs: string[] = [];
  const oks:   string[] = [];

  function cmp(path: string, a: unknown, b: unknown) {
    const sa = String(a), sb = String(b);
    if (sa === sb) oks.push(path);
    else           diffs.push(`DIFF ${path}: editor=${sa}  pdf=${sb}`);
  }

  for (const f of ['x','y','w','h','zoom','panX','panY'])
    cmp(`hero.${f}`, (editor.heroRect as any)[f], (pdf.heroRect as any)[f]);

  if (typeof editor.heroImageSrcCrop === 'object' && typeof pdf.heroImageSrcCrop === 'object')
    for (const f of ['imgW','imgH','srcX','srcY','srcW','srcH'])
      cmp(`heroCrop.${f}`, (editor.heroImageSrcCrop as any)[f], (pdf.heroImageSrcCrop as any)[f]);

  for (const block of ['foundationDiagramRect','trussDiagramRect','kpiRowRect'] as const)
    for (const f of ['x','y','w','h'])
      cmp(`${block}.${f}`, (editor[block] as any)[f], (pdf[block] as any)[f]);

  const calloutKeys = new Set([...Object.keys(editor.callouts ?? {}), ...Object.keys(pdf.callouts ?? {})]);
  for (const key of calloutKeys) {
    const e = (editor.callouts as any)[key] ?? {};
    const p = (pdf.callouts as any)[key] ?? {};
    for (const f of ['cardX','cardY','anchorX','anchorY','visible'])
      cmp(`callout.${key}.${f}`, e[f], p[f]);
  }

  const srcInfo = `editor=${editor.layoutSource ?? '?'}  pdf=${pdf.layoutSource ?? '?'}`;
  if (diffs.length === 0) {
    console.log(`[p1-compare] ✅ All ${oks.length} fields match  (${srcInfo})`);
  } else {
    console.warn(`[p1-compare] ❌ ${diffs.length} diff(s)  (${srcInfo})`);
    diffs.forEach(d => console.warn(' ', d));
    // Bug guard: flag if PDF used default when a saved layout exists
    if (pdf.layoutSource === 'DEFAULT' && editor.layoutSource === 'SAVED') {
      console.error('[p1-compare] 🐛 BUG: PDF used DEFAULT layout but editor had SAVED layout — layout was not persisted before export');
    }
    console.log(`[p1-compare] ✅ ${oks.length} fields matched`);
  }
}

// Expose compareLayouts globally for manual browser-console calls.
if (typeof window !== 'undefined') {
  (window as any).compareLayouts = compareLayouts;
}

// ── Default Page1Layout built from constants + 3D anchor computation ──────────
// Mirrors exactly what getDefaultEditorState() produces in PDFVisualEditor.tsx.
// Used by resolveLayoutToPdf when no saved layout exists (pdfVisualLayout = null / v < 4).
export function getDefaultPage1Layout(state: any): Page1Layout {
  const hero = {
    x: Math.round(P1_HERO_X_F * PDF_W), y: Math.round(P1_HERO_Y_F * PDF_H),
    w: Math.round(P1_HERO_W_F * PDF_W), h: Math.round(P1_HERO_H_F * PDF_H),
    zoom: P1_HERO_ZOOM_DEF, panX: 0, panY: 0,
  };
  const heroFrac = {
    x: P1_HERO_X_F, y: P1_HERO_Y_F, w: P1_HERO_W_F, h: P1_HERO_H_F,
    zoom: P1_HERO_ZOOM_DEF, panX: 0, panY: 0,
  };
  const anchorFracs = computeAnchorFractions(state, heroFrac);
  const defs = computeLabelDefs(state);
  const cardOffsets: Record<string, [number, number]> = {
    column: [-370, 0], truss: [0, -300], purlin: [-300, -200],
    roof: [230, -230], wall: [330, 0],
  };
  const labels: Record<string, Page1LabelLayout> = {};
  for (const def of defs) {
    const [fx, fy] = anchorFracs[def.key] ?? [P1_HERO_X_F + P1_HERO_W_F/2, P1_HERO_Y_F + P1_HERO_H_F/2];
    const ancX = fx * PDF_W, ancY = fy * PDF_H;
    const [ox, oy] = cardOffsets[def.key] ?? [200, -200];
    labels[def.key] = {
      cardX:   Math.round(Math.max(173, Math.min(PDF_W - 173, ancX + ox))),
      cardY:   Math.round(Math.max(67,  Math.min(PDF_H - 67,  ancY + oy))),
      visible: true,
    };
  }
  return {
    hero,
    foundation: {
      x: Math.round(P1_FND_X_F   * PDF_W), y: Math.round(P1_FND_Y_F   * PDF_H),
      w: Math.round(P1_FND_W_F   * PDF_W), h: Math.round(P1_FND_H_F   * PDF_H),
    },
    truss: {
      x: Math.round(P1_TRUSS_X_F * PDF_W), y: Math.round(P1_TRUSS_Y_F * PDF_H),
      w: Math.round(P1_TRUSS_W_F * PDF_W), h: Math.round(P1_TRUSS_H_F * PDF_H),
    },
    kpi: {
      x: Math.round(P1_KPI_X_F   * PDF_W), y: Math.round(P1_KPI_Y_F   * PDF_H),
      w: Math.round(P1_KPI_W_F   * PDF_W), h: Math.round(P1_KPI_H_F   * PDF_H),
    },
    labels,
  };
}

// ── Convert stored PDFVisualLayout fractions → Page1Layout in PDF pixels ─────
// Single source of truth: both editor and PDF export call drawPage1 with the
// result of this function (or the equivalent direct EditorState→Page1Layout path
// used inside PDFVisualEditor.renderCanvas). Any change to block or label
// positioning must happen here (or in getDefaultPage1Layout) — never in the
// PDF-export path alone.
export function resolveLayoutToPdf(cvl: any, state: any): Page1Layout {
  const CW = PDF_W, CH = PDF_H;
  const fp = (b: { x: number; y: number; w: number; h: number }) => ({
    x: Math.round(b.x * CW), y: Math.round(b.y * CH),
    w: Math.round(b.w * CW), h: Math.round(b.h * CH),
  });
  const v = cvl?.v ?? 0;

  // ── No saved layout (null or pre-v3): use shared default ───────────────────
  if (v < 3 || !cvl) return getDefaultPage1Layout(state);

  // ── v3+: hero block from stored fractions ──────────────────────────────────
  const heroBlock = fp(cvl.hero);

  let fndBlock  = fp({ x: P1_FND_X_F,   y: P1_FND_Y_F,   w: P1_FND_W_F,   h: P1_FND_H_F   });
  let trssBlock = fp({ x: P1_TRUSS_X_F, y: P1_TRUSS_Y_F, w: P1_TRUSS_W_F, h: P1_TRUSS_H_F });
  let kpiBlock  = fp({ x: P1_KPI_X_F,   y: P1_KPI_Y_F,   w: P1_KPI_W_F,   h: P1_KPI_H_F   });

  if (v >= 4 && cvl?.foundation && cvl?.truss && cvl?.kpi) {
    fndBlock  = fp(cvl.foundation);
    trssBlock = fp(cvl.truss);
    kpiBlock  = fp(cvl.kpi);
  } else if ((v === 3 || v === 2) && cvl?.diagrams) {
    const dg = fp(cvl.diagrams);
    const fW = Math.round(dg.w * P1_FND_W_FRAC), fH = Math.round(dg.h * P1_FND_H_FRAC);
    const bg = Math.round(dg.h * P1_BGAP_FRAC),  kH = Math.round(dg.h * P1_KPI_H_FRAC);
    fndBlock  = { x: dg.x,      y: dg.y,          w: fW,      h: fH };
    trssBlock = { x: dg.x + fW, y: dg.y,          w: dg.w-fW, h: fH };
    kpiBlock  = { x: dg.x,      y: dg.y + fH + bg, w: dg.w,   h: kH };
  }

  const heroZoom = cvl?.hero?.zoom ?? P1_HERO_ZOOM_DEF;
  const heroPanX = cvl?.hero?.panX ?? 0;
  const heroPanY = cvl?.hero?.panY ?? 0;

  // ── Labels: v4 uses stored per-label fractions; earlier versions use defaults ─
  let labels: Record<string, Page1LabelLayout>;
  if (v >= 4 && cvl?.labels) {
    labels = {};
    for (const [key, vl] of Object.entries(cvl.labels as Record<string, any>)) {
      labels[key] = {
        cardX:   (vl.cardX ?? vl.cardCX ?? 0.5) * CW,
        cardY:   (vl.cardY ?? vl.cardCY ?? 0.5) * CH,
        anchorX: (vl.autoAnchor === false && vl.anchorX !== undefined) ? vl.anchorX * CW : undefined,
        anchorY: (vl.autoAnchor === false && vl.anchorY !== undefined) ? vl.anchorY * CH : undefined,
        visible: vl.visible,
      };
    }
  } else {
    // v3 (or v4 without labels): fall back to default label positions so the
    // PDF matches what the editor would show for this hero block.
    labels = getDefaultPage1Layout(state).labels;
  }

  return {
    hero:       { ...heroBlock, zoom: heroZoom, panX: heroPanX, panY: heroPanY },
    foundation: fndBlock,
    truss:      trssBlock,
    kpi:        kpiBlock,
    labels,
  };
}

// ── Unified label card renderer (all coords in PDF pixels) ───────────────────
export function drawPage1LabelCard(
  ctx: CanvasRenderingContext2D,
  cardCenterX: number, cardCenterY: number,
  anchorX: number, anchorY: number,
  title: string, lines: string[], color: string,
): void {
  const cW   = CARD_W;
  const cH   = cardPdfHeight(lines.length);
  const tFsz = Math.round(9  / CARD_SCALE);   // 30 px
  const lFsz = Math.round(8  / CARD_SCALE);   // 27 px
  const padX = Math.round(6  / CARD_SCALE);   // 20 px
  const padY = Math.round(3  / CARD_SCALE);   // 10 px
  const br   = Math.round(3  / CARD_SCALE);   // 10 px
  const dotR = Math.round(3  / CARD_SCALE);   // 10 px
  const lw   = Math.round(1.2/ CARD_SCALE);   //  4 px
  const dash = Math.round(3  / CARD_SCALE);   // 10 px

  const cx = cardCenterX, cy = cardCenterY;
  const bX = cx - cW / 2, bY = cy - cH / 2;

  // Leader line
  const ldx = anchorX - cx, ldy = anchorY - cy, llen = Math.hypot(ldx, ldy);
  if (llen > Math.round(8 / CARD_SCALE)) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.globalAlpha = 0.70; ctx.setLineDash([dash, dash]);
    const nx = ldx / llen, ny = ldy / llen;
    let t = Infinity;
    if (nx > 0) t = Math.min(t, (cW/2)/nx); if (nx < 0) t = Math.min(t, -(cW/2)/nx);
    if (ny > 0) t = Math.min(t, (cH/2)/ny); if (ny < 0) t = Math.min(t, -(cH/2)/ny);
    ctx.beginPath(); ctx.moveTo(cx + t*nx, cy + t*ny); ctx.lineTo(anchorX, anchorY); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.restore();
  }

  // Anchor dot
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(anchorX, anchorY, dotR, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(anchorX, anchorY, Math.round(1.5/CARD_SCALE), 0, Math.PI*2); ctx.fill();
  ctx.restore();

  // Card background + border
  ctx.save();
  ctx.fillStyle = 'rgba(0,5,16,0.90)';
  ctx.strokeStyle = color; ctx.lineWidth = Math.round(1/CARD_SCALE);
  ctx.beginPath();
  ctx.moveTo(bX+br, bY); ctx.lineTo(bX+cW-br, bY); ctx.quadraticCurveTo(bX+cW, bY, bX+cW, bY+br);
  ctx.lineTo(bX+cW, bY+cH-br); ctx.quadraticCurveTo(bX+cW, bY+cH, bX+cW-br, bY+cH);
  ctx.lineTo(bX+br, bY+cH); ctx.quadraticCurveTo(bX, bY+cH, bX, bY+cH-br);
  ctx.lineTo(bX, bY+br); ctx.quadraticCurveTo(bX, bY, bX+br, bY);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // Title
  ctx.fillStyle = color; ctx.font = `bold ${tFsz}px Arial`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(title, bX + padX, bY + padY);

  // Lines
  ctx.fillStyle = '#c8d8e8'; ctx.font = `${lFsz}px Arial`;
  const lineGap = Math.round(3 / CARD_SCALE);
  lines.forEach((ln, i) =>
    ctx.fillText(ln, bX + padX, bY + padY + tFsz + Math.round(4/CARD_SCALE) + i * (lFsz + lineGap)));
  ctx.textAlign = 'left'; ctx.restore();
}

// ── Unified Page 1 renderer ───────────────────────────────────────────────────
// ctx must already be scaled appropriately by the caller:
//   Preview: ctx.scale(S * dpr, S * dpr)  where S = PV_W / PDF_W
//   PDF:     no additional scale
// All internal coordinates are in PDF pixel space (1600 × 2263).
export function drawPage1(
  ctx: CanvasRenderingContext2D,
  layout: Page1Layout,
  heroImg: HTMLImageElement | null,
  state: any,
  calc: any,
  isDark: boolean,
  opts?: { showLabels?: boolean; debugLog?: boolean },
): void {
  const CW  = PDF_W;
  const CH  = PDF_H;
  const PAD = Math.round(P1_MARGIN_F * CW);   // 80 px
  const px  = pxPdf;

  const showLabels = opts?.showLabels !== false && state.pdfShowLabels !== false;

  // ── Palette ──────────────────────────────────────────────────────────────
  const accent = '#c8a84b';
  const text1  = isDark ? '#e8f4ff' : '#1a2332';
  const text2  = isDark ? '#8ca3be' : '#5a6a7a';

  // ── Debug log ─────────────────────────────────────────────────────────────
  if (opts?.debugLog) {
    console.log('[drawPage1] CW', CW, 'CH', CH, 'PAD', PAD);
    console.log('[drawPage1] hero',       layout.hero);
    console.log('[drawPage1] foundation', layout.foundation);
    console.log('[drawPage1] truss',      layout.truss);
    console.log('[drawPage1] kpi',        layout.kpi);
    console.log('[drawPage1] labels',     layout.labels);
  }

  // ── Background ────────────────────────────────────────────────────────────
  ctx.fillStyle = isDark ? '#0f1621' : '#f3f4f6';
  ctx.fillRect(0, 0, CW, CH);

  // ── Header ────────────────────────────────────────────────────────────────
  const HEADER_H = px(17);
  const hg = ctx.createLinearGradient(0, 0, CW, 0);
  hg.addColorStop(0, '#0a1020'); hg.addColorStop(1, '#162033');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, CW, HEADER_H);

  const logoY = Math.round(HEADER_H * 0.38);
  const subY  = Math.round(HEADER_H * 0.72);
  const today = new Date().toLocaleDateString('ru-RU');
  const kpNum = `КП-${today.replace(/\./g, '')}`;

  ctx.textBaseline = 'middle';
  ctx.font = `bold ${px(7.5)}px Arial`; ctx.fillStyle = '#ffffff';
  ctx.fillText('АНГАРИ', PAD, logoY);
  const bWLogo = ctx.measureText('АНГАРИ').width;
  ctx.fillStyle = accent; ctx.fillText('УМ', PAD + bWLogo, logoY);
  ctx.font = `${px(3.2)}px Arial`; ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('умные каркасные здания', PAD, subY);
  ctx.font = `${px(5)}px Arial`; ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.textAlign = 'right';
  ctx.fillText(`${today}  ·  ${kpNum}  ·  angarium.ru`, CW - PAD, HEADER_H / 2);
  ctx.textAlign = 'left';

  // ── Title block ───────────────────────────────────────────────────────────
  const y1 = HEADER_H + px(6);
  ctx.fillStyle = accent;
  ctx.fillRect(PAD, y1, px(3), px(22));
  ctx.font = `bold ${px(13)}px Arial`;
  ctx.fillStyle = text1; ctx.textBaseline = 'alphabetic';
  const projName = state.projectName || 'Коммерческое предложение';
  ctx.fillText(projName, PAD + px(7), y1 + px(15));
  ctx.font = `${px(6)}px Arial`; ctx.fillStyle = text2;
  const frameCount  = (calc?.frameCount ?? 0);
  const totalMassKg = (calc?.steel?.total ?? 0);
  ctx.fillText(
    `Каркасное здание · ${state.width}×${state.length}×${state.height} м · ${frameCount} рам`,
    PAD + px(7), y1 + px(25),
  );
  if (state.clientName) {
    ctx.fillText(`Заказчик: ${state.clientName}`, PAD + px(7), y1 + px(33));
  }

  // ── Hero block ────────────────────────────────────────────────────────────
  const { hero } = layout;
  ctx.fillStyle = '#050c18';
  ctx.fillRect(hero.x, hero.y, hero.w, hero.h);

  if (heroImg) {
    const iW = (heroImg as any).naturalWidth  || (heroImg as any).width  || 1;
    const iH = (heroImg as any).naturalHeight || (heroImg as any).height || 1;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.beginPath(); ctx.rect(hero.x, hero.y, hero.w, hero.h); ctx.clip();
    const { sx, sy, sw, sh } = heroCropParams(iW, iH, hero.w, hero.h, hero.zoom, hero.panX, hero.panY);
    ctx.drawImage(heroImg, sx, sy, sw, sh, hero.x, hero.y, hero.w, hero.h);
    ctx.restore();
    // Bottom vignette
    const vg = ctx.createLinearGradient(0, hero.y + hero.h - px(16), 0, hero.y + hero.h);
    vg.addColorStop(0, 'rgba(5,12,24,0)'); vg.addColorStop(1, 'rgba(8,15,30,0.7)');
    ctx.fillStyle = vg;
    ctx.fillRect(hero.x, hero.y + hero.h - px(16), hero.w, px(16));
  } else {
    ctx.font = `${px(8)}px Arial`; ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('3D рендер загрузится при открытии', hero.x + hero.w/2, hero.y + hero.h/2);
    ctx.textAlign = 'left';
  }

  // ── Label callouts ────────────────────────────────────────────────────────
  if (showLabels) {
    const defs = computeLabelDefs(state);
    const heroFrac = {
      x: hero.x/CW, y: hero.y/CH, w: hero.w/CW, h: hero.h/CH,
      zoom: hero.zoom, panX: hero.panX, panY: hero.panY,
    };
    const autoAnchors = computeAnchorFractions(state, heroFrac);

    for (const def of defs) {
      const ll = layout.labels[def.key];
      if (!ll?.visible) continue;
      let ancX: number, ancY: number;
      if (ll.anchorX !== undefined && ll.anchorY !== undefined) {
        ancX = ll.anchorX; ancY = ll.anchorY;
      } else {
        const [fx, fy] = autoAnchors[def.key] ?? [hero.x/CW + hero.w/(2*CW), hero.y/CH + hero.h/(2*CH)];
        ancX = fx * CW; ancY = fy * CH;
      }
      drawPage1LabelCard(ctx, ll.cardX, ll.cardY, ancX, ancY, def.title, def.lines, def.color);
    }
  }

  // ── Diagrams zone background stripe ──────────────────────────────────────
  const { foundation, truss, kpi } = layout;
  const minY = Math.min(foundation.y, truss.y, kpi.y);
  const maxY = Math.max(foundation.y + foundation.h, truss.y + truss.h, kpi.y + kpi.h);
  ctx.fillStyle = '#080f1e';
  ctx.fillRect(0, minY, CW, maxY - minY + px(4));

  // ── Foundation ────────────────────────────────────────────────────────────
  {
    const { x: fx, y: fy, w: fw, h: fh } = foundation;
    const fPad = Math.round(fw * P1_PAD_FRAC);
    ctx.strokeStyle = '#1a2840'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + fw, fy); ctx.stroke();
    if (state.pdfShowFoundation !== false) {
      drawFoundationOnCanvas(ctx, fx + fPad, fy + fPad, fw - fPad*2, fh - fPad*2,
        state.foundationDims,
        state.foundationConcreteMark || 'B25',
        state.foundationHasRebar !== false);
    } else {
      ctx.font = `${px(5)}px Arial`; ctx.fillStyle = text2;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Схема фундамента отключена', fx + fw/2, fy + fh/2);
      ctx.textAlign = 'left';
    }
  }

  // ── Truss ──────────────────────────────────────────────────────────────────
  {
    const { x: tx, y: ty, w: tw, h: th } = truss;
    const tPad = Math.round(tw * P1_PAD_FRAC);
    ctx.strokeStyle = '#1e3050'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tx, ty + px(2)); ctx.lineTo(tx, ty + th - px(2)); ctx.stroke();
    if (state.pdfShowTrussSection !== false) {
      const tW = tw - tPad*2;
      // pixel-based renderer — use 88% of available height so the panel
      // gets proper breathing room top & bottom inside the block
      const tH = Math.min(Math.round((th - tPad*2) * 0.88), th - tPad*2);
      const tY = ty + Math.round((th - tH) / 2);
      const tcMm  = Math.round((state.topChordThickness    || 0.12) * 1000);
      const bcMm  = Math.round((state.bottomChordThickness  || 0.16) * 1000);
      const wallT = Math.max(5, Math.round(tcMm / 15));
      drawTrussOnCanvas(ctx, tx + tPad, tY, tW, tH,
        state.width, state.ridgeHeight, state.infillType || 'triangle', state.height,
        state.trussTopSectionLabel    || `${tcMm}×${wallT}`,
        state.trussBottomSectionLabel || `${bcMm}×${wallT+1}`,
        state.trussInfillSectionLabel || `${Math.round(tcMm * 0.6)}×5`,
        state.type,
        state.trussLabelTop, state.trussLabelBottom, state.trussLabelInfill, state.trussLegendFontScale,
        (state.infillType || 'triangle') === 'rhombus' ? state.rhombusSegments    : state.trussSegments,
        (state.infillType || 'triangle') === 'rhombus' ? state.rhombusCenterStyle : state.trussCenterStyle,
        (state.infillType || 'triangle') === 'rhombus' ? state.rhombusCenterGap   : state.trussCenterGap);
    } else {
      ctx.font = `${px(5)}px Arial`; ctx.fillStyle = text2;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Схема фермы отключена', tx + tw/2, ty + th/2);
      ctx.textAlign = 'left';
    }
  }

  // ── KPI strip — Площадь · Длина · Ширина · Высота ────────────────────────
  {
    const { x: kx, y: ky, w: kw, h: kh } = kpi;
    ctx.strokeStyle = '#1a2840'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PAD, ky - px(4)); ctx.lineTo(CW - PAD, ky - px(4)); ctx.stroke();

    const ncards  = 4;
    const cardGap = px(6);
    const cardW   = Math.floor((kw - cardGap * (ncards - 1)) / ncards);
    const floorM2 = calc?.areas?.floor ?? (state.width * state.length);

    // Order: Площадь → Длина → Ширина → Высота
    const cardDefs = [
      { label: 'Площадь застройки', value: `${Math.round(floorM2)} м²`, icon: '▭' },
      { label: 'Длина здания',      value: `${state.length} м`,          icon: '↔' },
      { label: 'Ширина здания',     value: `${state.width} м`,           icon: '↔' },
      { label: 'Высота здания',     value: `${state.height} м`,          icon: '↑' },
    ];

    cardDefs.forEach((card, i) => {
      const cx2 = kx + i * (cardW + cardGap);
      ctx.strokeStyle = isDark ? '#1a3060' : '#1e3a70'; ctx.lineWidth = 1;
      canvasRoundRect(ctx, cx2, ky, cardW, kh, px(3)); ctx.stroke();
      // Accent top stripe
      ctx.fillStyle = accent;
      canvasRoundRect(ctx, cx2, ky, cardW, px(2), px(2)); ctx.fill();
      // Icon — centered
      ctx.font = `${px(8)}px Arial`; ctx.fillStyle = accent;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(card.icon, cx2 + cardW / 2, ky + kh * 0.28);
      // Value — centered, bold, font -13% vs original
      ctx.font = `bold ${px(9.5)}px Arial`; ctx.fillStyle = text1;
      ctx.fillText(card.value, cx2 + cardW / 2, ky + kh * 0.60);
      // Label — centered, muted, font -11% vs original
      ctx.font = `${px(4)}px Arial`; ctx.fillStyle = text2;
      ctx.fillText(card.label, cx2 + cardW / 2, ky + kh - px(3.5));
    });
    ctx.textAlign = 'left';
  }

  // ── Footer ────────────────────────────────────────────────────────────────
  const FOOT_H = px(15);
  const footY  = CH - FOOT_H;
  ctx.fillStyle = isDark ? '#0a1020' : '#1a2a42';
  ctx.fillRect(0, footY, CW, FOOT_H);
  ctx.font = `${px(3.2)}px Arial`; ctx.fillStyle = 'rgba(255,255,255,0.27)';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'Данное предложение носит информационный характер и не является публичной офертой.',
    PAD, footY + FOOT_H * 0.4,
  );
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.textAlign = 'right';
  ctx.fillText('АНГАРИУМ · angarium.ru', CW - PAD, footY + FOOT_H * 0.7);
  ctx.textAlign = 'left';
}
