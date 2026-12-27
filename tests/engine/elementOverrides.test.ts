import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT_CONFIG,
  useLayoutConfigStore,
  validateLayoutConfig,
} from '../../src/data/layoutConfigStore';
import type { ElementMaterialPreset, ElementOverride } from '../../src/data/layoutConfigStore';
import {
  MATERIAL_PRESET_LABELS,
  SHADOW_PRESET_LABELS,
  buildElementOverrideCss,
  isSafeCssSelector,
  isSafeCssValue,
} from '../../src/data/elementOverridesRuntime';
import layoutJson from '../../src/data/uiLayoutConfig.json';

const BASE_META = {
  id: 'sect::[data-ui-id="sect.roster-panel"]',
  sceneId: 'sect',
  selector: '[data-ui-id="sect.roster-panel"]',
  label: '弟子名册',
  scope: 'element',
} as const;

const BASE_OVERRIDE: ElementOverride = { ...BASE_META };

function cssOf(patch: Partial<ElementOverride>): string {
  return buildElementOverrideCss({ [BASE_META.id]: { ...BASE_OVERRIDE, ...patch } });
}

function cloneJson(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(layoutJson)) as Record<string, unknown>;
}

describe('元素覆写运行时引擎', () => {
  it('位置/大小/颜色/文字编译为带 !important 的 CSS 规则', () => {
    const css = cssOf({
      offsetX: 12,
      offsetY: -8,
      scale: 1.05,
      margin: '4px',
      padding: '6px 10px',
      zIndex: 12,
      width: '360px',
      height: 'auto',
      fontSize: 18,
      borderRadius: 6,
      color: '#8f3229',
      backgroundColor: '#fbf9f3',
      borderColor: '#2f6f8f',
      borderWidth: 2,
      opacity: 0.8,
      brightness: 1.1,
      blur: 2,
      fontWeight: 700,
      letterSpacing: 1.5,
      textAlign: 'center',
    });

    expect(css).toContain('.wxmj-app[data-scene="sect"] [data-ui-id="sect.roster-panel"] {');
    expect(css).toContain('transform: translate(12px, -8px) scale(1.05) !important;');
    expect(css).toContain('margin: 4px !important;');
    expect(css).toContain('padding: 6px 10px !important;');
    expect(css).toContain('z-index: 12 !important;');
    expect(css).toContain('width: 360px !important;');
    expect(css).toContain('height: auto !important;');
    expect(css).toContain('font-size: 18px !important;');
    expect(css).toContain('border-radius: 6px !important;');
    expect(css).toContain('color: #8f3229 !important;');
    expect(css).toContain('background-color: #fbf9f3 !important;');
    expect(css).toContain('border-color: #2f6f8f !important;');
    expect(css).toContain('border-style: solid !important;');
    expect(css).toContain('border-width: 2px !important;');
    expect(css).toContain('opacity: 0.8 !important;');
    expect(css).toContain('filter: brightness(1.1) blur(2px) !important;');
    expect(css).toContain('font-weight: 700 !important;');
    expect(css).toContain('letter-spacing: 1.5px !important;');
    expect(css).toContain('text-align: center !important;');
  });

  it('SVG 元素额外输出 fill / stroke / stroke-width 映射规则', () => {
    const css = cssOf({ color: '#8f3229', borderColor: '#2f6f8f', borderWidth: 3 });
    expect(css).toContain(':where(svg, svg *) {');
    expect(css).toContain(':where(svg, svg *) * {');
    expect(css).toContain('fill: #8f3229 !important;');
    expect(css).toContain('stroke: #2f6f8f !important;');
    expect(css).toContain('stroke-width: 3px !important;');

    const withoutColor = cssOf({ fontSize: 12 });
    expect(withoutColor).not.toContain(':where(svg, svg *)');
  });

  it('global 作用域使用 .wxmj-app 前缀', () => {
    const css = buildElementOverrideCss({
      [BASE_META.id]: { ...BASE_OVERRIDE, sceneId: 'global', offsetX: 6 },
    });
    expect(css.startsWith('.wxmj-app [data-ui-id="sect.roster-panel"] {')).toBe(true);
  });

  it('7 种材质预设与 custom_image 均编译为有效声明', () => {
    expect(Object.keys(MATERIAL_PRESET_LABELS)).toHaveLength(8);
    expect(Object.keys(SHADOW_PRESET_LABELS)).toHaveLength(5);

    const presets: ElementMaterialPreset[] = ['none', 'paper', 'silk_bar', 'panel_9slice', 'slot_square', 'vermilion_seal'];
    for (const preset of presets) {
      const css = cssOf({ material: preset });
      expect(css).toContain('!important');
      expect(css).not.toContain('undefined');
    }

    expect(cssOf({ material: 'paper' })).toContain('background-color: var(--ink-paper-soft');
    expect(cssOf({ material: 'silk_bar' })).toContain('background-image: var(--ink-asset-btn-silk');
    expect(cssOf({ material: 'panel_9slice' })).toContain('border-image-source: var(--ink-asset-panel-9slice');
    expect(cssOf({ material: 'slot_square' })).toContain('border-image-source: var(--ink-asset-slot-square');
    expect(cssOf({ material: 'vermilion_seal' })).toContain('var(--ink-asset-btn-seal');
    expect(cssOf({ material: 'none' })).toContain('background-image: none !important;');
    expect(cssOf({ material: 'inherit' })).toBe('');

    const custom = cssOf({ material: 'custom_image', customImageUrl: '/assets/images/ui/vermilion_seal_btn.jpeg' });
    expect(custom).toContain('background-image: url("/assets/images/ui/vermilion_seal_btn.jpeg") !important;');
    expect(cssOf({ material: 'custom_image', customImageUrl: 'https://example.com/a.png' })).toContain(
      'url("https://example.com/a.png")',
    );
    expect(cssOf({ material: 'custom_image', customImageUrl: 'javascript:alert(1)' })).toBe('');
    expect(cssOf({ material: 'custom_image', customImageUrl: '/a.png" onload="x' })).toBe('');
    expect(cssOf({ material: 'custom_image' })).toBe('');
  });

  it('阴影预设编译为 box-shadow', () => {
    expect(cssOf({ shadow: 'none' })).toContain('box-shadow: none !important;');
    expect(cssOf({ shadow: 'soft' })).toContain('box-shadow: 0 6px 18px rgba(31, 35, 40, 0.12) !important;');
    expect(cssOf({ shadow: 'deep' })).toContain('0 14px 34px rgba(20, 17, 12, 0.28)');
    expect(cssOf({ shadow: 'cinnabar' })).toContain('rgba(158, 59, 50, 0.55)');
    expect(cssOf({ shadow: 'inherit' })).toBe('');
  });

  it('非法选择器与危险属性值被拦截', () => {
    expect(isSafeCssSelector('[data-ui-id="sect.stat-stones"]')).toBe(true);
    expect(isSafeCssSelector('.wxmj-app > div:first-of-type')).toBe(true);
    expect(isSafeCssSelector('')).toBe(false);
    expect(isSafeCssSelector('a } body { display: none')).toBe(false);
    expect(isSafeCssSelector('a;b')).toBe(false);
    expect(isSafeCssSelector('a</style>')).toBe(false);
    expect(isSafeCssSelector('a\nb')).toBe(false);
    expect(isSafeCssSelector('x'.repeat(241))).toBe(false);

    expect(isSafeCssValue('#8f3229')).toBe(true);
    expect(isSafeCssValue('1px solid var(--ink-line)')).toBe(true);
    expect(isSafeCssValue('red; } body { display: none')).toBe(false);
    expect(isSafeCssValue('url(javascript:alert(1))')).toBe(false);
    expect(isSafeCssValue('expression(alert(1))')).toBe(false);
    expect(isSafeCssValue('</style><script>')).toBe(false);

    expect(buildElementOverrideCss({ bad: { ...BASE_OVERRIDE, selector: 'a } body { display: none' } })).toBe('');
    expect(buildElementOverrideCss({})).toBe('');

    const dangerousValue = cssOf({ color: 'red; } .x { color: blue', width: '10px</style>' });
    expect(dangerousValue).toBe('');
  });
});

describe('elements 字段校验与 Store 元素动作', () => {
  it('validateLayoutConfig 对 elements 正反用例（含无 elements 老配置）', () => {
    expect(validateLayoutConfig(DEFAULT_LAYOUT_CONFIG)).toBe(true);
    expect(DEFAULT_LAYOUT_CONFIG.elements).toBeTypeOf('object');

    const withElement = { ...cloneJson(), elements: { [BASE_META.id]: BASE_OVERRIDE } };
    expect(validateLayoutConfig(withElement)).toBe(true);

    const legacy = cloneJson();
    delete legacy.elements;
    expect(validateLayoutConfig(legacy)).toBe(true);

    const notObject = { ...cloneJson(), elements: [] };
    expect(validateLayoutConfig(notObject)).toBe(false);

    const badSelector = { ...cloneJson(), elements: { [BASE_META.id]: { ...BASE_OVERRIDE, selector: 'a</style>' } } };
    expect(validateLayoutConfig(badSelector)).toBe(false);

    const badLength = { ...cloneJson(), elements: { [BASE_META.id]: { ...BASE_OVERRIDE, selector: 'x'.repeat(241) } } };
    expect(validateLayoutConfig(badLength)).toBe(false);

    const badScope = { ...cloneJson(), elements: { [BASE_META.id]: { ...BASE_OVERRIDE, scope: 'global' } } };
    expect(validateLayoutConfig(badScope)).toBe(false);

    const badNumber = { ...cloneJson(), elements: { [BASE_META.id]: { ...BASE_OVERRIDE, scale: '2' } } };
    expect(validateLayoutConfig(badNumber)).toBe(false);

    const outOfRange = { ...cloneJson(), elements: { [BASE_META.id]: { ...BASE_OVERRIDE, opacity: 2 } } };
    expect(validateLayoutConfig(outOfRange)).toBe(false);

    const badMaterial = { ...cloneJson(), elements: { [BASE_META.id]: { ...BASE_OVERRIDE, material: 'gold' } } };
    expect(validateLayoutConfig(badMaterial)).toBe(false);

    const badTextAlign = { ...cloneJson(), elements: { [BASE_META.id]: { ...BASE_OVERRIDE, textAlign: 'justify' } } };
    expect(validateLayoutConfig(badTextAlign)).toBe(false);
  });

  it('patchElementOverride 写入并置脏，空值清除后自动移除空条目', () => {
    useLayoutConfigStore.getState().clearAllElementOverrides();
    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { offsetX: 10, material: 'paper' });

    let state = useLayoutConfigStore.getState();
    expect(state.dirty).toBe(true);
    expect(state.config.elements?.[BASE_META.id]?.offsetX).toBe(10);
    expect(state.config.elements?.[BASE_META.id]?.material).toBe('paper');

    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { offsetX: undefined });
    state = useLayoutConfigStore.getState();
    expect(state.config.elements?.[BASE_META.id]?.offsetX).toBeUndefined();
    expect(state.config.elements?.[BASE_META.id]?.material).toBe('paper');

    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { material: 'inherit' });
    expect(useLayoutConfigStore.getState().config.elements?.[BASE_META.id]).toBeUndefined();
  });

  it('字符串字段空串清除，仍保留其它属性时不移除条目', () => {
    useLayoutConfigStore.getState().clearAllElementOverrides();
    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { text: '新文案', color: '#ffffff' });
    expect(useLayoutConfigStore.getState().config.elements?.[BASE_META.id]?.text).toBe('新文案');

    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { color: '' });
    const entry = useLayoutConfigStore.getState().config.elements?.[BASE_META.id];
    expect(entry?.color).toBeUndefined();
    expect(entry?.text).toBe('新文案');

    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { text: '' });
    expect(useLayoutConfigStore.getState().config.elements?.[BASE_META.id]).toBeUndefined();
  });

  it('removeElementOverride 与 clearAllElementOverrides 同步清理选中态', () => {
    useLayoutConfigStore.getState().clearAllElementOverrides();
    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { scale: 1.2 });
    useLayoutConfigStore.getState().selectElement(BASE_META.id, 'element');
    expect(useLayoutConfigStore.getState().selectedElementId).toBe(BASE_META.id);

    useLayoutConfigStore.getState().removeElementOverride(BASE_META.id);
    expect(useLayoutConfigStore.getState().config.elements?.[BASE_META.id]).toBeUndefined();
    expect(useLayoutConfigStore.getState().selectedElementId).toBeNull();

    const second = { ...BASE_META, id: 'sect::.ink-card', selector: '.ink-card', scope: 'class' as const };
    useLayoutConfigStore.getState().patchElementOverride(second, { shadow: 'soft' });
    useLayoutConfigStore.getState().selectElement(second.id, 'class');
    useLayoutConfigStore.getState().clearAllElementOverrides();
    expect(useLayoutConfigStore.getState().config.elements).toEqual({});
    expect(useLayoutConfigStore.getState().selectedElementId).toBeNull();
  });

  it('resetLayout 还原默认元素覆写，且不影响默认配置对象', () => {
    const snapshot = JSON.parse(JSON.stringify(DEFAULT_LAYOUT_CONFIG.elements ?? {}));
    useLayoutConfigStore.getState().patchElementOverride(BASE_META, { blur: 3 });
    useLayoutConfigStore.getState().resetLayout();
    expect(useLayoutConfigStore.getState().config.elements).toEqual(snapshot);
    expect(DEFAULT_LAYOUT_CONFIG.elements ?? {}).toEqual(snapshot);
  });
});
