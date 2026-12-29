import {
  FOOD_CHECK_INTERVAL,
  FOOD_PER_DISCIPLE_PER_CHECK,
  MIASMA_PER_NEW_NODE,
  OBJECTIVE_BATTLE_HARDENED_TARGET,
  RELIC_VALUES,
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
import { randomChance, randomPick } from '../../core/utils/rng';
import { addItemToBackpack, countItem, removeItemFromBackpack, resolveMaxSlots } from '../items/BackpackManager';
import { generateBattleLoot, generateChestChoiceLoot, generateChestLoot, pickEliteRelicId, type ChestLoot } from '../items/LootGenerator';
import { getTrait } from '../../data/tables/traits.table';
import { getTreasure, hasTreasureFlag, TREASURE_SHOP_PRICES } from '../../data/tables/treasures.table';
import { OUTER_BOSS_NODE_ID, OUTER_LEVEL, OUTER_OBJECTIVE_REQUIREMENTS } from '../../data/levels/outer.level';
import { increaseMiasma, getMiasmaTier } from './MiasmaSystem';
import { pickExpeditionEvent } from './EventResolver';
import { resolveDiscipleObsession } from '../../data/tables/obsessions.table';
import { getDaoHeartPhase } from '../disciples/DaoHeartSystem';
import { recordFallenDisciples } from '../sect/MemorialService';

export interface MoveResult {
  expedition: ExpeditionState;
  disciples: Record<string, Disciple>;
  triggeredEncounter: 'none' | 'normal' | 'miniboss' | 'elite' | 'ambush' | 'tutorial_boss';
}

function cloneDisciples(disciples: Record<string, Disciple>): Record<string, Disciple> {
  return Object.fromEntries(Object.entries(disciples).map(([id, disciple]) => [id, { ...disciple, positiveTraits: disciple.positiveTraits.slice(), negativeTraits: disciple.negativeTraits.slice() }]));
}

/** 道心变动只作用于出征小队中仍存活的弟子；留守弟子不受秘境事件影响 */
function shiftDaoHeart(disciples: Record<string, Disciple>, partyIds: readonly string[], delta: number): void {
  for (const id of partyIds) {
    const disciple = disciples[id];
    if (!disciple || disciple.status === 'dead') continue;
    disciple.daoHeart = Math.round(clamp(disciple.daoHeart + delta, -200, 200));
  }
}

function traitFlagsOf(disciple: Disciple): readonly string[] {
  return [...disciple.positiveTraits, ...disciple.negativeTraits].flatMap((slot) => getTrait(slot.id)?.flags ?? []);
}

function livingPartyWithFlag(
  disciples: Record<string, Disciple>,
  partyIds: readonly string[],
  flag: string,
): string[] {
  return partyIds.filter((id) => {
    const disciple = disciples[id];
    return Boolean(disciple) && disciple.status !== 'dead' && traitFlagsOf(disciple).includes(flag);
  });
}

function checkObjective(expedition: ExpeditionState): void {
  if (expedition.objectiveCompleted) return;
  const nodes = Object.values(expedition.nodes);
  if (expedition.objectiveType === 'battle_hardened') {
    expedition.objectiveCompleted = (expedition.clearedCombatCount ?? 0) >= OBJECTIVE_BATTLE_HARDENED_TARGET;
  } else if (expedition.objectiveType === 'slay_miniboss') {
    expedition.objectiveCompleted = nodes.some((node) => node.type === 'miniboss' && node.cleared);
  } else if (expedition.objectiveType === 'explore') {
    expedition.objectiveCompleted = expedition.unlockedNewNodeCount >= OUTER_OBJECTIVE_REQUIREMENTS.explore;
  } else if (expedition.objectiveType === 'slay_elite') {
    expedition.objectiveCompleted = nodes.some((node) => node.type === 'elite' && node.cleared);
  } else {
    const chestsCleared = nodes.filter((node) => node.type === 'chest' && node.cleared).length;
    const relicCountInBackpack = expedition.backpack
      .filter((slot) => slot.kind === 'relic')
      .reduce((sum, slot) => sum + slot.quantity, 0);
    expedition.objectiveCompleted = (chestsCleared >= 2 || relicCountInBackpack >= 2)
      && expedition.currentNodeId === OUTER_BOSS_NODE_ID;
  }
}

export function moveToMapNode(
  exp: ExpeditionState,
  disciples: Record<string, Disciple>,
  targetNodeId: string,
  rngState: number,
  options: { autoStoreItems?: boolean; bypassAdjacency?: boolean; deferChestChoice?: boolean } = {},
): EngineResult<MoveResult> {
  const autoStoreItems = options.autoStoreItems ?? true;
  const bypassAdjacency = options.bypassAdjacency ?? false;
  const deferChestChoice = options.deferChestChoice ?? false;
  const events: GameEvent[] = [];
  let rng = rngState;
  const nodes: Record<string, MapNode> = Object.fromEntries(
    Object.entries(exp.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }]),
  );
  const target = nodes[targetNodeId];
  const current = nodes[exp.currentNodeId];
  if (!target || !current) return { nextState: { expedition: exp, disciples, triggeredEncounter: 'none' }, events, rngState };

  if (!bypassAdjacency && !current.nextIds.includes(targetNodeId)) {
    return { nextState: { expedition: exp, disciples, triggeredEncounter: 'none' }, events, rngState };
  }

  // P1-2：踏入节点后将其与全部邻接分支标记为已侦察，改走他路也不再蒙回墨雾
  target.revealed = true;
  for (const nextId of target.nextIds) {
    if (nodes[nextId]) nodes[nextId].revealed = true;
  }

  let unlockedNewNodeCount = exp.unlockedNewNodeCount;
  let miasma = exp.miasma;
  let backpack = exp.backpack.map((slot) => ({ ...slot }));
  let earnedSpiritStones = exp.earnedSpiritStones;
  let activeEventId: string | null = exp.activeEventId ?? null;
  let seenEventIds: string[] = (exp.seenEventIds ?? []).slice();
  const nextDisciples = cloneDisciples(disciples);
  const isNew = !target.visited;

  if (isNew) {
    target.visited = true;
    target.unlocked = true;
    unlockedNewNodeCount += 1;
    miasma = increaseMiasma(miasma, MIASMA_PER_NEW_NODE);
    events.push({ type: 'NODE_UNLOCKED', label: targetNodeId, value: unlockedNewNodeCount });
    events.push({ type: 'MIASMA_CHANGED', value: miasma });

    if (!exp.isTutorial && target.type !== 'elite' && unlockedNewNodeCount % FOOD_CHECK_INTERVAL === 0) {
      const party = exp.partyOrder.map((id) => nextDisciples[id]).filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead');
      let required = 0;
      for (const disciple of party) {
        const flags = traitFlagsOf(disciple);
        let cost = FOOD_PER_DISCIPLE_PER_CHECK;
        if (flags.includes('food_immunity_chance')) {
          const roll = randomChance(rng, 0.3);
          rng = roll.rngState;
          if (roll.value) cost = 0;
        }
        if (flags.includes('food_extra_chance')) cost += 1;
        required += cost;
      }
      const available = countItem(backpack, 'food');
      if (available >= required) {
        backpack = removeItemFromBackpack(backpack, 'food', required).backpack;
        for (const disciple of party) {
          disciple.daoHeart = clamp(disciple.daoHeart + 15, -200, 200);
          disciple.hp = Math.min(disciple.maxHp, disciple.hp + Math.round(disciple.maxHp * 0.15));
        }
        events.push({ type: 'FOOD_CHECK', label: 'fed', value: required });
      } else {
        for (const disciple of party) {
          disciple.daoHeart = clamp(disciple.daoHeart - 30, -200, 200);
          disciple.hp = Math.max(1, disciple.hp - Math.round(disciple.maxHp * 0.2));
        }
        events.push({ type: 'FOOD_CHECK', label: 'starved', value: required });
      }
    }
  }

  const perNodeDaoHeart = getMiasmaTier(miasma).daoHeartPerNode;
  if (isNew && perNodeDaoHeart !== 0) shiftDaoHeart(nextDisciples, exp.partyOrder, perNodeDaoHeart);
  if (isNew) {
    const sensitive = livingPartyWithFlag(nextDisciples, exp.partyOrder, 'miasma_dao_heart_plus_5');
    if (sensitive.length > 0) shiftDaoHeart(nextDisciples, sensitive, -5);
  }

  let triggeredEncounter: MoveResult['triggeredEncounter'] = 'none';
  switch (target.type) {
    case 'battle':
      // 折返已清战斗节点不再重复触发
      if (!target.cleared) triggeredEncounter = 'normal';
      break;
    case 'miniboss':
      if (!target.cleared) triggeredEncounter = 'miniboss';
      break;
    case 'elite':
      if (!target.cleared) triggeredEncounter = exp.isTutorial ? 'tutorial_boss' : 'elite';
      break;
    case 'chest': {
      // 折返已清宝箱节点不再重复开箱，杜绝无限刷宝
      if (target.cleared) break;
      // 延迟二选一：由 UI 弹出 ChestModal 后再调用 resolveChestChoice
      if (deferChestChoice) break;
      const dropBonus = miasma >= 91 ? 0.45 : miasma >= 71 ? 0.30 : miasma >= 46 ? 0.15 : 0;
      const loot = generateChestLoot(rng, { dropBonus, expeditionTier: exp.tier });
      rng = loot.rngState;
      // 新手教学宝箱不触发伏击战
      if (exp.isTutorial) loot.ambush = false;
      earnedSpiritStones += loot.spiritStones;
      shiftDaoHeart(nextDisciples, exp.partyOrder, loot.daoHeartChange);
      const greedy = livingPartyWithFlag(nextDisciples, exp.partyOrder, 'chest_dao_heart_15');
      if (greedy.length > 0) shiftDaoHeart(nextDisciples, greedy, -15);
      events.push({
        type: 'CHEST_OPENED',
        value: loot.spiritStones,
        data: { relicId: loot.relicId, treasureId: loot.treasureId, daoHeartChange: loot.daoHeartChange, ambush: loot.ambush },
      });
      const bonus = Math.max(0, ...exp.partyOrder.map((id) => nextDisciples[id]?.treasureIds.includes('treasure_028') ? 2 : 0));
      const maxSlots = 12 + bonus;
      if (autoStoreItems) {
        for (const itemId of [loot.relicId, loot.treasureId]) {
          if (!itemId) continue;
          const added = addItemToBackpack(backpack, maxSlots, itemId, 1);
          backpack = added.backpack;
          if (added.overflow > 0) events.push({ type: 'ITEM_ADDED', label: itemId, value: 0, data: { overflow: added.overflow } });
          else events.push({ type: 'ITEM_ADDED', label: itemId, value: 1 });
        }
      }
      triggeredEncounter = loot.ambush ? 'ambush' : 'none';
      target.cleared = !loot.ambush;
      break;
    }
    case 'camp':
      // 营地不再踩点静默回血，改由 CampModal 三选一策略结算（resolveCampChoice）
      break;
    case 'event': {
      // 踩入未清奇遇节点：抽取本趟未见的奇遇事件并挂起 activeEventId，由 EventModal 负责抉择结算
      if (target.cleared) break;
      const picked = pickExpeditionEvent(seenEventIds, rng);
      rng = picked.rngState;
      activeEventId = picked.eventId;
      seenEventIds = [...seenEventIds, picked.eventId];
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
    ...(activeEventId !== null || seenEventIds.length > 0 ? { activeEventId, seenEventIds } : {}),
  };
  checkObjective(expedition);
  if (expedition.objectiveCompleted) events.push({ type: 'OBJECTIVE_COMPLETED', label: expedition.objectiveType });

  return {
    nextState: { expedition, disciples: nextDisciples, triggeredEncounter },
    events,
    rngState: rng,
  };
}

export type ChestChoice = 'safe' | 'deep';

/** 队内是否存在存活且蒙尘的贪婪弟子（贪念暗起：古匣必选深探） */
export function hasDustyGreedyDisciple(
  exp: Pick<ExpeditionState, 'partyOrder'>,
  disciples: Record<string, Disciple>,
): boolean {
  return exp.partyOrder.some((id) => {
    const disciple = disciples[id];
    return Boolean(disciple)
      && disciple.status !== 'dead'
      && resolveDiscipleObsession(disciple) === 'greed'
      && getDaoHeartPhase(disciple.daoHeart) === 'dusty';
  });
}

export interface ChestChoiceResult {
  expedition: ExpeditionState;
  disciples: Record<string, Disciple>;
  triggeredEncounter: 'none' | 'ambush';
  loot: ChestLoot;
}

/** 宝箱二选一：稳妥启匣（安全/普通池） vs 深探秘匣（+12 迷障/-10 道心/40% 伏击/精英池） */
export function resolveChestChoice(
  exp: ExpeditionState,
  disciples: Record<string, Disciple>,
  nodeId: string,
  choice: ChestChoice,
  rngState: number,
  options: { autoStoreItems?: boolean } = {},
): EngineResult<ChestChoiceResult> {
  const autoStoreItems = options.autoStoreItems ?? true;
  const events: GameEvent[] = [];
  let rng = rngState;
  const target = exp.nodes[nodeId];
  const emptyLoot: ChestLoot = {
    relicId: null,
    treasureId: null,
    spiritStones: 0,
    ambush: false,
    daoHeartChange: 0,
    rngState,
  };
  if (!target || target.type !== 'chest' || target.cleared) {
    return { nextState: { expedition: exp, disciples, triggeredEncounter: 'none', loot: emptyLoot }, events, rngState };
  }

  const nodes: Record<string, MapNode> = Object.fromEntries(
    Object.entries(exp.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }]),
  );
  const nextDisciples = cloneDisciples(disciples);
  let backpack = exp.backpack.map((slot) => ({ ...slot }));
  // M3 贪婪执念蒙尘偏执（贪念暗起）：队内存在蒙尘贪婪弟子时强制深探，迷障额外 +6、法宝掉率 +0.10，非教学宝箱必定伏击
  const dustyGreedy = hasDustyGreedyDisciple(exp, disciples);
  const effectiveChoice: ChestChoice = dustyGreedy ? 'deep' : choice;
  const miasma = clamp(exp.miasma + (effectiveChoice === 'deep' ? 12 : 0) + (dustyGreedy ? 6 : 0), 0, 100);
  if (miasma !== exp.miasma) events.push({ type: 'MIASMA_CHANGED', value: miasma });
  const dropBonus = (miasma >= 91 ? 0.45 : miasma >= 71 ? 0.30 : miasma >= 46 ? 0.15 : 0)
    + (dustyGreedy ? 0.10 : 0);
  const loot = generateChestChoiceLoot(rng, effectiveChoice, { dropBonus, expeditionTier: exp.tier });
  rng = loot.rngState;
  // 新手教学宝箱无论稳妥或深探均不触发伏击战；非教学 + 蒙尘贪婪必触发伏击战
  if (exp.isTutorial) loot.ambush = false;
  else if (dustyGreedy) loot.ambush = true;

  const earnedSpiritStones = exp.earnedSpiritStones + loot.spiritStones;
  shiftDaoHeart(nextDisciples, exp.partyOrder, loot.daoHeartChange);
  const greedy = livingPartyWithFlag(nextDisciples, exp.partyOrder, 'chest_dao_heart_15');
  if (greedy.length > 0) shiftDaoHeart(nextDisciples, greedy, -15);
  events.push({
    type: 'CHEST_OPENED',
    value: loot.spiritStones,
    data: { choice: effectiveChoice, relicId: loot.relicId, treasureId: loot.treasureId, daoHeartChange: loot.daoHeartChange, ambush: loot.ambush, miasma },
  });
  if (autoStoreItems) {
    const bonus = Math.max(0, ...exp.partyOrder.map((id) => nextDisciples[id]?.treasureIds.includes('treasure_028') ? 2 : 0));
    const maxSlots = 12 + bonus;
    for (const itemId of [loot.relicId, loot.treasureId]) {
      if (!itemId) continue;
      const added = addItemToBackpack(backpack, maxSlots, itemId, 1);
      backpack = added.backpack;
      if (added.overflow > 0) events.push({ type: 'ITEM_ADDED', label: itemId, value: 0, data: { overflow: added.overflow } });
      else events.push({ type: 'ITEM_ADDED', label: itemId, value: 1 });
    }
  }
  nodes[nodeId] = { ...nodes[nodeId], cleared: !loot.ambush };
  const expedition: ExpeditionState = {
    ...exp,
    nodes,
    miasma,
    backpack,
    earnedSpiritStones,
  };
  checkObjective(expedition);
  if (expedition.objectiveCompleted) events.push({ type: 'OBJECTIVE_COMPLETED', label: expedition.objectiveType });
  return {
    nextState: {
      expedition,
      disciples: nextDisciples,
      triggeredEncounter: loot.ambush ? 'ambush' : 'none',
      loot,
    },
    events,
    rngState: rng,
  };
}

export type CampChoice = 'heal' | 'purify' | 'feast';

export interface CampChoiceResult {
  ok: boolean;
  reason?: string;
  expedition: ExpeditionState;
  disciples: Record<string, Disciple>;
  events: GameEvent[];
}

/** 山石歇处三选一策略结算：每处营地仅可休整一次，成功后置 cleared 锁定 */
export function resolveCampChoice(
  exp: ExpeditionState,
  disciples: Record<string, Disciple>,
  nodeId: string,
  choice: CampChoice,
): CampChoiceResult {
  const target = exp.nodes[nodeId];
  if (!target || target.type !== 'camp' || target.cleared) {
    return { ok: false, reason: '该歇处已休整过', expedition: exp, disciples, events: [] };
  }
  let backpack = exp.backpack.map((slot) => ({ ...slot }));
  if (choice === 'feast' && countItem(backpack, 'food') < 3) {
    return { ok: false, reason: '干粮不足（需 3 份）', expedition: exp, disciples, events: [] };
  }
  if (choice === 'feast') backpack = removeItemFromBackpack(backpack, 'food', 3).backpack;

  const nextDisciples = cloneDisciples(disciples);
  const nodes: Record<string, MapNode> = Object.fromEntries(
    Object.entries(exp.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }]),
  );
  const events: GameEvent[] = [];
  const healRatio = choice === 'heal' ? 0.40 : choice === 'feast' ? 0.45 : 0;
  const daoDelta = choice === 'heal' ? 15 : choice === 'purify' ? 35 : 30;
  const miasmaDelta = choice === 'purify' ? -35 : choice === 'feast' ? -15 : 0;
  for (const id of exp.partyOrder) {
    const disciple = nextDisciples[id];
    if (!disciple || disciple.status === 'dead') continue;
    if (healRatio > 0) {
      disciple.hp = Math.min(disciple.maxHp, disciple.hp + Math.round(disciple.maxHp * healRatio));
    }
    disciple.daoHeart = Math.round(clamp(disciple.daoHeart + daoDelta, -200, 200));
  }
  const miasma = clamp(exp.miasma + miasmaDelta, 0, 100);
  nodes[nodeId] = { ...nodes[nodeId], cleared: true };
  events.push({ type: 'CAMP_REST', label: choice, value: daoDelta });
  if (miasma !== exp.miasma) events.push({ type: 'MIASMA_CHANGED', value: miasma });

  return {
    ok: true,
    expedition: { ...exp, nodes, backpack, miasma },
    disciples: nextDisciples,
    events,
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
    ...(save.memorials
      ? {
          memorials: save.memorials.map((record) => ({
            ...record,
            equippedTreasureIds: record.equippedTreasureIds.slice(),
            realmPerksAtDeath: record.realmPerksAtDeath.slice(),
            ...(record.legacyScroll
              ? {
                  legacyScroll: {
                    ...record.legacyScroll,
                    skillIds: record.legacyScroll.skillIds.slice(),
                    skillLevels: { ...record.legacyScroll.skillLevels },
                  },
                }
              : {}),
            ...(record.legacyWill ? { legacyWill: { ...record.legacyWill } } : {}),
          })),
        }
      : {}),
    activeExpedition: save.activeExpedition
      ? {
          ...save.activeExpedition,
          nodes: Object.fromEntries(Object.entries(save.activeExpedition.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }])),
          partyOrder: save.activeExpedition.partyOrder.slice(),
          backpack: save.activeExpedition.backpack.map((slot) => ({ ...slot })),
          droppedTreasureIds: save.activeExpedition.droppedTreasureIds.slice(),
          ...(save.activeExpedition.seenEventIds ? { seenEventIds: save.activeExpedition.seenEventIds.slice() } : {}),
          ...(save.activeExpedition.pendingEventReward
            ? { pendingEventReward: { ...save.activeExpedition.pendingEventReward } }
            : {}),
          ...(save.activeExpedition.purchasedShopItems
            ? {
                purchasedShopItems: Object.fromEntries(
                  Object.entries(save.activeExpedition.purchasedShopItems).map(([nodeId, ids]) => [nodeId, ids.slice()]),
                ),
              }
            : {}),
          ...(save.activeExpedition.fallenDiscipleIds
            ? { fallenDiscipleIds: save.activeExpedition.fallenDiscipleIds.slice() }
            : {}),
        }
      : null,
  };
}

/** 秘境宝肆：宗门总灵石 + 本趟已获灵石购买法宝，装入行囊 */
export function buyDungeonTreasure(
  save: GameSave,
  treasureId: string,
): { nextSave: GameSave; ok: boolean; reason?: string } {
  const treasure = getTreasure(treasureId);
  if (!treasure) return { nextSave: save, ok: false, reason: '法宝不存在' };
  const expedition = save.activeExpedition;
  if (!expedition) return { nextSave: save, ok: false, reason: '当前不在秘境中' };
  const purchasedHere = expedition.purchasedShopItems?.[expedition.currentNodeId] ?? [];
  if (purchasedHere.includes(treasureId)) return { nextSave: save, ok: false, reason: '此法宝本处已售罄' };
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
  const nodeId = nextExp.currentNodeId;
  nextExp.purchasedShopItems = {
    ...(nextExp.purchasedShopItems ?? {}),
    [nodeId]: [...(nextExp.purchasedShopItems?.[nodeId] ?? []), treasureId],
  };
  return { nextSave, ok: true };
}

/** 丢弃行囊中的第 slotIndex 格（宝物/法宝高价值时由 UI 先行二次确认） */
export function discardBackpackSlot(exp: ExpeditionState, slotIndex: number): ExpeditionState {
  if (slotIndex < 0 || slotIndex >= exp.backpack.length) return exp;
  return { ...exp, backpack: exp.backpack.filter((_, index) => index !== slotIndex) };
}

function livingPlayerUnits(combat: CombatState) {
  return combat.units.filter(
    (unit) => unit.originalFaction === 'player' && (unit.hp > 0 || unit.isAtDeathsDoor),
  );
}

function applyCombatOutcome(save: GameSave, combat: CombatState, rngState = save.rngSeed): {
  nextSave: GameSave;
  isFinalBossVictory: boolean;
  rngState: number;
  eventRelicIds: string[];
} {
  let rng = rngState >>> 0;
  let nextSave = cloneSaveDeep(save);
  const expedition = nextSave.activeExpedition;
  if (!expedition) return { nextSave, isFinalBossVictory: false, rngState: rng, eventRelicIds: [] };
  // 关键顺序：先为阵亡弟子入碑快照生前法宝，再执行清空 treasureIds / 标记 dead
  const fallenIds = combat.units
    .filter((unit) => unit.originalFaction === 'player' && !unit.isAtDeathsDoor && unit.hp <= 0)
    .map((unit) => unit.sourceId)
    .filter((sourceId) => Boolean(nextSave.disciples[sourceId]));
  if (fallenIds.length > 0) {
    nextSave = recordFallenDisciples(nextSave, fallenIds, {
      deathTier: expedition.tier,
      deathTurn: combat.round,
      isTutorial: expedition.isTutorial === true,
    });
    // 精确记录本趟阵亡弟子 id，供返宗结算摘要筛选（绝不复用历史先贤）
    expedition.fallenDiscipleIds = Array.from(new Set([...(expedition.fallenDiscipleIds ?? []), ...fallenIds]));
  }
  const currentNode = expedition.nodes[expedition.currentNodeId];
  const pendingEventReward = expedition.pendingEventReward ?? null;
  expedition.pendingEventReward = null;
  const isFinalBossVictory = combat.outcome === 'victory'
    && combat.encounterKind !== 'miniboss'
    && (combat.encounterKind === 'elite' || combat.encounterKind === 'tutorial_boss' || currentNode?.type === 'elite' || expedition.currentNodeId === OUTER_BOSS_NODE_ID);

  for (const unit of combat.units.filter((candidate) => candidate.originalFaction === 'player')) {
    const disciple = nextSave.disciples[unit.sourceId];
    if (!disciple) continue;
    disciple.daoHeart = Math.round(clamp(unit.daoHeart, -200, 200));
    if (unit.isAtDeathsDoor) {
      // 胜利同步回大地图时保底回复至 1 HP，避免 0 血弟子卡死
      disciple.hp = combat.outcome === 'victory' ? 1 : 0;
    } else if (unit.hp <= 0) {
      disciple.hp = 0;
      disciple.status = 'dead';
      expedition.partyOrder = expedition.partyOrder.filter((id) => id !== unit.sourceId);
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
  // 战斗中降下的迷障（如破障珠）必须保留回秘境大地图，避免战后回弹
  expedition.miasma = clamp(combat.miasma, 0, 100);

  // 奇遇触发战斗的专属奖励：仅胜利兑现一次并立即清零，战败/遁走不发奖
  const eventRelicIds: string[] = [];
  if (combat.outcome === 'victory' && pendingEventReward) {
    if (typeof pendingEventReward.spiritStones === 'number') {
      expedition.earnedSpiritStones += Math.round(pendingEventReward.spiritStones);
    }
    if (typeof pendingEventReward.daoHeartDelta === 'number') {
      shiftDaoHeart(nextSave.disciples, expedition.partyOrder, pendingEventReward.daoHeartDelta);
    }
    if (typeof pendingEventReward.miasmaDelta === 'number') {
      expedition.miasma = Math.round(clamp(expedition.miasma + pendingEventReward.miasmaDelta, 0, 100));
    }
    if (pendingEventReward.grantEliteRelic) {
      const picked = pickEliteRelicId(rng);
      rng = picked.rngState;
      if (picked.value) eventRelicIds.push(picked.value);
    }
  }

  if (combat.outcome === 'victory') {
    // 胜利即把当前节点标记为已清，折返不再重复触发战斗/宝箱
    if (currentNode) currentNode.cleared = true;
    const enemiesDown = combat.units.filter(
      (unit) => unit.faction === 'enemy' && unit.hp <= 0 && !unit.isAtDeathsDoor,
    );
    const survivors = livingPlayerUnits(combat);
    const minibossVictory = combat.encounterKind === 'miniboss' || currentNode?.type === 'miniboss';
    if (!isFinalBossVictory) {
      expedition.clearedCombatCount = (expedition.clearedCombatCount ?? 0) + 1;
    }
    const apeDown = enemiesDown.some((unit) => unit.sourceId === 'monster_stone_smash_ape');
    if (apeDown) {
      const eliteNode = Object.values(expedition.nodes).find((node) => node.type === 'elite');
      if (eliteNode) eliteNode.cleared = true;
      if (expedition.objectiveType === 'slay_elite') expedition.objectiveCompleted = true;
    }
    // P1-3：Boss 战胜利后补检目标（slay_elite / collect_relics），经验统一由 settleExpedition 发放
    checkObjective(expedition);
    for (const unit of survivors) {
      const disciple = nextSave.disciples[unit.sourceId];
      if (!disciple || !expedition.partyOrder.includes(unit.sourceId)) continue;
      if (minibossVictory) {
        disciple.daoHeart = Math.round(clamp(disciple.daoHeart + 15, -200, 200));
      }
      if (hasTreasureFlag(disciple.treasureIds, 'post_battle_dao_heart_15')) {
        disciple.daoHeart = Math.round(clamp(disciple.daoHeart + 15, -200, 200));
      }
    }
  }

  if (expedition.droppedTreasureIds.length > 0 && combat.outcome === 'victory') {
    const recovered = Array.from(new Set(expedition.droppedTreasureIds));
    nextSave.inventoryTreasureIds.push(...recovered);
    expedition.droppedTreasureIds = [];
  }

  return { nextSave, isFinalBossVictory, rngState: rng, eventRelicIds };
}

export interface CombatSyncResult {
  nextSave: GameSave;
  loot: { spiritStones: number; relicId: string | null; relicIds: string[]; treasureId: string | null } | null;
  isFinalBossVictory: boolean;
  /** 非终局战斗后悬赏首次达标（UI 据此弹出 BountyCompleteModal） */
  objectiveJustCompleted: boolean;
  rngState: number;
}

/** 战斗结算同步 + 战利品掉落：普通战必掉 1–2 件宝物，精英 Boss 战必掉 2–3 件宝物与法宝；Boss 满包溢出直入宝库/折算灵石 */
export function syncCombatOutcomeWithLoot(
  save: GameSave,
  combat: CombatState,
  rngState: number,
  options: { autoStoreItems?: boolean } = {},
): CombatSyncResult {
  const autoStoreItems = options.autoStoreItems ?? true;
  const wasCompleted = Boolean(save.activeExpedition?.objectiveCompleted);
  const applied = applyCombatOutcome(save, combat, rngState);
  const { nextSave, isFinalBossVictory } = applied;
  let rng = applied.rngState;
  const objectiveJustCompleted = !wasCompleted
    && Boolean(nextSave.activeExpedition?.objectiveCompleted)
    && !isFinalBossVictory;
  if (combat.outcome !== 'victory') {
    return { nextSave, loot: null, isFinalBossVictory: false, objectiveJustCompleted: false, rngState: rng };
  }
  const expedition = nextSave.activeExpedition;
  if (!expedition) {
    return { nextSave, loot: null, isFinalBossVictory, objectiveJustCompleted: false, rngState: rng };
  }

  const lootEncounterKind = isFinalBossVictory ? 'elite' : combat.encounterKind === 'miniboss' ? 'miniboss' : 'normal';
  const generated = generateBattleLoot(rng, lootEncounterKind, combat.miasma, expedition.tier);
  rng = generated.rngState;
  // 奇遇事件胜利奖励中的精英宝物并入本场战利品，统一由拾取弹窗承接
  if (applied.eventRelicIds.length > 0) {
    generated.relicIds = [...applied.eventRelicIds, ...generated.relicIds];
    generated.relicId = generated.relicIds[0] ?? null;
  }
  // 通关法宝 100% 兑现整备页承诺：Boss 胜利强制使用出征锁定的指定法宝
  const lockedClearTreasureId = isFinalBossVictory ? expedition.clearRewardTreasureId : undefined;
  if (lockedClearTreasureId && getTreasure(lockedClearTreasureId)) {
    generated.treasureId = lockedClearTreasureId;
  }
  expedition.earnedSpiritStones += generated.spiritStones;

  const maxSlots = resolveMaxSlots(expedition.partyOrder.map((id) => nextSave.disciples[id]?.treasureIds ?? []));
  if (autoStoreItems) {
    let backpack: BackpackSlot[] = expedition.backpack.map((slot) => ({ ...slot }));
    for (const relicId of generated.relicIds) {
      const added = addItemToBackpack(backpack, maxSlots, relicId, 1);
      backpack = added.backpack;
      if (added.overflow > 0 && isFinalBossVictory) {
        expedition.earnedSpiritStones += (RELIC_VALUES[relicId] ?? 0) * added.overflow;
      }
    }
    if (generated.treasureId) {
      const added = addItemToBackpack(backpack, maxSlots, generated.treasureId, 1);
      backpack = added.backpack;
      if (added.overflow > 0 && isFinalBossVictory) {
        nextSave.inventoryTreasureIds.push(generated.treasureId);
      }
    }
    expedition.backpack = backpack;
  }

  return {
    nextSave,
    loot: {
      spiritStones: generated.spiritStones,
      relicId: generated.relicId,
      relicIds: generated.relicIds,
      treasureId: generated.treasureId,
    },
    isFinalBossVictory,
    objectiveJustCompleted,
    rngState: rng,
  };
}

/** 战斗结果同步回秘境：弟子 HP/道心/阵亡、背包消耗、经验、精英节点清除（不含战利品掉落） */
export function syncCombatOutcomeToExpedition(save: GameSave, combat: CombatState): GameSave {
  const applied = applyCombatOutcome(save, combat, save.rngSeed);
  const nextSave = applied.nextSave;
  const expedition = nextSave.activeExpedition;
  if (expedition && applied.eventRelicIds.length > 0) {
    const maxSlots = resolveMaxSlots(expedition.partyOrder.map((id) => nextSave.disciples[id]?.treasureIds ?? []));
    let backpack = expedition.backpack.map((slot) => ({ ...slot }));
    for (const relicId of applied.eventRelicIds) {
      backpack = addItemToBackpack(backpack, maxSlots, relicId, 1).backpack;
    }
    expedition.backpack = backpack;
    nextSave.rngSeed = applied.rngState;
  }
  return nextSave;
}
