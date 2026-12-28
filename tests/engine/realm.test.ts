import { describe, expect, it } from 'vitest';
import { AP_MAX, DAO_HEART_MAX, DAO_HEART_MIN, DEATH_DOOR_RESIST_BASE, SKILL_MAX_LEVEL } from '../../src/core/constants/combat.constants';
import type { Disciple, ExpeditionState, MapNode } from '../../src/core/types/common.types';
import type { GameSave } from '../../src/core/types/save.types';
import { TRAITS } from '../../src/data/tables/traits.table';
import { createCombatState } from '../../src/modules/combat/CombatEngine';
import { createInitialSave } from '../../src/modules/sect/SectManager';
import { EXP_THRESHOLDS, settleExpedition } from '../../src/modules/sect/SettlementService';
import { computeDiscipleStats } from '../../src/modules/stats/AttributeAggregator';
import { calculateSpiritRoot } from '../../src/modules/stats/SpiritRootCalculator';
import { resolveExpeditionEventChoice } from '../../src/modules/expedition/EventResolver';
import { useGameStore } from '../../src/store/useGameStore';
import {
  REALM_PERKS,
  REALM_STAGE_NAMES,
  WASH_SPIRIT_ROOT_RANGES,
  applyDiscipleExperience,
  attemptBreakthrough,
  canAttemptBreakthrough,
  formatRealmName,
  getBottleneckForLevel,
  getEligibleWashTreasures,
  getRealmId,
  getTribulationSuccessRate,
  isBreakthroughReady,
} from '../../src/modules/disciples/RealmSystem';

function makeBaseSave(overrides: Partial<GameSave> = {}): { save: GameSave; discipleId: string } {
  const base = createInitialSave(7);
  const discipleId = Object.keys(base.disciples)[0];
  const save: GameSave = {
    ...base,
    spiritStones: 20000,
    ...overrides,
  };
  return { save, discipleId };
}

function withDisciple(
  save: GameSave,
  discipleId: string,
  overrides: Partial<Disciple>,
): { save: GameSave; discipleId: string } {
  return {
    save: {
      ...save,
      disciples: {
        ...save.disciples,
        [discipleId]: { ...save.disciples[discipleId], ...overrides },
      },
    },
    discipleId,
  };
}

function makePartyExpedition(overrides: Partial<ExpeditionState> = {}): {
  save: GameSave;
  partyOrder: string[];
} {
  const base = createInitialSave(19);
  const partyOrder = Object.keys(base.disciples).slice(0, 3);
  const eventNode: MapNode = {
    id: 'ev0',
    layer: 2,
    type: 'event',
    nextIds: [],
    visited: true,
    unlocked: true,
    cleared: false,
  };
  const expedition: ExpeditionState = {
    tier: 'outer',
    objectiveType: 'explore',
    objectiveCompleted: false,
    nodes: { ev0: eventNode },
    currentNodeId: 'ev0',
    unlockedNewNodeCount: 0,
    miasma: 0,
    partyOrder,
    backpack: [{ itemId: 'food', kind: 'food', quantity: 8 }],
    earnedSpiritStones: 0,
    droppedTreasureIds: [],
    activeEventId: 'evt_wandering_rescue',
    seenEventIds: ['evt_wandering_rescue'],
    ...overrides,
  };
  return { save: { ...base, spiritStones: 5000, activeExpedition: expedition }, partyOrder };
}

describe('SPEC-055：修仙境界映射与瓶颈', () => {
  it('Lv.1–6 映射为炼气/筑基/金丹/元婴六境，越界值安全钳制', () => {
    expect(REALM_STAGE_NAMES).toEqual({
      1: '炼气初期',
      2: '炼气圆满',
      3: '筑基初期',
      4: '筑基圆满',
      5: '金丹期',
      6: '元婴期',
    });
    expect([1, 2, 3, 4, 5, 6].map(formatRealmName)).toEqual([
      '炼气初期', '炼气圆满', '筑基初期', '筑基圆满', '金丹期', '元婴期',
    ]);
    expect(formatRealmName(0)).toBe('炼气初期');
    expect(formatRealmName(99)).toBe('元婴期');
    expect([1, 2, 3, 4, 5, 6].map(getRealmId)).toEqual([
      'qi_refining', 'qi_refining', 'foundation', 'foundation', 'golden_core', 'nascent_soul',
    ]);
  });

  it('三大瓶颈配置：Lv.2/4/5 对应灵石档位 800/2200/5000、雷劫 250/700/1600 与专属命格', () => {
    expect(getBottleneckForLevel(1)).toBeNull();
    expect(getBottleneckForLevel(3)).toBeNull();
    expect(getBottleneckForLevel(6)).toBeNull();

    expect(getBottleneckForLevel(2)).toMatchObject({
      stage: 'foundation', fromLevel: 2, toLevel: 3, targetRealmName: '筑基初期',
      stableCost: 800, washCost: 800, tribulationCost: 250, perkId: 'perk_foundation_ap_max',
    });
    expect(getBottleneckForLevel(4)).toMatchObject({
      stage: 'golden_core', fromLevel: 4, toLevel: 5, targetRealmName: '金丹期',
      stableCost: 2200, washCost: 2200, tribulationCost: 700, perkId: 'perk_golden_core_dao_guard',
    });
    expect(getBottleneckForLevel(5)).toMatchObject({
      stage: 'nascent_soul', fromLevel: 5, toLevel: 6, targetRealmName: '元婴期',
      stableCost: 5000, washCost: 5000, tribulationCost: 1600, perkId: 'perk_nascent_soul_body',
    });
    expect(Object.keys(REALM_PERKS)).toEqual([
      'perk_foundation_ap_max', 'perk_golden_core_dao_guard', 'perk_nascent_soul_body',
    ]);
    expect(WASH_SPIRIT_ROOT_RANGES.huang).toEqual({ min: 25, max: 35 });
    expect(WASH_SPIRIT_ROOT_RANGES.xuan).toEqual({ min: 45, max: 65 });
    expect(WASH_SPIRIT_ROOT_RANGES.di).toEqual({ min: 70, max: 88 });
    expect(WASH_SPIRIT_ROOT_RANGES.tian).toEqual({ min: 90, max: 100 });
  });

  it('applyDiscipleExperience：Lv.1→2 / Lv.3→4 无瓶颈直升；Lv.2 / 4 / 5 满经验停升并置 breakthroughReady，溢出钳制 1.3x', () => {
    const lv2 = { level: 1, exp: 0, maxHp: 100, atk: 20, speed: 10, hitRate: 90, critRate: 8, breakthroughReady: false } as Disciple;
    applyDiscipleExperience(lv2, 100);
    expect(lv2.level).toBe(2);
    expect(lv2.exp).toBe(100);
    expect(lv2.breakthroughReady).toBe(false);

    const atFoundation = lv2;
    applyDiscipleExperience(atFoundation, 160); // exp 260 恰达门槛
    expect(atFoundation.level).toBe(2);
    expect(atFoundation.exp).toBe(260);
    expect(atFoundation.breakthroughReady).toBe(true);

    const flooded = { level: 2, exp: 0, maxHp: 100, atk: 20, speed: 10, hitRate: 90, critRate: 8, breakthroughReady: false } as Disciple;
    applyDiscipleExperience(flooded, 9999);
    expect(flooded.level).toBe(2);
    expect(flooded.exp).toBe(Math.round(EXP_THRESHOLDS[1] * 1.3));
    expect(flooded.breakthroughReady).toBe(true);

    const lv3 = { level: 3, exp: 0, maxHp: 100, atk: 20, speed: 10, hitRate: 90, critRate: 8, breakthroughReady: false } as Disciple;
    applyDiscipleExperience(lv3, EXP_THRESHOLDS[2]);
    expect(lv3.level).toBe(4);
    expect(lv3.breakthroughReady).toBe(false);

    const lv4 = { level: 4, exp: 0, maxHp: 100, atk: 20, speed: 10, hitRate: 90, critRate: 8, breakthroughReady: false } as Disciple;
    applyDiscipleExperience(lv4, EXP_THRESHOLDS[3] + 500);
    expect(lv4.level).toBe(4);
    expect(lv4.exp).toBe(Math.round(EXP_THRESHOLDS[3] * 1.3));
    expect(lv4.breakthroughReady).toBe(true);

    const lv5 = { level: 5, exp: 0, maxHp: 100, atk: 20, speed: 10, hitRate: 90, critRate: 8, breakthroughReady: false } as Disciple;
    applyDiscipleExperience(lv5, EXP_THRESHOLDS[4] + 999);
    expect(lv5.level).toBe(5);
    expect(lv5.exp).toBe(Math.round(EXP_THRESHOLDS[4] * 1.3));
    expect(lv5.breakthroughReady).toBe(true);
  });

  it('applyDiscipleExperience：maxLevel 受限且 allowBreakthroughCap=false 时钳制在门槛-1 且不置可破境', () => {
    const capped = { level: 1, exp: 0, maxHp: 100, atk: 20, speed: 10, hitRate: 90, critRate: 8, breakthroughReady: true } as Disciple;
    applyDiscipleExperience(capped, 500, { maxLevel: 2, allowBreakthroughCap: false });
    expect(capped.level).toBe(2);
    expect(capped.exp).toBe(EXP_THRESHOLDS[1] - 1);
    expect(capped.breakthroughReady).toBe(false);

    const stay = { level: 2, exp: 255, maxHp: 100, atk: 20, speed: 10, hitRate: 90, critRate: 8, breakthroughReady: false } as Disciple;
    applyDiscipleExperience(stay, 50, { maxLevel: 2, allowBreakthroughCap: false });
    expect(stay.level).toBe(2);
    expect(stay.exp).toBe(259);
    expect(stay.breakthroughReady).toBe(false);
  });

  it('isBreakthroughReady：旧存档缺字段时按瓶颈级 + 经验达门槛兜底兼容', () => {
    const legacy = { level: 2, exp: 260 } as Disciple;
    expect(legacy.breakthroughReady).toBeUndefined();
    expect(isBreakthroughReady(legacy)).toBe(true);
    expect(isBreakthroughReady({ level: 2, exp: 259 } as Disciple)).toBe(false);
    expect(isBreakthroughReady({ level: 3, exp: 99999 } as Disciple)).toBe(false);
    expect(isBreakthroughReady({ level: 2, exp: 99999, breakthroughReady: false } as Disciple)).toBe(false);
    expect(isBreakthroughReady({ level: 4, exp: 850 } as Disciple)).toBe(true);
    expect(isBreakthroughReady({ level: 5, exp: 1350 } as Disciple)).toBe(true);
  });

  it('问心雷劫成功率：65% 基础 + 渡劫机缘 20% + 道心≥0 10%，上限 95%', () => {
    expect(getTribulationSuccessRate({ daoHeart: 0, tribulationLuck: false })).toBe(0.75);
    expect(getTribulationSuccessRate({ daoHeart: -1, tribulationLuck: false })).toBe(0.65);
    expect(getTribulationSuccessRate({ daoHeart: -80, tribulationLuck: true })).toBe(0.85);
    expect(getTribulationSuccessRate({ daoHeart: 50, tribulationLuck: true })).toBe(0.95);
    expect(getTribulationSuccessRate({ daoHeart: 200, tribulationLuck: true })).toBeLessThanOrEqual(0.95);
  });
});

describe('SPEC-055：闭关破境校验与结算', () => {
  it('canAttemptBreakthrough：仅宗门闲置、可破境且有足够灵石/法宝时可尝试', () => {
    const base = makeBaseSave();
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 2,
      exp: 260,
      breakthroughReady: true,
      status: 'idle',
    });
    expect(canAttemptBreakthrough(save, discipleId, 'stable').ok).toBe(true);
    expect(canAttemptBreakthrough(save, discipleId, 'tribulation').ok).toBe(true);

    const busy = withDisciple(save, discipleId, { status: 'meditating' }).save;
    expect(canAttemptBreakthrough(busy, discipleId, 'stable').ok).toBe(false);
    expect(canAttemptBreakthrough(busy, discipleId, 'stable').reason).toContain('闲置');

    const inExpedition: GameSave = { ...save, activeExpedition: makePartyExpedition().save.activeExpedition };
    expect(canAttemptBreakthrough(inExpedition, discipleId, 'stable').ok).toBe(false);
    expect(canAttemptBreakthrough(inExpedition, discipleId, 'stable').reason).toContain('秘境');

    const notReady = withDisciple(save, discipleId, { breakthroughReady: false, exp: 100 }).save;
    expect(canAttemptBreakthrough(notReady, discipleId, 'stable').ok).toBe(false);

    const noBottleneck = withDisciple(save, discipleId, { level: 3, exp: 300 }).save;
    expect(canAttemptBreakthrough(noBottleneck, discipleId, 'stable').ok).toBe(false);

    const poor = withDisciple(save, discipleId, {}).save;
    const poorSave: GameSave = { ...poor, spiritStones: 300 };
    expect(canAttemptBreakthrough(poorSave, discipleId, 'stable').ok).toBe(false);
    expect(canAttemptBreakthrough(poorSave, discipleId, 'stable').reason).toContain('800');
    expect(canAttemptBreakthrough(poorSave, discipleId, 'tribulation').ok).toBe(true);
    const veryPoor: GameSave = { ...poor, spiritStones: 100 };
    expect(canAttemptBreakthrough(veryPoor, discipleId, 'tribulation').ok).toBe(false);
  });

  it('稳定破境：扣灵石、晋阶、清 breakthroughReady、全满回血且不附命格', () => {
    const base = makeBaseSave();
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 2,
      exp: 300,
      breakthroughReady: true,
      hp: 10,
      daoHeart: -20,
    });
    const result = attemptBreakthrough(save, discipleId, 'stable', 123, undefined);
    expect(result.ok).toBe(true);
    expect(result.succeeded).toBe(true);
    expect(result.nextSave.spiritStones).toBe(save.spiritStones - 800);
    const next = result.nextSave.disciples[discipleId];
    expect(next.level).toBe(3);
    expect(next.breakthroughReady).toBe(false);
    expect(next.realmPerks).toBeUndefined();
    expect(next.hp).toBe(next.maxHp);
    expect(next.daoHeart).toBe(-20);
    expect(result.rngState).toBe(result.nextSave.rngSeed);
    // 原存档不被原地改写
    expect(save.disciples[discipleId].level).toBe(2);
    expect(save.spiritStones).toBe(base.save.spiritStones);
  });

  it('洗髓灵根：必耗法宝与灵石、只升不降、按法宝品阶投掷且晋阶', () => {
    const base = makeBaseSave({
      inventoryTreasureIds: ['treasure_001', 'treasure_013', 'treasure_041'],
    });
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 2,
      exp: 270,
      breakthroughReady: true,
      spiritRootValue: 62, // 玄阶（36–65）高位
    });
    expect(calculateSpiritRoot(62).tier).toBe('xuan');
    const eligible = getEligibleWashTreasures(save, save.disciples[discipleId]);
    // 黄阶法宝被排除，严禁降级洗髓
    expect(eligible).toEqual(['treasure_013', 'treasure_041']);
    expect(canAttemptBreakthrough(save, discipleId, 'wash_root', 'treasure_001').ok).toBe(false);
    expect(canAttemptBreakthrough(save, discipleId, 'wash_root', 'treasure_013').ok).toBe(true);
    expect(canAttemptBreakthrough(save, discipleId, 'wash_root').ok).toBe(false);
    expect(canAttemptBreakthrough(save, discipleId, 'wash_root', 'treasure_999').ok).toBe(false);

    // 同品阶玄级法宝 50 次投掷：45–65 之间均不得低于原值 62
    for (let seed = 1; seed <= 50; seed += 1) {
      const result = attemptBreakthrough(save, discipleId, 'wash_root', seed, 'treasure_013');
      expect(result.ok).toBe(true);
      expect(result.succeeded).toBe(true);
      const next = result.nextSave.disciples[discipleId];
      expect(next.level).toBe(3);
      expect(next.breakthroughReady).toBe(false);
      expect(next.spiritRootValue).toBeGreaterThanOrEqual(62);
      expect(next.spiritRootValue).toBeGreaterThanOrEqual(WASH_SPIRIT_ROOT_RANGES.xuan.min);
      expect(next.spiritRootValue).toBeLessThanOrEqual(WASH_SPIRIT_ROOT_RANGES.xuan.max);
      expect(result.newSpiritRootValue).toBe(next.spiritRootValue);
      expect(next.realmPerks).toBeUndefined();
      expect(result.nextSave.spiritStones).toBe(save.spiritStones - 800);
      // 恰好消耗 1 件所选法宝
      expect(result.nextSave.inventoryTreasureIds.filter((id) => id === 'treasure_013')).toHaveLength(0);
      expect(result.nextSave.inventoryTreasureIds).toEqual(['treasure_001', 'treasure_041']);
    }

    // 天阶法宝（90–100）必升灵根
    const best = attemptBreakthrough(save, discipleId, 'wash_root', 77, 'treasure_041');
    expect(best.ok).toBe(true);
    const upgraded = best.nextSave.disciples[discipleId];
    expect(upgraded.spiritRootValue).toBeGreaterThanOrEqual(90);
    expect(calculateSpiritRoot(upgraded.spiritRootValue).tier).toBe('tian');
    expect(best.nextSave.inventoryTreasureIds).toEqual(['treasure_001', 'treasure_013']);
    expect(best.events.some((event) => event.type === 'SPIRIT_ROOT_ROLLED')).toBe(true);
  });

  it('洗髓灵根：灵石不足或法宝缺失时拒绝且不改动存档', () => {
    const base = makeBaseSave({ inventoryTreasureIds: ['treasure_013'], spiritStones: 500 });
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 2,
      exp: 260,
      breakthroughReady: true,
    });
    const result = attemptBreakthrough(save, discipleId, 'wash_root', 3, 'treasure_013');
    expect(result.ok).toBe(false);
    expect(result.succeeded).toBe(false);
    expect(result.nextSave).toBe(save);
    expect(result.nextSave.inventoryTreasureIds).toEqual(['treasure_013']);
    expect(result.nextSave.spiritStones).toBe(500);
    expect(result.nextSave.disciples[discipleId].level).toBe(2);
  });

  it('问心雷劫成功：晋阶并觉醒专属命格、清渡劫机缘、扣雷劫费用', () => {
    const base = makeBaseSave();
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 2,
      exp: 280,
      breakthroughReady: true,
      tribulationLuck: true,
      daoHeart: 10,
      hp: 30,
    });
    let success: ReturnType<typeof attemptBreakthrough> | null = null;
    for (let seed = 1; seed <= 80 && !success; seed += 1) {
      const result = attemptBreakthrough(save, discipleId, 'tribulation', seed);
      if (result.succeeded) success = result;
    }
    expect(success).not.toBeNull();
    const result = success!;
    expect(result.ok).toBe(true);
    expect(result.nextSave.spiritStones).toBe(save.spiritStones - 250);
    const next = result.nextSave.disciples[discipleId];
    expect(next.level).toBe(3);
    expect(next.breakthroughReady).toBe(false);
    expect(next.tribulationLuck).toBe(false);
    expect(next.realmPerks).toEqual(['perk_foundation_ap_max']);
    expect(result.gainedPerkId).toBe('perk_foundation_ap_max');
    expect(next.hp).toBe(next.maxHp);
  });

  it('问心雷劫失败：绝不致死、道心 -60、调息 1 回合、经验退回 80%、附渡劫余悸并消耗机缘', () => {
    const base = makeBaseSave();
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 2,
      exp: 280,
      breakthroughReady: true,
      tribulationLuck: true,
      daoHeart: -10,
      hp: 5,
      recoveryTurnsLeft: 0,
    });
    let failure: ReturnType<typeof attemptBreakthrough> | null = null;
    for (let seed = 1; seed <= 400 && !failure; seed += 1) {
      const result = attemptBreakthrough(save, discipleId, 'tribulation', seed);
      if (result.ok && !result.succeeded) failure = result;
    }
    expect(failure).not.toBeNull();
    const result = failure!;
    expect(result.ok).toBe(true);
    expect(result.succeeded).toBe(false);
    expect(result.nextSave.spiritStones).toBe(save.spiritStones - 250);
    const next = result.nextSave.disciples[discipleId];
    expect(next.status).not.toBe('dead');
    expect(next.hp).toBeGreaterThanOrEqual(1);
    expect(next.daoHeart).toBe(Math.max(DAO_HEART_MIN, Math.min(DAO_HEART_MAX, -10 - 60)));
    expect(next.recoveryTurnsLeft).toBeGreaterThanOrEqual(1);
    expect(next.exp).toBe(Math.round(EXP_THRESHOLDS[1] * 0.8));
    expect(next.level).toBe(2);
    expect(next.breakthroughReady).toBe(false);
    expect(next.tribulationLuck).toBe(false);
    expect(next.realmPerks).toBeUndefined();
    expect(next.negativeTraits.some((slot) => slot.id === 'neg_tribulation_aftershock')).toBe(true);
    expect(result.summaryText).toContain('渡劫');
  });

  it('渡劫余悸：TRAITS 表存在一阶负面且修正道心受损 +10%，可正常戒断', () => {
    const def = TRAITS.neg_tribulation_aftershock;
    expect(def).toBeDefined();
    expect(def.name).toBe('渡劫余悸');
    expect(def.polarity).toBe('negative');
    expect(def.tier).toBe(1);
    expect(def.modifiers.daoHeartTakenDelta).toBe(0.1);
  });

  it('问心雷劫失败绝不致死（200 种子扫描：status 恒非 dead、hp≥1、灵石扣费且 rng 推进）', () => {
    const base = makeBaseSave();
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 4,
      exp: 900,
      breakthroughReady: true,
      daoHeart: -30,
      hp: 1,
    });
    let failures = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const result = attemptBreakthrough(save, discipleId, 'tribulation', seed);
      expect(result.ok).toBe(true);
      const next = result.nextSave.disciples[discipleId];
      expect(next.status).not.toBe('dead');
      expect(next.hp).toBeGreaterThanOrEqual(1);
      if (!result.succeeded) {
        failures += 1;
        expect(next.level).toBe(4);
        expect(next.exp).toBe(Math.round(EXP_THRESHOLDS[3] * 0.8));
        expect(next.daoHeart).toBe(-90);
        expect(next.negativeTraits.some((slot) => slot.id === 'neg_tribulation_aftershock')).toBe(true);
      } else {
        expect(next.level).toBe(5);
        expect(next.realmPerks).toContain('perk_golden_core_dao_guard');
      }
    }
    expect(failures).toBeGreaterThan(0);
  });

  it('破境命格聚合：apMax +1 / 道心受损 ×0.85 / 濒死抗性 +12，且重复命格只生效一次', () => {
    const { save, discipleId } = withDisciple(makeBaseSave().save, makeBaseSave().discipleId, {
      positiveTraits: [],
      negativeTraits: [],
      treasureIds: [null, null, null],
      realmPerks: ['perk_foundation_ap_max', 'perk_golden_core_dao_guard', 'perk_nascent_soul_body'],
    });
    const disciple = save.disciples[discipleId];
    const stats = computeDiscipleStats(disciple);
    const plain = computeDiscipleStats({ ...disciple, realmPerks: undefined });
    expect(stats.apMax).toBe(AP_MAX + 1);
    expect(plain.apMax).toBe(AP_MAX);
    expect(stats.daoHeartTakenMultiplier).toBeCloseTo(0.85, 5);
    expect(plain.daoHeartTakenMultiplier).toBe(1);
    expect(stats.deathDoorResist).toBe(Math.min(100, plain.deathDoorResist + 12));
    expect(plain.deathDoorResist).toBe(DEATH_DOOR_RESIST_BASE);

    const duped = computeDiscipleStats({
      ...disciple,
      realmPerks: ['perk_foundation_ap_max', 'perk_foundation_ap_max'],
    });
    expect(duped.apMax).toBe(AP_MAX + 1);
  });

  it('元婴道体：持命格弟子在 createCombatState 开局获得 20% 最大生命护盾（受护盾上限约束）', () => {
    const base = makeBaseSave();
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      realmPerks: ['perk_nascent_soul_body'],
      positiveTraits: [],
      negativeTraits: [],
      daoHeart: 0,
    });
    const created = createCombatState(
      [save.disciples[discipleId]],
      [discipleId],
      'normal',
      0,
      11,
      [],
      'outer',
    );
    const unit = created.nextState.units.find((candidate) => candidate.sourceId === discipleId && candidate.faction === 'player');
    expect(unit).toBeDefined();
    expect(unit!.shield).toBe(Math.round(unit!.maxHp * 0.2));

    const withoutPerk = withDisciple(save, discipleId, { realmPerks: [] }).save;
    const plainCombat = createCombatState(
      [withoutPerk.disciples[discipleId]],
      [discipleId],
      'normal',
      0,
      11,
      [],
      'outer',
    );
    const plainUnit = plainCombat.nextState.units.find((candidate) => candidate.sourceId === discipleId);
    expect(plainUnit!.shield).toBe(0);
  });

  it('sect store 动作 attemptBreakthrough：成功落盘并返回 true，校验失败返回 false', () => {
    const base = makeBaseSave();
    const { save, discipleId } = withDisciple(base.save, base.discipleId, {
      level: 2,
      exp: 260,
      breakthroughReady: true,
    });
    useGameStore.setState({ save });
    const ok = useGameStore.getState().attemptBreakthrough(discipleId, 'stable');
    expect(ok).toBe(true);
    const after = useGameStore.getState().save!;
    expect(after.disciples[discipleId].level).toBe(3);
    expect(after.spiritStones).toBe(save.spiritStones - 800);

    useGameStore.setState({ save: after });
    expect(useGameStore.getState().attemptBreakthrough(discipleId, 'stable')).toBe(false);
  });
});

describe('SPEC-055：M1 奇遇缺陷修复（获救散修保留 / 性格即时同步 / 经验瓶颈）', () => {
  it('散修求救：获救散修暂存 rescuedDisciples，凯旋/撤回结算后置顶保留，团灭没收', () => {
    const { save } = makePartyExpedition();
    const resolved = resolveExpeditionEventChoice(save, 'evt_wandering_rescue', 'rescue', 10);
    expect(resolved.ok).toBe(true);
    const expedition = resolved.nextSave.activeExpedition!;
    expect(expedition.rescuedDisciples).toHaveLength(1);
    // 不改动原有招新池
    expect(resolved.nextSave.recruitPool.map((d) => d.id)).toEqual(save.recruitPool.map((d) => d.id));
    const rescuedId = expedition.rescuedDisciples![0].id;
    expect(calculateSpiritRoot(expedition.rescuedDisciples![0].spiritRootValue).tier).toBe('xuan');

    // 凯旋：重建招新池后置顶保留获救散修
    const victory = settleExpedition(resolved.nextSave, 'victory');
    expect(victory.nextState.recruitPool[0].id).toBe(rescuedId);
    expect(victory.nextState.recruitPool.filter((d) => d.id === rescuedId)).toHaveLength(1);
    expect(victory.nextState.recruitPool.length).toBeGreaterThan(1);
    expect(victory.nextState.activeExpedition).toBeNull();

    // 撤回同样保留
    const retreat = settleExpedition(resolved.nextSave, 'retreat');
    expect(retreat.nextState.recruitPool[0].id).toBe(rescuedId);

    // 团灭没收：不进入招新池
    const wipe = settleExpedition(resolved.nextSave, 'wipe');
    expect(wipe.nextState.recruitPool.some((d) => d.id === rescuedId)).toBe(false);
  });

  it('奇遇赐予正面性格后立即 syncDisciplePanel：面板生命上限即时对齐聚合值', () => {
    const setup = makePartyExpedition({
      activeEventId: 'evt_sect_betrayal',
      seenEventIds: ['evt_sect_betrayal'],
      backpack: [{ itemId: 'potion_clarity', kind: 'potion', quantity: 1 }],
    });
    const targetId = setup.partyOrder[0];
    const save: GameSave = {
      ...setup.save,
      activeExpedition: { ...setup.save.activeExpedition!, partyOrder: [targetId] },
    };
    const staleSave: GameSave = {
      ...save,
      disciples: {
        ...save.disciples,
        [targetId]: { ...save.disciples[targetId], maxHp: 1, hp: 1, positiveTraits: [], negativeTraits: [] },
      },
    };
    const resolved = resolveExpeditionEventChoice(staleSave, 'evt_sect_betrayal', 'purify', 40);
    expect(resolved.ok).toBe(true);
    const nextTarget = resolved.nextSave.disciples[targetId];
    expect(nextTarget.positiveTraits).toHaveLength(1);
    expect(nextTarget.maxHp).toBe(computeDiscipleStats(nextTarget).maxHp);
    expect(nextTarget.maxHp).toBeGreaterThan(1);
  });

  it('奇遇赐予负面性格后立即 syncDisciplePanel：强悟禁碑面板即时对齐', () => {
    const setup = makePartyExpedition({
      activeEventId: 'evt_forbidden_art',
      seenEventIds: ['evt_forbidden_art'],
      backpack: [],
    });
    const targetId = setup.partyOrder[0];
    const save: GameSave = {
      ...setup.save,
      activeExpedition: { ...setup.save.activeExpedition!, partyOrder: [targetId] },
    };
    const staleSave: GameSave = {
      ...save,
      disciples: {
        ...save.disciples,
        [targetId]: {
          ...save.disciples[targetId],
          level: 3,
          exp: 0,
          equippedSkillIds: ['skill_metal_1'],
          skillLevels: { skill_metal_1: 1 },
          positiveTraits: [],
          negativeTraits: [],
          maxHp: 1,
          hp: 1,
        },
      },
    };
    const resolved = resolveExpeditionEventChoice(staleSave, 'evt_forbidden_art', 'comprehend', 60);
    expect(resolved.ok).toBe(true);
    const nextTarget = resolved.nextSave.disciples[targetId];
    expect(nextTarget.negativeTraits.length).toBeGreaterThanOrEqual(1);
    expect(nextTarget.maxHp).toBe(computeDiscipleStats(nextTarget).maxHp);
    expect(nextTarget.maxHp).toBeGreaterThan(1);
  });

  it('奇遇经验走 applyDiscipleExperience：Lv.2 瓶颈期不越级，满经验停升并置 breakthroughReady 且钳制 1.3x', () => {
    const { save, partyOrder } = makePartyExpedition({
      activeEventId: 'evt_forbidden_art',
      seenEventIds: ['evt_forbidden_art'],
    });
    const targetId = partyOrder[0];
    const singleParty: GameSave = {
      ...save,
      activeExpedition: { ...save.activeExpedition!, partyOrder: [targetId] },
      disciples: {
        ...save.disciples,
        [targetId]: {
          ...save.disciples[targetId],
          level: 2,
          exp: 250,
          breakthroughReady: false,
          equippedSkillIds: ['skill_metal_1'],
          skillLevels: { skill_metal_1: SKILL_MAX_LEVEL },
        },
      },
    };
    const resolved = resolveExpeditionEventChoice(singleParty, 'evt_forbidden_art', 'comprehend', 61);
    expect(resolved.ok).toBe(true);
    const nextTarget = resolved.nextSave.disciples[targetId];
    expect(nextTarget.level).toBe(2);
    expect(nextTarget.breakthroughReady).toBe(true);
    expect(nextTarget.exp).toBe(Math.round(EXP_THRESHOLDS[1] * 1.3));
  });
});
