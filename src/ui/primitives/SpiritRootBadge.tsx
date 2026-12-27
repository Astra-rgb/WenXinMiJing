import { ELEMENT_LABELS, TIER_LABELS } from '../../core/constants/taxonomy.constants';
import type { ElementType, QualityTier } from '../../core/types/common.types';
import { ElementIcon } from '../widgets/AttributeIcons';

export interface SpiritRootBadgeProps {
  element: ElementType;
  tier: QualityTier;
  size?: 'sm' | 'md';
}

/** 弟子灵根徽章：仅展示「五行·品阶」，底色与图标区隔五行属性，边框与印纹区隔灵根品阶 */
export function SpiritRootBadge({ element, tier, size = 'sm' }: SpiritRootBadgeProps): JSX.Element {
  return (
    <span className={`ink-root-badge el-${element} tier-${tier}${size === 'md' ? ' is-md' : ''}`}>
      <ElementIcon element={element} size={size === 'md' ? 18 : 16} />
      <span>{ELEMENT_LABELS[element]}·{TIER_LABELS[tier]}</span>
      {tier === 'di' && <span className="ink-root-crest" aria-hidden="true">◆</span>}
      {tier === 'tian' && <span className="ink-root-crest is-tian" aria-hidden="true">✦</span>}
    </span>
  );
}
