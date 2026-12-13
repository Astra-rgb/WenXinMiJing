import type { ExpeditionTier } from '../types/common.types';

export const BACKPACK_BASE_SLOTS = 12;
export const BACKPACK_BONUS_QIANKUN = 2;
export const REFUND_RATE = 0.4;
export const FOOD_CHECK_INTERVAL = 4;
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
