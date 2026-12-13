import {
  INITIAL_DISCIPLE_COUNT,
  INITIAL_MIN_XUAN_SPIRIT_ROOT,
  INITIAL_SPIRIT_STONES,
  OUTER_MAX_DISCIPLE_LEVEL,
  TIER_CLEAR_COUNT_TO_UNLOCK,
} from '../../core/constants/economy.constants';
import { ELEMENTS } from '../../core/constants/combat.constants';
import type { BackpackSlot, Disciple, ExpeditionTier } from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { COURTYARD_DISCIPLE_CAPS } from '../../data/tables/buildings.table';
import { ITEMS } from '../../data/tables/items.table';
import { createDisciple } from '../disciples/DiscipleFactory';
import { generateOuterMap } from '../expedition/MapGenerator';
import { initialMiasmaForTier } from '../expedition/MiasmaSystem';
import { pickObjective } from '../expedition/NodeEventResolver';
import { addItemToBackpack, resolveMaxSlots } from '../items/BackpackManager';
import { returnTreasuresToInventory } from '../items/EquipmentService';

function cloneSave(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    disciples: { ...save.disciples },
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
    activeExpedition: save.activeExpedition ? { ...save.activeExpedition, nodes: { ...save.activeExpedition.nodes } } : null,
  };
}

export function createInitialSave(rngSeed = 20261212): GameSave {
  let rng = rngSeed >>> 0;
  const disciples: Record<string, Disciple> = {};
  for (let index = 0; index < INITIAL_DISCIPLE_COUNT; index += 1) {
    const minSpiritRoot = index === 0 ? INITIAL_MIN_XUAN_SPIRIT_ROOT : undefined;
    const created = createDisciple(ELEMENTS[index % ELEMENTS.length], rng, minSpiritRoot ? { minSpiritRoot } : undefined);
    rng = created.rngState;
    disciples[created.nextState.id] = created.nextState;
  }

  const recruitPool: Disciple[] = [];
  for (let index = 0; index < 3; index += 1) {
    const created = createDisciple(ELEMENTS[(index + 1) % ELEMENTS.length], rng);
    rng = created.rngState;
    recruitPool.push(created.nextState);
  }

  return {
    schemaVersion: 1,
    turnCount: 0,
    spiritStones: INITIAL_SPIRIT_STONES,
    completedRunsByTier: { outer: 0, deep: 0, abyss: 0, ancient: 0 },
    buildings: { meditation: 1, discipline: 1, forge: 1, library: 1, courtyard: 1 },
    disciples,
    recruitPool,
    inventoryTreasureIds: [],
    activeExpedition: null,
    rngSeed: rng,
  };
}

export function recruitDisciple(
  save: GameSave,
  candidateId: string,
): { nextSave: GameSave; ok: boolean; reason?: string } {
  const candidateIndex = save.recruitPool.findIndex((candidate) => candidate.id === candidateId);
  if (candidateIndex < 0) return { nextSave: save, ok: false, reason: '待选弟子不存在' };
  const cap = COURTYARD_DISCIPLE_CAPS[Math.min(save.buildings.courtyard - 1, COURTYARD_DISCIPLE_CAPS.length - 1)];
  if (Object.keys(save.disciples).length >= cap) return { nextSave: save, ok: false, reason: '内门弟子上限已满' };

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
    if (!disciple) return false;
    if (tier === 'outer') return disciple.level <= OUTER_MAX_DISCIPLE_LEVEL;
    if (tier === 'deep') return disciple.level <= 4;
    if (tier === 'abyss') return disciple.level <= 6;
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

/** 出征：校验准入与补给，生成 12 节点外围图与初始迷障 */
export function startExpedition(
  save: GameSave,
  tier: ExpeditionTier,
  partyIds: string[],
  supplies: readonly ExpeditionSupply[],
): { nextSave: GameSave; ok: boolean; reason?: string } {
  const unique = Array.from(new Set(partyIds));
  if (unique.length < 1 || unique.length > 4) return { nextSave: save, ok: false, reason: '编队须为 1–4 名弟子' };
  if (unique.length !== partyIds.length) return { nextSave: save, ok: false, reason: '编队不可重复' };
  if (!canEnterTier(save, tier, unique)) return { nextSave: save, ok: false, reason: '弟子等级不符合该秘境要求，或秘境尚未解锁' };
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
  const map = generateOuterMap(nextSave.rngSeed);
  const objective = pickObjective(map.rngState);
  nextSave.rngSeed = objective.rngState >>> 0;
  nextSave.activeExpedition = {
    tier,
    objectiveType: objective.value,
    objectiveCompleted: false,
    nodes: map.nextState,
    currentNodeId: 'n0',
    unlockedNewNodeCount: 0,
    miasma: initialMiasmaForTier(tier),
    partyOrder: unique,
    backpack: quote.backpack,
    earnedSpiritStones: 0,
    droppedTreasureIds: [],
  };
  return { nextSave, ok: true };
}
