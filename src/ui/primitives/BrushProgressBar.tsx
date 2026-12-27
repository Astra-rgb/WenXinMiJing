import type { CSSProperties } from 'react';
import { resolveAsset } from '../../data/manifests/assetRegistry';

export type BrushBarTone = 'ink' | 'cinnabar' | 'miasma' | 'exp' | 'daoheart';

export interface BrushProgressBarProps {
  value: number;
  max?: number;
  ghostValue?: number;
  draining?: boolean;
  label?: string;
  tone?: BrushBarTone;
  orientation?: 'horizontal' | 'vertical';
  showValue?: boolean;
  centerMark?: boolean;
  height?: number;
  width?: number;
  style?: CSSProperties;
}

interface ColorStop {
  t: number;
  start: readonly [number, number, number];
  end: readonly [number, number, number];
}

const DAO_HEART_STOPS: readonly ColorStop[] = [
  { t: 0.0, start: [109, 29, 50], end: [71, 16, 34] },     // -200 魔化：玄紫绛
  { t: 0.25, start: [207, 74, 60], end: [155, 40, 32] },   // -100 入魔：警示朱砂
  { t: 0.5, start: [107, 157, 176], end: [58, 109, 130] }, // 0 澄澈：晴岚青墨
  { t: 0.75, start: [86, 166, 130], end: [43, 122, 94] },  // +100 灵明：青碧翠玉
  { t: 1.0, start: [229, 189, 85], end: [184, 123, 22] },  // +200 通明：赤金耀采
];

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  u: number,
): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * u);
  const g = Math.round(a[1] + (b[1] - a[1]) * u);
  const bl = Math.round(a[2] + (b[2] - a[2]) * u);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** 按道心比例 [0, 1]（对应 -200 ~ +200）平滑插值生成毛笔渐变色 */
export function getDaoHeartBarGradient(ratio: number): string {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0.5));
  for (let i = 0; i < DAO_HEART_STOPS.length - 1; i++) {
    const left = DAO_HEART_STOPS[i];
    const right = DAO_HEART_STOPS[i + 1];
    if (clamped <= right.t || i === DAO_HEART_STOPS.length - 2) {
      const span = right.t - left.t || 1;
      const u = Math.min(1, Math.max(0, (clamped - left.t) / span));
      const c1 = lerpRgb(left.start, right.start, u);
      const c2 = lerpRgb(left.end, right.end, u);
      return `linear-gradient(90deg, ${c1} 0%, ${c2} 100%)`;
    }
  }
  const last = DAO_HEART_STOPS[DAO_HEART_STOPS.length - 1];
  return `linear-gradient(90deg, rgb(${last.start.join(', ')}) 0%, rgb(${last.end.join(', ')}) 100%)`;
}

/** 毛笔笔刷进度条：支持去外框内腔裁切、多种矿物色调、道心随值变色与中点刻度 */
export function BrushProgressBar({
  value,
  max = 1,
  ghostValue,
  draining = false,
  label,
  tone = 'ink',
  orientation = 'horizontal',
  showValue,
  centerMark = false,
  height,
  width,
  style,
}: BrushProgressBarProps): JSX.Element {
  const safeMax = max > 0 ? max : 1;
  const ratio = Math.min(1, Math.max(0, value / safeMax));
  const ghostRatio = ghostValue !== undefined ? Math.min(1, Math.max(ratio, ghostValue / safeMax)) : ratio;
  const toneClass = tone === 'ink' ? '' : ` ${tone}`;
  const frameSrc = resolveAsset('ui.bar_frame').src;
  const fillKey = tone === 'cinnabar' ? 'ui.bar_hp_brush' : 'ui.bar_daoheart_brush';
  const fillSrc = resolveAsset(fillKey).src;

  if (orientation === 'vertical') {
    const barW = width ?? 14;
    const barH = height ?? 68;
    return (
      <div
        className={`ink-vbar${toneClass}`}
        style={{ width: barW, height: barH, ...style }}
        role="progressbar"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
      >
        <div className="ink-vbar-track" />
        <div className="ink-vbar-clip" style={{ height: `${ratio * 100}%` }}>
          <span className={`ink-vbar-fill${toneClass}`} />
          {fillSrc && (
            <img
              src={fillSrc}
              alt=""
              draggable={false}
              className={`ink-vbar-brush${tone === 'miasma' ? ' is-miasma' : ''}`}
              style={{ width: barH, height: barW }}
            />
          )}
        </div>
      </div>
    );
  }

  const isDaoHeart = tone === 'daoheart';

  return (
    <div className="ink-col tight" style={style}>
      {(label || showValue) && (
        <div className="ink-row" style={{ justifyContent: 'space-between' }}>
          {label && <span className="ink-bar-label">{label}</span>}
          {showValue && (
            <span className="ink-bar-label">
              {Math.round(value)}/{Math.round(safeMax)}
            </span>
          )}
        </div>
      )}
      <div
        className={`ink-bar is-refined${toneClass}${draining ? ' is-draining' : ''}`}
        style={height ? { height } : undefined}
        role="progressbar"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
      >
        <div className="ink-bar-inner">
          {isDaoHeart && ghostValue !== undefined && ghostRatio > ratio && (
            <div
              className="ink-bar-ghost is-daoheart"
              style={{ clipPath: `inset(0 ${(1 - ghostRatio) * 100}% 0 0)` }}
              aria-hidden="true"
            />
          )}
          {isDaoHeart ? (
            <div
              className="ink-bar-fill daoheart-spectrum"
              style={{ clipPath: `inset(0 ${(1 - ratio) * 100}% 0 0)` }}
            >
              <span className="ink-bar-sheen" aria-hidden="true" />
            </div>
          ) : (
            <div className="ink-bar-clip" style={{ width: `${ratio * 100}%` }}>
              <div className={`ink-bar-fill${toneClass}`} style={{ width: '100%' }} />
              <span className="ink-bar-sheen" aria-hidden="true" />
            </div>
          )}
          {isDaoHeart && (
            <>
              <span className="ink-bar-quarter-mark" style={{ left: '25%' }} aria-hidden="true" />
              <span className="ink-bar-quarter-mark" style={{ left: '75%' }} aria-hidden="true" />
            </>
          )}
          {centerMark && <span className="ink-bar-center-mark" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}
