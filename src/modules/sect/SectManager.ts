import {
  INITIAL_DISCIPLE_COUNT,
  INITIAL_MIN_XUAN_SPIRIT_ROOT,
  INITIAL_SPIRIT_STONES,
  OUTER_MAX_DISCIPLE_LEVEL,
  TIER_CLEAR_COUNT_TO_UNLOCK,
} from '../../core/constants/economy.constants';
import { ELEMENTS } from '../../core/constants/combat.constants';
import type { BackpackSlot, Disciple, ElementType, ExpeditionState, ExpeditionTier, SelectableObjectiveType } from '../../core/types/common.types';
import type { GameSave, TierClearReward } from '../../core/types/save.types';
import { TREASURE_LIST } from '../../data/tables/treasures.table';
import { pickObjectiveBonusTreasure, TREASURE_TIER_WEIGHTS_BY_EXPEDITION } from '../items/LootGenerator';
import { randomPick, weightedPick } from '../../core/utils/rng';
import {
  getCourtyardRosterCap,
} from '../../data/tables/buildings.table';
import { ITEMS } from '../../data/tables/items.table';
import { createDisciple } from '../disciples/DiscipleFactory';
import { generateOuterMap, generateTutorialMap } from '../expedition/MapGenerator';
import { isTutorialPreUnlock } from '../tutorial/TutorialSystem';
import { createPrologueInitialSave } from '../tutorial/PrologueBuilder';
import { resolveExpeditionProfile, type ExpeditionProfile } from '../expedition/ExpeditionProfile';
import { pickObjective } from '../expedition/NodeEventResolver';
import { addItemToBackpack, resolveMaxSlots } from '../items/BackpackManager';
import { returnTreasuresToInventory } from '../items/EquipmentService';

/** 各档通关灵石候选（确定性三选一，与悬赏加值叠加） */
export const TIER_CLEAR_STONE_OPTIONS: Record<ExpeditionTier, readonly number[]> = {
  outer: [300, 350, 400],
  deep: [550, 650, 750],
  abyss: [900, 1050, 1200],
  ancient: [1500, 1750, 2000],
};

const ALL_TIERS: readonly ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];

function hashTierRewardSeed(rngSeed: number, turnCount: number, tier: ExpeditionTier): number {
  const text = `${Math.floor(rngSeed) >>> 0}:${Math.max(0, Math.floor(turnCount))}:${tier}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) || 1;
}

function rollTierReward(rngSeed: number, turnCount: number, tier: ExpeditionTier): TierClearReward {
  let rng = hashTierRewardSeed(rngSeed, turnCount, tier);
  const options = TIER_CLEAR_STONE_OPTIONS[tier] ?? TIER_CLEAR_STONE_OPTIONS.outer;
  const stonePick = randomPick(rng, options);
  rng = stonePick.rngState;
  const clearStones = stonePick.value ?? options[0];
  const weights = TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier]?.elite ?? TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer.elite;
  const tierOptions = (Object.entries(weights) as [keyof typeof weights, number][])
    .filter(([, weight]) => weight > 0)
    .map(([quality, weight]) => ({ value: quality, weight }));
  const tierPick = weightedPick(rng, tierOptions);
  rng = tierPick.rngState;
  const pool = TREASURE_LIST.filter((treasure) => treasure.tier === tierPick.value);
  const treasurePick = randomPick(rng, pool.length > 0 ? pool : TREASURE_LIST);
  rng = treasurePick.rngState;
  const treasureId = treasurePick.value?.id ?? TREASURE_LIST[0].id;
  const bonusPick = pickObjectiveBonusTreasure(rng, tier);
  rng = bonusPick.rngState;
  let minibossTreasureId = bonusPick.value ?? treasureId;
  if (minibossTreasureId === treasureId) {
    const reroll = pickObjectiveBonusTreasure(rng, tier);
    minibossTreasureId = reroll.value && reroll.value !== treasureId ? reroll.value : treasureId;
  }
  return { clearStones, treasureId, minibossTreasureId };
}

/** 基于 (rngSeed, turnCount, tier) 确定性生成本轮四档通关灵石与指定通关法宝 */
export function rollTierRewards(rngSeed: number, turnCount: number): Record<ExpeditionTier, TierClearReward> {
  const rewards = {} as Record<ExpeditionTier, TierClearReward>;
  for (const tier of ALL_TIERS) {
    rewards[tier] = rollTierReward(rngSeed, turnCount, tier);
  }
  return rewards;
}

/** 读取当轮通关奖励：优先存档内锁定值，旧存档缺失时确定性回退计算（不抛异常） */
export function getTierRewardOffer(
  save: Pick<GameSave, 'tierRewards' | 'rngSeed' | 'turnCount'>,
  tier: ExpeditionTier,
): TierClearReward {
  const locked = save.tierRewards?.[tier];
  if (locked && Number.isFinite(locked.clearStones) && typeof locked.treasureId === 'string' && locked.treasureId.length > 0) {
    if (typeof locked.minibossTreasureId === 'string' && locked.minibossTreasureId.length > 0) return locked;
    const fallback = rollTierRewards(save.rngSeed, save.turnCount)[tier];
    return { ...locked, minibossTreasureId: fallback.minibossTreasureId };
  }
  return rollTierRewards(save.rngSeed, save.turnCount)[tier];
}

/**
 * 出征配置唯一对外入口：整备页、补给页与 startExpedition 共用同一份快照，
 * 保证「预览值 ≡ 执行值」。未显式传 isTutorial 时按存档教学阶段自动推断。
 */
export function getExpeditionProfile(
  save: Pick<GameSave, 'tierRewards' | 'rngSeed' | 'turnCount' | 'tutorial'>,
  requestedTier: ExpeditionTier,
  options?: { isTutorial?: boolean },
): ExpeditionProfile {
  const isTutorial = options?.isTutorial ?? isTutorialPreUnlock(save);
  const tier: ExpeditionTier = isTutorial ? 'outer' : requestedTier;
  const offer = getTierRewardOffer(save, tier);
  return resolveExpeditionProfile(offer, tier, isTutorial);
}

function cloneSave(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    meditationUpgrades: {
      sit: save.meditationUpgrades?.sit ?? 0,
      tea: save.meditationUpgrades?.tea ?? 0,
      inquire: save.meditationUpgrades?.inquire ?? 0,
    },
    disciplineUpgrades: {
      selfDiscount: save.disciplineUpgrades?.selfDiscount ?? 0,
      abstainDiscount: save.disciplineUpgrades?.abstainDiscount ?? 0,
      expand: save.disciplineUpgrades?.expand ?? 0,
    },
    forgeUpgrades: {
      spiritDiscount: save.forgeUpgrades?.spiritDiscount ?? 0,
      hpDiscount: save.forgeUpgrades?.hpDiscount ?? 0,
    },
    libraryUpgrades: {
      learnDiscount: save.libraryUpgrades?.learnDiscount ?? 0,
      upgradeDiscount: save.libraryUpgrades?.upgradeDiscount ?? 0,
    },
    courtyardUpgrades: {
      refreshCount: save.courtyardUpgrades?.refreshCount ?? 0,
      rosterCap: save.courtyardUpgrades?.rosterCap ?? 0,
      highTierRate: save.courtyardUpgrades?.highTierRate ?? 0,
    },
    disciples: { ...save.disciples },
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
    ...(save.questProgress
      ? {
          questProgress: {
            claimedIds: save.questProgress.claimedIds.slice(),
            ...(save.questProgress.seenVolumes ? { seenVolumes: save.questProgress.seenVolumes.slice() } : {}),
            ...(save.questProgress.sealTitleEarned ? { sealTitleEarned: save.questProgress.sealTitleEarned } : {}),
          },
        }
      : {}),
    ...(save.unlockedBuildings ? { unlockedBuildings: save.unlockedBuildings.slice() } : {}),
    ...(save.endingSeen !== undefined ? { endingSeen: save.endingSeen } : {}),
    ...(save.eventsResolvedCount !== undefined ? { eventsResolvedCount: save.eventsResolvedCount } : {}),
    activeExpedition: save.activeExpedition ? { ...save.activeExpedition, nodes: { ...save.activeExpedition.nodes } } : null,
  };
}

export function createInitialSave(
  rngSeed = 20261212,
  options?: { tutorial?: boolean; painPointUnlock?: boolean },
): GameSave {
  const tutorial = options?.tutorial === true;
  // SPEC-061：教学新档直接进入三百年前「封魔残章」序章闪回存档
  if (tutorial) return createPrologueInitialSave(rngSeed);
  let rng = rngSeed >>> 0;
  const disciples: Record<string, Disciple> = {};
  const initialElements = ELEMENTS;
  const initialCount = INITIAL_DISCIPLE_COUNT;
  for (let index = 0; index < initialCount; index += 1) {
    const minSpiritRoot = index === 0 ? INITIAL_MIN_XUAN_SPIRIT_ROOT : undefined;
    const created = createDisciple(initialElements[index % initialElements.length], rng, minSpiritRoot ? { minSpiritRoot } : undefined);
    rng = created.rngState;
    disciples[created.nextState.id] = created.nextState;
  }

  const recruitPool: Disciple[] = [];
  for (let index = 0; index < 3; index += 1) {
    // P0-4：初始招募池首席固定土系（前排），其后依次金、木
    const created = createDisciple(ELEMENTS[(index + 4) % ELEMENTS.length], rng);
    rng = created.rngState;
    recruitPool.push(created.nextState);
  }

  return {
    schemaVersion: 1,
    turnCount: 0,
    spiritStones: INITIAL_SPIRIT_STONES,
    completedRunsByTier: { outer: 0, deep: 0, abyss: 0, ancient: 0 },
    tierRewards: rollTierRewards(rng, 0),
    buildings: { meditation: 1, discipline: 1, forge: 1, library: 1, courtyard: 1 },
    meditationUpgrades: { sit: 0, tea: 0, inquire: 0 },
    disciplineUpgrades: { selfDiscount: 0, abstainDiscount: 0, expand: 0 },
    forgeUpgrades: { spiritDiscount: 0, hpDiscount: 0 },
    libraryUpgrades: { learnDiscount: 0, upgradeDiscount: 0 },
    courtyardUpgrades: { refreshCount: 0, rosterCap: 0, highTierRate: 0 },
    disciples,
    recruitPool,
    inventoryTreasureIds: [],
    activeExpedition: null,
    rngSeed: rng,
    ...(options?.painPointUnlock === true ? { unlockedBuildings: ['courtyard'] } : {}),
  };
}

export function recruitDisciple(
  save: GameSave,
  candidateId: string,
): { nextSave: GameSave; ok: boolean; reason?: string } {
  const candidateIndex = save.recruitPool.findIndex((candidate) => candidate.id === candidateId);
  if (candidateIndex < 0) return { nextSave: save, ok: false, reason: '待选弟子不存在' };
  const cap = getCourtyardRosterCap(save.courtyardUpgrades?.rosterCap ?? 0);
  const livingCount = Object.values(save.disciples).filter((disciple) => disciple.status !== 'dead').length;
  if (livingCount >= cap) return { nextSave: save, ok: false, reason: '内门弟子上限已满' };

  const nextSave = cloneSave(save);
  const candidate = nextSave.recruitPool.splice(candidateIndex, 1)[0];
  nextSave.disciples[candidate.id] = { ...candidate, status: 'idle' };
  return { nextSave, ok: true };
}

export function dismissDisciple(
  save: GameSave,
  discipleId: string,
): { nextSave: GameSave; returnedTreasures: string[] } {
  const returned = returnTreasuresToInventory(save, discipleId);
  const nextSave = cloneSave(returned.nextSave);
  delete nextSave.disciples[discipleId];
  if (nextSave.activeExpedition) {
    nextSave.activeExpedition = {
      ...nextSave.activeExpedition,
      partyOrder: nextSave.activeExpedition.partyOrder.filter((id) => id !== discipleId),
    };
  }
  return { nextSave, returnedTreasures: returned.returnedTreasures };
}

export function isTierUnlocked(save: GameSave, tier: ExpeditionTier): boolean {
  if (tier === 'outer') return true;
  const previous: Record<ExpeditionTier, ExpeditionTier> = { outer: 'outer', deep: 'outer', abyss: 'deep', ancient: 'abyss' };
  return save.completedRunsByTier[previous[tier]] >= TIER_CLEAR_COUNT_TO_UNLOCK;
}

export function canEnterTier(save: GameSave, tier: ExpeditionTier, partyIds: string[]): boolean {
  if (!isTierUnlocked(save, tier)) return false;
  return partyIds.every((id) => {
    const disciple = save.disciples[id];
    if (!disciple || disciple.status === 'dead') return false;
    if (tier === 'outer') return disciple.level >= 1 && disciple.level <= OUTER_MAX_DISCIPLE_LEVEL;
    if (tier === 'deep') return disciple.level >= 3 && disciple.level <= 4;
    if (tier === 'abyss') return disciple.level >= 5 && disciple.level <= 6;
    return disciple.level === 6;
  });
}

export interface ExpeditionSupply {
  itemId: string;
  quantity: number;
}

/** 行囊格数：基础 12 格，队内任一弟子装备乾坤小袋（treasure_028）+2 */
export function resolveBackpackSlots(save: GameSave, partyIds: string[]): number {
  return resolveMaxSlots(partyIds.map((id) => save.disciples[id]?.treasureIds ?? []));
}

export function quoteSupplies(
  supplies: readonly ExpeditionSupply[],
  maxSlots: number,
): { backpack: BackpackSlot[]; cost: number; overflow: number; ok: boolean; reason?: string } {
  let backpack: BackpackSlot[] = [];
  let cost = 0;
  let overflow = 0;
  for (const supply of supplies) {
    const quantity = Math.max(0, Math.floor(supply.quantity));
    if (quantity <= 0) continue;
    const item = ITEMS[supply.itemId];
    if (!item) return { backpack: [], cost: 0, overflow: 0, ok: false, reason: `未知补给：${supply.itemId}` };
    cost += item.price * quantity;
    const added = addItemToBackpack(backpack, maxSlots, supply.itemId, quantity);
    backpack = added.backpack;
    overflow += added.overflow;
  }
  if (overflow > 0) return { backpack, cost, overflow, ok: false, reason: `行囊格数不足，仍有 ${overflow} 件装不下` };
  return { backpack, cost, overflow, ok: true };
}

/** 战前商店：预扣灵石并按 12(+2) 格分格装填补给，允许 0 补给空手出征 */
export function buyShopSupplies(
  save: GameSave,
  supplies: readonly ExpeditionSupply[],
  partyIds: string[] = [],
): { nextSave: GameSave; ok: boolean; reason?: string; cost: number; backpack: BackpackSlot[] } {
  const maxSlots = resolveBackpackSlots(save, partyIds.length > 0 ? partyIds : Object.keys(save.disciples));
  const quote = quoteSupplies(supplies, maxSlots);
  if (!quote.ok) return { nextSave: save, ok: false, reason: quote.reason, cost: quote.cost, backpack: quote.backpack };
  if (save.spiritStones < quote.cost) {
    return { nextSave: save, ok: false, reason: '灵石不足', cost: quote.cost, backpack: quote.backpack };
  }
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= quote.cost;
  return { nextSave, ok: true, cost: quote.cost, backpack: quote.backpack };
}

/** 出征：校验准入与补给，生成 20 节点（9 层）外围图与初始迷障；可显式选择悬赏 */
export function startExpedition(
  save: GameSave,
  tier: ExpeditionTier,
  partyIds: string[],
  supplies: readonly ExpeditionSupply[],
  objectiveType?: SelectableObjectiveType,
  options?: { isTutorial?: boolean },
): { nextSave: GameSave; ok: boolean; reason?: string } {
  const unique = Array.from(new Set(partyIds));
  if (unique.length < 1 || unique.length > 4) return { nextSave: save, ok: false, reason: '编队须为 1–4 名弟子' };
  if (unique.length !== partyIds.length) return { nextSave: save, ok: false, reason: '编队不可重复' };
  const isTutorial = options?.isTutorial === true;
  const profile = getExpeditionProfile(save, tier, { isTutorial });
  // 序章先贤统一为元婴期（Lv.6），不适用外围档位等级带校验；正式远征照旧严格校验
  if (!isTutorial && !canEnterTier(save, profile.tier, unique)) return { nextSave: save, ok: false, reason: '弟子等级不符合该秘境要求，或秘境尚未解锁' };
  for (const id of unique) {
    const disciple = save.disciples[id];
    if (!disciple) return { nextSave: save, ok: false, reason: '编队中存在不存在的弟子' };
    if (disciple.status === 'dead') return { nextSave: save, ok: false, reason: '阵亡弟子不可出征' };
    if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '疗养或受戒中的弟子不可出征' };
  }

  const maxSlots = resolveBackpackSlots(save, unique);
  const quote = quoteSupplies(supplies, maxSlots);
  if (!quote.ok) return { nextSave: save, ok: false, reason: quote.reason };
  if (save.spiritStones < quote.cost) return { nextSave: save, ok: false, reason: '灵石不足' };

  const nextSave = cloneSave(save);
  nextSave.spiritStones -= quote.cost;
  const map = profile.isTutorial
    ? { nextState: generateTutorialMap(), rngState: nextSave.rngSeed }
    : generateOuterMap(nextSave.rngSeed);
  let rng = map.rngState;
  let selectedObjective: ExpeditionState['objectiveType'];
  if (objectiveType !== undefined) {
    // 传入悬赏不在当前可开放集合内时（如序章传入非诛灭终敌）强制收敛到默认悬赏
    selectedObjective = profile.selectableObjectives.includes(objectiveType)
      ? objectiveType
      : profile.defaultObjective;
  } else if (profile.selectableObjectives.length === 1) {
    selectedObjective = profile.defaultObjective;
  } else {
    const objective = pickObjective(rng);
    selectedObjective = objective.value;
    rng = objective.rngState;
  }
  let objectiveRewardTreasureId: string | undefined;
  if (!profile.isTutorial && selectedObjective === 'slay_miniboss') {
    if (profile.minibossRewardTreasureId) {
      objectiveRewardTreasureId = profile.minibossRewardTreasureId;
    } else {
      const picked = pickObjectiveBonusTreasure(rng, profile.tier);
      rng = picked.rngState;
      if (picked.value) objectiveRewardTreasureId = picked.value;
    }
  }
  nextSave.rngSeed = rng >>> 0;
  nextSave.activeExpedition = {
    tier: profile.tier,
    objectiveType: selectedObjective,
    objectiveCompleted: false,
    clearedCombatCount: 0,
    nodes: map.nextState,
    currentNodeId: 'n0',
    unlockedNewNodeCount: 0,
    miasma: profile.initialMiasma,
    partyOrder: unique,
    backpack: quote.backpack,
    earnedSpiritStones: 0,
    droppedTreasureIds: [],
    clearRewardStones: profile.clearRewardStones,
    clearRewardTreasureId: profile.clearRewardTreasureId,
    ...(objectiveRewardTreasureId ? { objectiveRewardTreasureId } : {}),
    bountyPromptShown: false,
    ...(profile.isTutorial ? { isTutorial: true, isPrologueFlashback: true } : {}),
  };
  return { nextSave, ok: true };
}
