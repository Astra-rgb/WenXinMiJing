import type { ExpeditionTier, SelectableObjectiveType } from '../../core/types/common.types';
import type { TierClearReward } from '../../core/types/save.types';
import {
  SELECTABLE_OBJECTIVE_TYPES,
  TUTORIAL_CLEAR_REWARD_STONES,
  TUTORIAL_INITIAL_MIASMA,
  TUTORIAL_OBJECTIVE_TYPE,
} from '../../core/constants/economy.constants';
import { initialMiasmaForTier } from './MiasmaSystem';

/** 出征整备/商店/执行三处共用的配置快照：预览值即执行值 */
export interface ExpeditionProfile {
  isTutorial: boolean;
  tier: ExpeditionTier;
  displayTitle: string;
  shopBadgeText: string;
  taskSummary: string;
  initialMiasma: number;
  clearRewardStones: number;
  clearRewardTreasureId: string;
  minibossRewardTreasureId?: string;
  selectableObjectives: readonly SelectableObjectiveType[];
  defaultObjective: SelectableObjectiveType;
  bountySectionTitle: string;
  exemptFoodCheck: boolean;
  carryAdviceText: string;
  recommendedSupplies: { food: number; ward_orb: number };
}

export const EXPEDITION_CARRY_ADVICE: Record<ExpeditionTier, string> = {
  outer: '干粮 8 份 · 破障珠 3 颗',
  deep: '干粮 12 份 · 破障珠 5–6 颗',
  abyss: '干粮 16 份 · 破障珠 6–9 颗',
  ancient: '干粮 16 份 · 破障珠 6–9 颗',
};

export const EXPEDITION_RECOMMENDED_SUPPLIES: Record<ExpeditionTier, { food: number; ward_orb: number }> = {
  outer: { food: 8, ward_orb: 3 },
  deep: { food: 12, ward_orb: 5 },
  abyss: { food: 16, ward_orb: 6 },
  ancient: { food: 16, ward_orb: 6 },
};

const EXPEDITION_DISPLAY_TITLE: Record<ExpeditionTier, string> = {
  outer: '一档·外围秘境',
  deep: '二档·深处秘境',
  abyss: '三档·渊隙秘境',
  ancient: '终局·太古禁地',
};

const EXPEDITION_SHOP_BADGE: Record<ExpeditionTier, string> = {
  outer: '外围 · 20 节点',
  deep: '深处 · 20 节点',
  abyss: '渊隙 · 20 节点',
  ancient: '古域 · 20 节点',
};

const TUTORIAL_PROFILE = {
  displayTitle: '序章 · 问心试炼',
  shopBadgeText: '序章 · 问心试炼（4 节点）',
  taskSummary: '单线 4 节点（古匣 → 秘境宝肆 → 山石歇处 → 试炼首领）',
  bountySectionTitle: '序章悬赏（试炼锁定）',
  carryAdviceText: '序章免分粮，按需选购破障珠或丹药即可',
  recommendedSupplies: { food: 0, ward_orb: 1 },
} as const;

/** 纯解析：给定当轮奖励 offer 与请求档位，输出整备页/补给页/出征执行共享的唯一配置 */
export function resolveExpeditionProfile(
  offer: TierClearReward,
  requestedTier: ExpeditionTier,
  isTutorial: boolean,
): ExpeditionProfile {
  if (isTutorial) {
    return {
      isTutorial: true,
      tier: 'outer',
      displayTitle: TUTORIAL_PROFILE.displayTitle,
      shopBadgeText: TUTORIAL_PROFILE.shopBadgeText,
      taskSummary: TUTORIAL_PROFILE.taskSummary,
      initialMiasma: TUTORIAL_INITIAL_MIASMA,
      clearRewardStones: TUTORIAL_CLEAR_REWARD_STONES,
      clearRewardTreasureId: offer.treasureId,
      minibossRewardTreasureId: undefined,
      selectableObjectives: [TUTORIAL_OBJECTIVE_TYPE],
      defaultObjective: TUTORIAL_OBJECTIVE_TYPE,
      bountySectionTitle: TUTORIAL_PROFILE.bountySectionTitle,
      exemptFoodCheck: true,
      carryAdviceText: TUTORIAL_PROFILE.carryAdviceText,
      recommendedSupplies: { ...TUTORIAL_PROFILE.recommendedSupplies },
    };
  }
  const tier = requestedTier;
  return {
    isTutorial: false,
    tier,
    displayTitle: EXPEDITION_DISPLAY_TITLE[tier],
    shopBadgeText: EXPEDITION_SHOP_BADGE[tier],
    taskSummary: '击溃终点妖兽（附秘境悬赏）',
    initialMiasma: initialMiasmaForTier(tier),
    clearRewardStones: offer.clearStones,
    clearRewardTreasureId: offer.treasureId,
    minibossRewardTreasureId: offer.minibossTreasureId,
    selectableObjectives: SELECTABLE_OBJECTIVE_TYPES,
    defaultObjective: 'battle_hardened',
    bountySectionTitle: '选择悬赏（三选一）',
    exemptFoodCheck: false,
    carryAdviceText: EXPEDITION_CARRY_ADVICE[tier],
    recommendedSupplies: { ...EXPEDITION_RECOMMENDED_SUPPLIES[tier] },
  };
}
