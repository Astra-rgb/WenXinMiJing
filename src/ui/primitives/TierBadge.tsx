import type { QualityTier } from '../../core/types/common.types';
import type { AssetKey } from '../../core/types/asset.types';
import { resolveAsset } from '../../data/manifests/assetRegistry';

const TIER_ASSET_KEY: Record<QualityTier, AssetKey> = {
  huang: 'ui.tier.yellow',
  xuan: 'ui.tier.mystic',
  di: 'ui.tier.earth',
  tian: 'ui.tier.heaven',
};

export interface TierBadgeProps {
  tier: QualityTier;
  label: string;
  size?: 'sm' | 'md';
}

/** 四阶古风品阶底徽（UI-07）：接入黄/玄/地/天透底菱形角标 */
export function TierBadge({ tier, label, size = 'sm' }: TierBadgeProps): JSX.Element {
  const iconSrc = resolveAsset(TIER_ASSET_KEY[tier]).src;
  const px = size === 'md' ? 24 : 20;
  return (
    <span className={`ink-badge tier tier-${tier}${iconSrc ? ' has-gem' : ''}`}>
      {iconSrc && (
        <span className="ink-tier-gem" style={{ width: px, height: px }}>
          <img src={iconSrc} alt="" draggable={false} />
        </span>
      )}
      <span>{label}</span>
    </span>
  );
}
