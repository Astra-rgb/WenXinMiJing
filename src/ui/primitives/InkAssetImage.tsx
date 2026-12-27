import { useEffect, useState, type CSSProperties } from 'react';
import type { AssetEntry, AssetKey } from '../../core/types/asset.types';
import type { ElementType } from '../../core/types/common.types';
import { ELEMENT_LABELS, TIER_LABELS } from '../../core/constants/taxonomy.constants';
import { resolveAsset } from '../../data/manifests/assetRegistry';

const ELEMENT_INK: Record<ElementType, string> = {
  metal: '#8C9BA5',
  wood: '#6F8F6A',
  water: '#6E91A6',
  fire: '#B87561',
  earth: '#9A8762',
};

const ASPECT_VIEWBOX: Record<AssetEntry['aspectRatio'], string> = {
  '1:1': '0 0 120 120',
  '2:3': '0 0 120 180',
  '16:9': '0 0 320 180',
};

function fallbackGradient(entry: AssetEntry): string {
  const color = entry.fallbackElement ? ELEMENT_INK[entry.fallbackElement] : '#6B7280';
  return `${color}33`;
}

function InkFallback({ entry, hideLabel }: { entry: AssetEntry; hideLabel?: boolean }): JSX.Element {
  const viewBox = ASPECT_VIEWBOX[entry.aspectRatio];
  const viewWidth = Number(viewBox.split(' ')[2]) || 320;
  const ink = entry.fallbackElement ? ELEMENT_INK[entry.fallbackElement] : '#4B5563';
  const tier = entry.fallbackTier ? ` · ${TIER_LABELS[entry.fallbackTier]}` : '';
  const elementLabel = entry.fallbackElement ? `${ELEMENT_LABELS[entry.fallbackElement]}·` : '';
  const label = `${elementLabel}${entry.fallbackLabel}${tier}`;
  // 朝向左侧时沿视口宽度翻转，宽度必须取当前 viewBox 宽，否则图形会被平移出画布
  const mirror = entry.facing === 'left' ? `scale(-1,1) translate(-${viewWidth},0)` : undefined;

  if (entry.fallbackKind === 'ui_frame') {
    return (
      <svg viewBox="0 0 320 180" role="img" aria-label={label} style={{ width: '100%', height: '100%' }}>
        <rect x="8" y="8" width="304" height="164" rx="4" fill="#F7F4EC" stroke={ink} strokeWidth="2" />
        <rect x="16" y="16" width="288" height="148" rx="2" fill="none" stroke={ink} strokeWidth="1" strokeDasharray="6 4" />
        {!hideLabel && <text x="160" y="94" textAnchor="middle" fontSize="14" fill="#1F2328">{entry.fallbackLabel}</text>}
      </svg>
    );
  }

  if (entry.fallbackKind === 'scene_bg') {
    return (
      <svg viewBox="0 0 320 180" role="img" aria-label={label} style={{ width: '100%', height: '100%' }}>
        <defs>
          <linearGradient id={`ink-scene-${entry.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F7F4EC" />
            <stop offset="100%" stopColor={fallbackGradient(entry)} />
          </linearGradient>
        </defs>
        <rect width="320" height="180" fill={`url(#ink-scene-${entry.key})`} />
        <path d="M0 132 Q80 82 150 124 T320 104 V180 H0 Z" fill={ink} opacity="0.25" />
        <path d="M0 158 Q120 118 210 148 T320 138 V180 H0 Z" fill={ink} opacity="0.45" />
        {!hideLabel && <text x="160" y="34" textAnchor="middle" fontSize="14" fill="#1F2328">{entry.fallbackLabel}</text>}
      </svg>
    );
  }

  return (
    <svg viewBox={viewBox} role="img" aria-label={label} style={{ width: '100%', height: '100%' }}>
      <rect width="100%" height="100%" fill="#FAF8F2" />
      <g transform={mirror}>
        <ellipse cx="60" cy="42" rx="20" ry="24" fill={fallbackGradient(entry)} stroke={ink} strokeWidth="1.5" />
        <path d="M28 180 Q30 88 60 72 Q90 88 92 180 Z" fill={fallbackGradient(entry)} stroke={ink} strokeWidth="1.5" />
        <path d="M38 108 Q60 124 82 108" fill="none" stroke={ink} strokeWidth="1" />
      </g>
      {!hideLabel && <text x="60" y="168" textAnchor="middle" fontSize="11" fill="#1F2328">{label}</text>}
    </svg>
  );
}

export type InkAssetSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'fill';

export interface InkAssetImageProps {
  assetKey: AssetKey;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  fit?: 'contain' | 'cover';
  transparent?: boolean;
  /** 固定图标档位；未传或 'fill' 时保持 width:100% 与既有 aspectRatio */
  size?: InkAssetSize;
  /** 作为全屏底图时隐藏程序化兜底上的文字标签，避免压住主视觉 */
  hideLabel?: boolean;
}

export function InkAssetImage({
  assetKey,
  alt,
  className,
  style,
  fit = 'contain',
  transparent = false,
  size,
  hideLabel,
}: InkAssetImageProps): JSX.Element {
  const entry = resolveAsset(assetKey);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [assetKey]);

  const frameStyle: CSSProperties =
    size && size !== 'fill'
      ? {
          display: 'block',
          width: `var(--ink-icon-${size})`,
          height: `var(--ink-icon-${size})`,
          flex: '0 0 auto',
          background: transparent ? 'transparent' : '#FAF8F2',
          ...style,
        }
      : {
          display: 'block',
          width: '100%',
          aspectRatio: entry.aspectRatio === '16:9' ? '16 / 9' : entry.aspectRatio === '2:3' ? '2 / 3' : '1 / 1',
          background: transparent ? 'transparent' : '#FAF8F2',
          ...style,
        };

  if (!entry.src || failed) {
    return (
      <div className={className} style={frameStyle} data-fallback={entry.fallbackKind}>
        <InkFallback entry={entry} hideLabel={hideLabel} />
      </div>
    );
  }

  return (
    <div className={className} style={frameStyle}>
      <img
        src={entry.src}
        alt={alt ?? entry.fallbackLabel}
        decoding="async"
        draggable={false}
        style={{ width: '100%', height: '100%', objectFit: fit, display: 'block' }}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
