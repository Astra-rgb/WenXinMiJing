import { DAO_HEART_MAX, DAO_HEART_MIN } from '../../core/constants/combat.constants';
import type {
  BreakthroughMode,
  BreakthroughStage,
  Disciple,
  GameEvent,
  QualityTier,
  RealmId,
  RealmPerkId,
} from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { clamp } from '../../core/utils/math';
import { randomChance, randomInt } from '../../core/utils/rng';
import { TREASURE_TIER_BY_ID, getTreasure } from '../../data/tables/treasures.table';
import { calculateSpiritRoot } from '../stats/SpiritRootCalculator';
import { syncDisciplePanel } from '../stats/AttributeAggregator';
import { EXP_THRESHOLDS } from '../sect/SettlementService';

export interface BreakthroughStageConfig {
  stage: BreakthroughStage;
  fromLevel: 2 | 4 | 5;
  toLevel: 3 | 5 | 6;
  targetRealmName: string;
  stableCost: number;
  washCost: number;
  tribulationCost: number;
  perkId: RealmPerkId;
}

export interface RealmPerkDef {
  id: RealmPerkId;
  stage: BreakthroughStage;
  name: string;
  effectText: string;
}

/** Lv.1–6 修仙境界名（全仓弟子等级展示唯一数据源） */
export const REALM_STAGE_NAMES: Record<number, string> = {
  1: '炼气初期',
  2: '炼气圆满',
  3: '筑基初期',
  4: '筑基圆满',
  5: '金丹期',
  6: '元婴期',
};

/** 洗髓灵根按法宝品阶投掷的灵根值区间（只会升不会降） */
export const WASH_SPIRIT_ROOT_RANGES: Record<QualityTier, { min: number; max: number }> = {
  huang: { min: 25, max: 35 },
  xuan: { min: 45, max: 65 },
  di: { min: 70, max: 88 },
  tian: { min: 90, max: 100 },
};

const QUALITY_RANK: Record<QualityTier, number> = {
  huang: 0,
  xuan: 1,
  di: 2,
  tian: 3,
};

const TRIBULATION_BASE_RATE = 0.65;
const TRIBULATION_LUCK_BONUS = 0.2;
const TRIBULATION_CLEAR_DAO_BONUS = 0.1;
const TRIBULATION_RATE_CAP = 0.95;
const TRIBULATION_FAIL_DAO_HEART_DELTA = -60;
const TRIBULATION_FAIL_EXP_RATIO = 0.8;
const AFTERSHOCK_TRAIT_ID = 'neg_tribulation_aftershock';

/** 破境命格表（问心雷劫成功觉醒） */
export const REALM_PERKS: Record<RealmPerkId, RealmPerkDef> = {
  perk_foundation_ap_max: {
    id: 'perk_foundation_ap_max',
    stage: 'foundation',
    name: '紫府初开',
    effectText: '破境命格：灵气上限 +1',
  },
  perk_golden_core_dao_guard: {
    id: 'perk_golden_core_dao_guard',
    stage: 'golden_core',
    name: '金丹护心',
    effectText: '破境命格：道心受损 -15%',
  },
  perk_nascent_soul_body: {
    id: 'perk_nascent_soul_body',
    stage: 'nascent_soul',
    name: '元婴道体',
    effectText: '破境命格：濒死抗性 +12，开局获得 20% 最大生命护盾',
  },
};

export const REALM_PERK_LIST: readonly RealmPerkDef[] = [
  REALM_PERKS.perk_foundation_ap_max,
  REALM_PERKS.perk_golden_core_dao_guard,
  REALM_PERKS.perk_nascent_soul_body,
];

const BREAKTHROUGH_CONFIGS: Record<BreakthroughStage, BreakthroughStageConfig> = {
  foundation: {
    stage: 'foundation',
    fromLevel: 2,
    toLevel: 3,
    targetRealmName: REALM_STAGE_NAMES[3],
    stableCost: 800,
    washCost: 800,
    tribulationCost: 250,
    perkId: 'perk_foundation_ap_max',
  },
  golden_core: {
    stage: 'golden_core',
    fromLevel: 4,
    toLevel: 5,
    targetRealmName: REALM_STAGE_NAMES[5],
    stableCost: 2200,
    washCost: 2200,
    tribulationCost: 700,
    perkId: 'perk_golden_core_dao_guard',
  },
  nascent_soul: {
    stage: 'nascent_soul',
    fromLevel: 5,
    toLevel: 6,
    targetRealmName: REALM_STAGE_NAMES[6],
    stableCost: 5000,
    washCost: 5000,
    tribulationCost: 1600,
    perkId: 'perk_nascent_soul_body',
  },
};

export const BREAKTHROUGH_STAGE_CONFIGS: Record<BreakthroughStage, BreakthroughStageConfig> = BREAKTHROUGH_CONFIGS;

export function getRealmId(level: number): RealmId {
  const lv = clamp(Math.round(Number.isFinite(level) ? level : 1), 1, 6);
  if (lv <= 2) return 'qi_refining';
  if (lv <= 4) return 'foundation';
  if (lv === 5) return 'golden_core';
  return 'nascent_soul';
}

export function formatRealmName(level: number): string {
  const lv = clamp(Math.round(Number.isFinite(level) ? level : 1), 1, 6);
  return REALM_STAGE_NAMES[lv];
}

export function getBottleneckForLevel(level: number): BreakthroughStageConfig | null {
  if (level === 2) return BREAKTHROUGH_CONFIGS.foundation;
  if (level === 4) return BREAKTHROUGH_CONFIGS.golden_core;
  if (level === 5) return BREAKTHROUGH_CONFIGS.nascent_soul;
  return null;
}

/** 旧存档无 breakthroughReady 字段时：处于瓶颈级且经验达门槛视为可破境 */
export function isBreakthroughReady(disciple: Disciple): boolean {
  if (typeof disciple.breakthroughReady === 'boolean') return disciple.breakthroughReady;
  const config = getBottleneckForLevel(disciple.level);
  if (!config) return false;
  return disciple.exp >= EXP_THRESHOLDS[config.fromLevel - 1];
}

/** 问心雷劫实时成功率：基础 65% + 渡劫机缘 20% + 道心≥0 10%，上限 95% */
export function getTribulationSuccessRate(disciple: Pick<Disciple, 'daoHeart' | 'tribulationLuck'>): number {
  let rate = TRIBULATION_BASE_RATE;
  if (disciple.tribulationLuck === true) rate += TRIBULATION_LUCK_BONUS;
  if (disciple.daoHeart >= 0) rate += TRIBULATION_CLEAR_DAO_BONUS;
  return Math.min(TRIBULATION_RATE_CAP, Math.round(rate * 100) / 100);
}

/** 可用于洗髓灵根的宝库法宝：品阶不得低于当前灵根品阶（严禁降级洗髓） */
export function getEligibleWashTreasures(save: GameSave, disciple: Disciple): string[] {
  const currentRank = QUALITY_RANK[calculateSpiritRoot(disciple.spiritRootValue).tier];
  const result: string[] = [];
  for (const treasureId of save.inventoryTreasureIds) {
    const tier = TREASURE_TIER_BY_ID[treasureId];
    if (!tier) continue;
    if (QUALITY_RANK[tier] < currentRank) continue;
    if (!result.includes(treasureId)) result.push(treasureId);
  }
  return result;
}

/**
 * 统一弟子经验成长入口（结算/奇遇/破境共用）：
 * - Lv.1→2、Lv.3→4 无瓶颈，经验满直接升 1 级；
 * - Lv.2、Lv.4、Lv.5 瓶颈级：经验达门槛后停止自动升级并置 breakthroughReady，溢出经验暂存上限 1.3× 门槛；
 * - maxLevel 受限且 allowBreakthroughCap=false（外围未通关 2 次前撤退）：钳制在 EXP_THRESHOLDS[maxLevel-1]-1 且不置可破境。
 */
export function applyDiscipleExperience(
  disciple: Disciple,
  exp: number,
  options?: { maxLevel?: number; allowBreakthroughCap?: boolean },
): void {
  const gain = Math.max(0, Math.round(exp));
  if (gain <= 0) return;
  const maxLevel = clamp(Math.floor(options?.maxLevel ?? 6), 1, 6);
  const allowBreakthroughCap = options?.allowBreakthroughCap !== false;
  disciple.exp += gain;
  let guard = 0;
  while (disciple.level < maxLevel && guard < 8) {
    guard += 1;
    const threshold = EXP_THRESHOLDS[disciple.level - 1];
    if (disciple.exp < threshold) break;
    const bottleneck = getBottleneckForLevel(disciple.level);
    if (bottleneck && allowBreakthroughCap) {
      disciple.breakthroughReady = true;
      disciple.exp = Math.min(disciple.exp, Math.round(threshold * 1.3));
      break;
    }
    disciple.level += 1;
    disciple.maxHp = Math.round(disciple.maxHp * 1.1);
    disciple.hp = disciple.maxHp;
    disciple.atk = Math.round(disciple.atk * 1.1 * 100) / 100;
    disciple.speed += 1;
    disciple.hitRate += 1;
    disciple.critRate += 1;
    disciple.breakthroughReady = false;
  }
  if (!allowBreakthroughCap && maxLevel < 6 && disciple.level >= maxLevel) {
    disciple.exp = Math.min(disciple.exp, EXP_THRESHOLDS[maxLevel - 1] - 1);
    disciple.breakthroughReady = false;
  }
}

export function canAttemptBreakthrough(
  save: GameSave,
  discipleId: string,
  mode: BreakthroughMode,
  treasureId?: string,
): { ok: boolean; reason?: string; config?: BreakthroughStageConfig } {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { ok: false, reason: '弟子不存在' };
  if (save.activeExpedition) return { ok: false, reason: '秘境进行中，无法闭关破境' };
  if (disciple.status !== 'idle') return { ok: false, reason: '仅宗门闲置弟子可闭关破境' };
  const config = getBottleneckForLevel(disciple.level);
  if (!config) return { ok: false, reason: '当前境界无瓶颈，无需破境' };
  if (!isBreakthroughReady(disciple)) return { ok: false, reason: '经验尚未满至瓶颈，无法破境', config };
  if (mode === 'stable' || mode === 'wash_root') {
    const cost = mode === 'stable' ? config.stableCost : config.washCost;
    if (save.spiritStones < cost) return { ok: false, reason: `灵石不足（需 ${cost}）`, config };
    if (mode === 'wash_root') {
      if (!treasureId) return { ok: false, reason: '洗髓灵根须选择 1 件宝库法宝', config };
      if (!save.inventoryTreasureIds.includes(treasureId)) return { ok: false, reason: '宝库中无该法宝', config };
      const tier = TREASURE_TIER_BY_ID[treasureId];
      if (!tier) return { ok: false, reason: '未知法宝无法用于洗髓', config };
      const currentTier = calculateSpiritRoot(disciple.spiritRootValue).tier;
      if (QUALITY_RANK[tier] < QUALITY_RANK[currentTier]) {
        return { ok: false, reason: '法宝品阶低于当前灵根品阶，严禁降级洗髓', config };
      }
    }
  } else if (mode === 'tribulation') {
    if (save.spiritStones < config.tribulationCost) {
      return { ok: false, reason: `灵石不足（需 ${config.tribulationCost}）`, config };
    }
  } else {
    return { ok: false, reason: '未知破境方式' };
  }
  return { ok: true, config };
}

export interface BreakthroughResult {
  ok: boolean;
  succeeded: boolean;
  reason?: string;
  nextSave: GameSave;
  summaryText: string;
  gainedPerkId?: RealmPerkId;
  newSpiritRootValue?: number;
  events: GameEvent[];
  rngState: number;
}

function cloneDiscipleForBreakthrough(disciple: Disciple): Disciple {
  return {
    ...disciple,
    positiveTraits: disciple.positiveTraits.map((slot) => ({ ...slot })),
    negativeTraits: disciple.negativeTraits.map((slot) => ({ ...slot })),
    treasureIds: disciple.treasureIds.slice(),
    learnedSkillIds: disciple.learnedSkillIds.slice(),
    equippedSkillIds: disciple.equippedSkillIds.slice(),
    skillLevels: { ...disciple.skillLevels },
    ...(disciple.realmPerks ? { realmPerks: disciple.realmPerks.slice() } : {}),
  };
}

function cloneSaveForBreakthrough(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    disciples: Object.fromEntries(
      Object.entries(save.disciples).map(([id, disciple]) => [id, cloneDiscipleForBreakthrough(disciple)]),
    ),
    recruitPool: save.recruitPool.map(cloneDiscipleForBreakthrough),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
  };
}

/** 渡劫失败追加「渡劫余悸」：未持有时若有空槽直接追加，满 5 槽则替换首个未锁定负性 */
function ensureAftershockTrait(disciple: Disciple): boolean {
  const slots = disciple.negativeTraits;
  if (slots.some((slot) => slot.id === AFTERSHOCK_TRAIT_ID)) return false;
  if (slots.length >= 5) {
    const replaceable = slots.findIndex((slot) => !slot.locked);
    if (replaceable < 0) return false;
    slots[replaceable] = { id: AFTERSHOCK_TRAIT_ID, locked: false };
    return true;
  }
  slots.push({ id: AFTERSHOCK_TRAIT_ID, locked: false });
  return true;
}

/** 宗门闭关破境纯结算：扣灵石/法宝 → 晋阶或渡劫失败罚则，绝不伪造随机数 */
export function attemptBreakthrough(
  save: GameSave,
  discipleId: string,
  mode: BreakthroughMode,
  rngState: number,
  treasureId?: string,
): BreakthroughResult {
  const check = canAttemptBreakthrough(save, discipleId, mode, treasureId);
  if (!check.ok || !check.config) {
    const reason = check.reason ?? '无法破境';
    return { ok: false, succeeded: false, reason, nextSave: save, summaryText: reason, events: [], rngState };
  }
  const config = check.config;
  const nextSave = cloneSaveForBreakthrough(save);
  const disciple = nextSave.disciples[discipleId];
  const events: GameEvent[] = [];
  let rng = rngState >>> 0;
  let succeeded = false;
  let gainedPerkId: RealmPerkId | undefined;
  let newSpiritRootValue: number | undefined;
  let summaryText = '';

  if (mode === 'stable') {
    nextSave.spiritStones -= config.stableCost;
    disciple.level = config.toLevel;
    disciple.breakthroughReady = false;
    Object.assign(disciple, syncDisciplePanel(disciple, { fullHeal: true }));
    succeeded = true;
    summaryText = `${disciple.name} 稳固道基，耗 ${config.stableCost} 灵石，破境晋入${config.targetRealmName}`;
  } else if (mode === 'wash_root') {
    const chosenId = treasureId as string;
    const tier = TREASURE_TIER_BY_ID[chosenId];
    const range = WASH_SPIRIT_ROOT_RANGES[tier];
    nextSave.spiritStones -= config.washCost;
    const inventoryIndex = nextSave.inventoryTreasureIds.indexOf(chosenId);
    if (inventoryIndex >= 0) nextSave.inventoryTreasureIds.splice(inventoryIndex, 1);
    const rolled = randomInt(rng, range.min, range.max);
    rng = rolled.rngState;
    const beforeValue = disciple.spiritRootValue;
    newSpiritRootValue = Math.max(beforeValue, rolled.value);
    disciple.spiritRootValue = newSpiritRootValue;
    disciple.level = config.toLevel;
    disciple.breakthroughReady = false;
    Object.assign(disciple, syncDisciplePanel(disciple, { fullHeal: true }));
    succeeded = true;
    const treasureName = getTreasure(chosenId)?.name ?? chosenId;
    summaryText = `${disciple.name} 洗髓灵根（${beforeValue} → ${newSpiritRootValue}，消耗「${treasureName}」与 ${config.washCost} 灵石），破境晋入${config.targetRealmName}`;
  } else {
    nextSave.spiritStones -= config.tribulationCost;
    const rate = getTribulationSuccessRate(disciple);
    const roll = randomChance(rng, rate);
    rng = roll.rngState;
    // 渡劫机缘无论成败均消耗
    disciple.tribulationLuck = false;
    if (roll.value) {
      disciple.level = config.toLevel;
      disciple.breakthroughReady = false;
      const perks = disciple.realmPerks ?? [];
      if (!perks.includes(config.perkId)) {
        disciple.realmPerks = [...perks, config.perkId];
      }
      gainedPerkId = config.perkId;
      Object.assign(disciple, syncDisciplePanel(disciple, { fullHeal: true }));
      succeeded = true;
      summaryText = `${disciple.name} 渡劫成功，耗 ${config.tribulationCost} 灵石，晋入${config.targetRealmName}，觉醒破境命格「${REALM_PERKS[config.perkId].name}」`;
    } else {
      disciple.hp = Math.max(1, disciple.hp);
      disciple.daoHeart = Math.round(clamp(disciple.daoHeart + TRIBULATION_FAIL_DAO_HEART_DELTA, DAO_HEART_MIN, DAO_HEART_MAX));
      disciple.recoveryTurnsLeft = Math.max(1, disciple.recoveryTurnsLeft ?? 0);
      disciple.exp = Math.round(EXP_THRESHOLDS[config.fromLevel - 1] * TRIBULATION_FAIL_EXP_RATIO);
      disciple.breakthroughReady = false;
      ensureAftershockTrait(disciple);
      Object.assign(disciple, syncDisciplePanel(disciple));
      summaryText = `${disciple.name} 渡劫失败但保住性命：道心 -60、经验退回 ${disciple.exp}、获负面性格「渡劫余悸」`;
    }
  }

  if (!succeeded) {
    events.push({ type: 'TRAIT_AWARDED', unitId: discipleId, label: AFTERSHOCK_TRAIT_ID });
  }
  if (gainedPerkId) {
    events.push({ type: 'TRAIT_AWARDED', unitId: discipleId, label: gainedPerkId });
  }
  if (mode === 'wash_root' && newSpiritRootValue !== undefined) {
    events.push({ type: 'SPIRIT_ROOT_ROLLED', unitId: discipleId, value: newSpiritRootValue });
  }
  nextSave.rngSeed = rng >>> 0;

  return {
    ok: true,
    succeeded,
    nextSave,
    summaryText,
    ...(gainedPerkId ? { gainedPerkId } : {}),
    ...(newSpiritRootValue !== undefined ? { newSpiritRootValue } : {}),
    events,
    rngState: nextSave.rngSeed,
  };
}
