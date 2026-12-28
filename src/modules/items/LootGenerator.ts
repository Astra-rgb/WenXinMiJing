import { RELIC_VALUES, RELIC_WEIGHTS } from '../../core/constants/economy.constants';
import type { EncounterKind, ExpeditionTier, QualityTier } from '../../core/types/common.types';
import { randomChance, randomInt, randomPick, weightedPick } from '../../core/utils/rng';
import { TREASURE_LIST } from '../../data/tables/treasures.table';

export interface ChestLoot {
  relicId: string | null;
  treasureId: string | null;
  spiritStones: number;
  ambush: boolean;
  daoHeartChange: number;
  rngState: number;
}

export interface BattleLoot {
  spiritStones: number;
  relicId: string | null;
  relicIds: string[];
  treasureId: string | null;
  rngState: number;
}

export interface LootOptions {
  ambushChance?: number;
  dropBonus?: number;
  daoHeartChange?: number;
  expeditionTier?: ExpeditionTier;
}

export interface ExpeditionTreasureWeights {
  normal: Record<QualityTier, number>;
  elite: Record<QualityTier, number>;
}

/** 按秘境档位分层的法宝品阶权重：秘境越高级，高品阶（玄/地/天）概率越高 */
export const TREASURE_TIER_WEIGHTS_BY_EXPEDITION: Record<ExpeditionTier, ExpeditionTreasureWeights> = {
  outer: {
    normal: { huang: 62, xuan: 30, di: 8, tian: 0 },
    elite: { huang: 35, xuan: 48, di: 16, tian: 1 },
  },
  deep: {
    normal: { huang: 32, xuan: 46, di: 20, tian: 2 },
    elite: { huang: 12, xuan: 46, di: 36, tian: 6 },
  },
  abyss: {
    normal: { huang: 12, xuan: 38, di: 40, tian: 10 },
    elite: { huang: 0, xuan: 28, di: 52, tian: 20 },
  },
  ancient: {
    normal: { huang: 0, xuan: 24, di: 50, tian: 26 },
    elite: { huang: 0, xuan: 10, di: 45, tian: 45 },
  },
};
/** 精英 Boss 偏向中高价值宝物的权重 */
const ELITE_RELIC_WEIGHTS: Record<string, number> = {
  relic_jade_fragment: 20,
  relic_ancient_scroll: 25,
  relic_bronze_tripod: 25,
  relic_millennium_lingzhi: 20,
  relic_primeval_jade: 10,
};

function dropBonusOfMiasma(miasma: number): number {
  return miasma >= 91 ? 0.45 : miasma >= 71 ? 0.30 : miasma >= 46 ? 0.15 : 0;
}

function pickRelic(rngState: number, weights: Record<string, number>): { value: string | null; rngState: number } {
  const picked = weightedPick(
    rngState,
    Object.entries(weights).map(([value, weight]) => ({ value, weight })),
  );
  return { value: picked.value ?? null, rngState: picked.rngState };
}

function pickTreasure(rngState: number, tierWeights: Record<QualityTier, number>): { value: string | null; rngState: number } {
  const tierPick = weightedPick(
    rngState,
    (Object.entries(tierWeights) as [QualityTier, number][])
      .filter(([, weight]) => weight > 0)
      .map(([tier, weight]) => ({ value: tier, weight })),
  );
  rngState = tierPick.rngState;
  const tier = tierPick.value;
  if (!tier) return { value: null, rngState };
  const pool = TREASURE_LIST.filter((treasure) => treasure.tier === tier);
  if (pool.length === 0) return { value: null, rngState };
  const picked = randomPick(rngState, pool);
  return { value: picked.value?.id ?? null, rngState: picked.rngState };
}

export function generateChestChoiceLoot(
  rngState: number,
  choice: 'safe' | 'deep',
  options: LootOptions = {},
): ChestLoot {
  let rng = rngState;
  const deep = choice === 'deep';
  const dropBonus = options.dropBonus ?? 0;
  const tierWeights = TREASURE_TIER_WEIGHTS_BY_EXPEDITION[options.expeditionTier ?? 'outer']
    ?? TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer;

  let ambush = false;
  if (deep) {
    const ambushRoll = randomChance(rng, options.ambushChance ?? 0.4);
    rng = ambushRoll.rngState;
    ambush = ambushRoll.value;
  }

  const relicPicked = pickRelic(rng, deep ? ELITE_RELIC_WEIGHTS : RELIC_WEIGHTS);
  rng = relicPicked.rngState;
  const relicId = relicPicked.value;

  const treasureRate = deep
    ? (dropBonus >= 0.45 ? 1 : Math.min(0.85, 0.55 + dropBonus))
    : 0.15;
  const treasureRoll = randomChance(rng, Math.max(0, Math.min(1, treasureRate)));
  rng = treasureRoll.rngState;
  let treasureId: string | null = null;
  if (treasureRoll.value) {
    const picked = pickTreasure(rng, deep ? tierWeights.elite : tierWeights.normal);
    rng = picked.rngState;
    treasureId = picked.value;
  }

  const stonesRoll = randomInt(rng, deep ? 100 : 50, deep ? 160 : 80);
  rng = stonesRoll.rngState;
  return {
    relicId,
    treasureId,
    spiritStones: stonesRoll.value,
    ambush,
    daoHeartChange: deep ? -10 : 0,
    rngState: rng,
  };
}

export function generateChestLoot(rngState: number, options: LootOptions = {}): ChestLoot {
  let rng = rngState;
  const ambushRoll = randomChance(rng, options.ambushChance ?? 0.2);
  rng = ambushRoll.rngState;

  // 宝物默认必掉：仅当 dropBonus 显式为负数时才低于 100%
  const dropRate = Math.max(0, Math.min(1, 1 + (options.dropBonus ?? 0)));
  const dropRoll = randomChance(rng, dropRate);
  rng = dropRoll.rngState;
  let relicId: string | null = null;
  if (dropRoll.value) {
    const picked = pickRelic(rng, RELIC_WEIGHTS);
    rng = picked.rngState;
    relicId = picked.value;
  }

  // 五档绝域迷障（dropBonus >= 0.45）法宝掉率翻倍，钳制 <= 1
  const dropBonus = options.dropBonus ?? 0;
  const baseTreasureRate = 0.3 + dropBonus;
  const treasureRate = Math.max(0, Math.min(1, dropBonus >= 0.45 ? baseTreasureRate * 2 : Math.min(0.75, baseTreasureRate)));
  const treasureRoll = randomChance(rng, treasureRate);
  rng = treasureRoll.rngState;
  let treasureId: string | null = null;
  if (treasureRoll.value) {
    const weights = TREASURE_TIER_WEIGHTS_BY_EXPEDITION[options.expeditionTier ?? 'outer'].normal;
    const picked = pickTreasure(rng, weights);
    rng = picked.rngState;
    treasureId = picked.value;
  }

  const stonesRoll = randomInt(rng, 60, 140);
  rng = stonesRoll.rngState;
  return {
    relicId,
    treasureId,
    spiritStones: relicId ? stonesRoll.value + Math.round(RELIC_VALUES[relicId] * 0.2) : stonesRoll.value,
    ambush: ambushRoll.value,
    daoHeartChange: options.daoHeartChange ?? 10,
    rngState: rng,
  };
}

/** 战斗战利品：普通战必掉 1–2 件宝物并有概率附带法宝；精英 Boss 必掉 2–3 件高价值宝物 + 1 件法宝；中段强敌 90–150 灵石 + 2 件精英宝物 + 高法宝宝 */
export function generateBattleLoot(
  rngState: number,
  encounterKind: EncounterKind,
  miasma: number,
  expeditionTier: ExpeditionTier = 'outer',
): BattleLoot {
  let rng = rngState;
  const isElite = encounterKind === 'elite';
  const isMiniboss = encounterKind === 'miniboss';
  const highTier = isElite || isMiniboss;
  const dropBonus = dropBonusOfMiasma(miasma);

  const stonesRoll = isElite
    ? randomInt(rng, 120, 200)
    : isMiniboss
      ? randomInt(rng, 90, 150)
      : randomInt(rng, 35, 75);
  rng = stonesRoll.rngState;

  const relicWeights = highTier ? ELITE_RELIC_WEIGHTS : RELIC_WEIGHTS;
  const guaranteedRelics = highTier ? 2 : 1;
  const extraRelicRate = Math.min(0.95, (highTier ? 0.55 : 0.45) + dropBonus);
  const relicIds: string[] = [];
  for (let index = 0; index < guaranteedRelics; index += 1) {
    const picked = pickRelic(rng, relicWeights);
    rng = picked.rngState;
    if (picked.value) relicIds.push(picked.value);
  }
  const extraRelicRoll = randomChance(rng, extraRelicRate);
  rng = extraRelicRoll.rngState;
  if (extraRelicRoll.value) {
    const picked = pickRelic(rng, relicWeights);
    rng = picked.rngState;
    if (picked.value) relicIds.push(picked.value);
  }

  // 精英 Boss 100% 法宝；中段强敌 50%+dropBonus（绝域必掉）；五档绝域普通战法宝掉率翻倍
  const baseNormalRate = 0.35 + dropBonus;
  const treasureRate = isElite
    ? 1
    : isMiniboss
      ? Math.max(0, Math.min(1, miasma >= 91 ? 1 : Math.min(0.85, 0.50 + dropBonus)))
      : Math.max(0, Math.min(1, miasma >= 91 ? baseNormalRate * 2 : Math.min(0.85, baseNormalRate)));
  const treasureRoll = randomChance(rng, treasureRate);
  rng = treasureRoll.rngState;
  let treasureId: string | null = null;
  if (treasureRoll.value) {
    const tierWeights = TREASURE_TIER_WEIGHTS_BY_EXPEDITION[expeditionTier] ?? TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer;
    const picked = pickTreasure(rng, highTier ? tierWeights.elite : tierWeights.normal);
    rng = picked.rngState;
    treasureId = picked.value;
  }

  return {
    spiritStones: stonesRoll.value,
    relicId: relicIds[0] ?? null,
    relicIds,
    treasureId,
    rngState: rng,
  };
}

/** 奇遇事件战斗胜利奖励：按精英宝物权重抽取 1 件宝物 */
export function pickEliteRelicId(rngState: number): { value: string | null; rngState: number } {
  return pickRelic(rngState, ELITE_RELIC_WEIGHTS);
}

/** 按本档普通池抽取 1 件 slay_miniboss 悬赏奖励法宝 */
export function pickObjectiveBonusTreasure(
  rngState: number,
  tier: ExpeditionTier,
): { value: string | null; rngState: number } {
  const weights = TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier]?.normal ?? TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer.normal;
  return pickTreasure(rngState, weights);
}
