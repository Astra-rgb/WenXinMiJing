import type { BackpackSlot, EncounterKind, ExpeditionTier, MapNode, SelectableObjectiveType } from '../../core/types/common.types';
import type { StoreSlice } from '../useGameStore';
import { gameBus } from '../../core/events/EventBus';
import { ITEM_PRICES } from '../../core/constants/economy.constants';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { startExpedition } from '../../modules/sect/SectManager';
import {
  moveToMapNode,
  buyDungeonTreasure,
  discardBackpackSlot,
  hasDustyGreedyDisciple,
  swapExpeditionParty,
  pickObjective,
  resolveCampChoice,
  resolveChestChoice,
  type CampChoice,
  type ChestChoice,
} from '../../modules/expedition/NodeEventResolver';
import { generateOuterMap, PROLOGUE_NODE_CHAIN, PROLOGUE_NODE_IDS } from '../../modules/expedition/MapGenerator';
import { resolveExpeditionEventChoice } from '../../modules/expedition/EventResolver';
import type { ExpeditionEventId } from '../../data/tables/events.table';
import { getMiasmaTier, initialMiasmaForTier, useWardOrb } from '../../modules/expedition/MiasmaSystem';
import { isTutorialPreUnlock, setTutorialStateStep } from '../../modules/tutorial/TutorialSystem';
import { PROLOGUE_ANCESTOR_DISCIPLE_ID, PROLOGUE_XIE_WUCHEN_ID } from '../../modules/tutorial/PrologueBuilder';
import { OUTER_LEVEL } from '../../data/levels/outer.level';
import type { PendingLootItem } from './combat.slice';

export interface PrepState {
  tier: ExpeditionTier;
  partyIds: string[];
  /** 1–4 号位槽位镜像（允许空位随时占位与调换，index 0..3 对应 1..4 号位） */
  partySlots?: (string | null)[];
  supplies: Record<string, number>;
  /** 战前自选悬赏（三选一，默认 battle_hardened） */
  objectiveType: SelectableObjectiveType;
}

export function resolvePartySlots(prep: Pick<PrepState, 'partyIds' | 'partySlots'>): [string | null, string | null, string | null, string | null] {
  const slots: [string | null, string | null, string | null, string | null] = [null, null, null, null];
  const source = prep.partySlots?.length === 4 ? prep.partySlots : prep.partyIds;
  for (let i = 0; i < 4; i += 1) {
    slots[i] = source[i] ?? null;
  }
  return slots;
}

export const SUPPLY_ITEM_IDS: readonly string[] = ['food', 'ward_orb', 'potion_heal', 'potion_clarity', 'potion_purge'];

const VALID_JUMP_NODE_TYPES = new Set<MapNode['type']>([
  'start', 'battle', 'miniboss', 'elite', 'chest', 'camp', 'shop', 'event',
]);

export interface ExpeditionSlice {
  prep: PrepState;
  hoveredNodeId: string | null;
  bountyPromptOpen: boolean;

  resetPrep: () => void;
  setPrepTier: (tier: ExpeditionTier) => void;
  setPrepObjective: (objectiveType: SelectableObjectiveType) => void;
  togglePrepParty: (discipleId: string) => void;
  swapPrepParty: (indexA: number, indexB: number) => void;
  assignPrepSlot: (discipleId: string, slotIndex: number) => void;
  setSupplyQty: (itemId: string, quantity: number) => void;
  setHoveredNode: (nodeId: string | null) => void;
  enterShop: () => boolean;
  launchExpedition: () => boolean;
  moveToNode: (nodeId: string, bypassAdjacency?: boolean) => void;
  chooseChestOption: (choice: ChestChoice) => boolean;
  chooseCampOption: (choice: CampChoice) => boolean;
  chooseEventOption: (optionId: string) => boolean;
  dismissBountyPrompt: () => void;
  debugJumpToNode: (nodeId: string, triggerEvent?: boolean) => boolean;
  useWardOrbNow: () => void;
  swapRoster: (indexA: number, indexB: number) => void;
  discardSlot: (slotIndex: number) => void;
  buyTreasure: (treasureId: string) => void;
  retreatToSect: () => void;
}

export const createExpeditionSlice: StoreSlice<ExpeditionSlice> = (set, get) => ({
  prep: { tier: 'outer', partyIds: [], partySlots: [null, null, null, null], supplies: {}, objectiveType: 'battle_hardened' },
  hoveredNodeId: null,
  bountyPromptOpen: false,

  resetPrep: () => set({
    prep: { tier: 'outer', partyIds: [], partySlots: [null, null, null, null], supplies: {}, objectiveType: 'battle_hardened' },
    hoveredNodeId: null,
    bountyPromptOpen: false,
  }),

  setPrepTier: (tier) => set({ prep: { ...get().prep, tier } }),

  setPrepObjective: (objectiveType) => set({ prep: { ...get().prep, objectiveType } }),

  togglePrepParty: (discipleId) => {
    const prep = get().prep;
    const slots = resolvePartySlots(prep);
    const existingIndex = slots.indexOf(discipleId);
    if (existingIndex >= 0) {
      slots[existingIndex] = null;
    } else {
      const emptyIndex = slots.indexOf(null);
      if (emptyIndex < 0) return;
      slots[emptyIndex] = discipleId;
    }
    const partyIds = slots.filter((id): id is string => Boolean(id));
    set({ prep: { ...prep, partySlots: slots, partyIds } });
  },

  swapPrepParty: (indexA, indexB) => {
    if (indexA < 0 || indexB < 0 || indexA > 3 || indexB > 3 || indexA === indexB) return;
    const prep = get().prep;
    const slots = resolvePartySlots(prep);
    if (!slots[indexA] && !slots[indexB]) return;
    const temp = slots[indexA];
    slots[indexA] = slots[indexB];
    slots[indexB] = temp;
    const partyIds = slots.filter((id): id is string => Boolean(id));
    set({ prep: { ...prep, partySlots: slots, partyIds } });
  },

  assignPrepSlot: (discipleId, slotIndex) => {
    if (slotIndex < 0 || slotIndex > 3) return;
    const prep = get().prep;
    const slots = resolvePartySlots(prep);
    const fromIndex = slots.indexOf(discipleId);
    if (fromIndex === slotIndex) return;
    if (fromIndex >= 0) {
      slots[fromIndex] = slots[slotIndex];
    }
    slots[slotIndex] = discipleId;
    const partyIds = slots.filter((id): id is string => Boolean(id));
    set({ prep: { ...prep, partySlots: slots, partyIds } });
  },

  setSupplyQty: (itemId, quantity) => {
    const supplies = { ...get().prep.supplies };
    const next = Math.max(0, Math.floor(quantity));
    if (next === 0) delete supplies[itemId];
    else supplies[itemId] = next;
    set({ prep: { ...get().prep, supplies } });
  },

  setHoveredNode: (nodeId) => set({ hoveredNodeId: nodeId }),

  enterShop: () => {
    const save = get().save;
    if (!save) return false;
    const { partyIds } = get().prep;
    if (partyIds.length < 1) {
      get().pushToast('请先编入至少 1 名弟子', 'warn');
      return false;
    }
    set({ scene: 'expedition_shop' });
    return true;
  },

  launchExpedition: () => {
    const save = get().save;
    if (!save) return false;
    const { tier, partyIds, supplies, objectiveType } = get().prep;
    const supplyList = Object.entries(supplies).map(([itemId, quantity]) => ({ itemId, quantity }));
    const tutorialMode = isTutorialPreUnlock(save);
    const result = startExpedition(save, tier, partyIds, supplyList, objectiveType, { isTutorial: tutorialMode });
    if (!result.ok) {
      get().pushToast(result.reason ?? '出征失败', 'warn');
      return false;
    }
    let nextSave = result.nextSave;
    get().adoptSave(nextSave);
    set({ bountyPromptOpen: false });
    gameBus.emit({ type: 'SAVE_CREATED' });
    get().startLoading('expedition_map');
    return true;
  },

  moveToNode: (nodeId, bypassAdjacency = false) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    const expedition = save.activeExpedition;
    const targetNode = expedition.nodes[nodeId];
    if (!targetNode) return;
    const isPrologue = expedition.isPrologueFlashback === true;
    // 序章线性画卷：未解锁节点不可强闯（需先完成前一幕清障）
    if (isPrologue && !targetNode.unlocked && !bypassAdjacency) return;
    const isNewNode = !targetNode.visited;
    const isChest = targetNode.type === 'chest';
    const result = moveToMapNode(expedition, save.disciples, nodeId, save.rngSeed, {
      autoStoreItems: !isChest,
      bypassAdjacency,
      deferChestChoice: true,
    });
    const moved = result.nextState;
    let movedExpedition = moved.expedition;
    let movedDisciples = { ...save.disciples, ...moved.disciples };
    let nextTutorial = save.tutorial;
    let triggeredEncounter:
      | 'none' | 'normal' | 'miniboss' | 'elite' | 'ambush' | 'tutorial_boss'
      | 'prologue_1' | 'prologue_3' | 'prologue_boss' = moved.triggeredEncounter;
    let prologueToast: string | null = null;
    if (isPrologue && PROLOGUE_NODE_CHAIN.includes(nodeId)) {
      const nodes = { ...movedExpedition.nodes };
      // 序章闪回不经由迷障侵蚀道心，保留先贤初始道心刻度（谢无尘问心幕保持通明）
      for (const id of movedExpedition.partyOrder) {
        const before = save.disciples[id];
        const after = movedDisciples[id];
        if (before && after) movedDisciples[id] = { ...after, daoHeart: before.daoHeart };
      }
      if (nodeId === PROLOGUE_NODE_IDS.battle1) {
        triggeredEncounter = 'prologue_1';
        nextTutorial = setTutorialStateStep(nextTutorial, 'prologue_battle_1');
      } else if (nodeId === PROLOGUE_NODE_IDS.miasma) {
        // 第 2 幕：迷障骤升至 60（三档·浓障），行囊确保 1 颗破障珠，等待亲手清障
        const backpack: BackpackSlot[] = movedExpedition.backpack.map((slot) => ({ ...slot }));
        const orbSlot = backpack.find((slot) => slot.itemId === 'ward_orb');
        if (orbSlot) orbSlot.quantity = Math.max(orbSlot.quantity, 1);
        else backpack.push({ itemId: 'ward_orb', kind: 'ward_orb', quantity: 1 });
        // 显式锁住下一幕「问心」，必须用破障珠清障后才由 useWardOrbNow 解锁
        const daoheartNode = nodes[PROLOGUE_NODE_IDS.daoheart];
        if (daoheartNode) nodes[PROLOGUE_NODE_IDS.daoheart] = { ...daoheartNode, unlocked: false };
        movedExpedition = { ...movedExpedition, nodes, miasma: 60, backpack };
        triggeredEncounter = 'none';
        nextTutorial = setTutorialStateStep(nextTutorial, 'prologue_miasma');
        prologueToast = '墨障骤起（迷障 60），使用破障珠清障开路';
      } else if (nodeId === PROLOGUE_NODE_IDS.daoheart) {
        // 第 3 幕「问心」：沈青崖残血（14%）且道心 -90，谢无尘满血道心 120 通明（足供护道替挡）
        movedExpedition = { ...movedExpedition, nodes };
        const shen = movedDisciples[PROLOGUE_ANCESTOR_DISCIPLE_ID];
        if (shen) {
          movedDisciples = {
            ...movedDisciples,
            [PROLOGUE_ANCESTOR_DISCIPLE_ID]: {
              ...shen,
              hp: Math.max(20, Math.round(shen.maxHp * 0.14)),
              daoHeart: -90,
            },
          };
        }
        const xie = movedDisciples[PROLOGUE_XIE_WUCHEN_ID];
        if (xie) {
          movedDisciples = {
            ...movedDisciples,
            [PROLOGUE_XIE_WUCHEN_ID]: { ...xie, hp: xie.maxHp, daoHeart: 120 },
          };
        }
        triggeredEncounter = 'prologue_3';
        nextTutorial = setTutorialStateStep(nextTutorial, 'prologue_daoheart');
      } else if (nodeId === PROLOGUE_NODE_IDS.sealBoss) {
        // 第 4 幕「封魔」：沈青崖 75% 血且道心 -165，谢无尘满血道心 120
        movedExpedition = { ...movedExpedition, nodes };
        const shen = movedDisciples[PROLOGUE_ANCESTOR_DISCIPLE_ID];
        if (shen) {
          movedDisciples = {
            ...movedDisciples,
            [PROLOGUE_ANCESTOR_DISCIPLE_ID]: {
              ...shen,
              hp: Math.max(1, Math.round(shen.maxHp * 0.75)),
              daoHeart: -165,
            },
          };
        }
        const xie = movedDisciples[PROLOGUE_XIE_WUCHEN_ID];
        if (xie) {
          movedDisciples = {
            ...movedDisciples,
            [PROLOGUE_XIE_WUCHEN_ID]: { ...xie, hp: xie.maxHp, daoHeart: 120 },
          };
        }
        triggeredEncounter = 'prologue_boss';
        nextTutorial = setTutorialStateStep(nextTutorial, 'prologue_seal_boss');
      }
    }
    const nextSave = {
      ...save,
      disciples: movedDisciples,
      activeExpedition: movedExpedition,
      rngSeed: result.rngState >>> 0,
      ...(nextTutorial ? { tutorial: nextTutorial } : {}),
    };
    get().adoptSave(nextSave);
    gameBus.emitAll(result.events);
    if (prologueToast) get().pushToast(prologueToast);
    if (isChest) {
      const chestEvent = result.events.find((event) => event.type === 'CHEST_OPENED');
      if (chestEvent) {
        const relicId = (chestEvent.data?.relicId as string | null) ?? null;
        const treasureId = (chestEvent.data?.treasureId as string | null) ?? null;
        const items: PendingLootItem[] = [];
        if (relicId) items.push({ key: `relic:${relicId}`, itemId: relicId, kind: 'relic', quantity: 1, status: 'pending' });
        if (treasureId) items.push({ key: `treasure:${treasureId}`, itemId: treasureId, kind: 'treasure', quantity: 1, status: 'pending' });
        const ambush = moved.triggeredEncounter === 'ambush';
        const nodeDaoHeart = getMiasmaTier(moved.expedition.miasma).daoHeartPerNode;
        const stepDaoHeartChange = isNewNode && nodeDaoHeart < 0 ? nodeDaoHeart : undefined;
        if (items.length > 0 || (chestEvent.value ?? 0) > 0 || ambush) {
          get().openPendingLoot({
            source: 'chest',
            title: ambush ? '古匣战利品（伏击）' : '古匣战利品',
            spiritStones: chestEvent.value ?? 0,
            daoHeartChange: typeof chestEvent.data?.daoHeartChange === 'number' ? chestEvent.data.daoHeartChange : undefined,
            stepDaoHeartChange,
            ambush,
            items,
          });
          return;
        }
        return;
      }
    }
    if (triggeredEncounter === 'prologue_1') get().startCombat('prologue_1');
    else if (triggeredEncounter === 'prologue_3') get().startCombat('prologue_3');
    else if (triggeredEncounter === 'prologue_boss') get().startCombat('prologue_boss');
    else if (triggeredEncounter === 'elite') get().startCombat('elite');
    else if (triggeredEncounter === 'tutorial_boss') get().startCombat('tutorial_boss');
    else if (triggeredEncounter === 'miniboss') get().startCombat('miniboss');
    else if (triggeredEncounter === 'normal' || triggeredEncounter === 'ambush') get().startCombat('normal');
  },

  chooseChestOption: (choice) => {
    const save = get().save;
    const expedition = save?.activeExpedition;
    if (!save || !expedition) return false;
    const nodeId = expedition.currentNodeId;
    const target = expedition.nodes[nodeId];
    if (!target || target.type !== 'chest' || target.cleared) return false;
    // 蒙尘贪婪弟子在队时强制深探，标题与结算口径保持一致
    const effectiveChoice: ChestChoice = hasDustyGreedyDisciple(expedition, save.disciples) ? 'deep' : choice;
    const result = resolveChestChoice(expedition, save.disciples, nodeId, effectiveChoice, save.rngSeed, { autoStoreItems: false });
    const moved = result.nextState;
    get().adoptSave({
      ...save,
      disciples: { ...save.disciples, ...moved.disciples },
      activeExpedition: moved.expedition,
      rngSeed: result.rngState >>> 0,
    });
    gameBus.emitAll(result.events);
    const loot = moved.loot;
    const items: PendingLootItem[] = [];
    if (loot.relicId) items.push({ key: `relic:${loot.relicId}`, itemId: loot.relicId, kind: 'relic', quantity: 1, status: 'pending' });
    if (loot.treasureId) items.push({ key: `treasure:${loot.treasureId}`, itemId: loot.treasureId, kind: 'treasure', quantity: 1, status: 'pending' });
    const ambush = moved.triggeredEncounter === 'ambush';
    const nodeDaoHeart = getMiasmaTier(moved.expedition.miasma).daoHeartPerNode;
    get().openPendingLoot({
      source: 'chest',
      title: effectiveChoice === 'deep' ? '深探秘匣 · 所得' : '稳妥启匣 · 所得',
      spiritStones: loot.spiritStones,
      daoHeartChange: loot.daoHeartChange,
      stepDaoHeartChange: nodeDaoHeart < 0 ? nodeDaoHeart : undefined,
      ambush,
      items,
    });
    return true;
  },

  dismissBountyPrompt: () => set({ bountyPromptOpen: false }),

  chooseCampOption: (choice) => {
    const save = get().save;
    const expedition = save?.activeExpedition;
    if (!save || !expedition) return false;
    const nodeId = expedition.currentNodeId;
    const result = resolveCampChoice(expedition, save.disciples, nodeId, choice);
    if (!result.ok) {
      get().pushToast(result.reason ?? '歇处休整失败', 'warn');
      return false;
    }
    get().adoptSave({
      ...save,
      disciples: { ...save.disciples, ...result.disciples },
      activeExpedition: result.expedition,
    });
    gameBus.emitAll(result.events);
    const message = choice === 'heal'
      ? '扎营疗伤：全队回复 40% 生命，道心 +15'
      : choice === 'purify'
        ? '焚香清障：迷障 -35，全队道心 +35'
        : '炊烟砺剑：耗干粮 ×3，全队回复 45% 生命，道心 +30，迷障 -15';
    get().pushToast(message);
    return true;
  },

  chooseEventOption: (optionId) => {
    const save = get().save;
    const expedition = save?.activeExpedition;
    const eventId = expedition?.activeEventId;
    if (!save || !expedition || !eventId) return false;
    const result = resolveExpeditionEventChoice(save, eventId as ExpeditionEventId, optionId, save.rngSeed);
    if (!result.ok) {
      get().pushToast(result.reason ?? '奇遇结算失败', 'warn');
      return false;
    }
    // 奇遇成功结算计数（卷宗「画中寻机」判定依据）
    get().adoptSave({
      ...result.nextSave,
      eventsResolvedCount: (result.nextSave.eventsResolvedCount ?? 0) + 1,
    });
    gameBus.emitAll(result.events);
    if (result.pendingLoot) {
      const items: PendingLootItem[] = result.pendingLoot.items.map((item, index) => ({
        key: `${item.key}:${index}`,
        itemId: item.itemId,
        kind: item.kind,
        quantity: item.quantity,
        status: 'pending' as const,
      }));
      get().openPendingLoot({
        source: 'battle',
        title: result.pendingLoot.title,
        spiritStones: result.pendingLoot.spiritStones,
        items,
      });
    } else if (result.triggeredEncounter === 'heart_demon_trial') {
      get().startCombat('heart_demon_trial');
    } else if (result.triggeredEncounter === 'miniboss') {
      get().startCombat('miniboss');
    } else if (result.triggeredEncounter === 'normal') {
      get().startCombat('normal');
    }
    if (result.summaryText) get().pushToast(result.summaryText);
    return true;
  },

  /** 调试/编辑器直达任意秘境节点：自动补齐存档与外围出征状态，可选取直达后立即触发节点事件 */
  debugJumpToNode: (nodeId, triggerEvent = false) => {
    const existingSave = get().save;
    const typeShortcut = nodeId.startsWith('type:') ? (nodeId.slice(5) as MapNode['type']) : null;
    const isTypeShortcut = Boolean(typeShortcut && VALID_JUMP_NODE_TYPES.has(typeShortcut));
    const nodeKnown = isTypeShortcut
      || (existingSave?.activeExpedition
        ? Boolean(existingSave.activeExpedition.nodes[nodeId])
        : nodeId === 'n0' || nodeId === 'n19' || /^n_[1-8]_[0-3]$/.test(nodeId));
    if (!nodeKnown) {
      get().pushToast(`节点 ${nodeId} 不存在，无法直达`, 'warn');
      return false;
    }
    if (get().combat) {
      set({ combat: null, resolving: false, pendingLoot: null, selectedSkillId: null, swapMode: false });
    }
    if (!get().save) get().startNewGame();
    let save = get().save;
    if (!save) return false;

    if (!save.activeExpedition) {
      const partyIds = Object.keys(save.disciples)
        .filter((id) => save!.disciples[id]?.status !== 'dead')
        .slice(0, 4);
      if (partyIds.length === 0) {
        get().pushToast('尚无可用弟子，无法进入秘境', 'warn');
        return false;
      }
      const map = generateOuterMap(save.rngSeed);
      const objective = pickObjective(map.rngState);
      const nextSave = {
        ...save,
        rngSeed: objective.rngState >>> 0,
        activeExpedition: {
          tier: 'outer' as const,
          objectiveType: objective.value,
          objectiveCompleted: false,
          nodes: map.nextState,
          currentNodeId: 'n0',
          unlockedNewNodeCount: 0,
          miasma: initialMiasmaForTier('outer'),
          partyOrder: partyIds,
          backpack: [],
          earnedSpiritStones: 0,
          droppedTreasureIds: [],
        },
      };
      get().adoptSave(nextSave);
      save = get().save;
      if (!save?.activeExpedition) return false;
    }

    const expedition = save.activeExpedition;
    let resolvedNodeId = nodeId;
    if (isTypeShortcut && typeShortcut) {
      const sorted = Object.values(expedition.nodes).sort(
        (a, b) => (a.layer - b.layer) || ((a.lane ?? 0) - (b.lane ?? 0)) || a.id.localeCompare(b.id),
      );
      const matched = sorted.find((n) => n.type === typeShortcut && !n.cleared)
        ?? sorted.find((n) => n.type === typeShortcut);
      if (!matched) {
        get().pushToast(`当前秘境中无 ${typeShortcut} 类型节点`, 'warn');
        return false;
      }
      resolvedNodeId = matched.id;
    }

    const targetNode = expedition.nodes[resolvedNodeId];
    if (!targetNode) {
      get().pushToast(`节点 ${resolvedNodeId} 不存在，无法直达`, 'warn');
      return false;
    }

    const nodes = {
      ...expedition.nodes,
      [resolvedNodeId]: { ...targetNode, unlocked: true },
    };
    get().adoptSave({
      ...save,
      activeExpedition: { ...expedition, nodes, currentNodeId: resolvedNodeId, activeEventId: null },
    });

    if (triggerEvent) {
      if (targetNode.type === 'battle') {
        if (!targetNode.cleared) get().startCombat('normal');
      } else if (targetNode.type === 'elite') {
        if (!targetNode.cleared) get().startCombat('elite');
      } else if (targetNode.type === 'chest') {
        if (!targetNode.cleared) {
          get().moveToNode(resolvedNodeId, true);
          get().chooseChestOption('safe');
        }
      } else if (targetNode.type === 'miniboss') {
        if (!targetNode.cleared) get().startCombat('miniboss');
      } else if (targetNode.type === 'event') {
        if (!targetNode.cleared) get().moveToNode(resolvedNodeId, true);
      } else if (targetNode.type === 'camp') {
        get().moveToNode(resolvedNodeId, true);
        get().pushToast('已抵达山石歇处，可自由休整');
      } else if (targetNode.type === 'shop') {
        get().pushToast('已抵达秘境宝肆');
      }
    }

    if (get().combat) {
      get().setScene(SCENE_IDS.combat);
    } else {
      get().setScene(SCENE_IDS.expeditionMap);
    }
    if (!triggerEvent) get().pushToast(`已直达秘境节点 ${resolvedNodeId}`);
    return true;
  },

  useWardOrbNow: () => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    let workingExp = save.activeExpedition;
    // 软锁自愈：若序章停在墨障节点未清障且背包已无破障珠，自动补回 1 颗以便正常清障
    if (
      workingExp.isPrologueFlashback
      && workingExp.currentNodeId === PROLOGUE_NODE_IDS.miasma
      && !workingExp.nodes[PROLOGUE_NODE_IDS.miasma]?.cleared
      && !workingExp.backpack.some((slot) => slot.itemId === 'ward_orb' && slot.quantity > 0)
    ) {
      workingExp = {
        ...workingExp,
        backpack: [...workingExp.backpack, { itemId: 'ward_orb', kind: 'ward_orb', quantity: 1 }],
      };
    }
    const result = useWardOrb(workingExp);
    if (!result.ok) {
      get().pushToast('行囊中已无破障珠', 'warn');
      return;
    }
    let nextExpedition = result.nextState;
    let nextTutorial = save.tutorial;
    let clearedPrologueMiasma = false;
    if (nextExpedition.isPrologueFlashback && nextExpedition.currentNodeId === PROLOGUE_NODE_IDS.miasma) {
      const miasmaNode = nextExpedition.nodes[PROLOGUE_NODE_IDS.miasma];
      if (miasmaNode && !miasmaNode.cleared) {
        const nodes = { ...nextExpedition.nodes };
        nodes[PROLOGUE_NODE_IDS.miasma] = { ...miasmaNode, cleared: true };
        const daoheartNode = nodes[PROLOGUE_NODE_IDS.daoheart];
        if (daoheartNode) nodes[PROLOGUE_NODE_IDS.daoheart] = { ...daoheartNode, unlocked: true, revealed: true };
        nextExpedition = { ...nextExpedition, nodes };
        nextTutorial = setTutorialStateStep(nextTutorial, 'prologue_daoheart');
        clearedPrologueMiasma = true;
      }
    }
    get().adoptSave({
      ...save,
      activeExpedition: nextExpedition,
      ...(nextTutorial ? { tutorial: nextTutorial } : {}),
    });
    gameBus.emit({ type: 'MIASMA_CHANGED', value: nextExpedition.miasma });
    if (clearedPrologueMiasma) get().pushToast('墨障已散，问心古道显现');
  },

  swapRoster: (indexA, indexB) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    get().adoptSave({ ...save, activeExpedition: swapExpeditionParty(save.activeExpedition, indexA, indexB) });
  },

  discardSlot: (slotIndex) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    const slot = save.activeExpedition.backpack[slotIndex];
    if (save.activeExpedition.isPrologueFlashback && slot?.itemId === 'ward_orb') {
      get().pushToast('序章破障珠不可丢弃，点击即可清障', 'warn');
      return;
    }
    get().adoptSave({ ...save, activeExpedition: discardBackpackSlot(save.activeExpedition, slotIndex) });
  },

  buyTreasure: (treasureId) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    const result = buyDungeonTreasure(save, treasureId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '购买失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'ITEM_ADDED', label: treasureId, value: 1 });
    get().pushToast('法宝已入行囊');
  },

  retreatToSect: () => {
    get().settleRunWithOverlay('retreat');
    get().resetPrep();
  },
});

export function supplyCartCost(supplies: Record<string, number>): number {
  return Object.entries(supplies).reduce((sum, [itemId, quantity]) => sum + (ITEM_PRICES[itemId] ?? 0) * quantity, 0);
}
