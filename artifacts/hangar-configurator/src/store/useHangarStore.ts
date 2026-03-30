import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';

export type HangarType = 'gable' | 'lean-to' | 'arch' | 'straight';

// ── PDF Layout Editor (simple block drag) ────────────────────────────────────
export interface PDFBlockPos { x: number; y: number; w: number; h: number; }
export interface PDFBlockLayout {
  hero:       PDFBlockPos;
  foundation: PDFBlockPos;
  truss:      PDFBlockPos;
  kpi:        PDFBlockPos;
}

// ── PDF Visual Editor (WYSIWYG — labels + blocks) ─────────────────────────────
export interface PDFLabelEdit {
  cardX:       number; cardY:    number;   // v:4 — fraction of PAGE [0..1]
  anchorX?:    number; anchorY?: number;   // manual anchor — PAGE fractions [0..1]
  autoAnchor?: boolean;                    // true (default) = auto-compute; false = use anchorX/Y
  // legacy v:2/3 fields kept for migration only:
  cardCX?: number; cardCY?: number;        // fraction of hero image [0..1]
  visible: boolean;
}
export interface PDFVisualLayout {
  v?: number;       // version: 4 = page-fraction coords + 6 independent layers
  hero:        { x: number; y: number; w: number; h: number; zoom?: number; panX?: number; panY?: number };
  // v:4 — three independent diagram blocks (all page fractions [0..1]):
  foundation?: { x: number; y: number; w: number; h: number };
  truss?:      { x: number; y: number; w: number; h: number };
  kpi?:        { x: number; y: number; w: number; h: number };
  // v:3 legacy — unified diagrams container (kept for migration):
  diagrams?:   { x: number; y: number; w: number; h: number };
  labels?:     { [key: string]: PDFLabelEdit };  // key = 'column'|'truss'|'purlin'|'roof'|'wall'
  // v:4 → all blocks are PAGE fractions [0..1]; labels.cardX/Y, anchorX/Y are PAGE fractions
  // v:3 → hero & diagrams are page fractions; labels.cardCX/CY & anchorX/Y are HERO-IMAGE fractions
  // v:0/1/2 → legacy raw PDF px or partial-fraction coords
}
export type DisplayMode = 'shell' | 'wireframe' | 'combined';
export type CutawayAxis = 'z' | 'x';
export type TrussType = 'triangular' | 'parallel' | 'polyhedral';
export type InfillType = 'triangle' | 'rhombus' | 'cross';
export type OpeningType = 'gate' | 'door' | 'window' | 'ventilation';
export type WallSide = 'front' | 'back' | 'left' | 'right';

export interface Opening {
  id: string;
  type: OpeningType;
  wall: WallSide;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

export interface SpecRow {
  id: string;
  label: string;
  value: string;
  enabled: boolean;
}

export interface FoundationDim {
  id: string;
  label: string;
  value: number;
  visible: boolean;
  step: number;
}

export const defaultFoundationDims: FoundationDim[] = [
  { id: 'concrete', label: 'Толщина плиты',   value: 300,  visible: true, step: 10  },
  { id: 'baseSize', label: 'Размер основания', value: 600,  visible: true, step: 50  },
  { id: 'holeDiam', label: 'Диаметр лунки',    value: 400,  visible: true, step: 50  },
  { id: 'depth',    label: 'Глубина',           value: 1500, visible: true, step: 100 },
];

const defaultTechSpecs: SpecRow[] = [
  { id: 'ts-1', label: 'Ширина пролёта',        value: '18 м',      enabled: true },
  { id: 'ts-2', label: 'Длина здания',           value: '36 м',      enabled: true },
  { id: 'ts-3', label: 'Высота до низа ригеля',  value: '6 м',       enabled: true },
  { id: 'ts-4', label: 'Высота конька',          value: '8.5 м',     enabled: true },
  { id: 'ts-5', label: 'Шаг рам',               value: '6 м',       enabled: true },
  { id: 'ts-6', label: 'Количество рам',         value: '',          enabled: true },
  { id: 'ts-7', label: 'Масса стали',            value: '',          enabled: true },
  { id: 'ts-8', label: 'Площадь застройки',      value: '648 м²',   enabled: true },
  { id: 'ts-9', label: 'Фундамент',              value: 'Бетон B25', enabled: true },
];

const defaultEquipmentSpecs: SpecRow[] = [
  { id: 'eq-1', label: 'Профлист кровли',         value: '',            enabled: true },
  { id: 'eq-2', label: 'Профлист стен',            value: '',            enabled: true },
  { id: 'eq-3', label: 'Сэндвич-панели (опция)',   value: 'По запросу', enabled: true },
  { id: 'eq-4', label: 'Болтовые соединения',      value: '',            enabled: true },
  { id: 'eq-5', label: 'Анкерные болты',           value: '',            enabled: true },
  { id: 'eq-6', label: 'Грунтовка (1 слой)',       value: '',            enabled: true },
];

const defaultFrameSpecs: SpecRow[] = [
  { id: 'fr-1', label: 'Тип конструкции',  value: 'Металлический каркас',       enabled: true },
  { id: 'fr-2', label: 'Поперечные рамы',  value: 'Двускатные',                 enabled: true },
  { id: 'fr-3', label: 'Колонны',          value: '',                           enabled: true },
  { id: 'fr-4', label: 'Фермы / ригели',   value: '',                           enabled: true },
  { id: 'fr-5', label: 'Прогоны кровли',   value: '',                           enabled: true },
  { id: 'fr-6', label: 'Прогоны стен',     value: '',                           enabled: true },
  { id: 'fr-7', label: 'Связи жёсткости',  value: '',                           enabled: true },
  { id: 'fr-8', label: 'Итого сталь',      value: '',                           enabled: true },
];

const defaultConditions: SpecRow[] = [
  { id: 'cond-1', label: 'Срок изготовления',       value: '45–60 рабочих дней',             enabled: true },
  { id: 'cond-2', label: 'Гарантия на конструкции', value: '5 лет',                          enabled: true },
  { id: 'cond-3', label: 'Монтаж',                  value: 'Собственная бригада',             enabled: true },
  { id: 'cond-4', label: 'Проект КМД',              value: 'Включён в стоимость',             enabled: true },
  { id: 'cond-5', label: 'Условия оплаты',          value: '50% аванс, 50% по факту готовности', enabled: true },
  { id: 'cond-6', label: 'Доставка',                value: 'По согласованию',                enabled: true },
];

export interface SavedProject {
  id: string;
  name: string;
  date: string;
  data: any;
}

export interface HangarState {
  // Project Info
  projectName: string;
  clientName: string;
  managerName: string;
  comments: string;

  // Geometry
  type: HangarType;
  width: number;
  length: number;
  height: number;
  ridgeHeight: number;

  // Frame
  baySpacing: number;
  columnSection: string;

  // Truss
  trussType: TrussType;
  topChordThickness: number;
  bottomChordThickness: number;
  infillType: InfillType;
  infillThickness: number;
  trussCenterGap: number;      // metres between the two centre verticals (double mode) – triangle
  trussCenterStyle: 'single' | 'double'; // king-post or queen-post – triangle
  trussSegments: number;       // panels per half-span – triangle
  rhombusCenterGap: number;    // same for rhombus infill
  rhombusCenterStyle: 'single' | 'double';
  rhombusSegments: number;     // panels per half-span – rhombus
  // Truss legend (PDF diagram)
  trussLabelTop: string;        // prefix for top chord legend row
  trussLabelBottom: string;     // prefix for bottom chord legend row
  trussLabelInfill: string;     // prefix for infill legend row
  trussLegendFontScale: number; // legend font size multiplier (1 = default)
  // Section override strings (shown after prefix, before "мм"); empty = auto-compute
  trussTopSectionLabel: string;
  trussBottomSectionLabel: string;
  trussInfillSectionLabel: string;

  // Purlins
  roofPurlins: boolean;
  roofPurlinSpacing: number;
  wallPurlins: boolean;
  wallPurlinSpacing: number;

  // Enclosure
  roofMaterial: string;
  roofColor: string;
  roofInsulation: boolean;
  wallMaterial: string;
  wallColor: string;
  wallInsulation: boolean;
  panelOrientation: 'vertical' | 'horizontal';
  roofOverhang: number;

  // Openings
  openings: Opening[];

  // Extras
  mezzanine: boolean;
  awning: boolean;
  foundation: boolean;

  // Foundation cross-section params
  foundationDims: FoundationDim[];
  foundationConcreteMark: string;
  foundationHasRebar: boolean;
  pdfShowFoundation: boolean;

  // Display & UI
  displayMode: DisplayMode;
  showTrusses: boolean;
  showPurlins: boolean;
  showColumns: boolean;
  showBracing: boolean;
  showRoofBracing: boolean;
  showGrid: boolean;
  showDimensions: boolean;
  showTrussDetail: boolean;
  theme: 'dark' | 'light';

  // Custom label text for PDF overlay
  customLabels: Record<string, { title: string; detail: string }>;
  // Custom column section (free text override)
  customColumnSection: string;

  // PDF Theme
  pdfTheme: 'light' | 'dark';

  // KP / Pricing
  pricePerM2: number;
  cashCoeff: number;
  vatCoeff: number;
  pdfShowSteelCalc: boolean;
  pdfShowLabels: boolean;
  pdfShowTrussSection: boolean;

  // Commercial / Cutaway mode
  cutawayEnabled: boolean;
  cutawayPercent: number;
  cutawayAxis: CutawayAxis;
  cutawayShowRoof: boolean;
  cutawayShowWalls: boolean;
  cutawayShowGables: boolean;
  shellOpacity: number;
  highlightTrusses: boolean;
  showLabels: boolean;
  showExtendedLabels: boolean;
  showCutEdge: boolean;
  cameraPresetTrigger: number;
  pdfCameraMode: boolean;

  // PDF Layout Editor (simple block drag)
  pdfLayout: PDFBlockLayout | null;
  pdfLayoutMode: boolean;               // transient — simple editor open

  // PDF Visual Editor (WYSIWYG)
  pdfVisualLayout: PDFVisualLayout | null;
  pdfVisualEditorOpen: boolean;          // transient

  // Editable PDF content blocks (pages 2 & 3)
  technicalSpecs: SpecRow[];   // page 2 "Конструктивные параметры"
  equipmentSpecs: SpecRow[];   // page 2 "Комплектация"
  frameSpecs: SpecRow[];       // page 2 "Характеристики каркаса"
  conditions: SpecRow[];       // page 3 "Условия и примечания"
  priceText: string;           // page 3 price block override (empty = auto)

  // Block-level visibility for PDF pages 2 & 3
  showTechSpecs: boolean;      // page 2 show/hide "Конструктивные параметры"
  showEquipmentSpecs: boolean; // page 2 show/hide "Комплектация"
  showFrameSpecs: boolean;     // page 2 show/hide "Характеристики каркаса"
  showPriceBlock: boolean;     // page 3 show/hide price card
  showNoteBlock: boolean;      // page 3 show/hide "Условия и примечания"

  // Saved projects
  savedProjects: SavedProject[];

  // Actions
  setTechSpecs: (rows: SpecRow[]) => void;
  setEquipmentSpecs: (rows: SpecRow[]) => void;
  setFrameSpecs: (rows: SpecRow[]) => void;
  setConditions: (rows: SpecRow[]) => void;
  setPriceText: (text: string) => void;
  setPdfBlocks: (blocks: Partial<Pick<HangarState, 'showTechSpecs' | 'showEquipmentSpecs' | 'showFrameSpecs' | 'showPriceBlock' | 'showNoteBlock'>>) => void;
  updateProjectInfo: (info: Partial<Pick<HangarState, 'projectName' | 'clientName' | 'managerName' | 'comments' | 'pdfTheme'>>) => void;
  updateKP: (kp: Partial<Pick<HangarState, 'pricePerM2' | 'cashCoeff' | 'vatCoeff' | 'pdfShowSteelCalc' | 'pdfShowLabels' | 'pdfShowTrussSection' | 'pdfShowFoundation'>>) => void;
  setFoundationDims: (dims: FoundationDim[]) => void;
  updateFoundation: (f: Partial<Pick<HangarState, 'foundationConcreteMark' | 'foundationHasRebar'>>) => void;
  updateGeometry: (geom: Partial<Pick<HangarState, 'width' | 'length' | 'height' | 'ridgeHeight' | 'type'>>) => void;
  updateFrame: (frame: Partial<Pick<HangarState, 'baySpacing' | 'columnSection'>>) => void;
  updateTruss: (truss: Partial<Pick<HangarState, 'trussType' | 'topChordThickness' | 'bottomChordThickness' | 'infillType' | 'infillThickness' | 'trussCenterGap' | 'trussCenterStyle' | 'trussSegments' | 'rhombusCenterGap' | 'rhombusCenterStyle' | 'rhombusSegments' | 'trussLabelTop' | 'trussLabelBottom' | 'trussLabelInfill' | 'trussLegendFontScale' | 'trussTopSectionLabel' | 'trussBottomSectionLabel' | 'trussInfillSectionLabel'>>) => void;
  updatePurlins: (purlins: Partial<Pick<HangarState, 'roofPurlins' | 'roofPurlinSpacing' | 'wallPurlins' | 'wallPurlinSpacing'>>) => void;
  updateEnclosure: (enc: Partial<Pick<HangarState, 'roofMaterial' | 'roofColor' | 'roofInsulation' | 'wallMaterial' | 'wallColor' | 'wallInsulation' | 'panelOrientation' | 'roofOverhang'>>) => void;
  addOpening: (opening: Omit<Opening, 'id'>) => void;
  removeOpening: (id: string) => void;
  updateOpening: (id: string, updates: Partial<Opening>) => void;
  updateExtras: (extras: Partial<Pick<HangarState, 'mezzanine' | 'awning' | 'foundation'>>) => void;
  setDisplay: (display: Partial<Pick<HangarState, 'displayMode' | 'showTrusses' | 'showPurlins' | 'showColumns' | 'showBracing' | 'showRoofBracing' | 'showGrid' | 'showDimensions' | 'showTrussDetail' | 'theme'>>) => void;
  updateCustomLabels: (labels: Partial<Record<string, { title: string; detail: string }>>) => void;
  updateCustomColumnSection: (val: string) => void;
  setCutaway: (settings: Partial<Pick<HangarState, 'cutawayEnabled' | 'cutawayPercent' | 'cutawayAxis' | 'cutawayShowRoof' | 'cutawayShowWalls' | 'cutawayShowGables' | 'shellOpacity' | 'highlightTrusses' | 'showLabels' | 'showExtendedLabels' | 'showCutEdge'>>) => void;
  triggerCameraPreset: () => void;
  setPdfCameraMode: (v: boolean) => void;
  setPdfLayout: (layout: PDFBlockLayout | null) => void;
  setPdfLayoutMode: (v: boolean) => void;
  setPdfVisualLayout: (layout: PDFVisualLayout | null) => void;
  setPdfVisualEditorOpen: (v: boolean) => void;
  applyTemplate: (templateId: string) => void;
  saveProject: () => void;
  loadProject: (id: string) => void;
  deleteProject: (id: string) => void;
  duplicateProject: () => void;
  exportJSON: () => void;
  reset: () => void;
}

const defaultState = {
  projectName: 'Новый проект',
  clientName: '',
  managerName: '',
  comments: '',

  type: 'gable' as HangarType,
  width: 18,
  length: 36,
  height: 6,
  ridgeHeight: 2.5,

  baySpacing: 6,
  columnSection: '150×150×5',

  trussType: 'triangular' as TrussType,
  topChordThickness: 0.15,
  bottomChordThickness: 0.12,
  infillType: 'triangle' as InfillType,
  infillThickness: 0.08,
  trussCenterGap: 0.12,
  trussCenterStyle: 'single' as 'single' | 'double',
  trussSegments: 4,
  rhombusCenterGap: 0.12,
  rhombusCenterStyle: 'single' as 'single' | 'double',
  rhombusSegments: 4,
  trussLabelTop: 'ВП: труба',
  trussLabelBottom: 'НП: труба',
  trussLabelInfill: 'Заполнение: профиль',
  trussLegendFontScale: 1.0,
  trussTopSectionLabel: '',
  trussBottomSectionLabel: '',
  trussInfillSectionLabel: '',

  roofPurlins: true,
  roofPurlinSpacing: 1.5,
  wallPurlins: true,
  wallPurlinSpacing: 2.0,

  roofMaterial: 'sandwich-panel',
  roofColor: '#4A6741',
  roofInsulation: true,
  wallMaterial: 'sandwich-panel',
  wallColor: '#7A8C96',
  wallInsulation: true,
  panelOrientation: 'vertical' as const,
  roofOverhang: 0.25,

  openings: [] as Opening[],

  mezzanine: false,
  awning: false,
  foundation: true,

  foundationDims: defaultFoundationDims,
  foundationConcreteMark: 'B25',
  foundationHasRebar: true,
  pdfShowFoundation: true,

  displayMode: 'combined' as DisplayMode,
  showTrusses: true,
  showPurlins: true,
  showColumns: true,
  showBracing: true,
  showRoofBracing: false,
  showGrid: true,
  showDimensions: true,
  customLabels: {} as Record<string, { title: string; detail: string }>,
  customColumnSection: '',
  showTrussDetail: false,
  theme: 'dark' as const,
  pdfTheme: 'dark' as const,

  pricePerM2: 0,
  cashCoeff: 1.0,
  vatCoeff: 1.2,
  pdfShowSteelCalc: true,
  pdfShowLabels: true,
  pdfShowTrussSection: true,

  cutawayEnabled: false,
  cutawayPercent: 50,
  cutawayAxis: 'z' as CutawayAxis,
  cutawayShowRoof: true,
  cutawayShowWalls: true,
  cutawayShowGables: true,
  shellOpacity: 100,
  highlightTrusses: false,
  showLabels: false,
  showExtendedLabels: false,
  showCutEdge: true,
  cameraPresetTrigger: 0,
  pdfCameraMode: false,

  pdfLayout: null as PDFBlockLayout | null,
  pdfLayoutMode: false,
  pdfVisualLayout: null as PDFVisualLayout | null,
  pdfVisualEditorOpen: false,

  technicalSpecs: defaultTechSpecs,
  equipmentSpecs: defaultEquipmentSpecs,
  frameSpecs: defaultFrameSpecs,
  conditions: defaultConditions,
  priceText: '',

  showTechSpecs: true,
  showEquipmentSpecs: true,
  showFrameSpecs: true,
  showPriceBlock: true,
  showNoteBlock: true,

  savedProjects: [] as SavedProject[],
};

export const useHangarStore = create<HangarState>()(
  persist(
    (set, get) => ({
      ...defaultState,

      setTechSpecs: (rows) => set({ technicalSpecs: rows }),
      setEquipmentSpecs: (rows) => set({ equipmentSpecs: rows }),
      setFrameSpecs: (rows) => set({ frameSpecs: rows }),
      setConditions: (rows) => set({ conditions: rows }),
      setPriceText: (priceText) => set({ priceText }),
      setPdfBlocks: (blocks) => set((s) => ({ ...s, ...blocks })),
      updateProjectInfo: (info) => set((s) => ({ ...s, ...info })),
      updateKP: (kp) => set((s) => ({ ...s, ...kp })),
      updateGeometry: (geom) => set((s) => ({ ...s, ...geom })),
      updateFrame: (frame) => set((s) => ({ ...s, ...frame })),
      updateTruss: (truss) => set((s) => ({ ...s, ...truss })),
      updatePurlins: (purlins) => set((s) => ({ ...s, ...purlins })),
      updateEnclosure: (enc) => set((s) => ({ ...s, ...enc })),

      addOpening: (opening) =>
        set((s) => ({ openings: [...s.openings, { ...opening, id: uuidv4() }] })),
      removeOpening: (id) =>
        set((s) => ({ openings: s.openings.filter((o) => o.id !== id) })),
      updateOpening: (id, updates) =>
        set((s) => ({ openings: s.openings.map((o) => (o.id === id ? { ...o, ...updates } : o)) })),

      updateExtras: (extras) => set((s) => ({ ...s, ...extras })),
      setFoundationDims: (dims) => set({ foundationDims: dims }),
      updateFoundation: (f) => set((s) => ({ ...s, ...f })),

      updateCustomLabels: (labels) =>
        set((s) => ({ customLabels: { ...s.customLabels, ...labels } as Record<string, { title: string; detail: string }> })),
      updateCustomColumnSection: (val) => set(() => ({ customColumnSection: val })),

      setCutaway: (settings) => set((s) => ({ ...s, ...settings })),
      triggerCameraPreset: () => set((s) => ({ cameraPresetTrigger: s.cameraPresetTrigger + 1 })),
      setPdfCameraMode: (pdfCameraMode) => set({ pdfCameraMode }),
      setPdfLayout: (pdfLayout) => set({ pdfLayout }),
      setPdfLayoutMode: (pdfLayoutMode) => set({ pdfLayoutMode }),
      setPdfVisualLayout: (pdfVisualLayout) => set({ pdfVisualLayout }),
      setPdfVisualEditorOpen: (pdfVisualEditorOpen) => set({ pdfVisualEditorOpen }),

      setDisplay: (display) => {
        set((s) => {
          const next = { ...s, ...display };
          if (display.theme !== undefined) {
            if (display.theme === 'dark') {
              document.documentElement.classList.add('dark');
            } else {
              document.documentElement.classList.remove('dark');
            }
          }
          return next;
        });
      },

      applyTemplate: (templateId) => {
        const templates: Record<string, Partial<typeof defaultState>> = {
          warehouse: {
            projectName: 'Склад',
            type: 'gable',
            width: 24,
            length: 60,
            height: 6,
            ridgeHeight: 3,
            baySpacing: 6,
            roofInsulation: false,
            wallInsulation: false,
            roofColor: '#9EA0A1',
            wallColor: '#9EA0A1',
          },
          industrial: {
            projectName: 'Производственный цех',
            type: 'gable',
            width: 18,
            length: 48,
            height: 8,
            ridgeHeight: 2.5,
            baySpacing: 6,
            roofInsulation: true,
            wallInsulation: true,
            roofColor: '#1E3A8A',
            wallColor: '#7A8C96',
          },
          agricultural: {
            projectName: 'Сельхоз ангар',
            type: 'arch',
            width: 15,
            length: 30,
            height: 3.5,
            ridgeHeight: 3.5,
            baySpacing: 5,
            roofInsulation: false,
            wallInsulation: false,
            roofColor: '#4A6741',
            wallColor: '#4A6741',
          },
          cold: {
            projectName: 'Холодный навес',
            type: 'lean-to',
            width: 12,
            length: 24,
            height: 4,
            ridgeHeight: 1.5,
            baySpacing: 6,
            roofInsulation: false,
            wallInsulation: false,
            roofColor: '#5E3023',
            wallColor: '#7A8C96',
          },
          insulated: {
            projectName: 'Утеплённый ангар',
            type: 'gable',
            width: 18,
            length: 36,
            height: 6,
            ridgeHeight: 2.5,
            baySpacing: 6,
            roofInsulation: true,
            wallInsulation: true,
            roofColor: '#F4F4F4',
            wallColor: '#F4F4F4',
          },
        };
        const tpl = templates[templateId];
        if (tpl) set((s) => ({ ...s, ...tpl }));
      },

      saveProject: () => {
        const state = get();
        const proj: SavedProject = {
          id: uuidv4(),
          name: state.projectName,
          date: new Date().toLocaleDateString('ru-RU'),
          data: {
            projectName: state.projectName,
            clientName: state.clientName,
            managerName: state.managerName,
            comments: state.comments,
            type: state.type,
            width: state.width,
            length: state.length,
            height: state.height,
            ridgeHeight: state.ridgeHeight,
            baySpacing: state.baySpacing,
            columnSection: state.columnSection,
            trussType: state.trussType,
            topChordThickness: state.topChordThickness,
            bottomChordThickness: state.bottomChordThickness,
            infillType: state.infillType,
            infillThickness: state.infillThickness,
            roofPurlins: state.roofPurlins,
            roofPurlinSpacing: state.roofPurlinSpacing,
            wallPurlins: state.wallPurlins,
            wallPurlinSpacing: state.wallPurlinSpacing,
            roofColor: state.roofColor,
            roofInsulation: state.roofInsulation,
            wallColor: state.wallColor,
            wallInsulation: state.wallInsulation,
            openings: state.openings,
          },
        };
        set((s) => ({ savedProjects: [proj, ...s.savedProjects] }));
      },

      loadProject: (id) => {
        const state = get();
        const proj = state.savedProjects.find((p) => p.id === id);
        if (proj) set((s) => ({ ...s, ...proj.data }));
      },

      deleteProject: (id) =>
        set((s) => ({ savedProjects: s.savedProjects.filter((p) => p.id !== id) })),

      duplicateProject: () => {
        const state = get();
        const proj: SavedProject = {
          id: uuidv4(),
          name: `${state.projectName} (копия)`,
          date: new Date().toLocaleDateString('ru-RU'),
          data: {
            projectName: `${state.projectName} (копия)`,
            clientName: state.clientName,
            managerName: state.managerName,
            comments: state.comments,
            type: state.type,
            width: state.width,
            length: state.length,
            height: state.height,
            ridgeHeight: state.ridgeHeight,
            baySpacing: state.baySpacing,
            columnSection: state.columnSection,
            trussType: state.trussType,
            topChordThickness: state.topChordThickness,
            bottomChordThickness: state.bottomChordThickness,
            infillType: state.infillType,
            infillThickness: state.infillThickness,
            roofPurlins: state.roofPurlins,
            roofPurlinSpacing: state.roofPurlinSpacing,
            wallPurlins: state.wallPurlins,
            wallPurlinSpacing: state.wallPurlinSpacing,
            roofColor: state.roofColor,
            roofInsulation: state.roofInsulation,
            wallColor: state.wallColor,
            wallInsulation: state.wallInsulation,
            openings: state.openings,
          },
        };
        set((s) => ({ savedProjects: [proj, ...s.savedProjects] }));
      },

      exportJSON: () => {
        const state = get();
        const data = {
          projectName: state.projectName,
          clientName: state.clientName,
          type: state.type,
          width: state.width,
          length: state.length,
          height: state.height,
          ridgeHeight: state.ridgeHeight,
          baySpacing: state.baySpacing,
          trussType: state.trussType,
          openings: state.openings,
        };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${state.projectName.replace(/\s+/g, '_')}.json`;
        a.click();
        URL.revokeObjectURL(url);
      },

      reset: () => set(defaultState),
    }),
    {
      name: 'hangar-configurator-v2',
      // Reset transient UI flags after rehydration
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.pdfLayoutMode = false;
          state.pdfVisualEditorOpen = false;
          if (!state.technicalSpecs || state.technicalSpecs.length === 0) state.technicalSpecs = defaultTechSpecs;
          if (!state.equipmentSpecs || state.equipmentSpecs.length === 0) state.equipmentSpecs = defaultEquipmentSpecs;
          if (!state.frameSpecs    || state.frameSpecs.length    === 0) state.frameSpecs    = defaultFrameSpecs;
          if (!state.conditions    || state.conditions.length    === 0) state.conditions    = defaultConditions;
          if (state.priceText === undefined) state.priceText = '';
          if (state.trussCenterGap      === undefined) state.trussCenterGap      = 0.12;
          if ((state.trussCenterStyle   as unknown) === undefined) state.trussCenterStyle = 'single';
          if (state.trussSegments       === undefined) state.trussSegments       = 4;
          if (state.rhombusCenterGap    === undefined) state.rhombusCenterGap    = 0.12;
          if ((state.rhombusCenterStyle as unknown) === undefined) state.rhombusCenterStyle = 'single';
          if (state.rhombusSegments     === undefined) state.rhombusSegments     = 4;
          if (state.trussLabelTop          === undefined) state.trussLabelTop          = 'ВП: труба';
          if (state.trussLabelBottom       === undefined) state.trussLabelBottom       = 'НП: труба';
          if (state.trussLabelInfill       === undefined) state.trussLabelInfill       = 'Заполнение: профиль';
          if (state.trussLegendFontScale   === undefined) state.trussLegendFontScale   = 1.0;
          if (state.trussTopSectionLabel   === undefined) state.trussTopSectionLabel   = '';
          if (state.trussBottomSectionLabel=== undefined) state.trussBottomSectionLabel= '';
          if (state.trussInfillSectionLabel=== undefined) state.trussInfillSectionLabel= '';
          // Migrate old individual foundation fields → foundationDims array
          if (!state.foundationDims || state.foundationDims.length === 0) {
            const _s = state as unknown as Record<string,unknown>;
            const oldConcrete = _s.foundationConcrete as number | undefined;
            const oldBaseSize = _s.foundationBaseSize as number | undefined;
            state.foundationDims = [
              { id: 'concrete', label: 'Толщина плиты',   value: oldConcrete ?? 300, visible: true, step: 10 },
              { id: 'baseSize', label: 'Размер основания', value: oldBaseSize ?? 600, visible: true, step: 50 },
              { id: 'holeDiam', label: 'Диаметр лунки',    value: 400,                visible: true, step: 50 },
            ];
          } else {
            // Ensure holeDiam exists and columnDepth is removed
            if (!state.foundationDims.find((d: FoundationDim) => d.id === 'holeDiam')) {
              state.foundationDims = [
                ...state.foundationDims,
                { id: 'holeDiam', label: 'Диаметр лунки', value: 400, visible: true, step: 50 },
              ];
            }
            state.foundationDims = (state.foundationDims as FoundationDim[])
              .filter((d: FoundationDim) => d.id !== 'columnDepth');
            if (!state.foundationDims.find((d: FoundationDim) => d.id === 'depth')) {
              state.foundationDims = [
                ...state.foundationDims,
                { id: 'depth', label: 'Глубина', value: 1500, visible: true, step: 100 },
              ];
            }
          }
          if (state.showTechSpecs     === undefined) state.showTechSpecs     = true;
          if (state.showEquipmentSpecs=== undefined) state.showEquipmentSpecs= true;
          if (state.showFrameSpecs    === undefined) state.showFrameSpecs    = true;
          if (state.showPriceBlock    === undefined) state.showPriceBlock    = true;
          if (state.showNoteBlock     === undefined) state.showNoteBlock     = true;
        }
      },
    }
  )
);
