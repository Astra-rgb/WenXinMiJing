import {
  CAMP_DAO_HEART,
  CAMP_FREE_USES,
  CAMP_HEAL_RATIO,
  FOOD_CHECK_INTERVAL,
  FOOD_PER_DISCIPLE_PER_CHECK,
  MIASMA_PER_NEW_NODE,
} from '../../core/constants/economy.constants';
import type {
  BackpackSlot,
  CombatState,
  Disciple,
  EngineResult,
  ExpeditionState,
  GameEvent,
  MapNode,
} from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { clamp } from '../../core/utils/math';
import { randomPick } from '../../core/utils/rng';
import { addItemToBackpack, countItem, removeItemFromBackpack, resolveMaxSlots } from '../items/BackpackManager';
import { generateChestLoot } from '../items/LootGenerator';
import { getMonster } from '../../data/tables/monsters.table';
import { getTreasure, TREASURE_SHOP_PRICES } from '../../data/tables/treasures.table';
import { OUTER_LEVEL } from '../../data/levels/outer.level';
import { increaseMiasma, getMiasmaTier } from './MiasmaSystem';

export interface MoveResult {
  expedition: ExpeditionState;
  disciples: Record<string, Disciple>;
  triggeredEncounter: 'none' | 'normal' | 'elite' | 'ambush';
}

function cloneDisciples(disciples: Record<string, Disciple>): Record<string, Disciple> {
  return Object.fromEntries(Object.entries(disciples).map(([id, disciple]) => [id, { ...disciple, positiveTraits: disciple.positiveTraits.slice(), negativeTraits: disciple.negativeTraits.slice() }]));
}

function shiftDaoHeart(disciples: Record<string, Disciple>, delta: number): void {
  for (const disciple of Object.values(disciples)) {
    if (disciple.status === 'dead') continue;
    disciple.daoHeart = Math.round(clamp(disciple.daoHeart + delta, -200, 200));
  }
}

function checkObjective(expedition: ExpeditionState): void {
  if (expedition.objectiveCompleted) return;
  const nodes = Object.values(expedition.nodes);
  if (expedition.objectiveType === 'explore') {
    expedition.objectiveCompleted = expedition.unlockedNewNodeCount >= 10;
  } else if (expedition.objectiveType === 'slay_elite') {
    expedition.objectiveCompleted = nodes.some((node) => node.type === 'elite' && node.cleared);
  } else {
    const chestsCleared = nodes.filter((node) => node.type === 'chest' && node.cleared).length;
    expedition.objectiveCompleted = chestsCleared >= 2 && expedition.currentNodeId === 'n11';
  }
}

export function moveToMapNode(
  exp: ExpeditionState,
  disciples: Record<string, Disciple>,
  targetNodeId: string,
  rngState: number,
): EngineResult<MoveResult> {
  const events: GameEvent[] = [];
  let rng = rngState;
  const nodes: Record<string, MapNode> = Object.fromEntries(
    Object.entries(exp.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }]),
  );
  const target = nodes[targetNodeId];
  const current = nodes[exp.currentNodeId];
  if (!target || !current) return { nextState: { expedition: exp, disciples, triggeredEncounter: 'none' }, events, rngState };

  const isAdjacent = current.nextIds.includes(targetNodeId);
  const isAlreadyUnlocked = target.unlocked || target.visited;
  if (!isAdjacent && !isAlreadyUnlocked) {
    return { nextState: { expedition: exp, disciples, triggeredEncounter: 'none' }, events, rngState };
  }

  let unlockedNewNodeCount = exp.unlockedNewNodeCount;
  let miasma = exp.miasma;
  let backpack = exp.backpack.map((slot) => ({ ...slot }));
  let earnedSpiritStones = exp.earnedSpiritStones;
  const nextDisciples = cloneDisciples(disciples);
  const isNew = !target.visited;

  if (isNew) {
    target.visited = true;
    target.unlocked = true;
    unlockedNewNodeCount += 1;
    miasma = increaseMiasma(miasma, MIASMA_PER_NEW_NODE);
    events.push({ type: 'NODE_UNLOCKED', label: targetNodeId, value: unlockedNewNodeCount });
    events.push({ type: 'MIASMA_CHANGED', value: miasma });

    if (unlockedNewNodeCount % FOOD_CHECK_INTERVAL === 0) {
      const livingCount = Object.values(nextDisciples).filter((disciple) => disciple.status !== 'dead').length;
      const required = livingCount * FOOD_PER_DISCIPLE_PER_CHECK;
      const available = countItem(backpack, 'food');
      if (available >= required) {
        backpack = removeItemFromBackpack(backpack, 'food', required).backpack;
        for (const disciple of Object.values(nextDisciples)) {
          disciple.daoHeart = clamp(disciple.daoHeart + 15, -200, 200);
          disciple.hp = Math.min(disciple.maxHp, disciple.hp + Math.round(disciple.maxHp * 0.15));
        }
        events.push({ type: 'FOOD_CHECK', label: 'fed', value: required });
      } else {
        for (const disciple of Object.values(nextDisciples)) {
          disciple.daoHeart = clamp(disciple.daoHeart - 30, -200, 200);
          disciple.hp = Math.max(0, disciple.hp - Math.round(disciple.maxHp * 0.2));
        }
        events.push({ type: 'FOOD_CHECK', label: 'starved', value: required });
      }
    }
  }

  const perNodeDaoHeart = getMiasmaTier(miasma).daoHeartPerNode;
  if (perNodeDaoHeart !== 0 && !target.cleared) shiftDaoHeart(nextDisciples, perNodeDaoHeart);

  let triggeredEncounter: MoveResult['triggeredEncounter'] = 'none';
  switch (target.type) {
    case 'battle':
      triggeredEncounter = 'normal';
      break;
    case 'elite':
      triggeredEncounter = 'elite';
      break;
    case 'chest': {
      const loot = generateChestLoot(rng, { dropBonus: miasma >= 46 ? 0.15 : 0 });
      rng = loot.rngState;
      earnedSpiritStones += loot.spiritStones;
      shiftDaoHeart(nextDisciples, loot.daoHeartChange);
      events.push({ type: 'CHEST_OPENED', value: loot.spiritStones, data: { relicId: loot.relicId } });
      if (loot.relicId) {
        const bonus = Math.max(0, ...Object.values(nextDisciples).map((disciple) => disciple.treasureIds.includes('treasure_028') ? 2 : 0));
        const added = addItemToBackpack(backpack, 12 + bonus, loot.relicId, 1);
        backpack = added.backpack;
        if (added.overflow > 0) events.push({ type: 'ITEM_ADDED', label: loot.relicId, value: 0, data: { overflow: added.overflow } });
        else events.push({ type: 'ITEM_ADDED', label: loot.relicId, value: 1 });
      }
      triggeredEncounter = loot.ambush ? 'ambush' : 'none';
      target.cleared = !loot.ambush;
      break;
    }
    case 'camp': {
      if (CAMP_FREE_USES > 0 && !target.cleared) {
        for (const disciple of Object.values(nextDisciples)) {
          disciple.hp = Math.min(disciple.maxHp, disciple.hp + Math.round(disciple.maxHp * CAMP_HEAL_RATIO));
          disciple.daoHeart = clamp(disciple.daoHeart + CAMP_DAO_HEART, -200, 200);
        }
        target.cleared = true;
        events.push({ type: 'CAMP_REST', value: CAMP_DAO_HEART });
      }
      break;
    }
    case 'shop':
    case 'start':
      break;
  }

  const expedition: ExpeditionState = {
    ...exp,
    nodes,
    currentNodeId: targetNodeId,
    unlockedNewNodeCount,
    miasma,
    backpack,
    earnedSpiritStones,
  };
  checkObjective(expedition);
  if (expedition.objectiveCompleted) events.push({ type: 'OBJECTIVE_COMPLETED', label: expedition.objectiveType });

  return {
    nextState: { expedition, disciples: nextDisciples, triggeredEncounter },
    events,
    rngState: rng,
  };
}

export function pickObjective(rngState: number): { value: ExpeditionState['objectiveType']; rngState: number } {
  const picked = randomPick(rngState, OUTER_LEVEL.objectiveTypes);
  return { value: picked.value ?? 'explore', rngState: picked.rngState };
}

/** 非战斗中调整 1–4 号位顺序 */
export function swapExpeditionParty(exp: ExpeditionState, idxA: number, idxB: number): ExpeditionState {
  const size = exp.partyOrder.length;
  if (idxA === idxB) return exp;
  if (idxA < 0 || idxB < 0 || idxA >= size || idxB >= size) return exp;
  const partyOrder = exp.partyOrder.slice();
  const temp = partyOrder[idxA];
  partyOrder[idxA] = partyOrder[idxB];
  partyOrder[idxB] = temp;
  return { ...exp, partyOrder };
}

function cloneSaveDeep(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    disciples: Object.fromEntries(
      Object.entries(save.disciples).map(([id, disciple]) => [
        id,
        {
          ...disciple,
          positiveTraits: disciple.positiveTraits.map((slot) => ({ ...slot })),
          negativeTraits: disciple.negativeTraits.map((slot) => ({ ...slot })),
          treasureIds: disciple.treasureIds.slice(),
          learnedSkillIds: disciple.learnedSkillIds.slice(),
          equippedSkillIds: disciple.equippedSkillIds.slice(),
          skillLevels: { ...disciple.skillLevels },
        },
      ]),
    ),
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
    activeExpedition: save.activeExpedition
      ? {
          ...save.activeExpedition,
          nodes: Object.fromEntries(Object.entries(save.activeExpedition.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }])),
          partyOrder: save.activeExpedition.partyOrder.slice(),
          backpack: save.activeExpedition.backpack.map((slot) => ({ ...slot })),
          droppedTreasureIds: save.activeExpedition.droppedTreasureIds.slice(),
        }
      : null,
  };
}

/** 秘境商店：宗门总灵石 + 本趟已获灵石购买法宝，装入行囊 */
export function buyDungeonTreasure(
  save: GameSave,
  treasureId: string,
): { nextSave: GameSave; ok: boolean; reason?: string } {
  const treasure = getTreasure(treasureId);
  if (!treasure) return { nextSave: save, ok: false, reason: '法宝不存在' };
  const expedition = save.activeExpedition;
  if (!expedition) return { nextSave: save, ok: false, reason: '当前不在秘境中' };
  const maxSlots = resolveMaxSlots(expedition.partyOrder.map((id) => save.disciples[id]?.treasureIds ?? []));
  if (expedition.backpack.length >= maxSlots) return { nextSave: save, ok: false, reason: '行囊已满，请先丢弃物品' };

  const price = TREASURE_SHOP_PRICES[treasure.tier];
  const budget = save.spiritStones + expedition.earnedSpiritStones;
  if (budget < price) return { nextSave: save, ok: false, reason: '灵石不足' };

  const nextSave = cloneSaveDeep(save);
  const nextExp = nextSave.activeExpedition!;
  let remaining = price;
  const fromEarned = Math.min(nextExp.earnedSpiritStones, remaining);
  nextExp.earnedSpiritStones -= fromEarned;
  remaining -= fromEarned;
  nextSave.spiritStones -= remaining;
  const slot: BackpackSlot = { itemId: treasureId, kind: 'treasure', quantity: 1 };
  nextExp.backpack = [...nextExp.backpack, slot];
  return { nextSave, ok: true };
}

/** 丢弃行囊中的第 slotIndex 格（宝物/法宝高价值时由 UI 先行二次确认） */
export function discardBackpackSlot(exp: ExpeditionState, slotIndex: number): ExpeditionState {
  if (slotIndex < 0 || slotIndex >= exp.backpack.length) return exp;
  return { ...exp, backpack: exp.backpack.filter((_, index) => index !== slotIndex) };
}

function livingPlayerUnits(combat: CombatState) {
  return combat.units.filter((unit) => unit.originalFaction === 'player' && !unit.isAtDeathsDoor && unit.hp > 0);
}

/** 战斗结果同步回秘境：弟子 HP/道心/阵亡、背包消耗、经验、精英节点清除 */
export function syncCombatOutcomeToExpedition(save: GameSave, combat: CombatState): GameSave {
  const nextSave = cloneSaveDeep(save);
  const expedition = nextSave.activeExpedition;
  if (!expedition) return nextSave;

  for (const unit of combat.units.filter((candidate) => candidate.originalFaction === 'player')) {
    const disciple = nextSave.disciples[unit.sourceId];
    if (!disciple) continue;
    disciple.daoHeart = Math.round(clamp(unit.daoHeart, -200, 200));
    if (unit.isAtDeathsDoor) {
      disciple.hp = 0;
    } else if (unit.hp <= 0) {
      disciple.hp = 0;
      disciple.status = 'dead';
      if (combat.outcome === 'defeat' || combat.outcome === 'fled') {
        const lost = disciple.treasureIds.filter((id): id is string => id !== null);
        if (lost.length > 0) {
          expedition.droppedTreasureIds = [...expedition.droppedTreasureIds, ...lost];
          disciple.treasureIds = [null, null, null];
        }
      }
    } else {
      disciple.hp = Math.min(disciple.maxHp, unit.hp);
    }
  }

  if (combat.backpack) {
    expedition.backpack = combat.backpack.map((slot) => ({ ...slot }));
  }

  if (combat.outcome === 'victory') {
    const enemiesDown = combat.units.filter(
      (unit) => unit.faction === 'enemy' && unit.hp <= 0 && !unit.isAtDeathsDoor,
    );
    const totalExp = enemiesDown.reduce((sum, unit) => sum + getMonster(unit.sourceId).exp, 0);
    const survivors = livingPlayerUnits(combat);
    if (totalExp > 0 && survivors.length > 0) {
      const per = Math.floor(totalExp / survivors.length);
      for (const unit of survivors) {
        const disciple = nextSave.disciples[unit.sourceId];
        if (disciple) disciple.exp += per;
      }
    }
    const apeDown = enemiesDown.some((unit) => unit.sourceId === 'monster_stone_smash_ape');
    if (apeDown) {
      const eliteNode = Object.values(expedition.nodes).find((node) => node.type === 'elite');
      if (eliteNode) eliteNode.cleared = true;
      if (expedition.objectiveType === 'slay_elite') expedition.objectiveCompleted = true;
    }
  }

  if (expedition.droppedTreasureIds.length > 0 && combat.outcome === 'victory') {
    const recovered = Array.from(new Set(expedition.droppedTreasureIds));
    nextSave.inventoryTreasureIds.push(...recovered);
    expedition.droppedTreasureIds = [];
  }

  return nextSave;
}
