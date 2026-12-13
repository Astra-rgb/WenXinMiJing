import type { CSSProperties } from 'react';
import { resolveAsset } from '../../data/manifests/assetRegistry';

export interface BrushProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  tone?: 'ink' | 'cinnabar' | 'miasma';
  orientation?: 'horizontal' | 'vertical';
  showValue?: boolean;
  height?: number;
  width?: number;
  style?: CSSProperties;
}

/** 毛笔笔刷进度条：接入 UI-03 透底槽框与笔刷条，支持横/竖双模式 */
export function BrushProgressBar({
  value,
  max = 1,
  label,
  tone = 'ink',
  orientation = 'horizontal',
  showValue,
  height,
  width,
  style,
}: BrushProgressBarProps): JSX.Element {
  const safeMax = max > 0 ? max : 1;
  const ratio = Math.min(1, Math.max(0, value / safeMax));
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
          {fillSrc ? (
            <img
              src={fillSrc}
              alt=""
              draggable={false}
              className={`ink-vbar-brush${tone === 'miasma' ? ' is-miasma' : ''}`}
              style={{ width: barH, height: barW }}
            />
          ) : (
            <span className={`ink-bar-fill${toneClass}`} style={{ width: '100%', height: '100%', display: 'block' }} />
          )}
        </div>
      </div>
    );
  }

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
        className={`ink-bar${frameSrc ? ' has-art' : ''}`}
        style={height ? { height } : undefined}
        role="progressbar"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
      >
        <div className="ink-bar-clip" style={{ width: `${ratio * 100}%` }}>
          {fillSrc ? (
            <img src={fillSrc} alt="" draggable={false} className={`ink-bar-brush${tone === 'miasma' ? ' is-miasma' : ''}`} />
          ) : (
            <div className={`ink-bar-fill${toneClass}`} style={{ width: '100%' }} />
          )}
        </div>
        {frameSrc && <img src={frameSrc} alt="" draggable={false} className="ink-bar-frame-img" />}
      </div>
    </div>
  );
}
