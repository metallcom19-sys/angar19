import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useHangarStore, PDFBlockLayout, PDFBlockPos } from '@/store/useHangarStore';

// ── PDF canvas dimensions ─────────────────────────────────────────────────────
const PDF_W = 1600;
const PDF_H = 2263;
const PREVIEW_W = 390;
const PREVIEW_H = Math.round(PDF_H * PREVIEW_W / PDF_W); // ≈551
const SCALE = PREVIEW_W / PDF_W;

// ── Helpers ───────────────────────────────────────────────────────────────────
const pxPdf = (mm: number) => Math.round(mm * PDF_W / 210);

function getDefaultPdfLayout(): PDFBlockLayout {
  const HEADER_H = pxPdf(17);
  const heroY = HEADER_H + pxPdf(6) + pxPdf(42);
  const heroW = Math.round(PDF_W * 0.80);
  const heroX = Math.round((PDF_W - heroW) / 2);
  const heroH = Math.round(heroW * 9 / 16);
  const BOTTOM_Y = heroY + heroH + 50;
  const DIAG_H = pxPdf(52);
  const CARDS_H = pxPdf(18);
  const BOTTOM_GAP = pxPdf(4);
  const fndColW = Math.round(PDF_W * 0.24);
  const PAD = pxPdf(4);
  return {
    hero:       { x: heroX, y: heroY,                      w: heroW,          h: heroH  },
    foundation: { x: 0,    y: BOTTOM_Y,                    w: fndColW,        h: DIAG_H },
    truss:      { x: fndColW, y: BOTTOM_Y,                 w: PDF_W - fndColW, h: DIAG_H },
    kpi:        { x: PAD,  y: BOTTOM_Y + DIAG_H + BOTTOM_GAP, w: PDF_W - PAD * 2, h: CARDS_H },
  };
}

// ── Block meta ────────────────────────────────────────────────────────────────
const BLOCKS: { id: keyof PDFBlockLayout; label: string; color: string; textColor: string }[] = [
  { id: 'hero',       label: '3D Ангар',         color: 'rgba(96,184,232,0.25)',  textColor: '#60b8e8' },
  { id: 'foundation', label: 'Схема фундамента', color: 'rgba(232,192,96,0.25)', textColor: '#e8c060' },
  { id: 'truss',      label: 'Схема фермы',      color: 'rgba(100,200,120,0.25)', textColor: '#64c878' },
  { id: 'kpi',        label: 'KPI-карточки',     color: 'rgba(180,130,230,0.25)', textColor: '#b482e6' },
];

// ── Overlap detection ─────────────────────────────────────────────────────────
function overlaps(a: PDFBlockPos, b: PDFBlockPos) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

function overlappingIds(layout: PDFBlockLayout): Set<keyof PDFBlockLayout> {
  const ids = Object.keys(layout) as (keyof PDFBlockLayout)[];
  const bad = new Set<keyof PDFBlockLayout>();
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (overlaps(layout[ids[i]], layout[ids[j]])) {
        bad.add(ids[i]);
        bad.add(ids[j]);
      }
    }
  }
  return bad;
}

// ── Clamp block inside PDF ────────────────────────────────────────────────────
function clamp(b: PDFBlockPos): PDFBlockPos {
  const MIN_W = 80, MIN_H = 30;
  const w = Math.max(MIN_W, Math.min(b.w, PDF_W));
  const h = Math.max(MIN_H, Math.min(b.h, PDF_H));
  const x = Math.max(0, Math.min(b.x, PDF_W - w));
  const y = Math.max(0, Math.min(b.y, PDF_H - h));
  return { x, y, w, h };
}

// ─── Grid Component ───────────────────────────────────────────────────────────
function Grid() {
  const cellPx = Math.round(pxPdf(10) * SCALE); // 10mm grid
  const cols = Math.ceil(PREVIEW_W / cellPx);
  const rows = Math.ceil(PREVIEW_H / cellPx);
  return (
    <svg
      style={{ position: 'absolute', inset: 0, width: PREVIEW_W, height: PREVIEW_H, pointerEvents: 'none' }}
      width={PREVIEW_W} height={PREVIEW_H}
    >
      {Array.from({ length: cols + 1 }, (_, i) => (
        <line key={`v${i}`} x1={i * cellPx} y1={0} x2={i * cellPx} y2={PREVIEW_H}
          stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
      ))}
      {Array.from({ length: rows + 1 }, (_, i) => (
        <line key={`h${i}`} x1={0} y1={i * cellPx} x2={PREVIEW_W} y2={i * cellPx}
          stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
      ))}
      {/* 50mm major grid */}
      {Array.from({ length: cols + 1 }, (_, i) => {
        const mm = Math.round(i * 10);
        return mm % 50 === 0 ? (
          <line key={`V${i}`} x1={i * cellPx} y1={0} x2={i * cellPx} y2={PREVIEW_H}
            stroke="rgba(255,255,255,0.14)" strokeWidth={1} />
        ) : null;
      })}
      {Array.from({ length: rows + 1 }, (_, i) => {
        const mm = Math.round(i * 10);
        return mm % 50 === 0 ? (
          <line key={`H${i}`} x1={0} y1={i * cellPx} x2={PREVIEW_W} y2={i * cellPx}
            stroke="rgba(255,255,255,0.14)" strokeWidth={1} />
        ) : null;
      })}
    </svg>
  );
}

// ── Ruler ticks ───────────────────────────────────────────────────────────────
function Rulers() {
  const cellPx = Math.round(pxPdf(10) * SCALE);
  const cols = Math.ceil(PREVIEW_W / cellPx);
  const rows = Math.ceil(PREVIEW_H / cellPx);
  return (
    <>
      {/* top ruler */}
      <div style={{
        position: 'absolute', top: -18, left: 0, width: PREVIEW_W, height: 18,
        fontSize: 8, color: 'rgba(255,255,255,0.35)',
      }}>
        {Array.from({ length: cols + 1 }, (_, i) => {
          const mm = i * 10;
          if (mm % 50 !== 0) return null;
          return <span key={i} style={{ position: 'absolute', left: i * cellPx - 8 }}>{mm}мм</span>;
        })}
      </div>
      {/* left ruler */}
      <div style={{
        position: 'absolute', left: -22, top: 0, width: 22, height: PREVIEW_H,
        fontSize: 8, color: 'rgba(255,255,255,0.35)',
      }}>
        {Array.from({ length: rows + 1 }, (_, i) => {
          const mm = i * 10;
          if (mm % 50 !== 0) return null;
          return <span key={i} style={{ position: 'absolute', top: i * cellPx - 6, right: 2 }}>{mm}</span>;
        })}
      </div>
    </>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function PDFLayoutEditor() {
  const pdfLayout = useHangarStore(s => s.pdfLayout);
  const setPdfLayout = useHangarStore(s => s.setPdfLayout);
  const setPdfLayoutMode = useHangarStore(s => s.setPdfLayoutMode);

  const defaultLayout = getDefaultPdfLayout();
  const [layout, setLayout] = useState<PDFBlockLayout>(pdfLayout ?? defaultLayout);
  const [showGrid, setShowGrid] = useState(true);
  const [activeBlock, setActiveBlock] = useState<keyof PDFBlockLayout | null>(null);
  const [hasCustom, setHasCustom] = useState(pdfLayout !== null);

  const dragRef = useRef<{
    id: keyof PDFBlockLayout;
    mode: 'move' | 'resize';
    startMouseX: number;
    startMouseY: number;
    startBlockX: number;
    startBlockY: number;
    startBlockW: number;
    startBlockH: number;
  } | null>(null);

  const bad = overlappingIds(layout);

  // ── Drag / Resize handlers ────────────────────────────────────────────────
  const onBlockMouseDown = useCallback((
    e: React.MouseEvent, id: keyof PDFBlockLayout, mode: 'move' | 'resize'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const b = layout[id];
    dragRef.current = {
      id, mode,
      startMouseX: e.clientX, startMouseY: e.clientY,
      startBlockX: b.x, startBlockY: b.y, startBlockW: b.w, startBlockH: b.h,
    };
    setActiveBlock(id);
  }, [layout]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = (e.clientX - d.startMouseX) / SCALE;
      const dy = (e.clientY - d.startMouseY) / SCALE;
      setLayout(prev => {
        const b = prev[d.id];
        let next: PDFBlockPos;
        if (d.mode === 'move') {
          next = clamp({ ...b, x: d.startBlockX + dx, y: d.startBlockY + dy });
        } else {
          next = clamp({
            ...b,
            x: d.startBlockX, y: d.startBlockY,
            w: d.startBlockW + dx, h: d.startBlockH + dy,
          });
        }
        return { ...prev, [d.id]: next };
      });
    };
    const onUp = () => {
      dragRef.current = null;
      setActiveBlock(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const applyLayout = () => {
    setPdfLayout(layout);
    setHasCustom(true);
  };

  const resetLayout = () => {
    const def = getDefaultPdfLayout();
    setLayout(def);
    setPdfLayout(null);
    setHasCustom(false);
  };

  const closeEditor = () => setPdfLayoutMode(false);

  // ── Render block info ──────────────────────────────────────────────────────
  const mmOf = (px: number, axis: 'x' | 'y') => {
    const dpi = axis === 'x' ? PDF_W / 210 : PDF_H / 297;
    return Math.round(px / dpi);
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(0,0,0,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        display: 'flex', flexDirection: 'column',
        background: '#0c1428', border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 12, overflow: 'hidden',
        boxShadow: '0 24px 80px rgba(0,0,0,0.7)',
        maxHeight: '95vh',
      }}>
        {/* ── Header ── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '12px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 18 }}>⠿</span>
            <span style={{ color: '#fff', fontWeight: 600, fontSize: 15 }}>Редактирование макета КП</span>
            {hasCustom && (
              <span style={{
                fontSize: 10, padding: '2px 7px', borderRadius: 9,
                background: '#1a4060', color: '#60b8e8',
              }}>Применено</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer',
              color: 'rgba(255,255,255,0.55)', fontSize: 12 }}>
              <input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)}
                style={{ accentColor: '#60b8e8' }} />
              Сетка
            </label>
            <button onClick={closeEditor} style={{
              background: 'none', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 6, color: 'rgba(255,255,255,0.6)', cursor: 'pointer',
              padding: '4px 10px', fontSize: 13,
            }}>✕</button>
          </div>
        </div>

        {/* ── Body ── */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          {/* ── A4 Preview ── */}
          <div style={{
            padding: '32px 32px 24px 48px',
            background: '#080d1e',
            display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
            overflowY: 'auto',
          }}>
            <div style={{ position: 'relative' }}>
              <Rulers />

              {/* A4 page */}
              <div
                style={{
                  position: 'relative',
                  width: PREVIEW_W, height: PREVIEW_H,
                  background: '#080f1e',
                  border: '2px solid rgba(255,255,255,0.15)',
                  borderRadius: 3,
                  overflow: 'hidden',
                  cursor: 'default',
                  userSelect: 'none',
                  boxShadow: '0 8px 40px rgba(0,0,0,0.5)',
                }}
              >
                {/* Grid */}
                {showGrid && <Grid />}

                {/* Header strip */}
                <div style={{
                  position: 'absolute', left: 0, top: 0,
                  width: PREVIEW_W, height: Math.round(pxPdf(17) * SCALE),
                  background: 'rgba(22,54,88,0.9)',
                  borderBottom: '1px solid rgba(96,184,232,0.3)',
                  display: 'flex', alignItems: 'center', paddingLeft: 6,
                  fontSize: 6, color: 'rgba(255,255,255,0.5)',
                }}>АНГАРИУМ · Заголовок</div>

                {/* Footer strip */}
                <div style={{
                  position: 'absolute', left: 0, bottom: 0,
                  width: PREVIEW_W, height: Math.round(pxPdf(15) * SCALE),
                  background: 'rgba(22,54,88,0.9)',
                  borderTop: '1px solid rgba(96,184,232,0.2)',
                  display: 'flex', alignItems: 'center', paddingLeft: 6,
                  fontSize: 6, color: 'rgba(255,255,255,0.35)',
                }}>Подвал · стр. 1/3</div>

                {/* Draggable blocks */}
                {BLOCKS.map(({ id, label, color, textColor }) => {
                  const b = layout[id];
                  const isOverlap = bad.has(id);
                  const isActive = activeBlock === id;
                  const bx = Math.round(b.x * SCALE);
                  const by = Math.round(b.y * SCALE);
                  const bw = Math.round(b.w * SCALE);
                  const bh = Math.round(b.h * SCALE);

                  return (
                    <div
                      key={id}
                      style={{
                        position: 'absolute',
                        left: bx, top: by, width: bw, height: bh,
                        background: isOverlap ? 'rgba(220,60,60,0.25)' : color,
                        border: `1px solid ${isOverlap ? '#dc3c3c' : textColor}`,
                        borderRadius: 2,
                        cursor: 'move',
                        boxShadow: isActive ? `0 0 0 2px ${textColor}` : 'none',
                        zIndex: isActive ? 10 : 1,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        flexDirection: 'column', gap: 2,
                        overflow: 'hidden',
                      }}
                      onMouseDown={e => onBlockMouseDown(e, id, 'move')}
                    >
                      {/* Icon */}
                      <div style={{ fontSize: Math.min(12, bh * 0.35), color: textColor, opacity: 0.9, lineHeight: 1 }}>
                        {id === 'hero' ? '🏗' : id === 'foundation' ? '⬛' : id === 'truss' ? '△' : '▦'}
                      </div>
                      {bh > 20 && (
                        <div style={{ fontSize: Math.min(8, bh * 0.22), color: textColor, textAlign: 'center', padding: '0 2px', lineHeight: 1.2 }}>
                          {label}
                        </div>
                      )}
                      {isOverlap && bh > 16 && (
                        <div style={{ fontSize: 6, color: '#ff8080' }}>⚠ пересечение</div>
                      )}

                      {/* Resize handle */}
                      <div
                        style={{
                          position: 'absolute', right: 0, bottom: 0,
                          width: 10, height: 10,
                          cursor: 'se-resize',
                          background: textColor,
                          opacity: 0.7,
                          borderRadius: '2px 0 2px 0',
                        }}
                        onMouseDown={e => onBlockMouseDown(e, id, 'resize')}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Page label */}
              <div style={{
                textAlign: 'center', marginTop: 8, fontSize: 10,
                color: 'rgba(255,255,255,0.3)',
              }}>
                A4 · 210×297 мм · стр. 1
              </div>
            </div>
          </div>

          {/* ── Right panel ── */}
          <div style={{
            width: 220, padding: '20px 16px',
            borderLeft: '1px solid rgba(255,255,255,0.08)',
            overflowY: 'auto',
            display: 'flex', flexDirection: 'column', gap: 16,
          }}>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: 1 }}>
              Блоки
            </div>

            {BLOCKS.map(({ id, label, color, textColor }) => {
              const b = layout[id];
              const isOverlap = bad.has(id);
              return (
                <div key={id} style={{
                  background: '#111c34', borderRadius: 8,
                  border: `1px solid ${isOverlap ? '#dc3c3c' : 'rgba(255,255,255,0.08)'}`,
                  padding: '10px 12px',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: 2, background: textColor, opacity: 0.8 }} />
                    <div style={{ fontSize: 11, color: '#fff', fontWeight: 600 }}>{label}</div>
                    {isOverlap && <div style={{ fontSize: 9, color: '#ff8080', marginLeft: 'auto' }}>⚠</div>}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', fontSize: 10, color: 'rgba(255,255,255,0.5)' }}>
                    <span>X: <b style={{ color: '#fff' }}>{mmOf(b.x, 'x')} мм</b></span>
                    <span>Y: <b style={{ color: '#fff' }}>{mmOf(b.y, 'y')} мм</b></span>
                    <span>W: <b style={{ color: '#fff' }}>{mmOf(b.w, 'x')} мм</b></span>
                    <span>H: <b style={{ color: '#fff' }}>{mmOf(b.h, 'y')} мм</b></span>
                  </div>
                </div>
              );
            })}

            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.25)', lineHeight: 1.5 }}>
              Перетащите блок для перемещения.<br />
              Угловой маркер — изменение размера.
            </div>

            {bad.size > 0 && (
              <div style={{
                background: 'rgba(220,60,60,0.12)', border: '1px solid rgba(220,60,60,0.4)',
                borderRadius: 8, padding: '10px 12px', fontSize: 11, color: '#ff8080',
              }}>
                ⚠ Блоки пересекаются.<br />Разместите их без наложения.
              </div>
            )}
          </div>
        </div>

        {/* ── Footer buttons ── */}
        <div style={{
          display: 'flex', gap: 10, padding: '12px 20px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          justifyContent: 'flex-end',
        }}>
          <button onClick={resetLayout} style={{
            padding: '8px 16px', borderRadius: 7, cursor: 'pointer', fontSize: 13,
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)',
            color: 'rgba(255,255,255,0.6)',
          }}>
            Сбросить
          </button>
          <button onClick={closeEditor} style={{
            padding: '8px 16px', borderRadius: 7, cursor: 'pointer', fontSize: 13,
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)',
            color: 'rgba(255,255,255,0.6)',
          }}>
            Отмена
          </button>
          <button
            onClick={applyLayout}
            disabled={bad.size > 0}
            style={{
              padding: '8px 20px', borderRadius: 7, cursor: bad.size > 0 ? 'not-allowed' : 'pointer', fontSize: 13,
              background: bad.size > 0 ? 'rgba(96,184,232,0.3)' : '#1e6ba8',
              border: '1px solid rgba(96,184,232,0.4)',
              color: bad.size > 0 ? 'rgba(255,255,255,0.4)' : '#fff',
              fontWeight: 600,
              transition: 'background 0.2s',
            }}
          >
            Применить к PDF
          </button>
        </div>
      </div>
    </div>
  );
}
