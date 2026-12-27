/** 方案 A：全游戏固定 1600×900 逻辑画布，等比居中缩放，杜绝舞台内视口单位 */

export const STAGE_WIDTH = 1600;
export const STAGE_HEIGHT = 900;
export const MIN_COMFORT_WIDTH = 960;
export const MIN_COMFORT_HEIGHT = 540;

export interface ViewportLayout {
  scale: number;
  scaledWidth: number;
  scaledHeight: number;
  offsetX: number;
  offsetY: number;
  isPortrait: boolean;
  isCompactWarning: boolean;
}

const FALLBACK_LAYOUT: ViewportLayout = {
  scale: 1,
  scaledWidth: STAGE_WIDTH,
  scaledHeight: STAGE_HEIGHT,
  offsetX: 0,
  offsetY: 0,
  isPortrait: false,
  isCompactWarning: false,
};

/** 纯函数：按浏览器视口计算 1600×900 舞台的等比缩放与居中偏移 */
export function computeViewportLayout(viewportWidth: number, viewportHeight: number): ViewportLayout {
  if (
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return { ...FALLBACK_LAYOUT };
  }
  const scale = Math.min(viewportWidth / STAGE_WIDTH, viewportHeight / STAGE_HEIGHT);
  const scaledWidth = STAGE_WIDTH * scale;
  const scaledHeight = STAGE_HEIGHT * scale;
  const offsetX = Math.max(0, (viewportWidth - scaledWidth) / 2);
  const offsetY = Math.max(0, (viewportHeight - scaledHeight) / 2);
  const isPortrait = viewportHeight > viewportWidth;
  const isCompactWarning =
    isPortrait || viewportWidth < MIN_COMFORT_WIDTH || viewportHeight < MIN_COMFORT_HEIGHT;
  return { scale, scaledWidth, scaledHeight, offsetX, offsetY, isPortrait, isCompactWarning };
}

/** 运行时读取 documentElement 的 --wxmj-stage-scale，无 DOM 或非法值时严格回退 1 */
export function getCurrentStageScale(): number {
  if (typeof document === 'undefined') return 1;
  const inline = document.documentElement.style.getPropertyValue('--wxmj-stage-scale').trim();
  const computed =
    inline || (typeof getComputedStyle === 'function'
      ? getComputedStyle(document.documentElement).getPropertyValue('--wxmj-stage-scale').trim()
      : '');
  const value = Number.parseFloat(computed);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** 判断是否为内存受限的移动端浏览器（iOS/Android/微信内置浏览器或小屏触控设备） */
export function isMobileMemoryConstrained(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(ua)) return true;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const minScreen = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  return coarse && minScreen <= 900;
}
