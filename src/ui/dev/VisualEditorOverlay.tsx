import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useGameStore } from '../../store/useGameStore';
import {
  BUILDING_IDS,
  useLayoutConfigStore,
} from '../../data/layoutConfigStore';
import type {
  DevEditorTab,
  ElementMaterialPreset,
  ElementOverride,
  ElementOverrideScope,
  ElementShadowPreset,
  ElementTextAlign,
} from '../../data/layoutConfigStore';
import {
  MATERIAL_PRESET_LABELS,
  SHADOW_PRESET_LABELS,
  computeElementTarget,
} from '../../data/elementOverridesRuntime';
import { ElementPickerOverlay, getPickedDomNode, setPickedDomNode } from './ElementPickerOverlay';
import type { BuildingId } from '../../data/tables/buildings.table';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import type { SceneId } from '../../core/constants/scene.constants';
import type { MapNode } from '../../core/types/common.types';

const DEV_QUICK_JUMP_TYPES: readonly { target: string; label: string; type: MapNode['type'] }[] = [
  { target: 'n0', label: '入画口', type: 'start' },
  { target: 'type:battle', label: '首个战斗', type: 'battle' },
  { target: 'type:event', label: '首个奇遇', type: 'event' },
  { target: 'type:chest', label: '首个古匣', type: 'chest' },
  { target: 'type:shop', label: '首个商店', type: 'shop' },
  { target: 'type:camp', label: '首个山石歇处', type: 'camp' },
  { target: 'type:miniboss', label: '首个强敌', type: 'miniboss' },
  { target: 'n19', label: '终局首领', type: 'elite' },
];

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
}

function SliderField({ label, value, min, max, step = 1, onChange }: SliderFieldProps): JSX.Element {
  return (
    <label className="wxmj-dev-field">
      <span className="wxmj-dev-field-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

interface NumberFieldProps {
  label: string;
  value: number | undefined;
  computed?: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number | undefined) => void;
}

/** 可清空的数值字段：未覆写时回显当前计算值，已覆写时高亮标签并启用清除 */
function NumberField({ label, value, computed, min, max, step = 1, onChange }: NumberFieldProps): JSX.Element {
  const isOverridden = value !== undefined;
  const shown = value ?? computed;
  const sliderValue = shown !== undefined && Number.isFinite(shown) ? Math.min(max, Math.max(min, shown)) : min;
  return (
    <label className={`wxmj-dev-field with-clear${isOverridden ? ' is-overridden' : ''}`}>
      <span className="wxmj-dev-field-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={sliderValue}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <input
        type="number"
        className={!isOverridden && computed !== undefined ? 'is-computed' : undefined}
        min={min}
        max={max}
        step={step}
        value={shown ?? ''}
        placeholder="—"
        onChange={(event) => onChange(event.target.value === '' ? undefined : Number(event.target.value))}
      />
      <button
        type="button"
        className="wxmj-dev-clear"
        title="清除该属性"
        disabled={!isOverridden}
        onClick={() => onChange(undefined)}
      >
        ×
      </button>
    </label>
  );
}

interface TextFieldProps {
  label: string;
  value: string | undefined;
  computed?: string;
  placeholder?: string;
  onChange: (next: string | undefined) => void;
}

function TextField({ label, value, computed, placeholder, onChange }: TextFieldProps): JSX.Element {
  const isOverridden = value !== undefined;
  const shown = value ?? computed ?? '';
  return (
    <label className={`wxmj-dev-field is-text${isOverridden ? ' is-overridden' : ''}`}>
      <span className="wxmj-dev-field-label">{label}</span>
      <input
        type="text"
        className={`wxmj-dev-text${!isOverridden && computed !== undefined ? ' is-computed' : ''}`}
        value={shown}
        placeholder={placeholder ?? '未设置'}
        onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)}
      />
      <button
        type="button"
        className="wxmj-dev-clear"
        title="清除该属性"
        disabled={!isOverridden}
        onClick={() => onChange(undefined)}
      >
        ×
      </button>
    </label>
  );
}

interface ColorFieldProps {
  label: string;
  value: string | undefined;
  computed?: string;
  computedHex?: string;
  onChange: (next: string | undefined) => void;
}

function ColorField({ label, value, computed, computedHex, onChange }: ColorFieldProps): JSX.Element {
  const isOverridden = value !== undefined;
  const usable = typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
  const normalizedHex = usable
    ? (value as string).length === 4
      ? `#${value![1]}${value![1]}${value![2]}${value![2]}${value![3]}${value![3]}`
      : (value as string)
    : computedHex ?? '#1f2328';
  return (
    <div className={`wxmj-dev-color-row${isOverridden ? ' is-overridden' : ''}`}>
      <span className="wxmj-dev-field-label">{label}</span>
      <input
        type="text"
        className={`wxmj-dev-text${!isOverridden && computed !== undefined ? ' is-computed' : ''}`}
        value={value ?? computed ?? ''}
        placeholder="#9e3b32 / var(--ink-line)"
        onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)}
      />
      <input
        type="color"
        className="wxmj-dev-swatch"
        value={normalizedHex}
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        className="wxmj-dev-clear"
        title="清除该属性"
        disabled={!isOverridden}
        onClick={() => onChange(undefined)}
      >
        ×
      </button>
    </div>
  );
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  isOverridden?: boolean;
  options: readonly { value: T; label: string }[];
  onChange: (next: T) => void;
  onClear?: () => void;
}

function SelectField<T extends string>({ label, value, isOverridden, options, onChange, onClear }: SelectFieldProps<T>): JSX.Element {
  const showClear = onClear !== undefined;
  return (
    <label className={`wxmj-dev-field${showClear ? ' is-select' : ''}${isOverridden ? ' is-overridden' : ''}`}>
      <span className="wxmj-dev-field-label">{label}</span>
      <select
        className={`wxmj-dev-select${showClear && !isOverridden ? ' is-computed' : ''}`}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {showClear && (
        <button
          type="button"
          className="wxmj-dev-clear"
          title="清除该属性"
          disabled={!isOverridden}
          onClick={onClear}
        >
          ×
        </button>
      )}
    </label>
  );
}

const MATERIAL_OPTIONS = (Object.keys(MATERIAL_PRESET_LABELS) as ElementMaterialPreset[]).map((value) => ({
  value,
  label: MATERIAL_PRESET_LABELS[value],
}));

const SHADOW_OPTIONS = (Object.keys(SHADOW_PRESET_LABELS) as ElementShadowPreset[]).map((value) => ({
  value,
  label: SHADOW_PRESET_LABELS[value],
}));

const TEXT_ALIGN_OPTIONS: readonly { value: ElementTextAlign; label: string }[] = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中' },
  { value: 'right', label: '右对齐' },
];

const FONT_WEIGHT_OPTIONS: readonly { value: '300' | '400' | '500' | '600' | '700' | '800' | '900'; label: string }[] = [
  { value: '300', label: '300 细' },
  { value: '400', label: '400 常规' },
  { value: '500', label: '500 中' },
  { value: '600', label: '600 半粗' },
  { value: '700', label: '700 粗' },
  { value: '800', label: '800 特粗' },
  { value: '900', label: '900 极粗' },
];

interface ComputedSnapshot {
  offsetX: number;
  offsetY: number;
  margin: string;
  padding: string;
  zIndex: number;
  width: string;
  height: string;
  scale: number;
  fontSize: number;
  borderRadius: number;
  color: string;
  colorHex: string;
  backgroundColor: string;
  backgroundHex: string;
  borderColor: string;
  borderHex: string;
  borderWidth: number;
  opacity: number;
  material: ElementMaterialPreset;
  customImageUrl?: string;
  shadow: ElementShadowPreset;
  brightness: number;
  blur: number;
  text?: string;
  fontWeight: number;
  letterSpacing: number;
  textAlign: ElementTextAlign;
}

function toHexByte(n: number): string {
  return Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0');
}

function rgbToDisplay(raw: string): { text: string; hex: string } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'none' || trimmed === 'transparent') {
    return { text: trimmed || 'transparent', hex: '#ffffff' };
  }
  const hexMatch = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    const code = hexMatch[1];
    const hex = code.length === 3 ? `#${code[0]}${code[0]}${code[1]}${code[1]}${code[2]}${code[2]}` : `#${code}`;
    return { text: hex.toLowerCase(), hex: hex.toLowerCase() };
  }
  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/i,
  );
  if (rgbMatch) {
    const r = Math.round(Number(rgbMatch[1]));
    const g = Math.round(Number(rgbMatch[2]));
    const b = Math.round(Number(rgbMatch[3]));
    const alpha = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
    if (alpha === 0) return { text: 'transparent', hex: '#ffffff' };
    const hex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
    if (alpha >= 0.999) return { text: hex, hex };
    return { text: `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 100) / 100})`, hex };
  }
  return { text: trimmed, hex: '#1f2328' };
}

function parseTransform(transform: string): { offsetX: number; offsetY: number; scale: number } {
  if (!transform || transform === 'none') return { offsetX: 0, offsetY: 0, scale: 1 };
  const m2 = transform.match(/^matrix\(([^)]+)\)$/i);
  if (m2) {
    const parts = m2[1].split(',').map((item) => Number(item.trim()));
    if (parts.length === 6 && parts.every(Number.isFinite)) {
      const scale = Math.round(Math.hypot(parts[0], parts[1]) * 100) / 100;
      return { offsetX: Math.round(parts[4]), offsetY: Math.round(parts[5]), scale: scale || 1 };
    }
  }
  const m3 = transform.match(/^matrix3d\(([^)]+)\)$/i);
  if (m3) {
    const parts = m3[1].split(',').map((item) => Number(item.trim()));
    if (parts.length === 16 && parts.every(Number.isFinite)) {
      const scale = Math.round(Math.hypot(parts[0], parts[1]) * 100) / 100;
      return { offsetX: Math.round(parts[12]), offsetY: Math.round(parts[13]), scale: scale || 1 };
    }
  }
  return { offsetX: 0, offsetY: 0, scale: 1 };
}

function parseFilter(filter: string): { brightness: number; blur: number } {
  if (!filter || filter === 'none') return { brightness: 1, blur: 0 };
  const br = filter.match(/brightness\(\s*([0-9.]+)\s*\)/i);
  const bl = filter.match(/blur\(\s*([0-9.]+)px\s*\)/i);
  return {
    brightness: br ? Math.round(Number(br[1]) * 100) / 100 : 1,
    blur: bl ? Math.round(Number(bl[1]) * 10) / 10 : 0,
  };
}

function detectMaterial(styles: CSSStyleDeclaration): { material: ElementMaterialPreset; customImageUrl?: string } {
  const borderImg = styles.borderImageSource || '';
  const bgImg = styles.backgroundImage || '';
  if (borderImg.includes('panel_frame_9slice')) return { material: 'panel_9slice' };
  if (borderImg.includes('slot_frame_square')) return { material: 'slot_square' };
  if (borderImg.includes('btn_seal_vermilion')) return { material: 'vermilion_seal' };
  if (bgImg.includes('btn_silk_secondary')) return { material: 'silk_bar' };
  if (bgImg && bgImg !== 'none') {
    const urlMatch = bgImg.match(/url\(["']?([^"')]+)["']?\)/i);
    if (urlMatch) return { material: 'custom_image', customImageUrl: urlMatch[1] };
  }
  return { material: 'inherit' };
}

function detectShadow(styles: CSSStyleDeclaration): ElementShadowPreset {
  return !styles.boxShadow || styles.boxShadow === 'none' ? 'none' : 'inherit';
}

function normalizeTextAlign(raw: string): ElementTextAlign {
  if (raw === 'center') return 'center';
  if (raw === 'right' || raw === 'end') return 'right';
  return 'left';
}

function normalizeFontWeight(raw: string): number {
  if (raw === 'bold') return 700;
  if (raw === 'normal') return 400;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 400;
  return Math.min(900, Math.max(300, Math.round(parsed / 100) * 100));
}

function readComputedSnapshot(node: Element | null): ComputedSnapshot | null {
  if (!node) return null;
  const styles = window.getComputedStyle(node);
  const rect = node.getBoundingClientRect();
  const isSvg = node.namespaceURI === 'http://www.w3.org/2000/svg';
  const { offsetX, offsetY, scale } = parseTransform(styles.transform);
  const { brightness, blur } = parseFilter(styles.filter);
  const { material, customImageUrl } = detectMaterial(styles);

  const colorInfo = rgbToDisplay(isSvg ? (styles.fill === 'none' ? '' : styles.fill) : styles.color);
  const bgInfo = rgbToDisplay(styles.backgroundColor);
  const borderInfo = rgbToDisplay(isSvg ? styles.stroke : styles.borderTopColor);
  const borderWidth = Math.round((parseFloat(isSvg ? styles.strokeWidth : styles.borderTopWidth) || 0) * 10) / 10;

  return {
    offsetX,
    offsetY,
    margin: styles.margin || '0px',
    padding: styles.padding || '0px',
    zIndex: styles.zIndex === 'auto' ? 0 : Number.parseInt(styles.zIndex, 10) || 0,
    width: `${Math.round(rect.width)}px`,
    height: `${Math.round(rect.height)}px`,
    scale,
    fontSize: Math.round((parseFloat(styles.fontSize) || 14) * 10) / 10,
    borderRadius: Math.round((parseFloat(styles.borderTopLeftRadius) || parseFloat(styles.borderRadius) || 0) * 10) / 10,
    color: colorInfo.text,
    colorHex: colorInfo.hex,
    backgroundColor: bgInfo.text,
    backgroundHex: bgInfo.hex,
    borderColor: borderInfo.text,
    borderHex: borderInfo.hex,
    borderWidth,
    opacity: Math.round((parseFloat(styles.opacity) || 1) * 100) / 100,
    material,
    customImageUrl,
    shadow: detectShadow(styles),
    brightness,
    blur,
    text: node.children.length === 0 ? (node.textContent ?? '').replace(/\s+/g, ' ').trim() : undefined,
    fontWeight: normalizeFontWeight(styles.fontWeight),
    letterSpacing: styles.letterSpacing === 'normal' ? 0 : Math.round((parseFloat(styles.letterSpacing) || 0) * 10) / 10,
    textAlign: normalizeTextAlign(styles.textAlign),
  };
}

function resolveSelectedNode(selector: string): Element | null {
  if (!selector) return null;
  const picked = getPickedDomNode();
  if (picked) {
    try {
      if (picked.matches(selector)) return picked;
    } catch {
      /* ignore invalid selector */
    }
  }
  const root = document.querySelector('.wxmj-app');
  if (!root) return null;
  try {
    return root.querySelector(selector);
  } catch {
    return null;
  }
}

function InspectorPanel(): JSX.Element {
  const scene = useGameStore((state) => state.scene);
  const config = useLayoutConfigStore((state) => state.config);
  const pickMode = useLayoutConfigStore((state) => state.pickMode);
  const selectedElementId = useLayoutConfigStore((state) => state.selectedElementId);
  const selectedElementScope = useLayoutConfigStore((state) => state.selectedElementScope);
  const setPickMode = useLayoutConfigStore((state) => state.setPickMode);
  const selectElement = useLayoutConfigStore((state) => state.selectElement);
  const patchElementOverride = useLayoutConfigStore((state) => state.patchElementOverride);
  const removeElementOverride = useLayoutConfigStore((state) => state.removeElementOverride);
  const clearAllElementOverrides = useLayoutConfigStore((state) => state.clearAllElementOverrides);

  const elements = config.elements ?? {};
  const current: ElementOverride | undefined = selectedElementId ? elements[selectedElementId] : undefined;
  const selector = current?.selector ?? (selectedElementId ? selectedElementId.slice(selectedElementId.indexOf('::') + 2) : '');
  const sceneId = current?.sceneId ?? scene;
  const scope: ElementOverrideScope = current?.scope ?? selectedElementScope;

  const [, setSnapshotTick] = useState(0);
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setSnapshotTick((tick) => tick + 1));
    return () => window.cancelAnimationFrame(raf);
  }, [selectedElementId, selectedElementScope, current, scene]);

  const node = resolveSelectedNode(selector);
  const snapshot = readComputedSnapshot(node);
  const root = typeof document === 'undefined' ? null : document.querySelector('.wxmj-app');
  const classPreview = node && root ? computeElementTarget(node, root, scene, 'class') : null;
  const canUseClassScope = classPreview?.scope === 'class';
  let classMatchCount = 0;
  if (root && canUseClassScope && classPreview) {
    try {
      classMatchCount = root.querySelectorAll(classPreview.selector).length;
    } catch {
      classMatchCount = 0;
    }
  }

  const dynamicText = node
    ? node.children.length > 0 || /\d/.test(node.textContent ?? '') || node.getAttribute('data-ui-dynamic') === 'true'
    : false;
  // 读取计算样式，作为编辑前的参考基线
  const computedSummary = snapshot
    ? `${snapshot.width} × ${snapshot.height} · 字号 ${snapshot.fontSize}px · ${node?.namespaceURI === 'http://www.w3.org/2000/svg' ? 'SVG' : 'HTML'}`
    : null;

  const meta = selectedElementId
    ? {
        id: selectedElementId,
        sceneId,
        selector,
        label: current?.label ?? node?.getAttribute('data-ui-id') ?? selector,
        scope,
      }
    : null;

  const patch = (partial: Partial<ElementOverride>): void => {
    if (!meta) return;
    patchElementOverride(meta, partial);
  };

  const switchSelection = (target: Element | null, nextScope: ElementOverrideScope): void => {
    if (!root || !target) return;
    setPickedDomNode(target);
    const computed = computeElementTarget(target, root, scene, nextScope);
    selectElement(computed.id, computed.scope);
  };

  const selectParent = (): void => {
    const parent = node?.parentElement ?? null;
    if (!parent || parent.classList.contains('wxmj-app')) return;
    switchSelection(parent, scope);
  };

  const selectChild = (): void => {
    const child = node?.firstElementChild ?? null;
    if (!child) return;
    switchSelection(child, scope);
  };

  return (
    <div className="wxmj-dev-section">
      <div className="wxmj-dev-row wrap">
        <label className="wxmj-dev-check">
          <input type="checkbox" checked={pickMode} onChange={(event) => setPickMode(event.target.checked)} />
          画布点选
        </label>
        <span className="wxmj-dev-hint">悬停高亮，点击拦截并选中</span>
      </div>

      {!meta && (
        <div className="wxmj-dev-hint">
          开启画布点选后，在任意场景点击元素开始编辑；也可在下方「已改元素」里回选。
        </div>
      )}

      {meta && (
        <>
          <div className="wxmj-dev-inspector-head">
            <strong>{meta.label}</strong>
            <code className="wxmj-dev-selector">{meta.selector || '（根容器）'}</code>
          </div>
          {computedSummary && <div className="wxmj-dev-hint">当前：{computedSummary}（灰字为当前实测值，朱砂色标签为已覆写）</div>}

          <div className="wxmj-dev-row wrap">
            <button type="button" className="wxmj-dev-chip" onClick={selectParent} disabled={!node?.parentElement}>
              选父级
            </button>
            <button type="button" className="wxmj-dev-chip" onClick={selectChild} disabled={!node?.firstElementChild}>
              选子级
            </button>
            <span className="wxmj-dev-scope">
              <button
                type="button"
                className={`wxmj-dev-chip${scope === 'element' ? ' active' : ''}`}
                onClick={() => switchSelection(node, 'element')}
              >
                仅当前元素
              </button>
              <button
                type="button"
                className={`wxmj-dev-chip${scope === 'class' ? ' active' : ''}`}
                disabled={!canUseClassScope}
                title={canUseClassScope ? `按语义类 ${classPreview?.selector} 批量修改（共 ${classMatchCount} 个）` : '当前节点无可用语义 class，仅支持单元素编辑'}
                onClick={() => switchSelection(node, 'class')}
              >
                同类元素{canUseClassScope ? ` (${classMatchCount})` : ''}
              </button>
            </span>
          </div>

          {dynamicText && (
            <div className="wxmj-dev-warn">含动态数据或子节点：改字请点「选子级」到纯文字节点，或在状态刷新后可能恢复</div>
          )}

          <div className="wxmj-dev-section-title">位置</div>
          <NumberField label="offsetX" value={current?.offsetX} computed={snapshot?.offsetX} min={-800} max={800} onChange={(v) => patch({ offsetX: v })} />
          <NumberField label="offsetY" value={current?.offsetY} computed={snapshot?.offsetY} min={-800} max={800} onChange={(v) => patch({ offsetY: v })} />
          <TextField label="margin" value={current?.margin} computed={snapshot?.margin} placeholder="8px / 0 auto" onChange={(v) => patch({ margin: v })} />
          <TextField label="padding" value={current?.padding} computed={snapshot?.padding} placeholder="6px 10px" onChange={(v) => patch({ padding: v })} />
          <NumberField label="z-index" value={current?.zIndex} computed={snapshot?.zIndex} min={-10} max={400} onChange={(v) => patch({ zIndex: v })} />

          <div className="wxmj-dev-section-title">大小</div>
          <TextField label="width" value={current?.width} computed={snapshot?.width} placeholder="auto / 220px" onChange={(v) => patch({ width: v })} />
          <TextField label="height" value={current?.height} computed={snapshot?.height} placeholder="auto / 48px" onChange={(v) => patch({ height: v })} />
          <NumberField label="scale" value={current?.scale} computed={snapshot?.scale} min={0.2} max={3} step={0.05} onChange={(v) => patch({ scale: v })} />
          <NumberField label="font-size" value={current?.fontSize} computed={snapshot?.fontSize} min={6} max={72} onChange={(v) => patch({ fontSize: v })} />
          <NumberField label="radius" value={current?.borderRadius} computed={snapshot?.borderRadius} min={0} max={80} onChange={(v) => patch({ borderRadius: v })} />

          <div className="wxmj-dev-section-title">颜色</div>
          <ColorField label="color" value={current?.color} computed={snapshot?.color} computedHex={snapshot?.colorHex} onChange={(v) => patch({ color: v })} />
          <ColorField label="bg" value={current?.backgroundColor} computed={snapshot?.backgroundColor} computedHex={snapshot?.backgroundHex} onChange={(v) => patch({ backgroundColor: v })} />
          <ColorField label="border" value={current?.borderColor} computed={snapshot?.borderColor} computedHex={snapshot?.borderHex} onChange={(v) => patch({ borderColor: v })} />
          <NumberField label="边框粗" value={current?.borderWidth} computed={snapshot?.borderWidth} min={0} max={16} step={0.5} onChange={(v) => patch({ borderWidth: v })} />
          <NumberField label="不透明" value={current?.opacity} computed={snapshot?.opacity} min={0} max={1} step={0.05} onChange={(v) => patch({ opacity: v })} />

          <div className="wxmj-dev-section-title">材质</div>
          <SelectField
            label="材质"
            value={current?.material ?? snapshot?.material ?? 'inherit'}
            isOverridden={current?.material !== undefined}
            options={MATERIAL_OPTIONS}
            onChange={(v) => patch({ material: v })}
            onClear={() => patch({ material: undefined, customImageUrl: undefined })}
          />
          {(current?.material ?? snapshot?.material) === 'custom_image' && (
            <TextField
              label="图片 URL"
              value={current?.customImageUrl}
              computed={snapshot?.customImageUrl}
              placeholder="/assets/images/... 或 https://..."
              onChange={(v) => patch({ customImageUrl: v })}
            />
          )}
          <SelectField
            label="阴影"
            value={current?.shadow ?? snapshot?.shadow ?? 'inherit'}
            isOverridden={current?.shadow !== undefined}
            options={SHADOW_OPTIONS}
            onChange={(v) => patch({ shadow: v })}
            onClear={() => patch({ shadow: undefined })}
          />
          <NumberField label="亮度" value={current?.brightness} computed={snapshot?.brightness} min={0.3} max={2} step={0.05} onChange={(v) => patch({ brightness: v })} />
          <NumberField label="模糊" value={current?.blur} computed={snapshot?.blur} min={0} max={20} step={0.5} onChange={(v) => patch({ blur: v })} />

          <div className="wxmj-dev-section-title">文字</div>
          <TextField
            label="文案"
            value={current?.text}
            computed={snapshot?.text}
            placeholder={node && node.children.length > 0 ? '容器含子节点，点「选子级」后改字' : '覆写静态文字'}
            onChange={(v) => patch({ text: v })}
          />
          <SelectField
            label="字重"
            value={String(current?.fontWeight ?? snapshot?.fontWeight ?? 400) as '300' | '400' | '500' | '600' | '700' | '800' | '900'}
            isOverridden={current?.fontWeight !== undefined}
            options={FONT_WEIGHT_OPTIONS}
            onChange={(v) => patch({ fontWeight: Number(v) })}
            onClear={() => patch({ fontWeight: undefined })}
          />
          <NumberField label="字距" value={current?.letterSpacing} computed={snapshot?.letterSpacing} min={-4} max={20} step={0.5} onChange={(v) => patch({ letterSpacing: v })} />
          <SelectField
            label="对齐"
            value={current?.textAlign ?? snapshot?.textAlign ?? 'left'}
            isOverridden={current?.textAlign !== undefined}
            options={TEXT_ALIGN_OPTIONS}
            onChange={(v) => patch({ textAlign: v })}
            onClear={() => patch({ textAlign: undefined })}
          />

          <div className="wxmj-dev-row">
            <button
              type="button"
              className="wxmj-dev-chip"
              onClick={() => (selectedElementId ? removeElementOverride(selectedElementId) : undefined)}
            >
              重置当前元素
            </button>
          </div>
        </>
      )}

      <div className="wxmj-dev-section-title">已改元素 ({Object.keys(elements).length})</div>
      {Object.keys(elements).length === 0 && <div className="wxmj-dev-hint">暂无覆写</div>}
      {Object.values(elements).map((item) => (
        <div key={item.id} className={`wxmj-dev-override-item${item.id === selectedElementId ? ' active' : ''}`}>
          <button
            type="button"
            className="wxmj-dev-override-name"
            onClick={() => {
              setPickedDomNode(null);
              selectElement(item.id, item.scope);
            }}
          >
            <span>{item.label}</span>
            <code>{item.selector}</code>
          </button>
          <button type="button" className="wxmj-dev-clear" title="删除该覆写" onClick={() => removeElementOverride(item.id)}>
            ×
          </button>
        </div>
      ))}
      {Object.keys(elements).length > 0 && (
        <div className="wxmj-dev-row">
          <button type="button" className="wxmj-dev-chip" onClick={clearAllElementOverrides}>
            清空全部元素覆写
          </button>
        </div>
      )}
    </div>
  );
}

const TABS: readonly { id: DevEditorTab; label: string }[] = [
  { id: 'inspector', label: '元素编辑' },
  { id: 'buildings', label: '宗门建筑' },
  { id: 'sizes', label: '界面尺寸' },
  { id: 'jump', label: '快捷跳转' },
];

const JUMP_TARGETS: readonly { id: SceneId; label: string }[] = [
  { id: SCENE_IDS.title, label: '标题' },
  { id: SCENE_IDS.sect, label: '宗门' },
  { id: SCENE_IDS.expeditionPrep, label: '出征编队' },
  { id: SCENE_IDS.expeditionShop, label: '战前商店' },
  { id: SCENE_IDS.expeditionMap, label: '秘境舆图' },
  { id: SCENE_IDS.combat, label: '战斗' },
];

const MAP_NODE_TYPE_LABELS: Record<MapNode['type'], string> = {
  start: '起点',
  battle: '战斗',
  miniboss: '强敌',
  elite: '精英',
  chest: '古匣',
  camp: '山石歇处',
  shop: '商店',
  event: '奇遇',
};

/** 开发态可视化布局编辑器：元素点选检查器、建筑坐标拖拽、界面尺寸、一键跳场景、写回 JSON */
export function VisualEditorOverlay(): JSX.Element {
  const config = useLayoutConfigStore((state) => state.config);
  const dirty = useLayoutConfigStore((state) => state.dirty);
  const activeTab = useLayoutConfigStore((state) => state.activeTab);
  const editingBuildingId = useLayoutConfigStore((state) => state.editingBuildingId);
  const showHandles = useLayoutConfigStore((state) => state.showHandles);
  const previewHover = useLayoutConfigStore((state) => state.previewHover);
  const setActiveTab = useLayoutConfigStore((state) => state.setActiveTab);
  const setEditingBuildingId = useLayoutConfigStore((state) => state.setEditingBuildingId);
  const setShowHandles = useLayoutConfigStore((state) => state.setShowHandles);
  const setPreviewHover = useLayoutConfigStore((state) => state.setPreviewHover);
  const patchSect = useLayoutConfigStore((state) => state.patchSect);
  const patchCombat = useLayoutConfigStore((state) => state.patchCombat);
  const patchBuilding = useLayoutConfigStore((state) => state.patchBuilding);
  const resetLayout = useLayoutConfigStore((state) => state.resetLayout);
  const saveToProject = useLayoutConfigStore((state) => state.saveToProject);
  const toggleEditor = useLayoutConfigStore((state) => state.toggleEditor);
  const pushToast = useGameStore((state) => state.pushToast);
  const debugJumpToNode = useGameStore((state) => state.debugJumpToNode);
  const liveNodes = useGameStore((state) => state.save?.activeExpedition?.nodes ?? null);

  const [collapsed, setCollapsed] = useState(false);
  const [jumpTriggerEvent, setJumpTriggerEvent] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const building = config.sect.buildings[editingBuildingId];

  const handleSave = async (): Promise<void> => {
    const result = await saveToProject();
    if (result.ok) pushToast('布局已写回 src/data/uiLayoutConfig.json', 'seal');
    else pushToast(`保存失败：${result.error ?? '未知错误'}`, 'warn');
  };

  const handleCopy = async (): Promise<void> => {
    const text = JSON.stringify(config, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      pushToast('布局 JSON 已复制到剪贴板', 'seal');
    } catch {
      pushToast('剪贴板不可用，请手动从控制台读取', 'warn');
    }
  };

  const jumpTo = (target: SceneId): void => {
    const store = useGameStore.getState();
    if (!store.save) store.startNewGame();
    const ready = useGameStore.getState();

    if (target === SCENE_IDS.title || target === SCENE_IDS.sect || target === SCENE_IDS.expeditionPrep || target === SCENE_IDS.expeditionShop) {
      ready.setScene(target);
      return;
    }

    if (!useGameStore.getState().save?.activeExpedition) {
      const save = useGameStore.getState().save;
      const partyIds = Object.keys(save?.disciples ?? {}).slice(0, 4);
      if (partyIds.length === 0) {
        pushToast('尚无弟子，无法进入秘境', 'warn');
        return;
      }
      store.resetPrep();
      for (const id of partyIds) useGameStore.getState().togglePrepParty(id);
      const launched = useGameStore.getState().launchExpedition();
      if (!launched) {
        pushToast('出征失败：灵石或补给不足', 'warn');
        return;
      }
    }

    if (target === SCENE_IDS.combat) {
      if (!useGameStore.getState().combat) useGameStore.getState().startCombat('normal');
      useGameStore.getState().setScene(SCENE_IDS.combat);
      return;
    }
    useGameStore.getState().setScene(SCENE_IDS.expeditionMap);
  };

  const startPanelDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    dragRef.current = { x: event.clientX - offset.x, y: event.clientY - offset.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const movePanel = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset({ x: event.clientX - drag.x, y: event.clientY - drag.y });
  };

  return (
    <>
      <ElementPickerOverlay />
      <div
        className={`wxmj-dev-editor${collapsed ? ' is-collapsed' : ''}${activeTab === 'inspector' ? ' is-wide' : ''}`}
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        <div
          className="wxmj-dev-editor-head"
          onPointerDown={startPanelDrag}
          onPointerMove={movePanel}
          onPointerUp={() => {
            dragRef.current = null;
          }}
        >
          <span className="wxmj-dev-editor-title">布局编辑器{dirty ? ' · 未保存' : ''}</span>
          <span className="wxmj-dev-editor-head-actions">
            <button type="button" className="wxmj-dev-mini" onClick={() => setCollapsed((prev) => !prev)}>
              {collapsed ? '展开' : '收起'}
            </button>
            <button type="button" className="wxmj-dev-mini" onClick={toggleEditor}>
              关闭
            </button>
          </span>
        </div>

        {!collapsed && (
          <>
            <div className="wxmj-dev-tabs">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`wxmj-dev-tab${activeTab === tab.id ? ' active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="wxmj-dev-body">
              {activeTab === 'inspector' && <InspectorPanel />}

              {activeTab === 'buildings' && (
                <>
                  <div className="wxmj-dev-row">
                    {BUILDING_IDS.map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={`wxmj-dev-chip${editingBuildingId === id ? ' active' : ''}`}
                        onClick={() => setEditingBuildingId(id as BuildingId)}
                      >
                        {config.sect.buildings[id].label}
                      </button>
                    ))}
                  </div>
                  <div className="wxmj-dev-row">
                    <label className="wxmj-dev-check">
                      <input type="checkbox" checked={showHandles} onChange={(event) => setShowHandles(event.target.checked)} />
                      显示画布拖拽手柄
                    </label>
                    <label className="wxmj-dev-check">
                      <input type="checkbox" checked={previewHover} onChange={(event) => setPreviewHover(event.target.checked)} />
                      预览当前悬停态
                    </label>
                  </div>
                  {showHandles && <div className="wxmj-dev-hint">手柄开启期间画布点选自动暂停，如需选元素请关掉手柄或切回「元素编辑」。</div>}

                  <SliderField label="spriteX" value={building.spriteX} min={-200} max={1600} step={0.5} onChange={(v) => patchBuilding(editingBuildingId, { spriteX: v })} />
                  <SliderField label="spriteY" value={building.spriteY} min={-200} max={900} step={0.5} onChange={(v) => patchBuilding(editingBuildingId, { spriteY: v })} />
                  <SliderField label="spriteW" value={building.spriteW} min={40} max={1200} step={0.5} onChange={(v) => patchBuilding(editingBuildingId, { spriteW: v })} />
                  <SliderField label="spriteH" value={building.spriteH} min={40} max={900} step={0.5} onChange={(v) => patchBuilding(editingBuildingId, { spriteH: v })} />
                  <SliderField label="hoverScale" value={building.hoverScale} min={1} max={1.2} step={0.005} onChange={(v) => patchBuilding(editingBuildingId, { hoverScale: v })} />
                  <SliderField label="hoverLiftY" value={building.hoverLiftY} min={-16} max={8} step={0.5} onChange={(v) => patchBuilding(editingBuildingId, { hoverLiftY: v })} />
                  <SliderField label="labelX" value={building.labelX} min={-200} max={1600} step={0.5} onChange={(v) => patchBuilding(editingBuildingId, { labelX: v })} />
                  <SliderField label="labelY" value={building.labelY} min={-200} max={900} step={0.5} onChange={(v) => patchBuilding(editingBuildingId, { labelY: v })} />
                  <SliderField label="dimOpacity" value={config.sect.dimOpacity} min={0} max={0.6} step={0.01} onChange={(v) => patchSect({ dimOpacity: v })} />
                </>
              )}

              {activeTab === 'sizes' && (
                <>
                  <SliderField label="名册宽度" value={config.sect.rosterWidthPx} min={300} max={560} onChange={(v) => patchSect({ rosterWidthPx: v })} />
                  <SliderField label="卡片立绘宽" value={config.sect.cardArtWidthPx} min={52} max={110} onChange={(v) => patchSect({ cardArtWidthPx: v })} />
                  <SliderField label="卡片名字号" value={config.sect.cardNameFontPx} min={13} max={22} onChange={(v) => patchSect({ cardNameFontPx: v })} />
                  <SliderField label="出征章 left" value={config.sect.expeditionCtaLeftPx} min={8} max={160} onChange={(v) => patchSect({ expeditionCtaLeftPx: v })} />
                  <SliderField label="出征章 bottom" value={config.sect.expeditionCtaBottomPx} min={8} max={140} onChange={(v) => patchSect({ expeditionCtaBottomPx: v })} />
                  <SliderField label="战斗舞台高" value={config.combat.stageMinHeightPx} min={240} max={480} onChange={(v) => patchCombat({ stageMinHeightPx: v })} />
                  <SliderField label="战斗单位宽" value={config.combat.unitWidthPx} min={80} max={160} onChange={(v) => patchCombat({ unitWidthPx: v })} />
                  <SliderField label="战斗单位间距" value={config.combat.unitGapPx} min={2} max={24} onChange={(v) => patchCombat({ unitGapPx: v })} />
                  <SliderField label="单位立绘高" value={config.combat.unitArtHeightPx} min={84} max={180} onChange={(v) => patchCombat({ unitArtHeightPx: v })} />
                </>
              )}

              {activeTab === 'jump' && (
                <div className="wxmj-dev-row wrap">
                  {JUMP_TARGETS.map((target) => (
                    <button key={target.id} type="button" className="wxmj-dev-chip" onClick={() => jumpTo(target.id)}>
                      {target.label}
                    </button>
                  ))}
                  <div className="wxmj-dev-hint">跳探索/战斗会自动补齐存档、编队与出征状态</div>
                  <div className="wxmj-dev-nodepanel">
                    <div className="wxmj-dev-section-title">秘境节点直达（n0–n19，9 层 20 节点）</div>
                    <label className="wxmj-dev-check">
                      <input
                        type="checkbox"
                        checked={jumpTriggerEvent}
                        onChange={(event) => setJumpTriggerEvent(event.target.checked)}
                      />
                      直达并触发事件
                    </label>
                    <div className="wxmj-dev-nodegrid">
                      {liveNodes
                        ? Object.values(liveNodes)
                            .sort((a, b) => (a.layer - b.layer) || ((a.lane ?? 0) - (b.lane ?? 0)) || a.id.localeCompare(b.id))
                            .map((node) => (
                              <button
                                key={node.id}
                                type="button"
                                className={`wxmj-dev-node-chip is-${node.type}`}
                                title={`第 ${node.layer} 层 · ${MAP_NODE_TYPE_LABELS[node.type]}`}
                                onClick={() => {
                                  const ok = debugJumpToNode(node.id, jumpTriggerEvent);
                                  if (!ok) pushToast(`${node.id} 跳转失败`, 'warn');
                                }}
                              >
                                <span className="wxmj-dev-node-id">L{node.layer}·{node.id}</span>
                                <span className="wxmj-dev-node-type">{MAP_NODE_TYPE_LABELS[node.type]}</span>
                              </button>
                            ))
                        : DEV_QUICK_JUMP_TYPES.map((item) => (
                            <button
                              key={item.target}
                              type="button"
                              className={`wxmj-dev-node-chip is-${item.type}`}
                              title={`自动出征并直达：${item.label}`}
                              onClick={() => {
                                const ok = debugJumpToNode(item.target, jumpTriggerEvent);
                                if (!ok) pushToast(`${item.label} 跳转失败`, 'warn');
                              }}
                            >
                              <span className="wxmj-dev-node-id">{item.label}</span>
                              <span className="wxmj-dev-node-type">{MAP_NODE_TYPE_LABELS[item.type]}</span>
                            </button>
                          ))}
                    </div>
                    <div className="wxmj-dev-hint">点击节点直达该层；无存档/未出征时自动补齐并进入外围秘境</div>
                  </div>
                </div>
              )}
            </div>

            <div className="wxmj-dev-foot">
              <button type="button" className="wxmj-dev-btn primary" onClick={() => void handleSave()}>
                保存到项目
              </button>
              <button type="button" className="wxmj-dev-btn" onClick={() => void handleCopy()}>
                复制 JSON
              </button>
              <button type="button" className="wxmj-dev-btn" onClick={resetLayout}>
                恢复默认
              </button>
              <button type="button" className="wxmj-dev-btn" onClick={toggleEditor}>
                关闭 (F2)
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
