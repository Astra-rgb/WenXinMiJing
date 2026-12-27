import { describe, expect, it } from 'vitest';
import {
  BUILDING_IDS,
  DEFAULT_LAYOUT_CONFIG,
  applyLayoutCssVars,
  useLayoutConfigStore,
  validateLayoutConfig,
} from '../../src/data/layoutConfigStore';
import layoutJson from '../../src/data/uiLayoutConfig.json';

const BUILDING_LABELS: Record<string, string> = {
  meditation: '静心观',
  discipline: '戒律院',
  library: '藏经阁',
  forge: '炼器坊',
  courtyard: '弟子前院',
};

function cloneJson(): typeof layoutJson {
  return JSON.parse(JSON.stringify(layoutJson)) as typeof layoutJson;
}

describe('UI 布局配置与开发态编辑器 Store', () => {
  it('uiLayoutConfig.json 默认 elements 为空对象，无开发偏移固化', () => {
    expect(layoutJson.elements).toEqual({});
    expect(Object.keys(layoutJson.elements)).toHaveLength(0);
  });

  it('默认配置 version=1、5 座建筑齐全且数值/轮廓完整', () => {
    expect(DEFAULT_LAYOUT_CONFIG.version).toBe(1);
    expect(validateLayoutConfig(layoutJson)).toBe(true);
    expect(Object.keys(DEFAULT_LAYOUT_CONFIG.sect.buildings)).toHaveLength(5);

    for (const id of BUILDING_IDS) {
      const building = DEFAULT_LAYOUT_CONFIG.sect.buildings[id];
      expect(building.id).toBe(id);
      expect(building.label).toBe(BUILDING_LABELS[id]);
      for (const field of ['spriteX', 'spriteY', 'spriteW', 'spriteH', 'anchorX', 'anchorY', 'labelX', 'labelY', 'hoverScale', 'hoverLiftY'] as const) {
        expect(Number.isFinite(building[field])).toBe(true);
      }
      expect(building.spriteW).toBeGreaterThan(0);
      expect(building.spriteH).toBeGreaterThan(0);
      expect(building.contour.length).toBeGreaterThanOrEqual(3);
      for (const point of building.contour) {
        expect(point).toHaveLength(2);
        expect(Number.isFinite(point[0])).toBe(true);
        expect(Number.isFinite(point[1])).toBe(true);
      }
    }

    expect(DEFAULT_LAYOUT_CONFIG.sect.dimOpacity).toBeGreaterThanOrEqual(0);
    expect(DEFAULT_LAYOUT_CONFIG.sect.dimOpacity).toBeLessThanOrEqual(0.65);
    expect(DEFAULT_LAYOUT_CONFIG.combat.stageMinHeightPx).toBe(320);
  });

  it('validateLayoutConfig 正反用例', () => {
    expect(validateLayoutConfig(null)).toBe(false);
    expect(validateLayoutConfig({})).toBe(false);
    expect(validateLayoutConfig({ ...cloneJson(), version: 2 })).toBe(false);

    const missingBuilding = cloneJson() as Record<string, unknown>;
    delete ((missingBuilding.sect as Record<string, Record<string, unknown>>).buildings as Record<string, unknown>).forge;
    expect(validateLayoutConfig(missingBuilding)).toBe(false);

    const shortContour = cloneJson();
    shortContour.sect.buildings.library.contour = [[812, 286], [1034, 286]];
    expect(validateLayoutConfig(shortContour)).toBe(false);

    const badNumber = cloneJson();
    (badNumber.sect.buildings.forge as unknown as Record<string, unknown>).spriteW = '390.59';
    expect(validateLayoutConfig(badNumber)).toBe(false);

    const noCombat = cloneJson() as Record<string, unknown>;
    delete noCombat.combat;
    expect(validateLayoutConfig(noCombat)).toBe(false);
  });

  it('patchBuilding / patchSect / patchCombat / updateBuildingContourPoint 生效并置脏', () => {
    const store = useLayoutConfigStore.getState();
    store.resetLayout();
    expect(useLayoutConfigStore.getState().config.sect.buildings.meditation.label).toBe('静心观');

    useLayoutConfigStore.getState().patchBuilding('meditation', { spriteX: 200, hoverScale: 1.2 });
    let state = useLayoutConfigStore.getState();
    expect(state.config.sect.buildings.meditation.spriteX).toBe(200);
    expect(state.config.sect.buildings.meditation.hoverScale).toBe(1.2);
    expect(state.dirty).toBe(true);

    useLayoutConfigStore.getState().patchSect({ dimOpacity: 0.45, rosterWidthPx: 480 });
    state = useLayoutConfigStore.getState();
    expect(state.config.sect.dimOpacity).toBe(0.45);
    expect(state.config.sect.rosterWidthPx).toBe(480);

    useLayoutConfigStore.getState().patchCombat({ unitWidthPx: 120 });
    expect(useLayoutConfigStore.getState().config.combat.unitWidthPx).toBe(120);

    const before = state.config.sect.buildings.forge.contour[0];
    useLayoutConfigStore.getState().updateBuildingContourPoint('forge', 0, [1100, 620]);
    state = useLayoutConfigStore.getState();
    expect(state.config.sect.buildings.forge.contour[0]).toEqual([1100, 620]);
    expect(before).not.toEqual([1100, 620]);
    expect(state.config.sect.buildings.forge.contour).toHaveLength(9);
  });

  it('resetLayout 还原默认值', () => {
    useLayoutConfigStore.getState().patchBuilding('library', { spriteX: -20, labelY: 12 });
    useLayoutConfigStore.getState().patchSect({ rosterWidthPx: 320 });
    useLayoutConfigStore.getState().resetLayout();
    const state = useLayoutConfigStore.getState();
    expect(state.config.sect.buildings.library.spriteX).toBe(DEFAULT_LAYOUT_CONFIG.sect.buildings.library.spriteX);
    expect(state.config.sect.rosterWidthPx).toBe(DEFAULT_LAYOUT_CONFIG.sect.rosterWidthPx);
    expect(state.config.sect.buildings.library.contour).not.toBe(DEFAULT_LAYOUT_CONFIG.sect.buildings.library.contour);
  });

  it('编辑器开关与自定义变量写入', () => {
    useLayoutConfigStore.getState().setEditorOpen(true);
    expect(useLayoutConfigStore.getState().editorOpen).toBe(true);
    useLayoutConfigStore.getState().toggleEditor();
    expect(useLayoutConfigStore.getState().editorOpen).toBe(false);
    useLayoutConfigStore.getState().setActiveTab('sizes');
    expect(useLayoutConfigStore.getState().activeTab).toBe('sizes');
    useLayoutConfigStore.getState().setEditingBuildingId('forge');
    expect(useLayoutConfigStore.getState().editingBuildingId).toBe('forge');

    const written: Record<string, string> = {};
    const fakeTarget = {
      style: {
        setProperty(name: string, value: string): void {
          written[name] = value;
        },
      },
    } as unknown as HTMLElement;
    applyLayoutCssVars(useLayoutConfigStore.getState().config, fakeTarget);
    expect(written['--sect-dim-opacity']).toBe(String(DEFAULT_LAYOUT_CONFIG.sect.dimOpacity));
    expect(written['--sect-roster-width']).toBe(`${DEFAULT_LAYOUT_CONFIG.sect.rosterWidthPx}px`);
    expect(written['--combat-stage-min-height']).toBe(`${DEFAULT_LAYOUT_CONFIG.combat.stageMinHeightPx}px`);
    expect(written['--combat-unit-art-height']).toBe(`${DEFAULT_LAYOUT_CONFIG.combat.unitArtHeightPx}px`);
  });
});
