import { create } from 'zustand';
import type { BuildingId } from './tables/buildings.table';
import defaultLayoutJson from './uiLayoutConfig.json';

export type Point2D = [number, number];

export type ElementMaterialPreset =
  | 'inherit'
  | 'none'
  | 'paper'
  | 'silk_bar'
  | 'panel_9slice'
  | 'slot_square'
  | 'vermilion_seal'
  | 'custom_image';

export type ElementShadowPreset = 'inherit' | 'none' | 'soft' | 'deep' | 'cinnabar';
export type ElementTextAlign = 'left' | 'center' | 'right';
export type ElementOverrideScope = 'element' | 'class';

export interface ElementOverride {
  id: string;
  sceneId: string;
  selector: string;
  label: string;
  scope: ElementOverrideScope;

  // 位置
  offsetX?: number;
  offsetY?: number;
  margin?: string;
  padding?: string;
  zIndex?: number;

  // 大小
  width?: string;
  height?: string;
  scale?: number;
  fontSize?: number;
  borderRadius?: number;

  // 颜色
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  opacity?: number;

  // 材质与质感
  material?: ElementMaterialPreset;
  customImageUrl?: string;
  shadow?: ElementShadowPreset;
  brightness?: number;
  blur?: number;

  // 文字
  text?: string;
  fontWeight?: number;
  letterSpacing?: number;
  textAlign?: ElementTextAlign;
}

export interface BuildingLayoutConfig {
  id: BuildingId;
  label: string;
  spriteX: number;
  spriteY: number;
  spriteW: number;
  spriteH: number;
  anchorX: number;
  anchorY: number;
  hoverScale: number;
  hoverLiftY: number;
  labelX: number;
  labelY: number;
  contour: Point2D[];
}

export interface UiLayoutConfig {
  version: 1;
  sect: {
    dimOpacity: number;
    rosterWidthPx: number;
    cardArtWidthPx: number;
    cardNameFontPx: number;
    expeditionCtaLeftPx: number;
    expeditionCtaBottomPx: number;
    buildings: Record<BuildingId, BuildingLayoutConfig>;
  };
  combat: {
    stageMinHeightPx: number;
    unitWidthPx: number;
    unitGapPx: number;
    unitArtHeightPx: number;
  };
  /** 元素级覆写；老配置缺失该字段时按 {} 兜底 */
  elements?: Record<string, ElementOverride>;
}

export type DevEditorTab = 'inspector' | 'buildings' | 'sizes' | 'jump';

export const BUILDING_IDS: readonly BuildingId[] = ['meditation', 'discipline', 'library', 'forge', 'courtyard'];

const BUILDING_LABELS: Record<BuildingId, string> = {
  courtyard: '弟子前院',
  meditation: '静心观',
  discipline: '戒律院',
  forge: '炼器坊',
  library: '藏经阁',
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPoint(value: unknown): value is Point2D {
  return Array.isArray(value) && value.length === 2 && isFiniteNumber(value[0]) && isFiniteNumber(value[1]);
}

function isBuildingLayout(raw: unknown): raw is BuildingLayoutConfig {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Record<string, unknown>;
  return (
    isFiniteNumber(item.spriteX) &&
    isFiniteNumber(item.spriteY) &&
    isFiniteNumber(item.spriteW) &&
    isFiniteNumber(item.spriteH) &&
    isFiniteNumber(item.anchorX) &&
    isFiniteNumber(item.anchorY) &&
    isFiniteNumber(item.hoverScale) &&
    isFiniteNumber(item.hoverLiftY) &&
    isFiniteNumber(item.labelX) &&
    isFiniteNumber(item.labelY) &&
    Array.isArray(item.contour) &&
    item.contour.length >= 3 &&
    item.contour.every(isPoint)
  );
}

const ELEMENT_MATERIAL_PRESETS: readonly ElementMaterialPreset[] = [
  'inherit',
  'none',
  'paper',
  'silk_bar',
  'panel_9slice',
  'slot_square',
  'vermilion_seal',
  'custom_image',
];
const ELEMENT_SHADOW_PRESETS: readonly ElementShadowPreset[] = ['inherit', 'none', 'soft', 'deep', 'cinnabar'];
const ELEMENT_TEXT_ALIGNS: readonly ElementTextAlign[] = ['left', 'center', 'right'];
const ELEMENT_SCOPES: readonly ElementOverrideScope[] = ['element', 'class'];

const ELEMENT_NUMBER_FIELDS = [
  'offsetX',
  'offsetY',
  'zIndex',
  'scale',
  'fontSize',
  'borderRadius',
  'borderWidth',
  'opacity',
  'brightness',
  'blur',
  'fontWeight',
  'letterSpacing',
] as const;

const ELEMENT_STRING_FIELDS = [
  'id',
  'sceneId',
  'label',
  'margin',
  'padding',
  'width',
  'height',
  'color',
  'backgroundColor',
  'borderColor',
  'customImageUrl',
  'text',
] as const;

/** 覆写选择器禁止字符：花括号/分号/尖括号/换行与注释 */
const UNSAFE_SELECTOR_CHARS = /[{};<\n\r]/;

function isElementOverride(raw: unknown): raw is ElementOverride {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Record<string, unknown>;

  if (typeof item.id !== 'string' || !item.id || item.id.length > 320) return false;
  if (typeof item.sceneId !== 'string' || !item.sceneId || item.sceneId.length > 64) return false;
  if (typeof item.selector !== 'string') return false;
  if (item.selector.length < 1 || item.selector.length > 240) return false;
  if (UNSAFE_SELECTOR_CHARS.test(item.selector)) return false;
  if (/<\/style/i.test(item.selector)) return false;
  if (typeof item.label !== 'string' || item.label.length > 120) return false;
  if (!ELEMENT_SCOPES.includes(item.scope as ElementOverrideScope)) return false;

  for (const field of ELEMENT_STRING_FIELDS) {
    if (field === 'id' || field === 'sceneId' || field === 'label') continue;
    if (item[field] !== undefined && typeof item[field] !== 'string') return false;
  }
  for (const field of ELEMENT_NUMBER_FIELDS) {
    if (item[field] !== undefined && !isFiniteNumber(item[field])) return false;
  }

  if (item.material !== undefined && !ELEMENT_MATERIAL_PRESETS.includes(item.material as ElementMaterialPreset)) return false;
  if (item.shadow !== undefined && !ELEMENT_SHADOW_PRESETS.includes(item.shadow as ElementShadowPreset)) return false;
  if (item.textAlign !== undefined && !ELEMENT_TEXT_ALIGNS.includes(item.textAlign as ElementTextAlign)) return false;

  if (isFiniteNumber(item.scale) && (item.scale < 0.2 || item.scale > 3)) return false;
  if (isFiniteNumber(item.opacity) && (item.opacity < 0 || item.opacity > 1)) return false;
  if (isFiniteNumber(item.brightness) && (item.brightness < 0.3 || item.brightness > 2)) return false;
  if (isFiniteNumber(item.blur) && (item.blur < 0 || item.blur > 20)) return false;
  if (isFiniteNumber(item.fontWeight) && (item.fontWeight < 300 || item.fontWeight > 900)) return false;

  return true;
}

function isElementOverrideMap(raw: unknown): raw is Record<string, ElementOverride> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  for (const value of Object.values(raw as Record<string, unknown>)) {
    if (!isElementOverride(value)) return false;
  }
  return true;
}

/** 校验任意输入是否为完整布局配置；任一层缺失或类型不符即判否 */
export function validateLayoutConfig(raw: unknown): raw is UiLayoutConfig {
  if (!raw || typeof raw !== 'object') return false;
  const config = raw as Record<string, unknown>;
  if (config.version !== 1) return false;

  const sect = config.sect as Record<string, unknown> | undefined;
  if (!sect || typeof sect !== 'object') return false;
  for (const field of ['dimOpacity', 'rosterWidthPx', 'cardArtWidthPx', 'cardNameFontPx', 'expeditionCtaLeftPx', 'expeditionCtaBottomPx']) {
    if (!isFiniteNumber(sect[field])) return false;
  }
  const buildings = sect.buildings as Record<string, unknown> | undefined;
  if (!buildings || typeof buildings !== 'object') return false;
  for (const id of BUILDING_IDS) {
    if (!isBuildingLayout(buildings[id])) return false;
  }

  const combat = config.combat as Record<string, unknown> | undefined;
  if (!combat || typeof combat !== 'object') return false;
  for (const field of ['stageMinHeightPx', 'unitWidthPx', 'unitGapPx', 'unitArtHeightPx']) {
    if (!isFiniteNumber(combat[field])) return false;
  }

  // elements 为可选字段：老配置缺失时仍视为合法
  if (config.elements !== undefined && !isElementOverrideMap(config.elements)) return false;

  return true;
}

/** 配置文件损坏时的程序化兜底：保证 5 座建筑齐全，界面仍可运行 */
function buildFallbackLayout(): UiLayoutConfig {
  const buildings = Object.fromEntries(
    BUILDING_IDS.map((id, index) => [
      id,
      {
        id,
        label: BUILDING_LABELS[id],
        spriteX: 140 + index * 260,
        spriteY: 260,
        spriteW: 240,
        spriteH: 200,
        anchorX: 260 + index * 260,
        anchorY: 360,
        hoverScale: 1.055,
        hoverLiftY: -4,
        labelX: 260 + index * 260,
        labelY: 226,
        contour: [
          [140 + index * 260, 260],
          [380 + index * 260, 260],
          [380 + index * 260, 460],
          [140 + index * 260, 460],
        ] satisfies Point2D[],
      },
    ]),
  ) as unknown as Record<BuildingId, BuildingLayoutConfig>;

  return {
    version: 1,
    sect: {
      dimOpacity: 0.3,
      rosterWidthPx: 420,
      cardArtWidthPx: 74,
      cardNameFontPx: 16,
      expeditionCtaLeftPx: 24,
      expeditionCtaBottomPx: 22,
      buildings,
    },
    combat: { stageMinHeightPx: 320, unitWidthPx: 108, unitGapPx: 6, unitArtHeightPx: 116 },
    elements: {},
  };
}

export const DEFAULT_LAYOUT_CONFIG: UiLayoutConfig = validateLayoutConfig(defaultLayoutJson)
  ? (defaultLayoutJson as unknown as UiLayoutConfig)
  : buildFallbackLayout();

function cloneElements(source: Record<string, ElementOverride> | undefined): Record<string, ElementOverride> {
  const result: Record<string, ElementOverride> = {};
  for (const [key, value] of Object.entries(source ?? {})) {
    result[key] = { ...value };
  }
  return result;
}

function cloneLayout(source: UiLayoutConfig): UiLayoutConfig {
  const buildings = Object.fromEntries(
    BUILDING_IDS.map((id) => {
      const item = source.sect.buildings[id];
      return [
        id,
        {
          ...item,
          contour: item.contour.map((point) => [point[0], point[1]] as Point2D),
        },
      ];
    }),
  ) as unknown as Record<BuildingId, BuildingLayoutConfig>;

  return {
    version: 1,
    sect: { ...source.sect, buildings },
    combat: { ...source.combat },
    elements: cloneElements(source.elements),
  };
}

/** 将布局尺寸写入 CSS 变量，供 inkTheme.css 消费；不传 target 时写 :root */
export function applyLayoutCssVars(config: UiLayoutConfig, target?: HTMLElement): void {
  const host = target ?? (typeof document === 'undefined' ? null : document.documentElement);
  if (!host || !host.style) return;
  const { sect } = config;
  host.style.setProperty('--sect-dim-opacity', String(sect.dimOpacity));
  host.style.setProperty('--sect-roster-width', `${sect.rosterWidthPx}px`);
  host.style.setProperty('--sect-card-art-width', `${sect.cardArtWidthPx}px`);
  host.style.setProperty('--sect-card-name-font', `${sect.cardNameFontPx}px`);
  host.style.setProperty('--sect-cta-left', `${sect.expeditionCtaLeftPx}px`);
  host.style.setProperty('--sect-cta-bottom', `${sect.expeditionCtaBottomPx}px`);
  host.style.setProperty('--combat-stage-min-height', `${config.combat.stageMinHeightPx}px`);
  host.style.setProperty('--combat-unit-width', `${config.combat.unitWidthPx}px`);
  host.style.setProperty('--combat-unit-gap', `${config.combat.unitGapPx}px`);
  host.style.setProperty('--combat-unit-art-height', `${config.combat.unitArtHeightPx}px`);
}

/** 开发态保存端点；生产构建常量折叠为空串，确保端点字符串不进包 */
const SAVE_ENDPOINT = import.meta.env.DEV ? '/__wxmj_dev/save-layout' : '';

export interface LayoutConfigState {
  config: UiLayoutConfig;
  dirty: boolean;
  editorOpen: boolean;
  activeTab: DevEditorTab;
  editingBuildingId: BuildingId;
  showHandles: boolean;
  previewHover: boolean;
  pickMode: boolean;
  selectedElementId: string | null;
  selectedElementScope: ElementOverrideScope;
  setEditorOpen: (open: boolean) => void;
  toggleEditor: () => void;
  setActiveTab: (tab: DevEditorTab) => void;
  setEditingBuildingId: (id: BuildingId) => void;
  setShowHandles: (show: boolean) => void;
  setPreviewHover: (preview: boolean) => void;
  setPickMode: (on: boolean) => void;
  selectElement: (id: string | null, scope?: ElementOverrideScope) => void;
  patchElementOverride: (
    meta: Pick<ElementOverride, 'id' | 'sceneId' | 'selector' | 'label' | 'scope'>,
    patch: Partial<ElementOverride>,
  ) => void;
  removeElementOverride: (id: string) => void;
  clearAllElementOverrides: () => void;
  patchSect: (patch: Partial<Omit<UiLayoutConfig['sect'], 'buildings'>>) => void;
  patchCombat: (patch: Partial<UiLayoutConfig['combat']>) => void;
  patchBuilding: (id: BuildingId, patch: Partial<BuildingLayoutConfig>) => void;
  updateBuildingContourPoint: (id: BuildingId, pointIndex: number, nextPoint: Point2D) => void;
  resetLayout: () => void;
  saveToProject: () => Promise<{ ok: boolean; error?: string }>;
}

const ELEMENT_STYLE_FIELDS: readonly (keyof ElementOverride)[] = [
  'offsetX',
  'offsetY',
  'margin',
  'padding',
  'zIndex',
  'width',
  'height',
  'scale',
  'fontSize',
  'borderRadius',
  'color',
  'backgroundColor',
  'borderColor',
  'borderWidth',
  'opacity',
  'material',
  'customImageUrl',
  'shadow',
  'brightness',
  'blur',
  'text',
  'fontWeight',
  'letterSpacing',
  'textAlign',
];

function hasElementStyle(override: ElementOverride): boolean {
  return ELEMENT_STYLE_FIELDS.some((field) => override[field] !== undefined);
}

/** 合并一条覆写：undefined / 空串清除该键，无任何样式字段时整条移除 */
function mergeElementOverride(
  previous: ElementOverride | undefined,
  meta: Pick<ElementOverride, 'id' | 'sceneId' | 'selector' | 'label' | 'scope'>,
  patch: Partial<ElementOverride>,
): ElementOverride | null {
  const next: ElementOverride = { ...(previous ?? meta), ...meta };

  for (const key of Object.keys(patch) as (keyof ElementOverride)[]) {
    if (key === 'id' || key === 'sceneId' || key === 'selector' || key === 'label' || key === 'scope') continue;
    const value = patch[key];
    const isOptionalString = typeof value === 'undefined' || (typeof value === 'string' && value === '');
    if (value === undefined || isOptionalString) {
      delete next[key];
      continue;
    }
    (next as unknown as Record<string, unknown>)[key] = value;
  }

  // inherit 等价于不覆写，避免留下空条目
  if (next.material === 'inherit') delete next.material;
  if (next.shadow === 'inherit') delete next.shadow;

  return hasElementStyle(next) ? next : null;
}

export const useLayoutConfigStore = create<LayoutConfigState>()((set, get) => ({
  config: cloneLayout(DEFAULT_LAYOUT_CONFIG),
  dirty: false,
  editorOpen: false,
  activeTab: 'inspector',
  editingBuildingId: 'meditation',
  showHandles: true,
  previewHover: false,
  pickMode: true,
  selectedElementId: null,
  selectedElementScope: 'element',

  setEditorOpen: (open) => set({ editorOpen: open }),
  toggleEditor: () => set({ editorOpen: !get().editorOpen }),
  setActiveTab: (tab) => set({ activeTab: tab }),
  setEditingBuildingId: (id) => set({ editingBuildingId: id }),
  setShowHandles: (show) => set({ showHandles: show }),
  setPreviewHover: (preview) => set({ previewHover: preview }),
  setPickMode: (on) => set({ pickMode: on }),
  selectElement: (id, scope) =>
    set({
      selectedElementId: id,
      selectedElementScope: scope ?? get().selectedElementScope,
    }),

  patchElementOverride: (meta, patch) => {
    const config = get().config;
    const elements = { ...(config.elements ?? {}) };
    const next = mergeElementOverride(elements[meta.id], meta, patch);
    if (next) elements[meta.id] = next;
    else delete elements[meta.id];
    set({ config: { ...config, elements }, dirty: true });
  },

  removeElementOverride: (id) => {
    const config = get().config;
    const elements = { ...(config.elements ?? {}) };
    if (!(id in elements)) return;
    delete elements[id];
    set({
      config: { ...config, elements },
      dirty: true,
      selectedElementId: get().selectedElementId === id ? null : get().selectedElementId,
    });
  },

  clearAllElementOverrides: () =>
    set({
      config: { ...get().config, elements: {} },
      dirty: true,
      selectedElementId: null,
    }),

  patchSect: (patch) => {
    const config = get().config;
    set({ config: { ...config, sect: { ...config.sect, ...patch } }, dirty: true });
  },

  patchCombat: (patch) => {
    const config = get().config;
    set({ config: { ...config, combat: { ...config.combat, ...patch } }, dirty: true });
  },

  patchBuilding: (id, patch) => {
    const config = get().config;
    const current = config.sect.buildings[id];
    if (!current) return;
    set({
      config: {
        ...config,
        sect: {
          ...config.sect,
          buildings: { ...config.sect.buildings, [id]: { ...current, ...patch, id } },
        },
      },
      dirty: true,
    });
  },

  updateBuildingContourPoint: (id, pointIndex, nextPoint) => {
    const config = get().config;
    const current = config.sect.buildings[id];
    if (!current || pointIndex < 0 || pointIndex >= current.contour.length) return;
    const contour = current.contour.map((point, index) => (index === pointIndex ? nextPoint : point));
    set({
      config: {
        ...config,
        sect: {
          ...config.sect,
          buildings: { ...config.sect.buildings, [id]: { ...current, contour } },
        },
      },
      dirty: true,
    });
  },

  resetLayout: () => set({ config: cloneLayout(DEFAULT_LAYOUT_CONFIG), dirty: true, selectedElementId: null }),

  saveToProject: async () => {
    if (!SAVE_ENDPOINT) return { ok: false, error: '仅开发态可保存布局' };
    try {
      const response = await fetch(SAVE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(get().config, null, 2),
      });
      if (!response.ok) {
        const detail = await response.text();
        return { ok: false, error: detail || `HTTP ${response.status}` };
      }
      set({ dirty: false });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : '网络异常' };
    }
  },
}));
