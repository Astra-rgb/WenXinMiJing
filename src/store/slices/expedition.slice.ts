import type { ExpeditionTier } from '../../core/types/common.types';
import type { StoreSlice } from '../useGameStore';
import { gameBus } from '../../core/events/EventBus';
import { ITEM_PRICES } from '../../core/constants/economy.constants';
import { startExpedition } from '../../modules/sect/SectManager';
import { moveToMapNode, buyDungeonTreasure, discardBackpackSlot, swapExpeditionParty } from '../../modules/expedition/NodeEventResolver';
import { useWardOrb } from '../../modules/expedition/MiasmaSystem';

export interface PrepState {
  tier: ExpeditionTier;
  partyIds: string[];
  supplies: Record<string, number>;
}

export const SUPPLY_ITEM_IDS: readonly string[] = ['food', 'ward_orb', 'potion_heal', 'potion_clarity', 'potion_purge'];

export interface ExpeditionSlice {
  prep: PrepState;
  hoveredNodeId: string | null;

  resetPrep: () => void;
  setPrepTier: (tier: ExpeditionTier) => void;
  togglePrepParty: (discipleId: string) => void;
  swapPrepParty: (indexA: number, indexB: number) => void;
  setSupplyQty: (itemId: string, quantity: number) => void;
  setHoveredNode: (nodeId: string | null) => void;
  enterShop: () => boolean;
  launchExpedition: () => boolean;
  moveToNode: (nodeId: string) => void;
  useWardOrbNow: () => void;
  swapRoster: (indexA: number, indexB: number) => void;
  discardSlot: (slotIndex: number) => void;
  buyTreasure: (treasureId: string) => void;
  retreatToSect: () => void;
}

export const createExpeditionSlice: StoreSlice<ExpeditionSlice> = (set, get) => ({
  prep: { tier: 'outer', partyIds: [], supplies: {} },
  hoveredNodeId: null,

  resetPrep: () => set({ prep: { tier: 'outer', partyIds: [], supplies: {} }, hoveredNodeId: null }),

  setPrepTier: (tier) => set({ prep: { ...get().prep, tier } }),

  togglePrepParty: (discipleId) => {
    const party = get().prep.partyIds;
    const next = party.includes(discipleId)
      ? party.filter((id) => id !== discipleId)
      : party.length >= 4
        ? party
        : [...party, discipleId];
    if (next === party) return;
    set({ prep: { ...get().prep, partyIds: next } });
  },

  swapPrepParty: (indexA, indexB) => {
    const party = get().prep.partyIds.slice();
    if (indexA < 0 || indexB < 0 || indexA >= party.length || indexB >= party.length) return;
    const temp = party[indexA];
    party[indexA] = party[indexB];
    party[indexB] = temp;
    set({ prep: { ...get().prep, partyIds: party } });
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
    const { tier, partyIds, supplies } = get().prep;
    const supplyList = Object.entries(supplies).map(([itemId, quantity]) => ({ itemId, quantity }));
    const result = startExpedition(save, tier, partyIds, supplyList);
    if (!result.ok) {
      get().pushToast(result.reason ?? '出征失败', 'warn');
      return false;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'SAVE_CREATED' });
    get().startLoading('expedition_map');
    return true;
  },

  moveToNode: (nodeId) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    const expedition = save.activeExpedition;
    if (!expedition.nodes[nodeId]) return;
    const result = moveToMapNode(expedition, save.disciples, nodeId, save.rngSeed);
    const moved = result.nextState;
    const nextSave = {
      ...save,
      disciples: { ...save.disciples, ...moved.disciples },
      activeExpedition: moved.expedition,
      rngSeed: result.rngState >>> 0,
    };
    get().adoptSave(nextSave);
    gameBus.emitAll(result.events);
    if (moved.triggeredEncounter === 'elite') get().startCombat('elite');
    else if (moved.triggeredEncounter === 'normal' || moved.triggeredEncounter === 'ambush') get().startCombat('normal');
  },

  useWardOrbNow: () => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    const result = useWardOrb(save.activeExpedition);
    if (!result.ok) {
      get().pushToast('行囊中已无破障珠', 'warn');
      return;
    }
    get().adoptSave({ ...save, activeExpedition: result.nextState });
    gameBus.emit({ type: 'MIASMA_CHANGED', value: result.nextState.miasma });
  },

  swapRoster: (indexA, indexB) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    get().adoptSave({ ...save, activeExpedition: swapExpeditionParty(save.activeExpedition, indexA, indexB) });
  },

  discardSlot: (slotIndex) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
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
