import { ELEMENTS } from '../../core/constants/combat.constants';
import {
  getObjectiveBonusStones,
  MINIBOSS_BASE_EXP,
  OBJECTIVE_EXP_BONUS_RATIO,
  OUTER_MAX_DISCIPLE_LEVEL,
  REFUND_RATE,
  TIER_CLEAR_COUNT_TO_UNLOCK,
  TIER_EXP_MULTIPLIERS,
} from '../../core/constants/economy.constants';
import { TRAIT_TIER_WEIGHTS_RETURN } from '../../core/constants/taxonomy.constants';
import type { Disciple, ElementType, EngineResult, GameEvent } from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { clamp } from '../../core/utils/math';
import { randomPick, weightedPick } from '../../core/utils/rng';
import { ITEMS } from '../../data/tables/items.table';
import {
  getCourtyardQualityWeights,
  getCourtyardRefreshCount,
  getMeditationRecovery,
} from '../../data/tables/buildings.table';
import { TRAIT_LIST, type TraitPolarity } from '../../data/tables/traits.table';
import { createDisciple } from '../disciples/DiscipleFactory';
import { applyDiscipleExperience } from '../disciples/RealmSystem';
import { syncDisciplePanel } from '../stats/AttributeAggregator';
import { pickObjectiveBonusTreasure } from '../items/LootGenerator';
import { recordFallenDisciples } from './MemorialService';
import { syncUnlockedBuildings } from '../quest/QuestSystem';
import { rollTierRewards } from './SectManager';

export const EXP_THRESHOLDS = [100, 260, 500, 850, 1350] as const;

export function getDiscipleExpProgress(level: number, exp: number): { current: number; max: number; isMax: boolean } {
  if (level >= 6) {
    const cap = EXP_THRESHOLDS[EXP_THRESHOLDS.length - 1];
    return { current: cap, max: cap, isMax: true };
  }
  const prev = level <= 1 ? 0 : EXP_THRESHOLDS[level - 2];
  const next = EXP_THRESHOLDS[level - 1];
  return {
    current: Math.max(0, Math.min(next - prev, exp - prev)),
    max: Math.max(1, next - prev),
    isMax: false,
  };
}

function cloneSave(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    meditationUpgrades: {
      sit: save.meditationUpgrades?.sit ?? 0,
      tea: save.meditationUpgrades?.tea ?? 0,
      inquire: save.meditationUpgrades?.inquire ?? 0,
    },
    disciplineUpgrades: {
      selfDiscount: save.disciplineUpgrades?.selfDiscount ?? 0,
      abstainDiscount: save.disciplineUpgrades?.abstainDiscount ?? 0,
      expand: save.disciplineUpgrades?.expand ?? 0,
    },
    forgeUpgrades: {
      spiritDiscount: save.forgeUpgrades?.spiritDiscount ?? 0,
      hpDiscount: save.forgeUpgrades?.hpDiscount ?? 0,
    },
    libraryUpgrades: {
      learnDiscount: save.libraryUpgrades?.learnDiscount ?? 0,
      upgradeDiscount: save.libraryUpgrades?.upgradeDiscount ?? 0,
    },
    courtyardUpgrades: {
      refreshCount: save.courtyardUpgrades?.refreshCount ?? 0,
      rosterCap: save.courtyardUpgrades?.rosterCap ?? 0,
      highTierRate: save.courtyardUpgrades?.highTierRate ?? 0,
    },
    disciples: Object.fromEntries(
      Object.entries(save.disciples).map(([id, disciple]) => [id, {
        ...disciple,
        positiveTraits: disciple.positiveTraits.slice(),
        negativeTraits: disciple.negativeTraits.slice(),
        treasureIds: disciple.treasureIds.slice(),
        ...(disciple.realmPerks ? { realmPerks: disciple.realmPerks.slice() } : {}),
      }]),
    ),
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
    ...(save.questProgress
      ? {
          questProgress: {
            claimedIds: save.questProgress.claimedIds.slice(),
            ...(save.questProgress.seenVolumes ? { seenVolumes: save.questProgress.seenVolumes.slice() } : {}),
            ...(save.questProgress.sealTitleEarned ? { sealTitleEarned: save.questProgress.sealTitleEarned } : {}),
          },
        }
      : {}),
    ...(save.unlockedBuildings ? { unlockedBuildings: save.unlockedBuildings.slice() } : {}),
    ...(save.endingSeen !== undefined ? { endingSeen: save.endingSeen } : {}),
    ...(save.eventsResolvedCount !== undefined ? { eventsResolvedCount: save.eventsResolvedCount } : {}),
    ...(save.activeLegacyWillId !== undefined ? { activeLegacyWillId: save.activeLegacyWillId } : {}),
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
    ...(save.activeExpedition
      ? {
          activeExpedition: {
            ...save.activeExpedition,
            ...(save.activeExpedition.rescuedDisciples
              ? {
                  rescuedDisciples: save.activeExpedition.rescuedDisciples.map((rescued) => ({
                    ...rescued,
                    positiveTraits: rescued.positiveTraits.slice(),
                    negativeTraits: rescued.negativeTraits.slice(),
                    treasureIds: rescued.treasureIds.slice(),
                  })),
                }
              : {}),
          },
        }
      : {}),
  };
}

function grantExperience(
  disciple: Disciple,
  exp: number,
  maxLevel = 6,
  allowBreakthroughCap = true,
): void {
  applyDiscipleExperience(disciple, exp, { maxLevel, allowBreakthroughCap });
  // 与属性聚合器保持一致，避免逐级 *1.1 与动态加成叠加产生面板漂移
  Object.assign(disciple, syncDisciplePanel(disciple));
}

function grantTrait(
  disciple: Disciple,
  polarity: TraitPolarity,
  rngState: number,
): { rngState: number; gained: SettlementTraitItem | null } {
  const tierPick = weightedPick(
    rngState,
    [1, 2, 3, 4].map((tier) => ({ value: tier, weight: TRAIT_TIER_WEIGHTS_RETURN[tier - 1] })),
  );
  rngState = tierPick.rngState;
  const pool = TRAIT_LIST.filter((trait) => trait.polarity === polarity && trait.tier === tierPick.value);
  const picked = randomPick(rngState, pool);
  rngState = picked.rngState;
  if (!picked.value) return { rngState, gained: null };
  const slots = polarity === 'positive' ? disciple.positiveTraits : disciple.negativeTraits;
  if (slots.length >= 5) {
    const replaceable = slots.findIndex((slot) => !slot.locked);
    if (replaceable < 0) return { rngState, gained: null };
    const replacedTraitId = slots[replaceable].id;
    slots[replaceable] = { id: picked.value.id, locked: false };
    return { rngState, gained: { traitId: picked.value.id, polarity, replacedTraitId } };
  }
  if (slots.some((slot) => slot.id === picked.value!.id)) return { rngState, gained: null };
  slots.push({ id: picked.value.id, locked: false });
  return { rngState, gained: { traitId: picked.value.id, polarity } };
}

export interface SettlementTraitItem {
  traitId: string;
  polarity: TraitPolarity;
  replacedTraitId?: string;
}

export interface SettlementTraitGain {
  discipleId: string;
  discipleName: string;
  element: ElementType;
  daoHeart: number;
  traits: SettlementTraitItem[];
}

/** 结算弹窗展示的「本趟陨落先贤」摘要（仅统计本趟阵亡者，不含历史先贤） */
export interface SettlementFallenSummary {
  discipleId: string;
  name: string;
  element: ElementType;
  levelAtDeath: number;
  hasLegacyScroll: boolean;
  legacyWillName?: string;
  highTierEligible: boolean;
}

export function settleExpedition(save: GameSave, outcome: 'victory' | 'retreat' | 'wipe'): EngineResult<GameSave> {
  const events: GameEvent[] = [];
  let nextSave = cloneSave(save);
  let rng = save.rngSeed >>> 0;
  const expedition = save.activeExpedition;
  const isTutorialRun = expedition?.isTutorial === true;
  // 结算兜底：补录任何在战斗同步阶段漏记的非教学局阵亡弟子（已入碑者按 discipleId 去重）
  const newlyRecordedFallenIds: string[] = [];
  if (expedition && !isTutorialRun) {
    const existingMemorialDiscipleIds = new Set((nextSave.memorials ?? []).map((record) => record.discipleId));
    const deadIds = Object.values(nextSave.disciples)
      .filter((disciple) => disciple.status === 'dead' && !existingMemorialDiscipleIds.has(disciple.id))
      .map((disciple) => disciple.id);
    if (deadIds.length > 0) {
      nextSave = recordFallenDisciples(nextSave, deadIds, {
        deathTier: expedition.tier,
        deathTurn: 0,
        isTutorial: false,
      });
      newlyRecordedFallenIds.push(...deadIds);
    }
  }
  // 本趟陨落先贤摘要：仅取本趟阵亡 id（战斗同步精确记录 + 结算兜底补录），绝不复用历史先贤
  const fallenIdSet = new Set<string>([...(expedition?.fallenDiscipleIds ?? []), ...newlyRecordedFallenIds]);
  const memorialByDisciple = new Map((nextSave.memorials ?? []).map((record) => [record.discipleId, record]));
  const fallenMemorials: SettlementFallenSummary[] = [];
  for (const discipleId of fallenIdSet) {
    const record = memorialByDisciple.get(discipleId);
    if (!record) continue;
    fallenMemorials.push({
      discipleId: record.discipleId,
      name: record.name,
      element: record.element,
      levelAtDeath: record.levelAtDeath,
      hasLegacyScroll: Boolean(record.legacyScroll),
      ...(record.legacyWill ? { legacyWillName: record.legacyWill.name } : {}),
      highTierEligible: record.highTierEligible,
    });
  }
  let settlementValue = 0;
  let objectiveCompleted = false;
  let objectiveBonusStones = 0;
  let clearRewardStones = 0;
  let clearRewardTreasureId: string | undefined;
  let objectiveExpBonusPct: number | undefined;
  let objectiveRewardTreasureId: string | undefined;
  const penaltyFreeRetreat = outcome === 'retreat' && Boolean(expedition?.objectiveCompleted);

  if (expedition) {
    const nodes = Object.values(expedition.nodes);
    const battlesCleared = nodes.filter((node) => node.type === 'battle' && node.cleared).length;
    const minibossCleared = nodes.filter((node) => node.type === 'miniboss' && node.cleared).length;
    const eliteCleared = nodes.filter((node) => node.type === 'elite' && node.cleared).length;
    const rawExp = Math.round(
      (battlesCleared * 40 + minibossCleared * MINIBOSS_BASE_EXP + eliteCleared * 65) * TIER_EXP_MULTIPLIERS[expedition.tier],
    );
    let exp = outcome === 'victory' || penaltyFreeRetreat ? rawExp : Math.round(rawExp * 0.4);
    objectiveCompleted = outcome !== 'wipe' && expedition.objectiveCompleted;
    if (objectiveCompleted && expedition.objectiveType === 'battle_hardened') {
      exp = Math.round(exp * (1 + OBJECTIVE_EXP_BONUS_RATIO));
      objectiveExpBonusPct = Math.round(OBJECTIVE_EXP_BONUS_RATIO * 100);
    }
    const cappedOuter = expedition.tier === 'outer'
      && outcome !== 'victory'
      && nextSave.completedRunsByTier.outer < TIER_CLEAR_COUNT_TO_UNLOCK;
    const party = expedition.partyOrder.map((id) => nextSave.disciples[id]).filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead' && disciple.level < 6);
    if (party.length > 0) {
      const perDisciple = Math.floor(exp / party.length);
      if (isTutorialRun && outcome === 'victory') {
        // 教学局保底：参战存活弟子每人至少 +120 经验（保证升至 Lv.2，不触及筑基瓶颈）
        for (const disciple of party) {
          grantExperience(disciple, Math.max(120, perDisciple), OUTER_MAX_DISCIPLE_LEVEL, false);
        }
      } else {
        for (const disciple of party) {
          grantExperience(disciple, perDisciple, cappedOuter ? OUTER_MAX_DISCIPLE_LEVEL : 6, !cappedOuter);
        }
      }
    }

    // 非教学局胜利或无损撤回：参战存活弟子历战次数 +1（防刷死传承依据）
    if (!isTutorialRun && (outcome === 'victory' || penaltyFreeRetreat)) {
      const survivors = expedition.partyOrder
        .map((id) => nextSave.disciples[id])
        .filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead');
      for (const disciple of survivors) {
        disciple.expeditionsCompleted = (disciple.expeditionsCompleted ?? 0) + 1;
      }
    }

    objectiveBonusStones = objectiveCompleted ? getObjectiveBonusStones(expedition.tier, expedition.objectiveType) : 0;
    if (objectiveCompleted && expedition.objectiveType === 'slay_miniboss') {
      if (expedition.objectiveRewardTreasureId) {
        objectiveRewardTreasureId = expedition.objectiveRewardTreasureId;
      } else {
        const picked = pickObjectiveBonusTreasure(rng, expedition.tier);
        rng = picked.rngState;
        objectiveRewardTreasureId = picked.value ?? undefined;
      }
    }
    if (outcome === 'victory') {
      clearRewardStones = Math.max(0, expedition.clearRewardStones ?? 0);
      clearRewardTreasureId = expedition.clearRewardTreasureId;
    }
    // P0-5：团灭没收本趟所有收益（灵石、行囊法宝/补给折现、悬赏与通关灵石，行囊法宝不入库）
    if (outcome !== 'wipe') {
      let refunded = 0;
      for (const slot of expedition.backpack) {
        // 非团灭结算：行囊内法宝正式归入宗门宝库
        if (slot.kind === 'treasure') {
          nextSave.inventoryTreasureIds.push(slot.itemId);
          continue;
        }
        const item = ITEMS[slot.itemId];
        if (!item) continue;
        refunded += slot.kind === 'relic'
          ? item.refundValue * slot.quantity
          : Math.round(item.price * REFUND_RATE) * slot.quantity;
      }
      if (objectiveRewardTreasureId) nextSave.inventoryTreasureIds.push(objectiveRewardTreasureId);
      settlementValue = refunded + expedition.earnedSpiritStones + objectiveBonusStones + clearRewardStones;
      nextSave.spiritStones += settlementValue;
    }
    if (!isTutorialRun) nextSave.completedRunsByTier[expedition.tier] += outcome === 'victory' ? 1 : 0;
  }

  for (const disciple of Object.values(nextSave.disciples)) {
    const inParty = expedition ? expedition.partyOrder.includes(disciple.id) : false;
    // GDD 7.4：非战斗撤回宗门，参战小队道心 -50，且最低只扣至蒙尘（-100）；悬赏已达成无损返宗不扣
    if (outcome === 'retreat' && !penaltyFreeRetreat && inParty && disciple.status !== 'dead') {
      disciple.daoHeart = Math.max(-100, disciple.daoHeart - 50);
    }
    if (disciple.status === 'meditating') {
      // 按弟子所处的静心观动作与其独立等级结算道心恢复，结束后清空动作与槽位
      const activity = disciple.meditationActivity ?? 'sit';
      const level = nextSave.meditationUpgrades?.[activity] ?? 0;
      const recovery = getMeditationRecovery(activity, level);
      disciple.daoHeart = Math.min(0, disciple.daoHeart + recovery);
      disciple.status = 'idle';
      delete disciple.meditationActivity;
      delete disciple.meditationSlotIndex;
    }
    if (disciple.status === 'disciplining') {
      // 性格的消除/固化已在 assignDiscipline 中按目标执行，结算阶段只结束受戒状态并释放蒲团
      disciple.status = 'idle';
      delete disciple.disciplineActivity;
      delete disciple.disciplineSlotIndex;
    }
    disciple.recoveryTurnsLeft = Math.max(0, disciple.recoveryTurnsLeft - 1);
  }

  // 新手教学局：凯旋保底轻度道心损耗并推进解锁巡礼；战败/撤回不死人、满血复活并重置到出征步以便重开试炼
  if (isTutorialRun) {
    if (outcome === 'victory') {
      const livingParty = (expedition?.partyOrder ?? [])
        .map((id) => nextSave.disciples[id])
        .filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead');
      if (livingParty.length > 0 && livingParty.every((disciple) => disciple.daoHeart >= 0)) {
        const first = livingParty[0];
        first.daoHeart = Math.max(-99, first.daoHeart - 25);
      }
      nextSave.tutorial = { active: true, skipped: false, step: 'prologue_seal_outro', unlockTourIndex: 0 };
    } else {
      for (const disciple of Object.values(nextSave.disciples)) {
        disciple.status = 'idle';
        disciple.hp = disciple.maxHp;
      }
      nextSave.tutorial = { active: true, skipped: false, step: 'prologue_battle_1', unlockTourIndex: 0 };
    }
  }

  // 胜利翻牌：仅参战且未阵亡弟子（无秘境时兜底全部存活弟子），逐人记录本趟获得的性格
  const traitGains: SettlementTraitGain[] = [];
  if (outcome === 'victory') {
    const eligible: Disciple[] = expedition
      ? expedition.partyOrder
          .map((id) => nextSave.disciples[id])
          .filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead')
      : Object.values(nextSave.disciples).filter((disciple) => disciple.status !== 'dead');
    for (const disciple of eligible) {
      const traits: SettlementTraitItem[] = [];
      const applyPick = (polarity: TraitPolarity): void => {
        const granted = grantTrait(disciple, polarity, rng);
        rng = granted.rngState;
        if (granted.gained) traits.push(granted.gained);
      };
      if (disciple.daoHeart <= -100) applyPick('negative');
      else if (disciple.daoHeart >= 100) applyPick('positive');
      else {
        applyPick('positive');
        applyPick('negative');
      }
      if (traits.length > 0) {
        traitGains.push({
          discipleId: disciple.id,
          discipleName: disciple.name,
          element: disciple.element,
          daoHeart: disciple.daoHeart,
          traits,
        });
      }
    }
  }
  // 返回宗门（营地）自动回满气血：所有存活弟子在升级与性格加成落定后统一同步面板并回满至最终气血上限，阵亡弟子不复活
  for (const disciple of Object.values(nextSave.disciples)) {
    if (disciple.status === 'dead') continue;
    Object.assign(disciple, syncDisciplePanel(disciple, { fullHeal: true }));
  }

  nextSave.turnCount += 1;
  const unlockSync = syncUnlockedBuildings(nextSave);
  if (unlockSync.newlyUnlocked.length > 0) nextSave = unlockSync.nextSave;
  if (expedition) {
    events.push({
      type: 'SETTLEMENT',
      value: settlementValue,
      data: {
        outcome,
        traitGains,
        objectiveCompleted,
        objectiveBonusStones,
        clearRewardStones,
        clearRewardTreasureId,
        penaltyFreeRetreat,
        ...(objectiveExpBonusPct !== undefined ? { objectiveExpBonusPct } : {}),
        ...(objectiveRewardTreasureId ? { objectiveRewardTreasureId } : {}),
        ...(fallenMemorials.length > 0 ? { fallenMemorials } : {}),
        ...(unlockSync.newlyUnlocked.length > 0 ? { newlyUnlockedBuildings: unlockSync.newlyUnlocked } : {}),
      },
    });
  } else if (traitGains.length > 0) {
    events.push({
      type: 'SETTLEMENT',
      value: 0,
      data: {
        outcome,
        traitGains,
        ...(unlockSync.newlyUnlocked.length > 0 ? { newlyUnlockedBuildings: unlockSync.newlyUnlocked } : {}),
      },
    });
  }

  nextSave.activeExpedition = null;
  nextSave.recruitPool = [];
  const refreshCount = getCourtyardRefreshCount(nextSave.courtyardUpgrades.refreshCount);
  const tierWeights = getCourtyardQualityWeights(nextSave.courtyardUpgrades.highTierRate);
  for (let index = 0; index < refreshCount; index += 1) {
    const elemPick = randomPick(rng, ELEMENTS);
    rng = elemPick.rngState;
    const element = elemPick.value ?? ELEMENTS[index % ELEMENTS.length];
    const created = createDisciple(element, rng, { tierWeights });
    rng = created.rngState;
    nextSave.recruitPool.push(created.nextState);
  }
  // 奇遇「散修求救」获救的散修：非团灭结算后置顶保留在前院待选池（团灭没收）
  if (outcome !== 'wipe' && expedition?.rescuedDisciples?.length) {
    nextSave.recruitPool = [...expedition.rescuedDisciples.map((rescued) => ({ ...rescued })), ...nextSave.recruitPool];
  }
  nextSave.rngSeed = rng >>> 0;
  // 轮次推进后自动刷新下一轮各档确定性通关奖励
  nextSave.tierRewards = rollTierRewards(nextSave.rngSeed, nextSave.turnCount);
  return { nextState: nextSave, events, rngState: rng };
}

export function totalDaoHeartOfParty(save: GameSave, ids: string[]): number {
  return ids.reduce((sum, id) => sum + clamp(save.disciples[id]?.daoHeart ?? 0, -200, 200), 0);
}
