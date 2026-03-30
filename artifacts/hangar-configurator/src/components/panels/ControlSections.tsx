import React, { useState, useRef } from 'react';
import { PanelSection, Input, Label, Slider, Button } from '@/components/ui/core';
import { useHangarStore, HangarType, TrussType, InfillType, OpeningType, WallSide, Opening, CutawayAxis, SpecRow } from '@/store/useHangarStore';
import { calculateStructure, CalculationResult } from '@/lib/calculations';
import { formatNumber } from '@/lib/utils';
import { Trash2, Plus, Copy, Check, ChevronDown, ChevronUp, Scissors, Camera, GripVertical } from 'lucide-react';

// Color presets based on RAL colors
const COLOR_PRESETS = [
  { name: 'RAL 5005 Синий', hex: '#1E4B9C' },
  { name: 'RAL 6005 Зеленый', hex: '#1E4D2B' },
  { name: 'RAL 7004 Серый', hex: '#9EA0A1' },
  { name: 'RAL 8017 Коричневый', hex: '#5E3023' },
  { name: 'RAL 9003 Белый', hex: '#F4F4F4' },
  { name: 'RAL 3000 Красный', hex: '#AB2524' },
];

export function GeometrySection() {
  const { type, width, length, height, ridgeHeight, updateGeometry } = useHangarStore();

  return (
    <PanelSection title="Геометрия">
      <div className="space-y-4">
        <div className="space-y-2">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Тип конструкции</Label>
          <div className="grid grid-cols-2 gap-2">
            {(['gable', 'lean-to', 'arch', 'straight'] as HangarType[]).map((t) => (
              <Button
                key={t}
                variant={type === t ? 'primary' : 'outline'}
                size="sm"
                onClick={() => updateGeometry({ type: t })}
                className="text-xs"
              >
                {t === 'gable' ? 'Двускатный' : t === 'lean-to' ? 'Односкатный' : t === 'arch' ? 'Арочный' : 'Прямостенный'}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <Label className="text-xs text-muted-foreground">Ширина (м)</Label>
            <div className="flex items-center gap-1">
              <input type="number" min={1} step={0.5}
                value={width}
                onFocus={(e) => e.target.select()}
                onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v > 0) updateGeometry({ width: v }); }}
                className="w-16 text-right text-sm font-mono font-bold text-primary bg-transparent border-b border-primary/40 focus:border-primary focus:outline-none"
              />
              <span className="text-xs text-muted-foreground">м</span>
            </div>
          </div>
          <Slider min={6} max={60} step={1} value={width} onChange={(e) => updateGeometry({ width: Number(e.target.value) })} />
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <Label className="text-xs text-muted-foreground">Длина (м)</Label>
            <div className="flex items-center gap-1">
              <input type="number" min={1} step={1}
                value={length}
                onFocus={(e) => e.target.select()}
                onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v > 0) updateGeometry({ length: v }); }}
                className="w-16 text-right text-sm font-mono font-bold text-primary bg-transparent border-b border-primary/40 focus:border-primary focus:outline-none"
              />
              <span className="text-xs text-muted-foreground">м</span>
            </div>
          </div>
          <Slider min={12} max={200} step={1} value={length} onChange={(e) => updateGeometry({ length: Number(e.target.value) })} />
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <Label className="text-xs text-muted-foreground">Высота стены (м)</Label>
            <div className="flex items-center gap-1">
              <input type="number" min={1} step={0.5}
                value={height}
                onFocus={(e) => e.target.select()}
                onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v > 0) updateGeometry({ height: v }); }}
                className="w-16 text-right text-sm font-mono font-bold text-primary bg-transparent border-b border-primary/40 focus:border-primary focus:outline-none"
              />
              <span className="text-xs text-muted-foreground">м</span>
            </div>
          </div>
          <Slider min={3} max={15} step={0.5} value={height} onChange={(e) => updateGeometry({ height: Number(e.target.value) })} />
        </div>

        {type !== 'straight' && (
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <Label className="text-xs text-muted-foreground">
                {type === 'arch' ? 'Подъем арки (м)' : 'Высота конька (м)'}
              </Label>
              <div className="flex items-center gap-1">
                <input type="number" min={0.1} step={0.5}
                  value={ridgeHeight}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v > 0) updateGeometry({ ridgeHeight: v }); }}
                  className="w-16 text-right text-sm font-mono font-bold text-primary bg-transparent border-b border-primary/40 focus:border-primary focus:outline-none"
                />
                <span className="text-xs text-muted-foreground">м</span>
              </div>
            </div>
            <Slider min={0.5} max={8} step={0.5} value={ridgeHeight} onChange={(e) => updateGeometry({ ridgeHeight: Number(e.target.value) })} />
          </div>
        )}

        {/* Quick info */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
          <div className="text-center">
            <div className="text-xs text-muted-foreground">Площадь</div>
            <div className="text-sm font-mono font-bold">{formatNumber(width * length)} м²</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-muted-foreground">Периметр</div>
            <div className="text-sm font-mono font-bold">{formatNumber((width + length) * 2)} м</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-muted-foreground">Шаг рам</div>
            <div className="text-sm font-mono font-bold">{useHangarStore.getState().baySpacing} м</div>
          </div>
        </div>
      </div>
    </PanelSection>
  );
}

export function FrameSection() {
  const { baySpacing, columnSection, updateFrame, showBracing, showRoofBracing, setDisplay, customColumnSection, updateCustomColumnSection } = useHangarStore();
  const { length } = useHangarStore();
  const bayCount = Math.max(1, Math.ceil(length / baySpacing));

  const columnSections = [
    'Труба 159×5', 'Труба 159×6',
    'Труба 219×5', 'Труба 219×6',
    '140×140×5',
    '150×150×5', '150×150×6',
    '200×200×5', '200×200×6',
    'Двутавр 18', 'Двутавр 22', 'Двутавр 24', 'Двутавр 28', 'Двутавр 30',
    'Швеллер 12', 'Швеллер 14', 'Швеллер 18', 'Швеллер 22',
  ];

  const Toggle = ({ on, onToggle }: { on: boolean; onToggle: () => void }) => (
    <button
      onClick={onToggle}
      className={`relative w-10 h-5 rounded-full transition-colors flex-shrink-0 ${on ? 'bg-primary' : 'bg-muted-foreground/30'}`}
    >
      <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );

  return (
    <PanelSection title="Каркас" defaultOpen={false}>
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <Label className="text-xs text-muted-foreground">Шаг рам (м)</Label>
            <div className="flex items-center gap-1">
              <input type="number" min={0.5} step={0.5}
                value={baySpacing}
                onFocus={(e) => e.target.select()}
                onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v > 0) updateFrame({ baySpacing: v }); }}
                className="w-16 text-right text-sm font-mono font-bold text-primary bg-transparent border-b border-primary/40 focus:border-primary focus:outline-none"
              />
              <span className="text-xs text-muted-foreground">м</span>
            </div>
          </div>
          <Slider min={3} max={9} step={0.5} value={baySpacing} onChange={(e) => updateFrame({ baySpacing: Number(e.target.value) })} />
        </div>

        <div className="flex justify-between items-center p-2 bg-muted rounded-md">
          <span className="text-xs text-muted-foreground">Количество рам:</span>
          <span className="text-sm font-mono font-bold text-primary">{bayCount + 1} шт</span>
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Сечение колонн</Label>
          <select
            value={columnSection}
            onChange={(e) => updateFrame({ columnSection: e.target.value })}
            className="w-full h-9 bg-background border border-border rounded-md px-3 text-sm text-foreground focus:outline-none focus:ring-2 ring-primary"
          >
            {columnSections.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <Input
            placeholder="Своё сечение, напр. 120×80 или HEA200"
            value={customColumnSection}
            onChange={(e) => updateCustomColumnSection(e.target.value)}
            className="text-xs h-8 bg-background/60 placeholder:text-muted-foreground/60"
          />
          {customColumnSection && (
            <div className="text-xs text-primary font-medium px-1">
              В КП: {customColumnSection}
            </div>
          )}
        </div>

        {/* ── Bracing controls ─────────────────────────────── */}
        <div className="border-t border-border pt-3 space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Связи</Label>
          <div className="flex items-center justify-between">
            <span className="text-xs text-foreground">Связи в стенах</span>
            <Toggle on={showBracing} onToggle={() => setDisplay({ showBracing: !showBracing })} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-foreground">Связи в кровле</span>
              <div className="text-xs text-muted-foreground">по умолч. выключено</div>
            </div>
            <Toggle on={showRoofBracing} onToggle={() => setDisplay({ showRoofBracing: !showRoofBracing })} />
          </div>
        </div>
      </div>
    </PanelSection>
  );
}

export function TrussSection() {
  const {
    trussType, infillType, topChordThickness, bottomChordThickness, infillThickness,
    trussSegments, trussCenterStyle, trussCenterGap,
    rhombusSegments, rhombusCenterStyle, rhombusCenterGap,
    updateTruss, showTrusses, setDisplay
  } = useHangarStore();

  return (
    <PanelSection title="Фермы" defaultOpen={false}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Отображение ферм</Label>
          <button
            onClick={() => setDisplay({ showTrusses: !showTrusses })}
            className={`relative w-10 h-5 rounded-full transition-colors ${showTrusses ? 'bg-primary' : 'bg-muted-foreground/30'}`}
          >
            <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${showTrusses ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Тип фермы</Label>
          <div className="grid grid-cols-2 gap-2">
            {(['triangular', 'parallel'] as TrussType[]).map((t) => (
              <Button key={t} variant={trussType === t ? 'primary' : 'outline'} size="sm"
                className="text-xs" onClick={() => updateTruss({ trussType: t })}>
                {t === 'triangular' ? 'Треугольная' : 'С парал. поясами'}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Заполнение решётки</Label>
          <div className="grid grid-cols-3 gap-2">
            {(['triangle', 'rhombus', 'cross'] as InfillType[]).map((t) => (
              <Button key={t} variant={infillType === t ? 'primary' : 'outline'} size="sm"
                className="text-xs" onClick={() => updateTruss({ infillType: t })}>
                {t === 'triangle' ? '△ Трёуг.' : t === 'rhombus' ? '◇ Ромб' : '✕ Крест'}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-border">
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <Label className="text-xs text-muted-foreground">Верхний пояс (мм)</Label>
              <span className="text-sm font-mono font-bold text-primary">{Math.round(topChordThickness * 1000)} мм</span>
            </div>
            <Slider min={80} max={300} step={10}
              value={Math.round(topChordThickness * 1000)}
              onChange={(e) => updateTruss({ topChordThickness: Number(e.target.value) / 1000 })} />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <Label className="text-xs text-muted-foreground">Нижний пояс (мм)</Label>
              <span className="text-sm font-mono font-bold text-primary">{Math.round(bottomChordThickness * 1000)} мм</span>
            </div>
            <Slider min={80} max={300} step={10}
              value={Math.round(bottomChordThickness * 1000)}
              onChange={(e) => updateTruss({ bottomChordThickness: Number(e.target.value) / 1000 })} />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <Label className="text-xs text-muted-foreground">Раскосы (мм)</Label>
              <span className="text-sm font-mono font-bold text-primary">{Math.round(infillThickness * 1000)} мм</span>
            </div>
            <Slider min={50} max={200} step={10}
              value={Math.round(infillThickness * 1000)}
              onChange={(e) => updateTruss({ infillThickness: Number(e.target.value) / 1000 })} />
          </div>
        </div>

        {/* ── Per-infill half-truss controls ── */}
        {(infillType === 'triangle' || infillType === 'rhombus') && (() => {
          const isTriangle = infillType === 'triangle';
          const segs      = isTriangle ? trussSegments    : rhombusSegments;
          const style     = isTriangle ? trussCenterStyle : rhombusCenterStyle;
          const gap       = isTriangle ? trussCenterGap   : rhombusCenterGap;
          const setSegs   = (v: number) => isTriangle
            ? updateTruss({ trussSegments: v })
            : updateTruss({ rhombusSegments: v });
          const setStyle  = (v: 'single' | 'double') => isTriangle
            ? updateTruss({ trussCenterStyle: v })
            : updateTruss({ rhombusCenterStyle: v });
          const setGap    = (v: number) => isTriangle
            ? updateTruss({ trussCenterGap: v })
            : updateTruss({ rhombusCenterGap: v });

          return (
            <>
              <div className="space-y-2 pt-2 border-t border-border">
                <div className="flex justify-between items-center">
                  <Label className="text-xs text-muted-foreground">Панелей на полупролёт</Label>
                  <span className="text-sm font-mono font-bold text-primary">{segs}</span>
                </div>
                <Slider min={2} max={8} step={1}
                  value={segs}
                  onChange={(e) => setSegs(Number(e.target.value))} />
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <Label className="text-xs text-muted-foreground">Центральная стойка</Label>
                <div className="flex gap-2">
                  {(['single', 'double'] as const).map((s) => (
                    <button key={s} onClick={() => setStyle(s)}
                      className={`flex-1 text-xs py-1 rounded border transition-colors ${
                        style === s
                          ? 'bg-primary text-white border-primary'
                          : 'border-border text-muted-foreground hover:border-primary/50'
                      }`}>
                      {s === 'single' ? 'Одна' : 'Две'}
                    </button>
                  ))}
                </div>
                {style === 'double' && (
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <Label className="text-xs text-muted-foreground">Зазор между стойками</Label>
                      <span className="text-sm font-mono font-bold text-primary">{Math.round(gap * 1000)} мм</span>
                    </div>
                    <Slider min={50} max={500} step={10}
                      value={Math.round(gap * 1000)}
                      onChange={(e) => setGap(Number(e.target.value) / 1000)} />
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </div>
    </PanelSection>
  );
}

export function PurlinsSection() {
  const { roofPurlins, roofPurlinSpacing, wallPurlins, wallPurlinSpacing, showPurlins, updatePurlins, setDisplay } = useHangarStore();

  return (
    <PanelSection title="Прогоны" defaultOpen={false}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Отображение прогонов</Label>
          <button
            onClick={() => setDisplay({ showPurlins: !showPurlins })}
            className={`relative w-10 h-5 rounded-full transition-colors ${showPurlins ? 'bg-primary' : 'bg-muted-foreground/30'}`}
          >
            <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${showPurlins ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>

        <div className="space-y-3 p-3 bg-muted/50 rounded-lg border border-border">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold">Прогоны по фермам</Label>
            <input type="checkbox" checked={roofPurlins} onChange={(e) => updatePurlins({ roofPurlins: e.target.checked })} className="accent-primary" />
          </div>
          {roofPurlins && (
            <div className="space-y-1">
              <div className="flex justify-between">
                <Label className="text-xs text-muted-foreground">Шаг (м)</Label>
                <span className="text-xs font-mono font-bold">{roofPurlinSpacing} м</span>
              </div>
              <Slider min={0.5} max={3} step={0.25} value={roofPurlinSpacing}
                onChange={(e) => updatePurlins({ roofPurlinSpacing: Number(e.target.value) })} />
            </div>
          )}
        </div>

        <div className="space-y-3 p-3 bg-muted/50 rounded-lg border border-border">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold">Прогоны по колоннам</Label>
            <input type="checkbox" checked={wallPurlins} onChange={(e) => updatePurlins({ wallPurlins: e.target.checked })} className="accent-primary" />
          </div>
          {wallPurlins && (
            <div className="space-y-1">
              <div className="flex justify-between">
                <Label className="text-xs text-muted-foreground">Шаг (м)</Label>
                <span className="text-xs font-mono font-bold">{wallPurlinSpacing} м</span>
              </div>
              <Slider min={0.5} max={3} step={0.25} value={wallPurlinSpacing}
                onChange={(e) => updatePurlins({ wallPurlinSpacing: Number(e.target.value) })} />
            </div>
          )}
        </div>
      </div>
    </PanelSection>
  );
}

export function EnclosureSection() {
  const {
    roofColor, wallColor, roofInsulation, wallInsulation,
    wallMaterial, roofMaterial, panelOrientation,
    updateEnclosure,
  } = useHangarStore();

  const matBtn = (active: boolean) =>
    `flex-1 text-xs py-1 rounded border transition-colors ${
      active
        ? 'bg-primary text-primary-foreground border-primary'
        : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted'
    }`;

  return (
    <PanelSection title="Кровля и Стены" defaultOpen={false}>
      <div className="space-y-4">

        {/* ── Ориентация панелей ─── */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Ориентация панелей</Label>
          <div className="flex gap-1.5">
            <button className={matBtn(panelOrientation === 'vertical')}
              onClick={() => updateEnclosure({ panelOrientation: 'vertical' })}>
              Вертикально
            </button>
            <button className={matBtn(panelOrientation === 'horizontal')}
              onClick={() => updateEnclosure({ panelOrientation: 'horizontal' })}>
              Горизонтально
            </button>
          </div>
        </div>

        {/* ── Тип кровли ─── */}
        <div className="space-y-1.5 pt-2 border-t border-border">
          <Label className="text-xs text-muted-foreground">Тип кровли</Label>
          <div className="flex gap-1.5">
            <button className={matBtn(roofMaterial === 'profiled-sheet')}
              onClick={() => updateEnclosure({ roofMaterial: 'profiled-sheet' })}>
              Профлист
            </button>
            <button className={matBtn(roofMaterial === 'sandwich-panel')}
              onClick={() => updateEnclosure({ roofMaterial: 'sandwich-panel' })}>
              Сэндвич
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Цвет кровли</Label>
          <div className="flex flex-wrap gap-2">
            {COLOR_PRESETS.map((c) => (
              <button
                key={c.hex}
                onClick={() => updateEnclosure({ roofColor: c.hex })}
                title={c.name}
                className={`w-8 h-8 rounded-full border-2 transition-transform ${roofColor === c.hex ? 'border-primary scale-110 ring-2 ring-primary ring-offset-1' : 'border-border'}`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Утепление кровли</Label>
          <input type="checkbox" checked={roofInsulation} onChange={(e) => updateEnclosure({ roofInsulation: e.target.checked })} className="accent-primary" />
        </div>

        {/* ── Тип стен ─── */}
        <div className="space-y-1.5 pt-2 border-t border-border">
          <Label className="text-xs text-muted-foreground">Тип стен</Label>
          <div className="flex gap-1.5">
            <button className={matBtn(wallMaterial === 'profiled-sheet')}
              onClick={() => updateEnclosure({ wallMaterial: 'profiled-sheet' })}>
              Профлист
            </button>
            <button className={matBtn(wallMaterial === 'sandwich-panel')}
              onClick={() => updateEnclosure({ wallMaterial: 'sandwich-panel' })}>
              Сэндвич
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Цвет стен</Label>
          <div className="flex flex-wrap gap-2">
            {COLOR_PRESETS.map((c) => (
              <button
                key={c.hex}
                onClick={() => updateEnclosure({ wallColor: c.hex })}
                title={c.name}
                className={`w-8 h-8 rounded-full border-2 transition-transform ${wallColor === c.hex ? 'border-primary scale-110 ring-2 ring-primary ring-offset-1' : 'border-border'}`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Утепление стен</Label>
          <input type="checkbox" checked={wallInsulation} onChange={(e) => updateEnclosure({ wallInsulation: e.target.checked })} className="accent-primary" />
        </div>
      </div>
    </PanelSection>
  );
}

// ─── OpeningsSection with editable cards ─────────────────────────────────────
const WALL_LABELS: Record<string, string> = {
  front: 'Торец пер.',
  back: 'Торец зад.',
  left: 'Бок. лев.',
  right: 'Бок. пр.',
};

const TYPE_ICONS: Record<string, string> = {
  gate: '🚪',
  door: '🚶',
  window: '🪟',
  ventilation: '💨',
};

const TYPE_LABELS: Record<string, string> = {
  gate: 'Ворота',
  door: 'Дверь',
  window: 'Окно',
  ventilation: 'Вентиляция',
};

function OpeningCard({
  op,
  wallHalfLength,
  wallHeight,
  onRemove,
  onUpdate,
  onDuplicate,
}: {
  op: Opening;
  wallHalfLength: number;
  wallHeight: number;
  onRemove: () => void;
  onUpdate: (updates: Partial<Opening>) => void;
  onDuplicate: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const isOnGableWall = op.wall === 'front' || op.wall === 'back';
  // Limits based on wall orientation
  const maxW = isOnGableWall ? wallHalfLength * 2 - 0.4 : wallHalfLength * 2 - 0.4;
  const maxH = wallHeight - 0.3;
  const offsetRange = isOnGableWall
    ? [-(wallHalfLength - op.width / 2 - 0.1), wallHalfLength - op.width / 2 - 0.1]
    : [-(wallHalfLength - op.width / 2 - 0.1), wallHalfLength - op.width / 2 - 0.1];

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      {/* Header row */}
      <div
        className="flex items-center gap-2 px-3 py-2 bg-muted/50 cursor-pointer hover:bg-muted transition-colors select-none"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="text-base leading-none">{TYPE_ICONS[op.type]}</span>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-foreground">{TYPE_LABELS[op.type]}</div>
          <div className="text-xs text-muted-foreground">{WALL_LABELS[op.wall]} · {op.width}×{op.height} м</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => { e.stopPropagation(); onDuplicate(); }}
            title="Дублировать"
            className="p-1 text-muted-foreground hover:text-primary transition-colors"
          >
            <Copy size={12} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
            title="Удалить"
            className="p-1 text-muted-foreground hover:text-destructive transition-colors"
          >
            <Trash2 size={12} />
          </button>
          {expanded ? <ChevronUp size={12} className="text-muted-foreground" /> : <ChevronDown size={12} className="text-muted-foreground" />}
        </div>
      </div>

      {/* Expanded editor */}
      {expanded && (
        <div className="px-3 pb-3 pt-2 space-y-3 border-t border-border bg-background">
          {/* Wall selector */}
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Стена</Label>
            <div className="grid grid-cols-2 gap-1">
              {(['front', 'back', 'left', 'right'] as WallSide[]).map((w) => (
                <button
                  key={w}
                  onClick={() => onUpdate({ wall: w })}
                  className={`text-xs py-1 px-2 rounded border transition-colors ${op.wall === w
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-muted-foreground hover:border-muted-foreground'
                    }`}
                >
                  {WALL_LABELS[w]}
                </button>
              ))}
            </div>
          </div>

          {/* Width */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <Label className="text-xs text-muted-foreground">Ширина</Label>
              <span className="text-xs font-mono font-bold text-primary">{op.width} м</span>
            </div>
            <Slider
              min={op.type === 'ventilation' ? 0.3 : 0.6}
              max={maxW}
              step={0.1}
              value={Math.min(op.width, maxW)}
              onChange={(e) => onUpdate({ width: Number(e.target.value) })}
            />
          </div>

          {/* Height */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <Label className="text-xs text-muted-foreground">Высота</Label>
              <span className="text-xs font-mono font-bold text-primary">{op.height} м</span>
            </div>
            <Slider
              min={op.type === 'ventilation' ? 0.2 : 0.4}
              max={maxH}
              step={0.1}
              value={Math.min(op.height, maxH)}
              onChange={(e) => onUpdate({ height: Number(e.target.value) })}
            />
          </div>

          {/* Offset X (along wall) */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <Label className="text-xs text-muted-foreground">Смещение по стене</Label>
              <span className="text-xs font-mono font-bold text-primary">{op.offsetX.toFixed(1)} м</span>
            </div>
            <Slider
              min={Math.max(-20, offsetRange[0])}
              max={Math.min(20, offsetRange[1])}
              step={0.1}
              value={op.offsetX}
              onChange={(e) => onUpdate({ offsetX: Number(e.target.value) })}
            />
          </div>

          {/* Offset Y (from floor) */}
          <div className="space-y-1">
            <div className="flex justify-between">
              <Label className="text-xs text-muted-foreground">Высота от пола</Label>
              <span className="text-xs font-mono font-bold text-primary">{(op.offsetY ?? 0).toFixed(1)} м</span>
            </div>
            <Slider
              min={0}
              max={Math.max(0, wallHeight - op.height - 0.1)}
              step={0.1}
              value={op.offsetY ?? 0}
              onChange={(e) => onUpdate({ offsetY: Number(e.target.value) })}
            />
          </div>

          {/* Validation warning */}
          {(op.width > maxW || op.height > maxH) && (
            <div className="text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded px-2 py-1">
              ⚠ Размер проёма превышает допустимый для данной стены
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function OpeningsSection() {
  const { openings, addOpening, removeOpening, updateOpening, height, width, length } = useHangarStore();

  const wallHalfW = width / 2;   // for front/back walls: x goes ±wallHalfW
  const wallHalfL = length / 2;  // for left/right walls: z goes ±wallHalfL

  // Auto-offset duplicate openings so they don't stack
  const addOpeningAutoOffset = (base: Omit<Opening, 'id'>) => {
    const sameWallSameType = openings.filter(
      (o) => o.wall === base.wall && o.type === base.type
    );
    let offsetX = base.offsetX;
    if (sameWallSameType.length > 0) {
      const step = base.width + 0.5;
      offsetX = base.offsetX + step * sameWallSameType.length;
    }
    addOpening({ ...base, offsetX });
  };

  return (
    <PanelSection title="Проёмы" defaultOpen={false}>
      <div className="space-y-3">
        {/* Existing opening cards */}
        {openings.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-3">
            Проёмы не добавлены. Нажмите кнопку ниже.
          </p>
        )}

        {openings.map((op) => {
          const isGable = op.wall === 'front' || op.wall === 'back';
          const wallHalf = isGable ? wallHalfW : wallHalfL;
          return (
            <OpeningCard
              key={op.id}
              op={op}
              wallHalfLength={wallHalf}
              wallHeight={height}
              onRemove={() => removeOpening(op.id)}
              onUpdate={(updates) => updateOpening(op.id, updates)}
              onDuplicate={() => addOpening({ ...op })}
            />
          );
        })}

        {/* Add buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button
            variant="outline" size="sm" className="text-xs gap-1"
            onClick={() => addOpeningAutoOffset({ type: 'gate', wall: 'front', width: 4.5, height: 4.2, offsetX: 0, offsetY: 0 })}
          >
            <Plus size={12} /> Ворота
          </Button>
          <Button
            variant="outline" size="sm" className="text-xs gap-1"
            onClick={() => addOpeningAutoOffset({ type: 'door', wall: 'front', width: 1.2, height: 2.1, offsetX: -3, offsetY: 0 })}
          >
            <Plus size={12} /> Дверь
          </Button>
          <Button
            variant="outline" size="sm" className="text-xs gap-1"
            onClick={() => addOpeningAutoOffset({ type: 'window', wall: 'left', width: 1.5, height: 1.2, offsetX: 0, offsetY: 2 })}
          >
            <Plus size={12} /> Окно
          </Button>
          <Button
            variant="outline" size="sm" className="text-xs gap-1"
            onClick={() => addOpeningAutoOffset({ type: 'ventilation', wall: 'right', width: 0.6, height: 0.5, offsetX: 0, offsetY: height - 1.5 })}
          >
            <Plus size={12} /> Вент.
          </Button>
        </div>
      </div>
    </PanelSection>
  );
}

export function SteelSection() {
  const state = useHangarStore();
  const calc = calculateStructure(state);

  return (
    <PanelSection title="Металлоконструкции" defaultOpen={false}>
      <div className="space-y-3">
        <div className="text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-md p-2">
          ⚠ Расчёт предварительный. Не является официальной спецификацией.
        </div>

        <div className="space-y-1">
          <div className="grid grid-cols-4 gap-1 text-xs text-muted-foreground font-medium pb-1 border-b border-border">
            <span>Элемент</span>
            <span className="text-right">Кол-во</span>
            <span className="text-right">Сечение</span>
            <span className="text-right">Масса</span>
          </div>

          {[calc.steel.columns, calc.steel.trusses, calc.steel.roofPurlins, calc.steel.wallPurlins, calc.steel.bracing].map((el) => (
            el.count > 0 && (
              <div key={el.name} className="grid grid-cols-4 gap-1 text-xs py-1 border-b border-border/50">
                <span className="text-foreground truncate">{el.nameRu}</span>
                <span className="text-right text-muted-foreground">{el.count} шт</span>
                <span className="text-right text-muted-foreground font-mono">{el.section}</span>
                <span className="text-right font-mono">{formatNumber(el.totalMass / 1000, 2)} т</span>
              </div>
            )
          ))}

          <div className="grid grid-cols-4 gap-1 text-sm pt-2 font-bold text-primary">
            <span className="col-span-3">ИТОГО металл:</span>
            <span className="text-right font-mono">{formatNumber(calc.steel.totalTons, 2)} т</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border">
          <div>
            <div className="text-xs text-muted-foreground">Рам</div>
            <div className="text-sm font-mono font-bold">{calc.frameCount} шт</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Шагов</div>
            <div className="text-sm font-mono font-bold">{calc.bayCount}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Площадь</div>
            <div className="text-sm font-mono font-bold">{formatNumber(calc.areas.floor)} м²</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Объем</div>
            <div className="text-sm font-mono font-bold">{formatNumber(calc.areas.volume)} м³</div>
          </div>
        </div>
      </div>
    </PanelSection>
  );
}

export function ProposalSection() {
  const state = useHangarStore();
  const calc = calculateStructure(state);
  const [copied, setCopied] = useState(false);
  const { pricePerM2, cashCoeff, vatCoeff, pdfShowSteelCalc, pdfShowLabels, pdfShowTrussSection, updateKP } = state;

  const area = state.width * state.length;
  const total = pricePerM2 > 0 ? pricePerM2 * area : 0;
  const fmtRub = (n: number) => Math.round(n).toLocaleString('ru-RU') + ' ₽';

  const typeLabels: Record<string, string> = {
    gable: 'Двускатный ангар', 'lean-to': 'Односкатный навес',
    arch: 'Арочный ангар', straight: 'Прямостенный ангар',
  };

  const proposalText = `
КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ — АНГАРИУМ (angarium.ru)
===================================================
Объект: Быстровозводимый ангар · ${state.width}×${state.length}×${state.height} м
Заказчик: ${state.clientName || '—'}
Менеджер: ${state.managerName || '—'}
Дата: ${new Date().toLocaleDateString('ru-RU')}

ТИП: ${typeLabels[state.type]}
Площадь: ${formatNumber(calc.areas.floor)} м²
Металл: ${formatNumber(calc.steel.totalTons, 2)} т
${pricePerM2 > 0 ? `Цена за м²: ${fmtRub(pricePerM2)}\nИтого: ${fmtRub(total)}\nНаличный: ${fmtRub(total * cashCoeff)}\nБезналичный (НДС): ${fmtRub(total * vatCoeff)}` : ''}
${state.comments ? `\nПримечания:\n${state.comments}` : ''}

Предложение действительно 10 дней. Расчёт предварительный.
`.trim();

  const handleCopy = () => {
    navigator.clipboard.writeText(proposalText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <PanelSection title="Данные КП / Цена" defaultOpen={false}>
      <div className="space-y-4">

        {/* Client / Manager */}
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Заказчик</Label>
          <Input
            value={state.clientName}
            onChange={(e) => state.updateProjectInfo({ clientName: e.target.value })}
            placeholder="Название организации"
            className="text-xs"
          />
        </div>
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Менеджер</Label>
          <Input
            value={state.managerName}
            onChange={(e) => state.updateProjectInfo({ managerName: e.target.value })}
            placeholder="Ф.И.О."
            className="text-xs"
          />
        </div>
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground">Комментарий</Label>
          <textarea
            value={state.comments}
            onChange={(e) => state.updateProjectInfo({ comments: e.target.value })}
            placeholder="Дополнительные требования..."
            rows={3}
            className="w-full text-xs bg-background border border-border rounded-md px-3 py-2 text-foreground focus:outline-none focus:ring-2 ring-primary resize-none"
          />
        </div>

        {/* PDF Theme */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Тема PDF</Label>
          <div className="grid grid-cols-2 gap-1.5">
            {(['dark', 'light'] as const).map((t) => (
              <button key={t}
                onClick={() => state.updateProjectInfo({ pdfTheme: t })}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-all ${state.pdfTheme === t
                  ? t === 'dark' ? 'bg-slate-800 text-blue-400 border-blue-600 shadow-md' : 'bg-slate-100 text-blue-700 border-blue-400 shadow-md'
                  : 'border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground'}`}
              >
                <span className="text-base leading-none">{t === 'dark' ? '◼' : '◻'}</span>
                {t === 'dark' ? 'Тёмный' : 'Светлый'}
              </button>
            ))}
          </div>
        </div>

        {/* ── Price block ─────────────────────────────────────────────────── */}
        <div className="space-y-3 pt-3 border-t border-border">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Блок цены</Label>

          <div className="space-y-1.5">
            <div className="flex justify-between">
              <Label className="text-xs text-muted-foreground">Цена за м²</Label>
              <span className="text-xs font-mono text-primary">{pricePerM2 > 0 ? fmtRub(pricePerM2) : '—'}</span>
            </div>
            <Input
              type="number"
              value={pricePerM2 || ''}
              onChange={(e) => updateKP({ pricePerM2: Number(e.target.value) })}
              placeholder="0 ₽/м²"
              className="text-xs font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Коэф. наличные</Label>
              <Input type="number" step="0.05" value={cashCoeff}
                onChange={(e) => updateKP({ cashCoeff: Number(e.target.value) })}
                className="text-xs font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Коэф. НДС</Label>
              <Input type="number" step="0.05" value={vatCoeff}
                onChange={(e) => updateKP({ vatCoeff: Number(e.target.value) })}
                className="text-xs font-mono" />
            </div>
          </div>

          {pricePerM2 > 0 && (
            <div className="space-y-1.5 bg-primary/8 border border-primary/20 rounded-lg p-3">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{formatNumber(area)} м² × {fmtRub(pricePerM2)}</span>
                <span className="font-mono font-bold">{fmtRub(total)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">💵 Наличный</span>
                <span className="font-mono font-bold text-green-400">{fmtRub(total * cashCoeff)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">🧾 Безналичный (НДС {Math.round((vatCoeff-1)*100)}%)</span>
                <span className="font-mono font-bold">{fmtRub(total * vatCoeff)}</span>
              </div>
            </div>
          )}
        </div>

        {/* ── PDF content toggles ─────────────────────────────────────────── */}
        <div className="space-y-2 pt-2 border-t border-border">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Содержание PDF</Label>
          {([
            { key: 'pdfShowSteelCalc'   as const, label: 'Расчёт металлоконструкций', val: pdfShowSteelCalc },
            { key: 'pdfShowLabels'       as const, label: 'Подписи элементов',         val: pdfShowLabels },
            { key: 'pdfShowTrussSection' as const, label: 'Схема фермы (разрез)',       val: pdfShowTrussSection },
          ]).map(({ key, label, val }) => (
            <div key={key} className="flex items-center justify-between">
              <Label className="text-xs text-foreground">{label}</Label>
              <button onClick={() => updateKP({ [key]: !val } as any)}
                className={`relative w-10 h-5 rounded-full transition-colors ${val ? 'bg-primary' : 'bg-muted-foreground/30'}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${val ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </div>
          ))}
        </div>

        {/* Text preview + copy */}
        <div className="text-xs bg-muted/30 rounded-md p-3 border border-border font-mono text-muted-foreground leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap">
          {proposalText.substring(0, 350)}...
        </div>

        <Button variant="outline" className="w-full gap-2 text-xs" onClick={handleCopy}>
          {copied ? <><Check size={14} className="text-green-400" /> Скопировано!</> : <><Copy size={14} /> Скопировать текст КП</>}
        </Button>
      </div>
    </PanelSection>
  );
}

// ─── CommercialSection — cutaway / presentation mode ─────────────────────────
export function CommercialSection() {
  const {
    cutawayEnabled, cutawayPercent, cutawayAxis, cutawayShowRoof, cutawayShowWalls, cutawayShowGables,
    shellOpacity, highlightTrusses, showLabels, showExtendedLabels, showCutEdge, displayMode,
    setCutaway, setDisplay, triggerCameraPreset,
  } = useHangarStore();

  const PERCENTS = [25, 50, 75, 100];
  const AXES: { val: CutawayAxis; label: string }[] = [
    { val: 'z', label: 'По длине' },
    { val: 'x', label: 'По ширине' },
  ];

  return (
    <PanelSection title="Коммерческий вид" defaultOpen={false}>
      <div className="space-y-4">
        {/* Master toggle */}
        <div className="flex items-center justify-between p-2.5 bg-primary/10 border border-primary/20 rounded-lg">
          <div className="flex items-center gap-2">
            <Scissors size={14} className="text-primary" />
            <span className="text-sm font-semibold text-primary">Режим среза</span>
          </div>
          <button
            onClick={() => setCutaway({ cutawayEnabled: !cutawayEnabled })}
            className={`relative w-11 h-6 rounded-full transition-colors ${cutawayEnabled ? 'bg-primary' : 'bg-muted-foreground/30'}`}
          >
            <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${cutawayEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>

        {cutawayEnabled && (
          <>
            {/* Axis selector */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Направление среза</Label>
              <div className="grid grid-cols-2 gap-2">
                {AXES.map(({ val, label }) => (
                  <button
                    key={val}
                    onClick={() => setCutaway({ cutawayAxis: val })}
                    className={`text-xs py-1.5 px-3 rounded-md border transition-colors ${cutawayAxis === val
                      ? 'border-primary bg-primary/15 text-primary font-semibold'
                      : 'border-border text-muted-foreground hover:border-muted-foreground'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Percent of closed zone */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label className="text-xs text-muted-foreground">Закрытая часть</Label>
                <span className="text-xs font-mono font-bold text-primary">{cutawayPercent}%</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {PERCENTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => setCutaway({ cutawayPercent: p })}
                    className={`text-xs py-1 rounded border transition-colors ${cutawayPercent === p
                      ? 'border-primary bg-primary/15 text-primary font-bold'
                      : 'border-border text-muted-foreground hover:border-muted-foreground'}`}
                  >
                    {p}%
                  </button>
                ))}
              </div>
              <Slider
                min={10} max={90} step={5} value={cutawayPercent}
                onChange={(e) => setCutaway({ cutawayPercent: Number(e.target.value) })}
              />
            </div>

            {/* What to show */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Показывать обшивку</Label>
              {[
                { key: 'cutawayShowRoof' as const, label: 'Кровлю', val: cutawayShowRoof },
                { key: 'cutawayShowWalls' as const, label: 'Стены', val: cutawayShowWalls },
                { key: 'cutawayShowGables' as const, label: 'Торцы', val: cutawayShowGables },
              ].map(({ key, label, val }) => (
                <div key={key} className="flex items-center justify-between">
                  <Label className="text-xs text-foreground">{label}</Label>
                  <input
                    type="checkbox" checked={val}
                    onChange={(e) => setCutaway({ [key]: e.target.checked } as any)}
                    className="accent-primary w-4 h-4"
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {/* Shell opacity */}
        <div className="space-y-1.5 pt-2 border-t border-border">
          <div className="flex justify-between items-center">
            <Label className="text-xs text-muted-foreground">Прозрачность обшивки</Label>
            <span className="text-xs font-mono font-bold text-primary">{shellOpacity}%</span>
          </div>
          <Slider
            min={0} max={100} step={5} value={shellOpacity}
            onChange={(e) => setCutaway({ shellOpacity: Number(e.target.value) })}
          />
          <div className="flex gap-2">
            {[{ v: 100, l: 'Сплош.' }, { v: 40, l: 'Полупр.' }, { v: 0, l: 'Убрать' }].map(({ v, l }) => (
              <button
                key={v}
                onClick={() => setCutaway({ shellOpacity: v })}
                className={`flex-1 text-xs py-1 rounded border transition-colors ${shellOpacity === v
                  ? 'border-primary text-primary bg-primary/10'
                  : 'border-border text-muted-foreground hover:border-muted-foreground'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Truss highlight + labels */}
        <div className="space-y-2 pt-2 border-t border-border">
          {([
            { key: 'highlightTrusses' as const, label: 'Выделить фермы',      val: highlightTrusses },
            { key: 'showLabels' as const,        label: 'Подписи элементов',    val: showLabels },
            { key: 'showExtendedLabels' as const,label: '↳ Расширенные подписи',val: showExtendedLabels },
            { key: 'showCutEdge' as const,       label: 'Янтарная линия среза', val: showCutEdge },
          ]).map(({ key, label, val }) => (
            <div key={key} className="flex items-center justify-between">
              <Label className="text-xs text-foreground">{label}</Label>
              <button
                onClick={() => setCutaway({ [key]: !val } as any)}
                className={`relative w-10 h-5 rounded-full transition-colors ${val ? 'bg-primary' : 'bg-muted-foreground/30'}`}
              >
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${val ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </div>
          ))}
        </div>

        {/* Quick display presets */}
        <div className="space-y-2 pt-2 border-t border-border">
          <Label className="text-xs text-muted-foreground uppercase tracking-wider">Быстрые режимы</Label>
          <div className="space-y-1.5">
            <button
              className="w-full text-left text-xs px-3 py-2 rounded-md border border-border hover:border-primary hover:bg-primary/5 transition-colors text-muted-foreground"
              onClick={() => {
                setCutaway({ cutawayEnabled: true, cutawayPercent: 50, shellOpacity: 100, highlightTrusses: true });
                setDisplay({ displayMode: 'combined' });
              }}
            >
              ✂️ Половина профлист / Половина каркас
            </button>
            <button
              className="w-full text-left text-xs px-3 py-2 rounded-md border border-border hover:border-primary hover:bg-primary/5 transition-colors text-muted-foreground"
              onClick={() => {
                setCutaway({ cutawayEnabled: false, shellOpacity: 35 });
                setDisplay({ displayMode: 'combined' });
              }}
            >
              👁 Каркас + прозрачная оболочка
            </button>
            <button
              className="w-full text-left text-xs px-3 py-2 rounded-md border border-border hover:border-primary hover:bg-primary/5 transition-colors text-muted-foreground"
              onClick={() => {
                setCutaway({ cutawayEnabled: false, shellOpacity: 100, highlightTrusses: false });
                setDisplay({ displayMode: 'shell' });
              }}
            >
              🏗 Чистая оболочка
            </button>
          </div>
        </div>

        {/* Camera preset */}
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-2 text-xs border-primary/30 text-primary hover:bg-primary/10"
          onClick={triggerCameraPreset}
        >
          <Camera size={13} /> Оптимальный ракурс для КП
        </Button>
      </div>
    </PanelSection>
  );
}

// ─── KP Labels Section ─────────────────────────────────────────────────────────
export function KpLabelsSection() {
  const {
    trussLabelTop, trussLabelBottom, trussLabelInfill, trussLegendFontScale,
    trussTopSectionLabel, trussBottomSectionLabel, trussInfillSectionLabel,
    updateTruss,
  } = useHangarStore();

  const rows = [
    {
      label:        'Верхний пояс (ВП)',
      prefixField:  'trussLabelTop'          as const,
      prefixValue:  trussLabelTop,
      sectionField: 'trussTopSectionLabel'   as const,
      sectionValue: trussTopSectionLabel,
      placeholder:  'авто (напр. 120×8)',
    },
    {
      label:        'Нижний пояс (НП)',
      prefixField:  'trussLabelBottom'           as const,
      prefixValue:  trussLabelBottom,
      sectionField: 'trussBottomSectionLabel'    as const,
      sectionValue: trussBottomSectionLabel,
      placeholder:  'авто (напр. 160×8)',
    },
    {
      label:        'Заполнение',
      prefixField:  'trussLabelInfill'           as const,
      prefixValue:  trussLabelInfill,
      sectionField: 'trussInfillSectionLabel'    as const,
      sectionValue: trussInfillSectionLabel,
      placeholder:  'авто (напр. 80×5)',
    },
  ];

  return (
    <PanelSection title="Подписи в КП" defaultOpen={false}>
      <div className="space-y-3">
        <Label className="text-xs font-semibold text-foreground">Легенда схемы фермы</Label>

        {/* Column headers */}
        <div className="grid grid-cols-[1fr_1fr] gap-2 text-[10px] text-muted-foreground/60 px-0.5">
          <span>Подпись</span>
          <span>Сечение</span>
        </div>

        <div className="space-y-2">
          {rows.map(({ label, prefixField, prefixValue, sectionField, sectionValue, placeholder }) => (
            <div key={prefixField} className="space-y-0.5">
              <span className="text-[10px] text-muted-foreground">{label}</span>
              <div className="grid grid-cols-[1fr_1fr] gap-2">
                <Input
                  value={prefixValue}
                  onChange={(e) => updateTruss({ [prefixField]: e.target.value })}
                  className="text-xs h-7 bg-background/60"
                />
                <div className="flex items-center gap-1">
                  <Input
                    value={sectionValue}
                    placeholder={placeholder}
                    onChange={(e) => updateTruss({ [sectionField]: e.target.value })}
                    className="text-xs h-7 bg-background/60 placeholder:text-muted-foreground/40"
                  />
                  <span className="text-[10px] text-muted-foreground shrink-0">мм</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 pt-1">
          <span className="text-xs text-muted-foreground w-36 shrink-0">
            Размер шрифта ×{trussLegendFontScale.toFixed(1)}
          </span>
          <input
            type="range" min={0.5} max={1.8} step={0.1}
            value={trussLegendFontScale}
            onChange={(e) => updateTruss({ trussLegendFontScale: Number(e.target.value) })}
            className="flex-1 accent-primary"
          />
        </div>
      </div>
    </PanelSection>
  );
}

// ─── FOUNDATION PARAMS SECTION ───────────────────────────────────────────────
export function FoundationParamsSection() {
  const {
    foundationDims, foundationConcreteMark,
    foundationHasRebar, pdfShowFoundation,
    setFoundationDims, updateFoundation, updateKP,
  } = useHangarStore();

  const updateDim = (id: string, patch: Partial<{ label: string; value: number; visible: boolean }>) => {
    setFoundationDims(foundationDims.map(d => d.id === id ? { ...d, ...patch } : d));
  };

  return (
    <PanelSection title="Разрез бетонирования">
      <div className="space-y-4">

        {/* КП toggle */}
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Показывать в КП</Label>
          <button
            onClick={() => updateKP({ pdfShowFoundation: !pdfShowFoundation })}
            className={`w-9 h-5 rounded-full transition-colors ${pdfShowFoundation ? 'bg-primary' : 'bg-muted'}`}
          >
            <div className={`w-3.5 h-3.5 bg-white rounded-full mx-0.5 transition-transform ${pdfShowFoundation ? 'translate-x-4' : 'translate-x-0'}`} />
          </button>
        </div>

        {/* Editable dims list */}
        <div className="space-y-2">
          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Обозначения</Label>
          {foundationDims.filter(d => d.id !== 'holeDiam' && d.id !== 'depth').map((dim) => (
            <div key={dim.id} className={`rounded-lg border transition-colors ${dim.visible ? 'border-border bg-background/40' : 'border-border/40 bg-muted/20'}`}>
              {/* Row header: label + visibility toggle */}
              <div className="flex items-center gap-2 px-2 pt-2 pb-1">
                <button
                  onClick={() => updateDim(dim.id, { visible: !dim.visible })}
                  title={dim.visible ? 'Скрыть обозначение' : 'Показать обозначение'}
                  className={`flex-none w-5 h-5 rounded text-xs flex items-center justify-center transition-colors ${dim.visible ? 'text-primary' : 'text-muted-foreground/40'}`}
                >
                  {dim.visible ? '●' : '○'}
                </button>
                <input
                  type="text"
                  value={dim.label}
                  onChange={(e) => updateDim(dim.id, { label: e.target.value })}
                  className={`flex-1 min-w-0 px-1.5 py-0.5 rounded border border-border/50 bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-primary transition-opacity ${dim.visible ? 'text-foreground' : 'text-muted-foreground/50'}`}
                />
              </div>
              {/* Value row */}
              <div className="flex items-center gap-2 px-2 pb-2">
                <div className="w-5 flex-none" />
                <input
                  type="number"
                  step={dim.step}
                  value={dim.value}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v) && v > 0) updateDim(dim.id, { value: v });
                  }}
                  className={`w-24 px-2 py-1 rounded border border-border bg-background text-sm font-mono font-bold text-primary focus:outline-none focus:ring-1 focus:ring-primary transition-opacity ${dim.visible ? 'opacity-100' : 'opacity-40'}`}
                />
                <span className="text-xs text-muted-foreground">мм</span>
              </div>
            </div>
          ))}
        </div>

        {/* Марка бетона */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Марка бетона</Label>
          <div className="flex gap-1.5 flex-wrap mb-1.5">
            {['B20', 'B25', 'B30', 'M300'].map((m) => (
              <button
                key={m}
                onClick={() => updateFoundation({ foundationConcreteMark: m })}
                className={`px-2.5 py-1 rounded text-xs font-mono font-bold border transition-all ${
                  foundationConcreteMark === m
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'border-border text-muted-foreground hover:border-primary/50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={foundationConcreteMark}
            onChange={(e) => updateFoundation({ foundationConcreteMark: e.target.value })}
            placeholder="Например: B25 или M300"
            className="w-full px-2 py-1.5 rounded border border-border bg-background text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Армирование */}
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Армирование</Label>
          <button
            onClick={() => updateFoundation({ foundationHasRebar: !foundationHasRebar })}
            className={`w-9 h-5 rounded-full transition-colors ${foundationHasRebar ? 'bg-primary' : 'bg-muted'}`}
          >
            <div className={`w-3.5 h-3.5 bg-white rounded-full mx-0.5 transition-transform ${foundationHasRebar ? 'translate-x-4' : 'translate-x-0'}`} />
          </button>
        </div>

        {/* Итоговая строка */}
        <div className="bg-muted/30 rounded-lg p-2.5 text-xs text-muted-foreground">
          <div className="font-semibold text-foreground/80 mb-1">Бетонное основание</div>
          <div className="font-mono">
            {foundationConcreteMark}
            {foundationDims.filter(d => d.visible).map(d => ` · ${d.label} ${d.value} мм`).join('')}
            {foundationHasRebar ? ' · армирование' : ''}
          </div>
        </div>

      </div>
    </PanelSection>
  );
}

// ─── SpecRowsEditor — drag-sort editable list ────────────────────────────────
function SpecRowsEditor({
  rows,
  onChange,
}: {
  rows: SpecRow[];
  onChange: (rows: SpecRow[]) => void;
}) {
  const dragIdx = useRef<number | null>(null);

  const updateRow = (id: string, patch: Partial<SpecRow>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const removeRow = (id: string) => onChange(rows.filter((r) => r.id !== id));

  const addRow = () =>
    onChange([...rows, { id: `row-${Date.now()}`, label: '', value: '', enabled: true }]);

  const handleDragStart = (i: number) => { dragIdx.current = i; };

  const handleDragOver = (e: React.DragEvent, i: number) => {
    e.preventDefault();
    if (dragIdx.current === null || dragIdx.current === i) return;
    const next = [...rows];
    const [item] = next.splice(dragIdx.current, 1);
    next.splice(i, 0, item);
    dragIdx.current = i;
    onChange(next);
  };

  const handleDrop = () => { dragIdx.current = null; };

  return (
    <div className="space-y-1">
      {rows.map((row, i) => (
        <div
          key={row.id}
          draggable
          onDragStart={() => handleDragStart(i)}
          onDragOver={(e) => handleDragOver(e, i)}
          onDrop={handleDrop}
          className={`flex items-center gap-1.5 px-1.5 py-1 rounded border transition-colors cursor-default ${
            row.enabled
              ? 'border-border bg-background/60'
              : 'border-border/30 bg-muted/20 opacity-55'
          }`}
        >
          {/* Drag handle */}
          <span className="flex-shrink-0 text-muted-foreground/40 hover:text-muted-foreground cursor-grab active:cursor-grabbing">
            <GripVertical size={13} />
          </span>

          {/* Toggle */}
          <button
            onClick={() => updateRow(row.id, { enabled: !row.enabled })}
            title={row.enabled ? 'Скрыть в PDF' : 'Показать в PDF'}
            className={`flex-shrink-0 relative w-8 h-4 rounded-full transition-colors ${
              row.enabled ? 'bg-primary' : 'bg-muted-foreground/30'
            }`}
          >
            <span className={`absolute top-0.5 w-3 h-3 bg-white rounded-full shadow transition-transform ${
              row.enabled ? 'translate-x-4' : 'translate-x-0.5'
            }`} />
          </button>

          {/* Label input */}
          <input
            value={row.label}
            onChange={(e) => updateRow(row.id, { label: e.target.value })}
            placeholder="Параметр"
            className="flex-1 min-w-0 px-1.5 py-0.5 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 ring-primary"
          />

          {/* Value input */}
          <input
            value={row.value}
            onChange={(e) => updateRow(row.id, { value: e.target.value })}
            placeholder="Значение"
            className="w-24 flex-shrink-0 px-1.5 py-0.5 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 ring-primary font-mono"
          />

          {/* Delete */}
          <button
            onClick={() => removeRow(row.id)}
            title="Удалить строку"
            className="flex-shrink-0 text-muted-foreground/40 hover:text-red-400 transition-colors"
          >
            <Trash2 size={12} />
          </button>
        </div>
      ))}

      <button
        onClick={addRow}
        className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs text-muted-foreground hover:text-foreground border border-dashed border-border hover:border-primary/50 rounded transition-colors"
      >
        <Plus size={12} /> Добавить пункт
      </button>
    </div>
  );
}

// ─── BlockToggle — inline pill to show/hide a whole PDF block ────────────────
function BlockToggle({ enabled, onChange }: { enabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors whitespace-nowrap ${
        enabled
          ? 'bg-primary/20 border-primary/50 text-primary'
          : 'bg-muted/60 border-border text-muted-foreground'
      }`}
      title={enabled ? 'Скрыть весь блок в PDF' : 'Показать блок в PDF'}
    >
      {enabled ? '● PDF' : '○ OFF'}
    </button>
  );
}

// ─── TechSpecsSection — Лист 2 «Конструктивные параметры» ───────────────────
export function TechSpecsSection() {
  const { technicalSpecs, setTechSpecs, showTechSpecs, setPdfBlocks } = useHangarStore();
  return (
    <PanelSection
      title="Лист 2 · Конструктивные параметры"
      defaultOpen={false}
      headerAction={<BlockToggle enabled={showTechSpecs} onChange={(v) => setPdfBlocks({ showTechSpecs: v })} />}
    >
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Блок «Конструктивные параметры» на 2-й странице КП. Перетащите для смены порядка.
        </p>
        <SpecRowsEditor rows={technicalSpecs} onChange={setTechSpecs} />
      </div>
    </PanelSection>
  );
}

// ─── EquipmentSpecsSection — Лист 2 «Комплектация» ──────────────────────────
export function EquipmentSpecsSection() {
  const { equipmentSpecs, setEquipmentSpecs, showEquipmentSpecs, setPdfBlocks } = useHangarStore();
  return (
    <PanelSection
      title="Лист 2 · Комплектация"
      defaultOpen={false}
      headerAction={<BlockToggle enabled={showEquipmentSpecs} onChange={(v) => setPdfBlocks({ showEquipmentSpecs: v })} />}
    >
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Блок «Комплектация (ориентировочно)» на 2-й странице КП.
        </p>
        <SpecRowsEditor rows={equipmentSpecs} onChange={setEquipmentSpecs} />
      </div>
    </PanelSection>
  );
}

// ─── FrameSpecsSection — Лист 2 «Характеристики каркаса» ─────────────────────
export function FrameSpecsSection() {
  const { frameSpecs, setFrameSpecs, showFrameSpecs, setPdfBlocks } = useHangarStore();
  return (
    <PanelSection
      title="Лист 2 · Характеристики каркаса"
      defaultOpen={false}
      headerAction={<BlockToggle enabled={showFrameSpecs} onChange={(v) => setPdfBlocks({ showFrameSpecs: v })} />}
    >
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground leading-relaxed">
          Блок «Характеристики каркаса» на 2-й странице КП.
        </p>
        <SpecRowsEditor rows={frameSpecs} onChange={setFrameSpecs} />
      </div>
    </PanelSection>
  );
}

// ─── ConditionsSection — Лист 3 «Условия и примечания» ───────────────────────
export function ConditionsSection() {
  const { conditions, setConditions, priceText, setPriceText, showPriceBlock, showNoteBlock, setPdfBlocks } = useHangarStore();
  return (
    <PanelSection title="Лист 3 · Условия и примечания" defaultOpen={false}>
      <div className="space-y-3">
        {/* Block visibility toggles for page 3 */}
        <div className="flex flex-col gap-2 border border-border rounded-md p-2.5 bg-muted/20">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Видимость блоков в PDF</p>
          <div className="flex items-center justify-between">
            <span className="text-xs text-foreground">Блок «Стоимость»</span>
            <BlockToggle enabled={showPriceBlock} onChange={(v) => setPdfBlocks({ showPriceBlock: v })} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-foreground">Блок «Условия и примечания»</span>
            <BlockToggle enabled={showNoteBlock} onChange={(v) => setPdfBlocks({ showNoteBlock: v })} />
          </div>
        </div>

        {/* Custom price text override */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Стоимость (текст в PDF)</Label>
          <Input
            value={priceText}
            onChange={(e) => setPriceText(e.target.value)}
            placeholder="Например: 3 200 000 ₽ или «По запросу»"
            className="text-xs font-mono"
          />
          <p className="text-xs text-muted-foreground">
            Если заполнено — заменит расчётную стоимость на 3-й странице. Если пусто — используется автоматический расчёт.
          </p>
        </div>
        <div className="border-t border-border pt-2 space-y-2">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Блок «Условия и примечания» на 3-й странице КП. Перетащите для смены порядка.
          </p>
          <SpecRowsEditor rows={conditions} onChange={setConditions} />
        </div>
      </div>
    </PanelSection>
  );
}
