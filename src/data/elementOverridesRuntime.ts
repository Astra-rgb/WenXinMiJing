import type {
  ElementMaterialPreset,
  ElementOverride,
  ElementOverrideScope,
  ElementShadowPreset,
} from './layoutConfigStore';

export interface ComputedElementTarget {
  id: string;
  sceneId: string;
  selector: string;
  label: string;
  scope: ElementOverrideScope;
  isSvg: boolean;
  isDynamicText: boolean;
  currentText: string | null;
}

/** `<style>` 标签固定 id，便于幂等更新 */
export const OVERRIDE_STYLE_ID = 'wxmj-element-overrides';
/** 原文备份属性，用于覆写撤销后还原 */
export const ORIG_TEXT_ATTR = 'data-wxmj-orig-text';
/** 当前生效的文本覆写键（`<scene>::<selector>`） */
export const TEXT_KEY_ATTR = 'data-wxmj-text-key';

export const MATERIAL_PRESET_LABELS: Record<ElementMaterialPreset, string> = {
  inherit: '继承原样',
  none: '无材质',
  paper: '宣纸底',
  silk_bar: '绢帛横条',
  panel_9slice: '九宫卷轴',
  slot_square: '方格凹槽',
  vermilion_seal: '朱印',
  custom_image: '自定义图片',
};

export const SHADOW_PRESET_LABELS: Record<ElementShadowPreset, string> = {
  inherit: '继承原样',
  none: '无阴影',
  soft: '轻覆墨影',
  deep: '深压投影',
  cinnabar: '朱砂光晕',
};

const FORBIDDEN_SELECTOR_CHARS = /[{};<\n\r]/;
const FORBIDDEN_VALUE_CHARS = /[{};<>\n\r]/;
const DANGEROUS_VALUE = /(?:expression\s*\(|javascript:|vbscript:|behavi[o]?r\s*:)/i;
const SAFE_IMAGE_URL = /^(?:https?:\/\/|\/|\.{1,2}\/|data:image\/)/i;

/** 选择器白名单校验：长度 1..240，禁止 `{` `}` `;` `<` 与换行，禁止注释与 @import */
export function isSafeCssSelector(selector: string): boolean {
  const text = typeof selector === 'string' ? selector.trim() : '';
  if (!text || text.length > 240) return false;
  if (FORBIDDEN_SELECTOR_CHARS.test(text)) return false;
  if (/<\/style/i.test(text)) return false;
  if (/(?:@import|expression\s*\(|\/\*)/i.test(text)) return false;
  return true;
}

/** 属性值白名单校验：拒绝花括号/分号/尖括号/换行与脚本类关键字 */
export function isSafeCssValue(value: string): boolean {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 240) return false;
  if (FORBIDDEN_VALUE_CHARS.test(text)) return false;
  if (/<\/style/i.test(text)) return false;
  if (DANGEROUS_VALUE.test(text)) return false;
  return true;
}

function escapeClass(name: string): string {
  return name.replace(/([^\w-])/g, '\\$1');
}

function escapeAttrValue(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

function formatNumber(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface CssDeclaration {
  prop: string;
  value: string;
}

function pushDecl(list: CssDeclaration[], prop: string, raw: string | number | undefined): void {
  if (raw === undefined || raw === null) return;
  const text = typeof raw === 'number' ? (Number.isFinite(raw) ? formatNumber(raw) : '') : raw.trim();
  if (!text || !isSafeCssValue(text)) return;
  list.push({ prop, value: text });
}

function px(raw: number | undefined, min: number, max: number): string | undefined {
  if (raw === undefined || !Number.isFinite(raw)) return undefined;
  return `${formatNumber(clamp(raw, min, max))}px`;
}

function sanitizeImageUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const url = raw.trim();
  if (!isSafeCssValue(url)) return null;
  if (/["'\\]/.test(url)) return null;
  if (!SAFE_IMAGE_URL.test(url)) return null;
  return url;
}

function materialDecls(material: ElementMaterialPreset | undefined, customImageUrl: string | undefined): CssDeclaration[] {
  if (!material || material === 'inherit') return [];
  switch (material) {
    case 'none':
      return [
        { prop: 'background-image', value: 'none' },
        { prop: 'border-image-source', value: 'none' },
      ];
    case 'paper':
      return [
        { prop: 'background-color', value: 'var(--ink-paper-soft, #fbf9f3)' },
        { prop: 'background-image', value: 'none' },
      ];
    case 'silk_bar':
      return [
        { prop: 'background-image', value: 'var(--ink-asset-btn-silk, linear-gradient(180deg, #ffffff, #e6decd))' },
        { prop: 'background-size', value: '100% 100%' },
        { prop: 'background-repeat', value: 'no-repeat' },
      ];
    case 'panel_9slice':
      return [
        { prop: 'border-image-source', value: 'var(--ink-asset-panel-9slice, none)' },
        { prop: 'border-image-slice', value: '46 fill' },
        { prop: 'border-image-width', value: '14px' },
      ];
    case 'slot_square':
      return [{ prop: 'border-image-source', value: 'var(--ink-asset-slot-square, none)' }];
    case 'vermilion_seal':
      return [
        { prop: 'background-color', value: 'var(--ink-cinnabar, #9e3b32)' },
        { prop: 'border-image-source', value: 'var(--ink-asset-btn-seal, none)' },
      ];
    case 'custom_image': {
      const url = sanitizeImageUrl(customImageUrl);
      if (!url) return [];
      return [
        { prop: 'background-image', value: `url("${url}")` },
        { prop: 'background-size', value: '100% 100%' },
        { prop: 'background-repeat', value: 'no-repeat' },
      ];
    }
    default:
      return [];
  }
}

function shadowDecls(shadow: ElementShadowPreset | undefined): CssDeclaration[] {
  if (!shadow || shadow === 'inherit') return [];
  const presets: Record<Exclude<ElementShadowPreset, 'inherit'>, string> = {
    none: 'none',
    soft: '0 6px 18px rgba(31, 35, 40, 0.12)',
    deep: '0 14px 34px rgba(20, 17, 12, 0.28)',
    cinnabar: '0 0 0 1px rgba(158, 59, 50, 0.55), 0 8px 22px rgba(158, 59, 50, 0.28)',
  };
  return [{ prop: 'box-shadow', value: presets[shadow] }];
}

function buildDeclarations(override: ElementOverride): CssDeclaration[] {
  const decls: CssDeclaration[] = [];
  const hasOffset = override.offsetX !== undefined || override.offsetY !== undefined;
  const hasScale = override.scale !== undefined && Number.isFinite(override.scale);

  if (hasOffset || hasScale) {
    const x = clamp(override.offsetX ?? 0, -4000, 4000);
    const y = clamp(override.offsetY ?? 0, -4000, 4000);
    const scale = hasScale ? ` scale(${formatNumber(clamp(override.scale as number, 0.2, 3))})` : '';
    decls.push({ prop: 'transform', value: `translate(${formatNumber(x)}px, ${formatNumber(y)}px)${scale}` });
  }

  pushDecl(decls, 'margin', override.margin);
  pushDecl(decls, 'padding', override.padding);
  pushDecl(decls, 'z-index', override.zIndex === undefined ? undefined : Math.round(override.zIndex));
  pushDecl(decls, 'width', override.width);
  pushDecl(decls, 'height', override.height);
  pushDecl(decls, 'font-size', px(override.fontSize, 1, 240));
  pushDecl(decls, 'border-radius', px(override.borderRadius, 0, 400));
  pushDecl(decls, 'color', override.color);
  pushDecl(decls, 'background-color', override.backgroundColor);
  // 有些元素用 border: 0 清掉了边框样式，只改宽/色不会显形，这里补回 solid
  if (override.borderColor !== undefined || override.borderWidth !== undefined) {
    decls.push({ prop: 'border-style', value: 'solid' });
  }
  pushDecl(decls, 'border-color', override.borderColor);
  pushDecl(decls, 'border-width', px(override.borderWidth, 0, 40));
  pushDecl(decls, 'opacity', override.opacity === undefined ? undefined : String(clamp(override.opacity, 0, 1)));

  decls.push(...materialDecls(override.material, override.customImageUrl));
  decls.push(...shadowDecls(override.shadow));

  const filters: string[] = [];
  if (override.brightness !== undefined && Number.isFinite(override.brightness)) {
    filters.push(`brightness(${formatNumber(clamp(override.brightness, 0.3, 2))})`);
  }
  if (override.blur !== undefined && Number.isFinite(override.blur)) {
    filters.push(`blur(${formatNumber(clamp(override.blur, 0, 20))}px)`);
  }
  if (filters.length) decls.push({ prop: 'filter', value: filters.join(' ') });

  pushDecl(decls, 'font-weight', override.fontWeight === undefined ? undefined : Math.round(override.fontWeight));
  pushDecl(decls, 'letter-spacing', px(override.letterSpacing, -20, 40));
  pushDecl(decls, 'text-align', override.textAlign);

  return decls;
}

function renderRule(selector: string, decls: readonly CssDeclaration[]): string {
  const body = decls.map((decl) => `  ${decl.prop}: ${decl.value} !important;`).join('\n');
  return `${selector} {\n${body}\n}`;
}

function scopePrefix(sceneId: string): string {
  if (!sceneId || sceneId === 'global') return '.wxmj-app';
  const safeScene = sceneId.replace(/["\\]/g, '');
  return `.wxmj-app[data-scene="${safeScene}"]`;
}

/** 把元素覆写编译为 CSS 文本；非法选择器/危险值直接跳过，不抛错 */
export function buildElementOverrideCss(elements: Record<string, ElementOverride>): string {
  if (!elements || typeof elements !== 'object') return '';
  const rules: string[] = [];

  for (const id of Object.keys(elements).sort()) {
    const override = elements[id];
    if (!override || typeof override !== 'object') continue;
    if (!isSafeCssSelector(override.selector)) continue;

    const prefix = scopePrefix(override.sceneId);
    const target = `${prefix} ${override.selector.trim()}`;
    const decls = buildDeclarations(override);

    if (decls.length) rules.push(renderRule(target, decls));

    // SVG 兼容：fill / stroke / stroke-width 映射
    const svgDecls: CssDeclaration[] = [];
    if (override.color && isSafeCssValue(override.color)) svgDecls.push({ prop: 'fill', value: override.color.trim() });
    if (override.borderColor && isSafeCssValue(override.borderColor)) svgDecls.push({ prop: 'stroke', value: override.borderColor.trim() });
    const strokeWidth = px(override.borderWidth, 0, 40);
    if (strokeWidth) svgDecls.push({ prop: 'stroke-width', value: strokeWidth });
    if (svgDecls.length) {
      rules.push(renderRule(`${target}:where(svg, svg *)`, svgDecls));
      // 子节点自身写了 fill/stroke，光靠继承不会变色，这里再补一条后代规则
      rules.push(renderRule(`${target}:where(svg, svg *) *`, svgDecls));
    }
  }

  return rules.join('\n\n');
}

/** 幂等写入/更新 `<style id="wxmj-element-overrides">`；无规则时清空内容 */
export function applyElementOverridesStyle(elements: Record<string, ElementOverride>, doc?: Document): void {
  const target = doc ?? (typeof document === 'undefined' ? null : document);
  if (!target) return;
  const host = target.head ?? (target.documentElement as unknown as HTMLElement | null);
  if (!host) return;

  const css = buildElementOverrideCss(elements);
  const existing = target.getElementById(OVERRIDE_STYLE_ID);

  if (!css) {
    if (existing) existing.textContent = '';
    return;
  }

  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
    return;
  }

  const style = target.createElement('style');
  style.setAttribute('id', OVERRIDE_STYLE_ID);
  style.textContent = css;
  host.appendChild(style);
}

function restoreElementText(el: Element): void {
  const original = el.getAttribute(ORIG_TEXT_ATTR);
  if (original !== null) el.textContent = original;
  el.removeAttribute(ORIG_TEXT_ATTR);
  el.removeAttribute(TEXT_KEY_ATTR);
}

/** 静态文本覆写：仅写纯文字叶子节点，原文存 `data-wxmj-orig-text`，覆写撤销即还原 */
export function applyElementTextOverrides(elements: Record<string, ElementOverride>, root?: HTMLElement | null): void {
  const host = root ?? (typeof document === 'undefined' ? null : (document.querySelector('.wxmj-app') as HTMLElement | null));
  if (!host) return;

  const active = new Map<string, string>();
  for (const id of Object.keys(elements ?? {})) {
    const override = elements[id];
    if (!override || typeof override.text !== 'string' || override.text === '') continue;
    if (!isSafeCssSelector(override.selector)) continue;
    active.set(id, override.text);
  }

  // 先还原已失效的覆写
  for (const node of Array.from(host.querySelectorAll(`[${TEXT_KEY_ATTR}]`))) {
    const key = node.getAttribute(TEXT_KEY_ATTR);
    if (!key || !active.has(key)) restoreElementText(node);
  }

  for (const [id, text] of active) {
    const override = elements[id];
    let matches: Element[];
    try {
      matches = Array.from(host.querySelectorAll(override.selector));
    } catch {
      continue;
    }
    for (const node of matches) {
      if (node.children.length > 0) continue;
      if (node.getAttribute(TEXT_KEY_ATTR) !== id) {
        node.setAttribute(ORIG_TEXT_ATTR, node.textContent ?? '');
        node.setAttribute(TEXT_KEY_ATTR, id);
      }
      if (node.textContent !== text) node.textContent = text;
    }
  }
}

const STATUS_CLASSES = new Set(['active', 'is-hovered', 'is-dimmed', 'is-editing', 'selected', 'disabled', 'hit', 'flash']);

function isStableClass(name: string): boolean {
  if (!name) return false;
  if (STATUS_CLASSES.has(name)) return false;
  if (name.startsWith('wxmj-dev')) return false;
  return true;
}

function firstStableClass(el: Element): string | null {
  for (const name of Array.from(el.classList)) {
    if (isStableClass(name)) return name;
  }
  return null;
}

function segmentFor(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const classes = Array.from(el.classList).filter(isStableClass).slice(0, 2);
  const classPart = classes.length ? `.${classes.map(escapeClass).join('.')}` : '';
  let segment = `${tag}${classPart}`;

  const parent = el.parentElement;
  if (!parent) return segment;
  const sameTag = Array.from(parent.children).filter((child) => child.tagName === el.tagName);
  if (sameTag.length > 1) segment += `:nth-of-type(${sameTag.indexOf(el) + 1})`;
  return segment;
}

function buildElementSelector(el: Element, root: Element): string {
  const chain: Element[] = [];
  let node: Element | null = el;
  while (node && node !== root) {
    chain.unshift(node);
    node = node.parentElement;
  }
  if (!chain.length) return '';

  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const uiId = chain[index].getAttribute('data-ui-id');
    if (!uiId) continue;
    const rest = chain.slice(index + 1).map(segmentFor).join(' > ');
    return `[data-ui-id="${escapeAttrValue(uiId)}"]${rest ? ` > ${rest}` : ''}`;
  }

  const sceneIndex = chain.findIndex((item) => item.classList.contains('wxmj-scene'));
  const parts = chain.slice(sceneIndex >= 0 ? sceneIndex : 0).map(segmentFor);
  return parts.join(' > ');
}

function labelOf(el: Element): string {
  const explicit = el.getAttribute('data-ui-label');
  if (explicit) return explicit;

  const uiId = el.getAttribute('data-ui-id');
  if (uiId) return uiId;

  if (el.children.length === 0) {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text && text.length <= 20) return text;
  }

  const stable = firstStableClass(el);
  if (stable) return `.${stable}`;
  return el.tagName.toLowerCase();
}

function currentTextOf(el: Element): string | null {
  if (el.children.length > 0) return null;
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  return text.length ? text : null;
}

function isSvgElement(el: Element): boolean {
  const ns = (el as Element & { namespaceURI?: string | null }).namespaceURI;
  return ns === 'http://www.w3.org/2000/svg';
}

/** 由 DOM 节点反推稳定选择器与可编辑性元信息 */
export function computeElementTarget(
  el: Element,
  root: Element,
  sceneId: string,
  scope: ElementOverrideScope,
): ComputedElementTarget {
  const elementSelector = buildElementSelector(el, root);
  const classSelector = scope === 'class' ? firstStableClass(el) : null;
  const selector = classSelector ? `.${escapeClass(classSelector)}` : elementSelector;
  const text = currentTextOf(el);
  const isDynamicText =
    el.getAttribute('data-ui-dynamic') === 'true' || el.children.length > 0 || (text !== null && /\d/.test(text));

  return {
    id: `${sceneId}::${selector}`,
    sceneId,
    selector,
    label: labelOf(el),
    scope: classSelector ? 'class' : 'element',
    isSvg: isSvgElement(el),
    isDynamicText,
    currentText: text,
  };
}
