import type { BackpackSlot, CombatUnit, Disciple, ExpeditionObjectiveType, ExpeditionState, ExpeditionTier } from '../core/types/common.types';
import { FOOD_CHECK_INTERVAL } from '../core/constants/economy.constants';
import { formatSpiritRootLabel, calculateSpiritRoot } from '../modules/stats/SpiritRootCalculator';
import { getMiasmaTier, type MiasmaTier } from '../modules/expedition/MiasmaSystem';
import { canEnterTier, isTierUnlocked } from '../modules/sect/SectManager';
import {
  MEDITATION_ACTIVITY_ORDER,
  getCourtyardRefreshCount,
  getCourtyardRosterCap,
  getDisciplineUnlockedCushions,
  getMeditationUnlockedCushions,
} from '../data/tables/buildings.table';
import { ITEMS } from '../data/tables/items.table';
import { MONSTERS } from '../data/tables/monsters.table';
import { TREASURES } from '../data/tables/treasures.table';
import { SKILLS, sortSkillIdsByApCost } from '../data/tables/skills.table';
import { TIER_LABELS, SPIRIT_ROOT_RANGES } from '../core/constants/taxonomy.constants';
import type { GameStore } from './useGameStore';
import { supplyCartCost } from './slices/expedition.slice';

export const TIER_NAMES: Record<ExpeditionTier, string> = {
  outer: '一档·外围秘境',
  deep: '二档·深处秘境',
  abyss: '三档·渊隙秘境',
  ancient: '终局·太古禁地',
};

export const TIER_LEVEL_TEXT: Record<ExpeditionTier, string> = {
  outer: '炼气期（炼气初期–圆满）',
  deep: '筑基期（筑基初期–圆满）',
  abyss: '金丹–元婴期',
  ancient: '元婴期（满境）',
};

export const TIER_REWARD_TEXT: Record<ExpeditionTier, string> = {
  outer: '900–1,200 灵石 · 随机法宝（黄/玄为主）',
  deep: '1,300–1,800 灵石 · 随机法宝（玄/地为主，小概率天级）',
  abyss: '1,600–2,600 灵石 · 随机法宝（地级为主，较高天级）',
  ancient: '1,800+ / 8,500+ 灵石 · 随机法宝（高概率地/天级）',
};

/** 通关灵石写明（对齐 OBJECTIVE_BONUS_STONES_BY_TIER 悬赏加值） */
export const TIER_STONE_REWARD_TEXT: Record<ExpeditionTier, string> = {
  outer: '900–1,200 灵石（悬赏 +250）',
  deep: '1,300–1,800 灵石（悬赏 +375）',
  abyss: '1,600–2,600 灵石（悬赏 +550）',
  ancient: '2,600–4,500 灵石（悬赏 +750）',
};

/** 通关法宝写明（对齐 TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier].elite 精英必掉权重） */
export const TIER_TREASURE_REWARD_TEXT: Record<ExpeditionTier, string> = {
  outer: '必得 1 件（黄35% / 玄48% / 地16% / 天1%）',
  deep: '必得 1 件（黄12% / 玄46% / 地36% / 天6%）',
  abyss: '必得 1 件（玄28% / 地52% / 天20%）',
  ancient: '必得 1 件（玄10% / 地45% / 天45%）',
};

export const OBJECTIVE_TEXT: Record<ExpeditionObjectiveType, string> = {
  battle_hardened: '击溃 4 场非终局战斗',
  slay_miniboss: '击杀 1 处中段强敌',
  slay_elite: '斩杀终点妖兽',
  explore: '探索 8 处新节点',
  collect_relics: '搜集 2 件宝物并抵达终点',
};

/** 悬赏进度文案（顶栏统一展示） */
export function formatObjectiveProgress(expedition: ExpeditionState): string {
  const nodes = Object.values(expedition.nodes);
  switch (expedition.objectiveType) {
    case 'battle_hardened':
      return `击溃非终局战斗 ${Math.min(4, expedition.clearedCombatCount ?? 0)}/4`;
    case 'slay_miniboss':
      return `击杀中段强敌 ${nodes.some((node) => node.type === 'miniboss' && node.cleared) ? 1 : 0}/1`;
    case 'slay_elite':
      return `斩杀终点妖兽 ${nodes.some((node) => node.type === 'elite' && node.cleared) ? 1 : 0}/1`;
    case 'collect_relics': {
      const chestsCleared = nodes.filter((node) => node.type === 'chest' && node.cleared).length;
      const relicCount = expedition.backpack
        .filter((slot) => slot.kind === 'relic')
        .reduce((sum, slot) => sum + slot.quantity, 0);
      return `搜集宝物 ${Math.min(2, Math.max(chestsCleared, relicCount))}/2 并抵达终点`;
    }
    case 'explore':
    default:
      return `探索新节点 ${Math.min(8, expedition.unlockedNewNodeCount)}/8`;
  }
}

export function selectRoster(state: GameStore): Disciple[] {
  if (!state.save) return [];
  return Object.values(state.save.disciples).filter((disciple) => disciple.status !== 'dead');
}

export function selectRosterCap(state: GameStore): number {
  const level = state.save?.courtyardUpgrades?.rosterCap ?? 0;
  return getCourtyardRosterCap(level);
}

export function selectCourtyardRefreshCount(state: GameStore): number {
  const level = state.save?.courtyardUpgrades?.refreshCount ?? 0;
  return getCourtyardRefreshCount(level);
}

/** 静心观总蒲团数：三动作各自已解锁蒲团之和（1–3 个/动作） */
export function selectMeditationCap(state: GameStore): number {
  const upgrades = state.save?.meditationUpgrades;
  return MEDITATION_ACTIVITY_ORDER.reduce(
    (sum, activity) => sum + getMeditationUnlockedCushions(upgrades?.[activity] ?? 0),
    0,
  );
}

/** 戒律院总蒲团数：自律与戒断各自已解锁蒲团之和（1–3 个/动作） */
export function selectDisciplineCap(state: GameStore): number {
  const expand = state.save?.disciplineUpgrades?.expand ?? 0;
  return getDisciplineUnlockedCushions('self', expand) + getDisciplineUnlockedCushions('abstain', expand);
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

/** 高阶秘境解锁条件的明确进度文案（outer 恒为已开启） */
export function unlockConditionText(state: GameStore, tier: ExpeditionTier): string {
  if (tier === 'outer') return '已开启';
  const previous: Record<ExpeditionTier, ExpeditionTier> = { outer: 'outer', deep: 'outer', abyss: 'deep', ancient: 'abyss' };
  const done = state.save ? state.save.completedRunsByTier[previous[tier]] ?? 0 : 0;
  const count = Math.min(done, 2);
  if (tier === 'deep') return `外围通关 ${count}/2 解锁`;
  if (tier === 'abyss') return `深处通关 ${count}/2 解锁`;
  return `渊隙通关 ${count}/2 解锁`;
}

export function prepPartyLegal(state: GameStore): boolean {
  if (!state.save) return false;
  const { partyIds, tier } = state.prep;
  if (partyIds.length < 1 || partyIds.length > 4) return false;
  if (!tierUnlocked(state, tier)) return false;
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
  return sortSkillIdsByApCost(
    Object.keys(unit.skillCooldowns).filter((id) => SKILLS[id]),
    state.combat?.skillLevelsByUnit?.[unit.unitId],
  ).slice(0, 4);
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
  if (!expedition) return FOOD_CHECK_INTERVAL;
  return FOOD_CHECK_INTERVAL - (expedition.unlockedNewNodeCount % FOOD_CHECK_INTERVAL);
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
