import React, { useRef, useEffect } from 'react';
import { useHangarStore } from '@/store/useHangarStore';
import { X } from 'lucide-react';

// ─── helpers ────────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

// Canvas → world-to-canvas transform (returns {x,y} in pixels).
function makeToCanvas(
  worldMinX: number, worldMaxX: number,
  worldMinY: number, worldMaxY: number,
  cx: number, cy: number, cw: number, ch: number,
) {
  return (wx: number, wy: number) => ({
    x: cx + ((wx - worldMinX) / (worldMaxX - worldMinX)) * cw,
    y: cy + ch - ((wy - worldMinY) / (worldMaxY - worldMinY)) * ch,
  });
}

// ─── main component ──────────────────────────────────────────────────────────

export function TrussDetailView() {
  const {
    showTrussDetail, setDisplay,
    type, width, height, ridgeHeight,
    trussType, infillType,
    topChordThickness, bottomChordThickness, infillThickness,
    trussCenterGap, trussSegments,
  } = useHangarStore();

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!showTrussDetail || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctxMaybe = canvas.getContext('2d');
    if (!ctxMaybe) return;
    const ctx = ctxMaybe;  // non-null alias, safe to use in nested functions

    const CW = canvas.width;   // canvas pixel width
    const CH = canvas.height;  // canvas pixel height

    // ── Background ────────────────────────────────────────────────────────────
    ctx.fillStyle = '#151b27';
    ctx.fillRect(0, 0, CW, CH);

    // ── Geometry viewport (slightly inset, leaving room for text) ─────────────
    const ML = 72;   // left   margin
    const MR = 24;   // right  margin
    const MT = 36;   // top    margin
    const MB = 52;   // bottom margin (dimension + label area)
    const GX = ML, GY = MT;
    const GW = CW - ML - MR;
    const GH = CH - MT - MB;

    // ── Truss geometry (in metres) ────────────────────────────────────────────
    // Y-axis: 0 = bottom chord, ridgeHeight = top of rise.
    // For lean-to the "rise" goes from low eave (0) to high eave (ridgeHeight).
    const w2 = width / 2;
    const rH = ridgeHeight;   // rise above eave

    // Returns the top chord Y at world-X position x (truss space).
    function topY(x: number): number {
      if (type === 'gable') return rH * (1 - Math.abs(x) / w2);
      if (type === 'lean-to') return rH * (x + w2) / (w2 * 2);
      if (type === 'arch') return rH * (1 - Math.pow(x / w2, 2));
      return rH; // straight / flat
    }

    // World bounding box for the geometry layer.
    const worldMinX = -w2;
    const worldMaxX = +w2;
    const worldMinY = 0;
    const worldMaxY = rH;

    const toCanvas = makeToCanvas(worldMinX, worldMaxX, worldMinY, worldMaxY, GX, GY, GW, GH);

    // Scale factor for line thicknesses (pixels per metre)
    const pxPerM = GW / width;

    // ── Subtle grid ───────────────────────────────────────────────────────────
    ctx.strokeStyle = '#1f2840';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const gx = GX + (GW * i) / 10;
      ctx.beginPath(); ctx.moveTo(gx, GY); ctx.lineTo(gx, GY + GH); ctx.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      const gy = GY + (GH * i) / 8;
      ctx.beginPath(); ctx.moveTo(GX, gy); ctx.lineTo(GX + GW, gy); ctx.stroke();
    }

    // ── Line thickness (scaled, with readable minimum) ────────────────────────
    const lwTop = clamp((topChordThickness / width) * GW * 0.4, 3, 10);
    const lwBot = clamp((bottomChordThickness / width) * GW * 0.4, 2.5, 8);
    const lwInf = clamp((infillThickness / width) * GW * 0.4, 1.5, 5);

    // ── Infill / web members ──────────────────────────────────────────────────
    // Panel nodes for left and right half; symmetric for gable, single for lean-to.
    const gap = Math.max(0.05, Math.min(trussCenterGap, w2 * 0.6));
    const N   = Math.max(2, Math.min(trussSegments, 10));

    // leftNodes[i] = {bx, by, tx, ty} for panel boundary i on the left half.
    // Left half: x from −w2 to −gap/2.
    function buildHalf(xFrom: number, xTo: number): Array<{ bx: number; tx: number; by: number; ty: number }> {
      const nodes = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const bx = xFrom + t * (xTo - xFrom);
        const tx = bx;
        const by = 0;
        const ty = topY(tx);
        nodes.push({ bx, tx, by, ty });
      }
      return nodes;
    }

    const leftHalf  = buildHalf(-w2, -gap / 2);
    const rightHalf = buildHalf( gap / 2,  w2);

    ctx.lineCap  = 'round';
    ctx.lineJoin = 'round';

    function drawInfill(nodes: ReturnType<typeof buildHalf>) {
      ctx.strokeStyle = '#4a7ea0';
      ctx.lineWidth   = lwInf;

      for (let i = 0; i < nodes.length - 1; i++) {
        const { bx: bx1, by: by1, tx: tx1, ty: ty1 } = nodes[i];
        const { bx: bx2, by: by2, tx: tx2, ty: ty2 } = nodes[i + 1];

        const B1 = toCanvas(bx1, by1), B2 = toCanvas(bx2, by2);
        const T1 = toCanvas(tx1, ty1), T2 = toCanvas(tx2, ty2);

        // Vertical strut at each left node
        ctx.beginPath(); ctx.moveTo(B1.x, B1.y); ctx.lineTo(T1.x, T1.y); ctx.stroke();

        if (infillType === 'triangle') {
          ctx.beginPath();
          if (i % 2 === 0) {
            ctx.moveTo(B1.x, B1.y); ctx.lineTo(T2.x, T2.y);
          } else {
            ctx.moveTo(T1.x, T1.y); ctx.lineTo(B2.x, B2.y);
          }
          ctx.stroke();
        } else if (infillType === 'cross') {
          ctx.beginPath(); ctx.moveTo(B1.x, B1.y); ctx.lineTo(T2.x, T2.y); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(T1.x, T1.y); ctx.lineTo(B2.x, B2.y); ctx.stroke();
        } else {
          // rhombus: just verticals (or add an X at panel midpoint)
          const midBx = (bx1 + bx2) / 2, midTx = (tx1 + tx2) / 2;
          const midBy = 0, midTy = topY(midTx);
          const MB2 = toCanvas(midBx, midBy), MT2 = toCanvas(midTx, midTy);
          ctx.beginPath(); ctx.moveTo(B1.x, B1.y); ctx.lineTo(MT2.x, MT2.y); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(T1.x, T1.y); ctx.lineTo(MB2.x, MB2.y); ctx.stroke();
        }
      }
      // Close right-most vertical of each half
      const last = nodes[nodes.length - 1];
      const BL = toCanvas(last.bx, last.by), TL = toCanvas(last.tx, last.ty);
      ctx.beginPath(); ctx.moveTo(BL.x, BL.y); ctx.lineTo(TL.x, TL.y); ctx.stroke();
    }

    drawInfill(leftHalf);
    drawInfill(rightHalf);

    // ── Two centre verticals (key feature) ────────────────────────────────────
    {
      ctx.strokeStyle = '#4a7ea0';
      ctx.lineWidth   = lwInf;
      // Left centre vertical: x = −gap/2
      const lcBot = toCanvas(-gap / 2, 0), lcTop = toCanvas(-gap / 2, topY(-gap / 2));
      ctx.beginPath(); ctx.moveTo(lcBot.x, lcBot.y); ctx.lineTo(lcTop.x, lcTop.y); ctx.stroke();
      // Right centre vertical: x = +gap/2
      const rcBot = toCanvas(+gap / 2, 0), rcTop = toCanvas(+gap / 2, topY(+gap / 2));
      ctx.beginPath(); ctx.moveTo(rcBot.x, rcBot.y); ctx.lineTo(rcTop.x, rcTop.y); ctx.stroke();
    }

    // ── Column / support indicators (dashed, below bottom chord) ──────────────
    ctx.strokeStyle = '#4b556a';
    ctx.lineWidth   = 2;
    ctx.setLineDash([5, 4]);
    const groundLevel = -rH * 0.18; // slightly below zero in world space, for visual
    // Lean-to: left column shorter, right column taller — draw to actual heights
    const leftEaveY  = type === 'lean-to' ? 0          : 0;
    const rightEaveY = type === 'lean-to' ? ridgeHeight : 0;
    {
      const cTop = toCanvas(-w2, leftEaveY),  cBot = toCanvas(-w2, groundLevel);
      ctx.beginPath(); ctx.moveTo(cTop.x, cTop.y); ctx.lineTo(cBot.x, cBot.y); ctx.stroke();
    }
    {
      const cTop = toCanvas(+w2, rightEaveY), cBot = toCanvas(+w2, groundLevel);
      ctx.beginPath(); ctx.moveTo(cTop.x, cTop.y); ctx.lineTo(cBot.x, cBot.y); ctx.stroke();
    }
    ctx.setLineDash([]);

    // ── Bottom chord ─────────────────────────────────────────────────────────
    ctx.strokeStyle = '#4a90d9';
    ctx.lineWidth   = lwBot;
    ctx.lineCap = 'square';
    {
      const A = toCanvas(-w2, 0), B = toCanvas(+w2, type === 'lean-to' ? 0 : 0);
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    }

    // ── Top chord ─────────────────────────────────────────────────────────────
    ctx.strokeStyle = '#e87040';
    ctx.lineWidth   = lwTop;
    ctx.lineCap = 'round';
    {
      if (type === 'arch') {
        ctx.beginPath();
        const segs = 24;
        for (let i = 0; i <= segs; i++) {
          const wx = -w2 + (i / segs) * width;
          const wy = topY(wx);
          const pt = toCanvas(wx, wy);
          i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
      } else {
        // Piecewise straight: gable = two lines; lean-to / straight = one line
        const pts: [number, number][] =
          type === 'gable'
            ? [[-w2, 0], [0, rH], [+w2, 0]]
            : type === 'lean-to'
              ? [[-w2, 0], [+w2, rH]]
              : [[-w2, rH], [+w2, rH]];  // straight/flat
        ctx.beginPath();
        pts.forEach(([wx, wy], i) => {
          const pt = toCanvas(wx, wy);
          i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // TEXT LAYER — FIXED pixel sizes, independent of geometry scale
    // ─────────────────────────────────────────────────────────────────────────

    const FONT_SM = '13px "Segoe UI", system-ui, sans-serif';
    const FONT_MD = '14px "Segoe UI", system-ui, sans-serif';
    const FONT_BD = 'bold 14px "Segoe UI", system-ui, sans-serif';
    const FONT_LG = 'bold 16px "Segoe UI", system-ui, sans-serif';
    const FONT_DIM = 'bold 15px "Segoe UI", system-ui, sans-serif';

    ctx.lineCap = 'butt';

    // ── Width dimension (below bottom chord) ─────────────────────────────────
    const dimYpx  = GY + GH + 18;
    const leftPx  = toCanvas(-w2, 0).x;
    const rightPx = toCanvas(+w2, 0).x;
    ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(leftPx, dimYpx - 4); ctx.lineTo(leftPx, dimYpx + 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rightPx, dimYpx - 4); ctx.lineTo(rightPx, dimYpx + 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(leftPx, dimYpx); ctx.lineTo(rightPx, dimYpx); ctx.stroke();
    ctx.font = FONT_MD; ctx.fillStyle = '#d1d5db'; ctx.textAlign = 'center';
    ctx.fillText(`← ${width} м →`, (leftPx + rightPx) / 2, dimYpx + 14);

    // ── Eave height dimension (left side, vertical) ───────────────────────────
    const eavePxTop = toCanvas(-w2, 0).y;
    const groundPx  = toCanvas(-w2, groundLevel).y;
    const dimX2 = GX - 14;
    ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(dimX2 - 4, eavePxTop); ctx.lineTo(dimX2 + 4, eavePxTop); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dimX2 - 4, groundPx);  ctx.lineTo(dimX2 + 4, groundPx);  ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dimX2, eavePxTop); ctx.lineTo(dimX2, groundPx); ctx.stroke();
    const midEavePx = (eavePxTop + groundPx) / 2;
    ctx.save();
    ctx.translate(dimX2 - 2, midEavePx);
    ctx.rotate(-Math.PI / 2);
    ctx.font = FONT_DIM; ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'center';
    ctx.fillText(`${height} м`, 0, 0);
    ctx.restore();

    // ── Ridge height dimension (right of centre, vertical) ────────────────────
    if (type !== 'straight') {
      const ridgePxTop  = toCanvas(0, rH).y;
      const ridgePxBase = toCanvas(0, type === 'lean-to' ? 0 : 0).y;
      const dimX3 = toCanvas(0, 0).x + 10;
      ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(dimX3, ridgePxTop);  ctx.lineTo(dimX3 + 8, ridgePxTop);  ctx.stroke();
      ctx.beginPath(); ctx.moveTo(dimX3, ridgePxBase); ctx.lineTo(dimX3 + 8, ridgePxBase); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(dimX3 + 4, ridgePxTop); ctx.lineTo(dimX3 + 4, ridgePxBase); ctx.stroke();
      ctx.font = FONT_DIM; ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left';
      ctx.fillText(`${ridgeHeight} м`, dimX3 + 12, (ridgePxTop + ridgePxBase) / 2 + 4);
    }

    // ── Centre gap label ──────────────────────────────────────────────────────
    {
      const lcx = toCanvas(-gap / 2, 0).x;
      const rcx = toCanvas(+gap / 2, 0).x;
      const gapY = GY + GH + 36;
      if (rcx - lcx > 14) {
        ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(lcx, gapY); ctx.lineTo(rcx, gapY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(lcx, gapY - 3); ctx.lineTo(lcx, gapY + 3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(rcx, gapY - 3); ctx.lineTo(rcx, gapY + 3); ctx.stroke();
        ctx.font = FONT_SM; ctx.fillStyle = '#6b7280'; ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(gap * 1000)} мм`, (lcx + rcx) / 2, gapY + 13);
      }
    }

    // ── Legend (colour-coded boxes, fixed top-left area) ──────────────────────
    const legendItems = [
      { color: '#e87040', label: `Верхний пояс  ${Math.round(topChordThickness * 1000)} мм` },
      { color: '#4a90d9', label: `Нижний пояс  ${Math.round(bottomChordThickness * 1000)} мм` },
      { color: '#4a7ea0', label: `Раскосы / стойки  ${Math.round(infillThickness * 1000)} мм` },
    ];
    legendItems.forEach(({ color, label }, i) => {
      const lx = GX + i * 210;
      const ly = 14;
      ctx.fillStyle = color;
      ctx.fillRect(lx, ly - 9, 11, 11);
      ctx.font = FONT_MD; ctx.fillStyle = '#d1d5db'; ctx.textAlign = 'left';
      ctx.fillText(label, lx + 14, ly);
    });

    // ── Title ──────────────────────────────────────────────────────────────────
    const infillLabel: Record<string, string> = {
      triangle: 'Треугольное',
      cross: 'Крестовое',
      rhombus: 'Ромбовидное',
    };
    const trussLabel: Record<string, string> = {
      triangular: 'Треугольная',
      parallel: 'Парал. пояса',
      polyhedral: 'Многоугольная',
    };
    ctx.font = FONT_LG; ctx.fillStyle = '#f3f4f6'; ctx.textAlign = 'center';
    ctx.fillText(
      `Схема фермы — ${trussLabel[trussType] ?? ''} · Заполнение: ${infillLabel[infillType] ?? infillType} · ${N} панелей/полупролёт`,
      CW / 2,
      CH - 8,
    );

  }, [
    showTrussDetail, type, width, height, ridgeHeight,
    trussType, infillType, topChordThickness, bottomChordThickness, infillThickness,
    trussCenterGap, trussSegments,
  ]);

  if (!showTrussDetail) return null;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm pointer-events-auto">
      <div className="bg-card border border-border rounded-xl shadow-2xl p-4 max-w-4xl w-full mx-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-foreground uppercase tracking-wider">
            Поперечная схема фермы
          </h2>
          <button
            onClick={() => setDisplay({ showTrussDetail: false })}
            className="text-muted-foreground hover:text-foreground transition-colors p-1 hover:bg-muted rounded"
          >
            <X size={18} />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={760}
          height={260}
          className="w-full h-auto rounded-lg border border-border"
        />

        {/* Info strip below canvas */}
        <div className="mt-3 grid grid-cols-4 gap-2 text-sm">
          <div className="bg-muted/50 rounded-md p-2 border border-border">
            <div className="font-medium text-foreground mb-0.5">Тип фермы</div>
            <div>{trussType === 'triangular' ? 'Треугольная' : trussType === 'parallel' ? 'Парал. пояса' : 'Многоугольная'}</div>
          </div>
          <div className="bg-muted/50 rounded-md p-2 border border-border">
            <div className="font-medium text-foreground mb-0.5">Заполнение</div>
            <div>{infillType === 'triangle' ? 'Треугольное' : infillType === 'rhombus' ? 'Ромбовидное' : 'Крестовое'}</div>
          </div>
          <div className="bg-muted/50 rounded-md p-2 border border-border">
            <div className="font-medium text-foreground mb-0.5">Пролёт / подъём</div>
            <div>{width} м / {ridgeHeight} м</div>
          </div>
          <div className="bg-muted/50 rounded-md p-2 border border-border">
            <div className="font-medium text-foreground mb-0.5">Центральный зазор</div>
            <div>{Math.round(trussCenterGap * 1000)} мм · {trussSegments} пан/полупр.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
