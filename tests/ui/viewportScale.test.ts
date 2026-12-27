import { describe, expect, it } from 'vitest';
import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  MIN_COMFORT_WIDTH,
  MIN_COMFORT_HEIGHT,
  computeViewportLayout,
  getCurrentStageScale,
} from '../../src/ui/layout/viewportScale';

describe('方案 A：1600×900 等比缩放布局', () => {
  it('导出固定逻辑基准常量', () => {
    expect(STAGE_WIDTH).toBe(1600);
    expect(STAGE_HEIGHT).toBe(900);
    expect(MIN_COMFORT_WIDTH).toBe(960);
    expect(MIN_COMFORT_HEIGHT).toBe(540);
  });

  it.each([
    [1280, 720, 0.8, 1280, 720, 0, 0],
    [1366, 768, 768 / 900, 1600 * (768 / 900), 768, (1366 - 1600 * (768 / 900)) / 2, 0],
    [1440, 1050, 0.9, 1440, 810, 0, 120],
    [1920, 1080, 1.2, 1920, 1080, 0, 0],
    [2560, 1440, 1.6, 2560, 1440, 0, 0],
    [3840, 2160, 2.4, 3840, 2160, 0, 0],
    [2560, 1080, 1.2, 1920, 1080, 320, 0],
  ])('%i×%i 等比缩放与居中偏移无裁切', (vw, vh, scale, sw, sh, ox, oy) => {
    const layout = computeViewportLayout(vw, vh);
    expect(layout.scale).toBeCloseTo(scale, 6);
    expect(layout.scaledWidth).toBeCloseTo(sw, 6);
    expect(layout.scaledHeight).toBeCloseTo(sh, 6);
    expect(layout.offsetX).toBeCloseTo(ox, 6);
    expect(layout.offsetY).toBeCloseTo(oy, 6);
    expect(layout.isPortrait).toBe(false);
    expect(layout.isCompactWarning).toBe(false);
    expect(layout.scaledWidth).toBeLessThanOrEqual(vw + 1e-6);
    expect(layout.scaledHeight).toBeLessThanOrEqual(vh + 1e-6);
  });

  it('800×450 极小窗触发紧凑轻提示', () => {
    const layout = computeViewportLayout(800, 450);
    expect(layout.scale).toBe(0.5);
    expect(layout.scaledWidth).toBe(800);
    expect(layout.scaledHeight).toBe(450);
    expect(layout.isPortrait).toBe(false);
    expect(layout.isCompactWarning).toBe(true);
  });

  it('480×800 竖屏同时触发竖屏与紧凑轻提示', () => {
    const layout = computeViewportLayout(480, 800);
    expect(layout.scale).toBe(0.3);
    expect(layout.scaledWidth).toBeCloseTo(480, 6);
    expect(layout.scaledHeight).toBeCloseTo(270, 6);
    expect(layout.offsetX).toBe(0);
    expect(layout.offsetY).toBeCloseTo(265, 6);
    expect(layout.isPortrait).toBe(true);
    expect(layout.isCompactWarning).toBe(true);
  });

  it.each([
    [0, 0],
    [-800, 450],
    [1280, -720],
    [Number.NaN, 720],
    [1280, Number.NaN],
    [Number.POSITIVE_INFINITY, 720],
    [1280, Number.NEGATIVE_INFINITY],
  ])('非法入参 %s×%s 安全回退基准布局', (vw, vh) => {
    expect(computeViewportLayout(vw, vh)).toEqual({
      scale: 1,
      scaledWidth: 1600,
      scaledHeight: 900,
      offsetX: 0,
      offsetY: 0,
      isPortrait: false,
      isCompactWarning: false,
    });
  });

  it('无 DOM 环境下 getCurrentStageScale 严格返回 1', () => {
    expect(getCurrentStageScale()).toBe(1);
  });
});
