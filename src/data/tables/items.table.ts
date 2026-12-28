import {
  FOOD_CHECK_INTERVAL,
  FOOD_PER_DISCIPLE_PER_CHECK,
  ITEM_PRICES,
  REFUND_RATE,
  RELIC_VALUES,
  STACK_LIMITS,
  WARD_ORB_MIASMA_REDUCTION,
} from '../../core/constants/economy.constants';
import { POTION_AP_COST, POTION_COOLDOWN } from '../../core/constants/combat.constants';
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
  effectBrief?: string;
  effectDetail?: string;
}

const REFUND_PERCENT = Math.round(REFUND_RATE * 100);
const POTION_SUFFIX = `（耗 ${POTION_AP_COST} 灵气，调息 ${POTION_COOLDOWN} 回合）`;

export const ITEM_LIST: readonly ItemDef[] = [
  { id: 'food', name: '干粮', kind: 'food', stackLimit: STACK_LIMITS.food, price: ITEM_PRICES.food, refundValue: Math.round(ITEM_PRICES.food * REFUND_RATE), effectBrief: `每 ${FOOD_CHECK_INTERVAL} 步充饥回血`, effectDetail: `每 ${FOOD_CHECK_INTERVAL} 个新节点每人消耗 ${FOOD_PER_DISCIPLE_PER_CHECK} 份（序章与终点首领节点豁免），未用完返程按 ${REFUND_PERCENT}% 回收` },
  { id: 'ward_orb', name: '破障珠', kind: 'ward_orb', stackLimit: STACK_LIMITS.ward_orb, price: ITEM_PRICES.ward_orb, refundValue: Math.round(ITEM_PRICES.ward_orb * REFUND_RATE), effectBrief: `降低迷障 ${WARD_ORB_MIASMA_REDUCTION} 点`, effectDetail: `秘境舆图或战斗中使用：降低迷障 ${WARD_ORB_MIASMA_REDUCTION} 点（战斗中不耗灵气、不结束回合）` },
  { id: 'potion_heal', name: '回春丹', kind: 'potion', stackLimit: STACK_LIMITS.potion_heal, price: ITEM_PRICES.potion_heal, refundValue: Math.round(ITEM_PRICES.potion_heal * REFUND_RATE), potionEffect: 'heal', effectBrief: '回复 25% 生命', effectDetail: `战斗中服用：回复目标 25% 最大生命${POTION_SUFFIX}` },
  { id: 'potion_clarity', name: '清心丹', kind: 'potion', stackLimit: STACK_LIMITS.potion_clarity, price: ITEM_PRICES.potion_clarity, refundValue: Math.round(ITEM_PRICES.potion_clarity * REFUND_RATE), potionEffect: 'clarity', effectBrief: '回复 35 点道心', effectDetail: `战斗中服用：回复目标 35 点道心${POTION_SUFFIX}` },
  { id: 'potion_purge', name: '净厄丹', kind: 'potion', stackLimit: STACK_LIMITS.potion_purge, price: ITEM_PRICES.potion_purge, refundValue: Math.round(ITEM_PRICES.potion_purge * REFUND_RATE), potionEffect: 'purge', effectBrief: '净化全部负面状态', effectDetail: `战斗中服用：净化目标全部负面状态${POTION_SUFFIX}` },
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
