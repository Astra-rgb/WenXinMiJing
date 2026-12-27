import type { BackpackSlot } from '../../core/types/common.types';
import { BACKPACK_BASE_SLOTS, BACKPACK_BONUS_QIANKUN } from '../../core/constants/economy.constants';
import { getItem, getStackLimit } from '../../data/tables/items.table';
import { TREASURES, hasTreasureFlag } from '../../data/tables/treasures.table';

/** 行囊格数：基础 12 格，任一名单内弟子装备乾坤小袋则 +2 */
export function resolveMaxSlots(treasureIdLists: readonly (readonly (string | null)[])[]): number {
  const hasBonus = treasureIdLists.some((ids) => hasTreasureFlag(ids, 'backpack_plus2'));
  return BACKPACK_BASE_SLOTS + (hasBonus ? BACKPACK_BONUS_QIANKUN : 0);
}

export interface BackpackAddResult {
  backpack: BackpackSlot[];
  overflow: number;
}

export function addItemToBackpack(
  backpack: BackpackSlot[],
  maxSlots: number,
  itemId: string,
  quantity: number,
): BackpackAddResult {
  const limit = getStackLimit(itemId);
  const kind = getItem(itemId)?.kind ?? (TREASURES[itemId] ? 'treasure' : 'relic');
  const next = backpack.map((slot) => ({ ...slot }));
  let remaining = Math.max(0, Math.floor(quantity));

  for (const slot of next) {
    if (remaining <= 0) break;
    if (slot.itemId !== itemId || slot.quantity >= limit) continue;
    const add = Math.min(limit - slot.quantity, remaining);
    slot.quantity += add;
    remaining -= add;
  }

  while (remaining > 0 && next.length < maxSlots) {
    const add = Math.min(limit, remaining);
    next.push({ itemId, kind, quantity: add });
    remaining -= add;
  }

  return { backpack: next, overflow: remaining };
}

export function removeItemFromBackpack(backpack: BackpackSlot[], itemId: string, quantity: number): BackpackAddResult {
  const next = backpack.map((slot) => ({ ...slot })).filter((slot) => slot.quantity > 0);
  let remaining = Math.max(0, Math.floor(quantity));
  for (let index = 0; index < next.length && remaining > 0; index += 1) {
    const slot = next[index];
    if (slot.itemId !== itemId) continue;
    const removed = Math.min(slot.quantity, remaining);
    slot.quantity -= removed;
    remaining -= removed;
  }
  return { backpack: next.filter((slot) => slot.quantity > 0), overflow: remaining };
}

export function countItem(backpack: BackpackSlot[], itemId: string): number {
  return backpack.filter((slot) => slot.itemId === itemId).reduce((sum, slot) => sum + slot.quantity, 0);
}

export function usedSlots(backpack: BackpackSlot[]): number {
  return backpack.filter((slot) => slot.quantity > 0).length;
}
