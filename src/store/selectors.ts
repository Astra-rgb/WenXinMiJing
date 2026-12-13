import type { BackpackSlot, CombatUnit, Disciple, ExpeditionTier } from '../core/types/common.types';
import { formatSpiritRootLabel, calculateSpiritRoot } from '../modules/stats/SpiritRootCalculator';
import { getMiasmaTier, type MiasmaTier } from '../modules/expedition/MiasmaSystem';
import { canEnterTier, isTierUnlocked } from '../modules/sect/SectManager';
import { COURTYARD_DISCIPLE_CAPS, MEDITATION_CUSHIONS, DISCIPLINE_COURTYARDS } from '../data/tables/buildings.table';
import { ITEMS } from '../data/tables/items.table';
import { MONSTERS } from '../data/tables/monsters.table';
import { TREASURES } from '../data/tables/treasures.table';
import { SKILLS } from '../data/tables/skills.table';
import { TIER_LABELS, SPIRIT_ROOT_RANGES } from '../core/constants/taxonomy.constants';
import type { GameStore } from './useGameStore';
import { supplyCartCost } from './slices/expedition.slice';

export const TIER_NAMES: Record<ExpeditionTier, string> = {
  outer: '一档·外围秘境',
  deep: '二档·深处秘境',
  abyss: '三档·绝地秘境',
  ancient: '终局·太古禁地',
};

export const TIER_LEVEL_TEXT: Record<ExpeditionTier, string> = {
  outer: 'Lv.1–2',
  deep: 'Lv.3–4',
  abyss: 'Lv.5–6',
  ancient: 'Lv.6（满级）',
};

export const TIER_REWARD_TEXT: Record<ExpeditionTier, string> = {
  outer: '900–1200 灵石',
  deep: '1,300–1,800 灵石',
  abyss: '1,600–2,600 灵石',
  ancient: '1,800+ / 8,500+（含天级法宝）',
};

export const OBJECTIVE_TEXT: Record<'explore' | 'slay_elite' | 'collect_relics', string> = {
  explore: '探索 10 处新节点',
  slay_elite: '斩杀碎石魔猿 (0/1)',
  collect_relics: '搜集 2 件宝物并抵达终点',
};

export function selectRoster(state: GameStore): Disciple[] {
  if (!state.save) return [];
  return Object.values(state.save.disciples);
}

export function selectRosterCap(state: GameStore): number {
  const level = state.save?.buildings.courtyard ?? 1;
  return COURTYARD_DISCIPLE_CAPS[Math.min(level - 1, COURTYARD_DISCIPLE_CAPS.length - 1)];
}

export function selectMeditationCap(state: GameStore): number {
  const level = state.save?.buildings.meditation ?? 1;
  return MEDITATION_CUSHIONS[Math.min(level - 1, MEDITATION_CUSHIONS.length - 1)];
}

export function selectDisciplineCap(state: GameStore): number {
  const level = state.save?.buildings.discipline ?? 1;
  return DISCIPLINE_COURTYARDS[Math.min(level - 1, DISCIPLINE_COURTYARDS.length - 1)];
}

export function spiritRootLabelOf(disciple: Disciple): string {
  return formatSpiritRootLabel(disciple.element, disciple.spiritRootValue);
}

/** 敌方显示名：只走怪物表中文名，界面绝不暴露内部 id */
export function monsterNameOf(sourceId: string): string {
  return MONSTERS[sourceId]?.name ?? '外域邪物';
}

export function spiritRootTierOf(disciple: Disciple): keyof typeof TIER_LABELS {
  return calculateSpiritRoot(disciple.spiritRootValue).tier;
}

export function tierUnlocked(state: GameStore, tier: ExpeditionTier): boolean {
  return state.save ? isTierUnlocked(state.save, tier) : tier === 'outer';
}

export function unlockProgress(state: GameStore, tier: ExpeditionTier): string {
  if (!state.save) return '0/2';
  if (tier === 'outer') return '已开启';
  const previous: Record<ExpeditionTier, ExpeditionTier> = { outer: 'outer', deep: 'outer', abyss: 'deep', ancient: 'abyss' };
  return `${Math.min(state.save.completedRunsByTier[previous[tier]], 2)}/2`;
}

export function prepPartyLegal(state: GameStore): boolean {
  if (!state.save) return false;
  const { partyIds, tier } = state.prep;
  if (partyIds.length < 1 || partyIds.length > 4) return false;
  return canEnterTier(state.save, tier, partyIds);
}

export function prepIllegalIds(state: GameStore): string[] {
  if (!state.save) return [];
  return state.prep.partyIds.filter((id) => !canEnterTier(state.save as NonNullable<GameStore['save']>, state.prep.tier, [id]));
}

export function prepSupplyCost(state: GameStore): number {
  return supplyCartCost(state.prep.supplies);
}

export function previewBackpack(state: GameStore): BackpackSlot[] {
  const slots: BackpackSlot[] = [];
  for (const [itemId, quantity] of Object.entries(state.prep.supplies)) {
    const item = ITEMS[itemId];
    if (!item || quantity <= 0) continue;
    let remaining = quantity;
    while (remaining > 0 && slots.length < 40) {
      const add = Math.min(item.stackLimit, remaining);
      slots.push({ itemId, kind: item.kind, quantity: add });
      remaining -= add;
    }
  }
  return slots;
}

export function activeUnit(state: GameStore): CombatUnit | undefined {
  const combat = state.combat;
  if (!combat?.activeUnitId) return undefined;
  return combat.units.find((unit) => unit.unitId === combat.activeUnitId);
}

export function activeUnitSkillIds(state: GameStore): string[] {
  const unit = activeUnit(state);
  if (!unit) return [];
  return Object.keys(unit.skillCooldowns).filter((id) => SKILLS[id]).slice(0, 4);
}

export function battleMiasmaTier(state: GameStore): MiasmaTier {
  return getMiasmaTier(state.combat?.miasma ?? state.save?.activeExpedition?.miasma ?? 0);
}

export function expeditionMiasma(state: GameStore): number {
  return state.save?.activeExpedition?.miasma ?? 0;
}

export function expeditionMiasmaTier(state: GameStore): MiasmaTier {
  return getMiasmaTier(expeditionMiasma(state));
}

export function nextMiasmaTierPreview(value: number): { tier: MiasmaTier; threshold: number } {
  const nextValue = Math.min(100, value + 12);
  const tier = getMiasmaTier(nextValue);
  return { tier, threshold: tier.min };
}

export function foodCheckCountdown(state: GameStore): number {
  const expedition = state.save?.activeExpedition;
  if (!expedition) return 4;
  return 4 - (expedition.unlockedNewNodeCount % 4);
}

export function treasureName(id: string): string {
  return TREASURES[id]?.name ?? id;
}

export function itemName(id: string): string {
  return ITEMS[id]?.name ?? treasureName(id);
}

export function itemSlotLabel(slot: BackpackSlot): string {
  const item = ITEMS[slot.itemId];
  const name = item?.name ?? treasureName(slot.itemId);
  return `${name} ×${slot.quantity}`;
}

export function supplyShelf(state: GameStore): { itemId: string; name: string; price: number; stack: number; quantity: number }[] {
  return ['food', 'ward_orb', 'potion_heal', 'potion_clarity', 'potion_purge'].map((itemId) => {
    const item = ITEMS[itemId];
    return {
      itemId,
      name: item.name,
      price: item.price,
      stack: item.stackLimit,
      quantity: state.prep.supplies[itemId] ?? 0,
    };
  });
}

export function tierRangeLabel(tier: keyof typeof SPIRIT_ROOT_RANGES): string {
  return TIER_LABELS[tier];
}
