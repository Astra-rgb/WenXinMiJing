import type { ExpeditionObjectiveType, ExpeditionTier, SelectableObjectiveType } from '../types/common.types';

export const BACKPACK_BASE_SLOTS = 12;
export const BACKPACK_BONUS_QIANKUN = 2;
export const REFUND_RATE = 0.4;
export const FOOD_CHECK_INTERVAL = 3;
export const FOOD_PER_DISCIPLE_PER_CHECK = 1;
export const WARD_ORB_MIASMA_REDUCTION = 25;
export const MIASMA_PER_NEW_NODE = 12;
export const MIASMA_MAX = 100;
export const MIASMA_MIN = 0;

export const INITIAL_SPIRIT_STONES = 1000;
export const INITIAL_DISCIPLE_COUNT = 4;
export const INITIAL_MIN_XUAN_SPIRIT_ROOT = 45;
export const OUTER_MAX_DISCIPLE_LEVEL = 2;

export const TIER_INITIAL_MIASMA: Record<ExpeditionTier, number> = {
  outer: 0,
  deep: 25,
  abyss: 50,
  ancient: 75,
};

export const TIER_CLEAR_COUNT_TO_UNLOCK = 2;

export const OBJECTIVE_BONUS_STONES_BY_TIER: Record<ExpeditionTier, number> = {
  outer: 250,
  deep: 375,
  abyss: 550,
  ancient: 750,
};

export const SELECTABLE_OBJECTIVE_TYPES: readonly SelectableObjectiveType[] = [
  'battle_hardened',
  'slay_miniboss',
  'slay_elite',
];

export const OBJECTIVE_STONE_MULTIPLIERS: Record<ExpeditionObjectiveType, number> = {
  battle_hardened: 0.8,
  slay_miniboss: 0.8,
  slay_elite: 3.6,
  explore: 1.0,
  collect_relics: 1.0,
};

export const OBJECTIVE_BATTLE_HARDENED_TARGET = 4;

/** 序章（新手引导教学局）数值单一数据源：固定初始迷障、通关灵石与唯一可完成悬赏 */
export const TUTORIAL_INITIAL_MIASMA = 15;
export const TUTORIAL_CLEAR_REWARD_STONES = 300;
export const TUTORIAL_OBJECTIVE_TYPE: SelectableObjectiveType = 'slay_elite';
export const OBJECTIVE_EXP_BONUS_RATIO = 0.35;
export const MINIBOSS_BASE_EXP = 110;

export function getObjectiveBonusStones(tier: ExpeditionTier, objectiveType: ExpeditionObjectiveType): number {
  return Math.round(OBJECTIVE_BONUS_STONES_BY_TIER[tier] * (OBJECTIVE_STONE_MULTIPLIERS[objectiveType] ?? 1));
}

export const TIER_EXP_MULTIPLIERS: Record<ExpeditionTier, number> = {
  outer: 1,
  deep: 1.5,
  abyss: 2.1,
  ancient: 2.8,
};
export const CAMP_FREE_USES = 1;
export const CAMP_HEAL_RATIO = 0.3;
export const CAMP_DAO_HEART = 35;

export const STACK_LIMITS: Record<string, number> = {
  food: 8,
  ward_orb: 3,
  potion_heal: 3,
  potion_clarity: 3,
  potion_purge: 3,
  relic_jade_fragment: 4,
  relic_ancient_scroll: 3,
  relic_bronze_tripod: 2,
  relic_millennium_lingzhi: 2,
  relic_primeval_jade: 1,
  treasure: 1,
};

export const ITEM_PRICES: Record<string, number> = {
  food: 20,
  ward_orb: 45,
  potion_heal: 40,
  potion_clarity: 45,
  potion_purge: 35,
};

export const RELIC_VALUES: Record<string, number> = {
  relic_jade_fragment: 80,
  relic_ancient_scroll: 150,
  relic_bronze_tripod: 260,
  relic_millennium_lingzhi: 420,
  relic_primeval_jade: 750,
};

export const RELIC_WEIGHTS: Record<string, number> = {
  relic_jade_fragment: 40,
  relic_ancient_scroll: 28,
  relic_bronze_tripod: 18,
  relic_millennium_lingzhi: 10,
  relic_primeval_jade: 4,
};
