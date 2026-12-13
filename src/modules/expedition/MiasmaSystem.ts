import { MIASMA_MAX, MIASMA_MIN, MIASMA_PER_NEW_NODE, TIER_INITIAL_MIASMA, WARD_ORB_MIASMA_REDUCTION } from '../../core/constants/economy.constants';
import type { ExpeditionState, ExpeditionTier } from '../../core/types/common.types';
import { clamp } from '../../core/utils/math';
import { removeItemFromBackpack } from '../items/BackpackManager';
import { countItem } from '../items/BackpackManager';

export interface MiasmaTier {
  id: 'clear' | 'mist' | 'dense' | 'corrupt' | 'abyssal';
  label: string;
  min: number;
  max: number;
  daoHeartPerNode: number;
  effectText: string;
}

export const MIASMA_TIERS: readonly MiasmaTier[] = [
  { id: 'clear', label: '一档·清朗', min: 0, max: 20, daoHeartPerNode: 0, effectText: '我方命中 +5%、暴击率 +5%，受到道心扣减 -10%' },
  { id: 'mist', label: '二档·薄雾', min: 21, max: 45, daoHeartPerNode: -5, effectText: '每节点道心 -5' },
  { id: 'dense', label: '三档·浓障', min: 46, max: 70, daoHeartPerNode: -12, effectText: '每节点道心 -12，敌方暴击 +5%，宝物掉率 +15%' },
  { id: 'corrupt', label: '四档·蚀心', min: 71, max: 90, daoHeartPerNode: -20, effectText: '每节点道心 -20，敌方攻击 +10%、暴击 +10%，宝物掉率 +30%' },
  { id: 'abyssal', label: '五档·绝域', min: 91, max: 100, daoHeartPerNode: -30, effectText: '每节点道心 -30，敌方攻击 +15%、暴击 +15%，宝物掉率 +45%、法宝掉率翻倍' },
];

export function getMiasmaTier(value: number): MiasmaTier {
  return MIASMA_TIERS.find((tier) => value >= tier.min && value <= tier.max) ?? MIASMA_TIERS[0];
}

export function initialMiasmaForTier(tier: ExpeditionTier): number {
  return TIER_INITIAL_MIASMA[tier];
}

export function increaseMiasma(value: number, amount: number = MIASMA_PER_NEW_NODE): number {
  return clamp(value + amount, MIASMA_MIN, MIASMA_MAX);
}

export function useWardOrb(exp: ExpeditionState): { nextState: ExpeditionState; ok: boolean } {
  if (countItem(exp.backpack, 'ward_orb') <= 0) return { nextState: exp, ok: false };
  const backpack = removeItemFromBackpack(exp.backpack, 'ward_orb', 1).backpack;
  return {
    nextState: { ...exp, backpack, miasma: clamp(exp.miasma - WARD_ORB_MIASMA_REDUCTION, MIASMA_MIN, MIASMA_MAX) },
    ok: true,
  };
}
