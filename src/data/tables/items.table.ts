import { ITEM_PRICES, RELIC_VALUES, STACK_LIMITS } from '../../core/constants/economy.constants';
import type { BackpackSlot } from '../../core/types/common.types';

export type ItemKind = BackpackSlot['kind'];

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  stackLimit: number;
  price: number;
  refundValue: number;
  potionEffect?: 'heal' | 'clarity' | 'purge';
}

export const ITEM_LIST: readonly ItemDef[] = [
  { id: 'food', name: '干粮', kind: 'food', stackLimit: STACK_LIMITS.food, price: ITEM_PRICES.food, refundValue: Math.round(ITEM_PRICES.food * 0.4) },
  { id: 'ward_orb', name: '破障珠', kind: 'ward_orb', stackLimit: STACK_LIMITS.ward_orb, price: ITEM_PRICES.ward_orb, refundValue: Math.round(ITEM_PRICES.ward_orb * 0.4) },
  { id: 'potion_heal', name: '回血丹', kind: 'potion', stackLimit: STACK_LIMITS.potion_heal, price: ITEM_PRICES.potion_heal, refundValue: Math.round(ITEM_PRICES.potion_heal * 0.4), potionEffect: 'heal' },
  { id: 'potion_clarity', name: '清心丹', kind: 'potion', stackLimit: STACK_LIMITS.potion_clarity, price: ITEM_PRICES.potion_clarity, refundValue: Math.round(ITEM_PRICES.potion_clarity * 0.4), potionEffect: 'clarity' },
  { id: 'potion_purge', name: '净厄丹', kind: 'potion', stackLimit: STACK_LIMITS.potion_purge, price: ITEM_PRICES.potion_purge, refundValue: Math.round(ITEM_PRICES.potion_purge * 0.4), potionEffect: 'purge' },
  { id: 'relic_jade_fragment', name: '灵玉碎屑', kind: 'relic', stackLimit: STACK_LIMITS.relic_jade_fragment, price: 0, refundValue: RELIC_VALUES.relic_jade_fragment },
  { id: 'relic_ancient_scroll', name: '古宗玉简', kind: 'relic', stackLimit: STACK_LIMITS.relic_ancient_scroll, price: 0, refundValue: RELIC_VALUES.relic_ancient_scroll },
  { id: 'relic_bronze_tripod', name: '青铜灵鼎', kind: 'relic', stackLimit: STACK_LIMITS.relic_bronze_tripod, price: 0, refundValue: RELIC_VALUES.relic_bronze_tripod },
  { id: 'relic_millennium_lingzhi', name: '千年灵芝', kind: 'relic', stackLimit: STACK_LIMITS.relic_millennium_lingzhi, price: 0, refundValue: RELIC_VALUES.relic_millennium_lingzhi },
  { id: 'relic_primeval_jade', name: '太古玄璧', kind: 'relic', stackLimit: STACK_LIMITS.relic_primeval_jade, price: 0, refundValue: RELIC_VALUES.relic_primeval_jade },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(ITEM_LIST.map((item) => [item.id, item]));

export function getItem(id: string): ItemDef | undefined {
  return ITEMS[id];
}

export function getStackLimit(id: string): number {
  return ITEMS[id]?.stackLimit ?? 1;
}
