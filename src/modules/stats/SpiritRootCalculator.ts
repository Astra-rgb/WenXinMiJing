import { ELEMENT_LABELS, SPIRIT_ROOT_BOUNDS, SPIRIT_ROOT_RANGES, TIER_LABELS } from '../../core/constants/taxonomy.constants';
import type { ElementType, QualityTier } from '../../core/types/common.types';
import { clamp, roundTo, spiritRootCurve } from '../../core/utils/math';

export interface SpiritRootResult {
  tier: QualityTier;
  attrBonusPct: number;
  skillMultiplier: number;
}

export function calculateSpiritRoot(value: number): SpiritRootResult {
  const bounded = Math.round(clamp(value, SPIRIT_ROOT_BOUNDS.min, SPIRIT_ROOT_BOUNDS.max));
  const tier = (Object.keys(SPIRIT_ROOT_RANGES) as QualityTier[]).find((key) => {
    const range = SPIRIT_ROOT_RANGES[key];
    return bounded >= range.min && bounded <= range.max;
  }) ?? 'huang';
  const curve = spiritRootCurve(bounded);
  return {
    tier,
    attrBonusPct: Math.round(40 * curve),
    skillMultiplier: roundTo(0.85 + 0.7 * curve, 2),
  };
}

export function formatSpiritRootLabel(element: ElementType, value: number): string {
  const { tier } = calculateSpiritRoot(value);
  return `${ELEMENT_LABELS[element]}·${TIER_LABELS[tier]}`;
}
