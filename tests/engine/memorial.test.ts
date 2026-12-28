import { describe, expect, it } from 'vitest';
import type {
  CombatState,
  CombatUnit,
  Disciple,
  ElementType,
  ExpeditionState,
  LegacyWillRef,
  MemorialRecord,
  PositionSlot,
} from '../../src/core/types/common.types';
import type { GameSave } from '../../src/core/types/save.types';
import { createInitialSave } from '../../src/modules/sect/SectManager';
import {
  LEGACY_WILL_GRADES,
  claimHighTierHeir,
  claimHighTierRelic,
  claimLegacyScroll,
  createMemorialRecord,
  getActiveLegacyWill,
  getLegacyScrollInheritedLevel,
  getLegacyScrollLearnCost,
  getLegacyWillBonus,
  hasPendingMemorialAction,
  recordFallenDisciples,
  setActiveLegacyWill,
} from '../../src/modules/sect/MemorialService';
import { computeDiscipleStats, syncDisciplePanel } from '../../src/modules/stats/AttributeAggregator';
import { createCombatState } from '../../src/modules/combat/CombatEngine';
import { executeSkill } from '../../src/modules/combat/SkillExecutor';
import { syncCombatOutcomeToExpedition } from '../../src/modules/expedition/NodeEventResolver';
import { settleExpedition } from '../../src/modules/sect/SettlementService';
import {
  findAvailableLegacyScroll,
  learnSkill,
} from '../../src/modules/sect/BuildingService';
import { equipTreasure, returnTreasuresToInventory } from '../../src/modules/items/EquipmentService';
import {
  getBaseTreasureId,
  getTreasure,
  getTreasureTier,
  isLegacyRelicId,
  makeLegacyRelicId,
} from '../../src/data/tables/treasures.table';
import { getLibraryLearnCost } from '../../src/data/tables/buildings.table';
import { EXP_THRESHOLDS } from '../../src/modules/sect/SettlementService';
import { getEligibleWashTreasures, attemptBreakthrough } from '../../src/modules/disciples/RealmSystem';
import { createCombatUnitFromDisciple } from '../../src/modules/disciples/DiscipleEntity';

function basicSkill(element: ElementType): string {
  return `skill_${element}_1`;
}

function makeDisciple(id: string, element: ElementType, overrides: Partial<Disciple> = {}): Disciple {
  const skillId = basicSkill(element);
  return {
    id,
    name: `弟子${id}`,
    avatarVariant: 1,
    element,
    spiritRootValue: 50,
    level: 3,
    exp: 0,
    maxHp: 100,
    hp: 100,
    atk: 20,
    critRate: 8,
    hitRate: 92,
    evasion: 8,
    speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65,
    forgeTier: 0,
    learnedSkillIds: [skillId],
    equippedSkillIds: [skillId],
    skillLevels: { [skillId]: 1 },
    positiveTraits: [],
    negativeTraits: [],
    treasureIds: [null, null, null],
    status: 'idle',
    recoveryTurnsLeft: 0,
    daoHeart: 0,
    ...overrides,
  };
}

function makeSave(disciples: Disciple[], overrides: Partial<GameSave> = {}): GameSave {
  const base = createInitialSave(20261228);
  return {
    ...base,
    spiritStones: 2000,
    disciples: Object.fromEntries(disciples.map((disciple) => [disciple.id, disciple])),
    inventoryTreasureIds: [],
    ...overrides,
  };
}

function makeExpedition(partyOrder: string[], overrides: Partial<ExpeditionState> = {}): ExpeditionState {
  return {
    tier: 'outer',
    objectiveType: 'explore',
    objectiveCompleted: false,
    nodes: {
      n0: { id: 'n0', layer: 0, type: 'battle', nextIds: [], visited: true, unlocked: true, cleared: false },
    },
    currentNodeId: 'n0',
    unlockedNewNodeCount: 0,
    miasma: 0,
    partyOrder,
    backpack: [],
    earnedSpiritStones: 0,
    droppedTreasureIds: [],
    ...overrides,
  };
}

function makePlayerUnit(discipleId: string, overrides: Partial<CombatUnit> = {}): CombatUnit {
  return {
    unitId: `player:${discipleId}`,
    sourceId: discipleId,
    faction: 'player',
    originalFaction: 'player',
    position: 1,
    element: 'metal',
    spiritRootValue: 50,
    hp: 0,
    maxHp: 100,
    deathDoorResist: 65,
    shield: 0,
    isAtDeathsDoor: false,
    ap: 3,
    maxAp: 7,
    skillCooldowns: {},
    potionCooldowns: {},
    daoHeart: 0,
    lockedEnlightenmentId: null,
    hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false,
    scarecrowUsedInRun: false,
    statuses: [],
    ...overrides,
  };
}

function makeCombatState(units: CombatUnit[], outcome: CombatState['outcome']): CombatState {
  return {
    units,
    round: 3,
    activeUnitId: null,
    turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0,
    outcome,
    encounterKind: 'normal',
    miasma: 0,
    droppedTreasureIds: [],
    stats: {},
    treasureByDisciple: {},
    skillLevelsByUnit: {},
  };
}

function makeWill(element: ElementType, levelAtDeath: number, suffix = 'x'): LegacyWillRef {
  return {
    id: `will:${element}:${levelAtDeath}:${suffix}`,
    name: `${element}-will-${suffix}`,
    element,
    levelAtDeath,
    discipleName: `先贤${suffix}`,
  };
}

function makeMemorial(element: ElementType, levelAtDeath: number, overrides: Partial<MemorialRecord> = {}): MemorialRecord {
  const disciple = makeDisciple(`fallen_${element}_${levelAtDeath}`, element, {
    level: levelAtDeath,
    expeditionsCompleted: 4,
  });
  return {
    ...createMemorialRecord(disciple, { deathTier: 'outer', deathTurn: 2 }),
    ...overrides,
  };
}

describe('SPEC-058 M4：防刷死分级传承与阵亡入碑', () => {
  it('炼气期或历战不足两次：仅刻名留碑，无玉简、无遗志、无高阶传承', () => {
    const cases: Disciple[] = [
      makeDisciple('qi1', 'metal', { level: 1, expeditionsCompleted: 10 }),
      makeDisciple('qi2', 'wood', { level: 2, expeditionsCompleted: 10 }),
      makeDisciple('veteran1', 'water', { level: 4, expeditionsCompleted: 1 }),
      makeDisciple('veteran0', 'fire', { level: 5, expeditionsCompleted: 0 }),
    ];
    for (const disciple of cases) {
      const record = createMemorialRecord(disciple, { deathTier: 'deep', deathTurn: 4 });
      expect(record.id).toBe(`mem:${disciple.id}`);
      expect(record.legacyScroll).toBeUndefined();
      expect(record.legacyWill).toBeUndefined();
      expect(record.highTierEligible).toBe(false);
      expect(record.deathTier).toBe('deep');
      expect(record.deathTurn).toBe(4);
      expect(record.deathCause).toContain('陨落于');
      expect(record.obsessionId).toBeTruthy();
    }
  });

  it('筑基期且历战 ≥2：生成 1 枚传功玉简（仅生前同系有效技能）与 1 道五行遗志，无高阶资格', () => {
    const disciple = makeDisciple('foundation', 'metal', {
      level: 4,
      expeditionsCompleted: 2,
      learnedSkillIds: ['skill_metal_1', 'skill_metal_3', 'skill_wood_1', 'not_a_skill'],
      skillLevels: { skill_metal_1: 5, skill_metal_3: 3, skill_wood_1: 4 },
      treasureIds: ['treasure_002', null],
      realmPerks: ['perk_foundation_ap_max'],
    });
    const record = createMemorialRecord(disciple, { deathTier: 'abyss', deathTurn: 7, deathCause: '力战而亡' });
    expect(record.deathCause).toBe('力战而亡');
    expect(record.legacyScroll).toBeDefined();
    expect(record.legacyScroll!.skillIds).toEqual(['skill_metal_1', 'skill_metal_3']);
    expect(record.legacyScroll!.skillLevels).toEqual({ skill_metal_1: 5, skill_metal_3: 3 });
    expect(record.legacyScroll!.claimed).toBe(false);
    expect(record.legacyWill).toEqual({
      id: `will:${record.id}`,
      name: '剑魄遗志',
      element: 'metal',
      levelAtDeath: 4,
      discipleName: disciple.name,
    });
    expect(record.highTierEligible).toBe(false);
    expect(record.equippedTreasureIds).toEqual(['treasure_002']);
    expect(record.realmPerksAtDeath).toEqual(['perk_foundation_ap_max']);
    expect(record.spiritRootValue).toBe(disciple.spiritRootValue);
  });

  it('金丹/元婴且历战 ≥4：解锁二选一资格，并按五行生成对应遗志名', () => {
    const names: Record<ElementType, string> = {
      metal: '剑魄遗志',
      wood: '青木遗志',
      water: '寒渊遗志',
      fire: '焚心遗志',
      earth: '磐石遗志',
    };
    for (const element of Object.keys(names) as ElementType[]) {
      const disciple = makeDisciple(`high_${element}`, element, { level: 6, expeditionsCompleted: 4 });
      const record = createMemorialRecord(disciple, { deathTier: 'ancient', deathTurn: 9 });
      expect(record.highTierEligible).toBe(true);
      expect(record.highTierLegacyChoice).toBeNull();
      expect(record.legacyWill?.name).toBe(names[element]);
      expect(record.legacyWill?.levelAtDeath).toBe(6);
      expect(record.legacyScroll).toBeDefined();
    }
    const notEnough = createMemorialRecord(makeDisciple('almost', 'metal', { level: 5, expeditionsCompleted: 3 }), {
      deathTier: 'outer',
      deathTurn: 1,
    });
    expect(notEnough.highTierEligible).toBe(false);
    expect(notEnough.legacyScroll).toBeDefined();
  });

  it('recordFallenDisciples 按 discipleId 去重，教学局阵亡不入碑', () => {
    const d = makeDisciple('dedupe', 'fire', { level: 3, expeditionsCompleted: 2, treasureIds: ['treasure_001', null, null] });
    const save = makeSave([d]);
    const first = recordFallenDisciples(save, ['dedupe', 'missing'], { deathTier: 'outer', deathTurn: 1 });
    expect(first.memorials).toHaveLength(1);
    const second = recordFallenDisciples(first, ['dedupe'], { deathTier: 'deep', deathTurn: 5 });
    expect(second.memorials).toHaveLength(1);
    expect(second.memorials![0].deathTier).toBe('outer');
    expect(second.memorials![0].equippedTreasureIds).toEqual(['treasure_001']);

    const tutorial = recordFallenDisciples(save, ['dedupe'], { deathTier: 'outer', deathTurn: 1, isTutorial: true });
    expect(tutorial.memorials).toBeUndefined();
    expect(tutorial).toBe(save);

    const tutorialExpedition = recordFallenDisciples(
      { ...save, activeExpedition: makeExpedition([d.id], { isTutorial: true }) },
      ['dedupe'],
      { deathTier: 'outer', deathTurn: 1 },
    );
    expect(tutorialExpedition.memorials).toBeUndefined();
  });

  it('战斗同步在清空法宝与标记阵亡前快照入碑；团灭/撤回/胜利均保留碑文，教学局豁免', () => {
    const fallen = makeDisciple('fallen_front', 'metal', {
      level: 4,
      expeditionsCompleted: 3,
      treasureIds: ['treasure_025', 'treasure_002', null],
    });
    const baseSave = makeSave([fallen], { activeExpedition: makeExpedition([fallen.id]) });
    const defeatCombat = makeCombatState([makePlayerUnit(fallen.id)], 'defeat');
    const afterDefeat = syncCombatOutcomeToExpedition(baseSave, defeatCombat);
    expect(afterDefeat.disciples[fallen.id].status).toBe('dead');
    expect(afterDefeat.disciples[fallen.id].treasureIds).toEqual([null, null, null]);
    expect(afterDefeat.activeExpedition?.droppedTreasureIds).toEqual(['treasure_025', 'treasure_002']);
    expect(afterDefeat.memorials).toHaveLength(1);
    expect(afterDefeat.memorials![0].equippedTreasureIds).toEqual(['treasure_025', 'treasure_002']);
    expect(afterDefeat.memorials![0].deathTier).toBe('outer');
    expect(afterDefeat.memorials![0].deathTurn).toBe(3);

    // 团灭结算仍保留碑文与快照
    const wiped = settleExpedition(afterDefeat, 'wipe');
    expect(wiped.nextState.activeExpedition).toBeNull();
    expect(wiped.nextState.memorials).toHaveLength(1);
    expect(wiped.nextState.memorials![0].equippedTreasureIds).toEqual(['treasure_025', 'treasure_002']);

    // 胜利结算同样保留
    const victory = settleExpedition(
      { ...baseSave, activeExpedition: makeExpedition([fallen.id], { objectiveCompleted: true }) },
      'victory',
    );
    // 未在战斗同步中阵亡者不因结算兜底凭空入碑
    expect(victory.nextState.memorials ?? []).toHaveLength(0);

    // 教学局阵亡不入碑
    const tutorialSave = makeSave([fallen], {
      activeExpedition: makeExpedition([fallen.id], { isTutorial: true }),
    });
    const tutorialAfter = syncCombatOutcomeToExpedition(tutorialSave, defeatCombat);
    expect(tutorialAfter.disciples[fallen.id].status).toBe('dead');
    expect(tutorialAfter.memorials).toBeUndefined();
  });

  it('结算兜底补录漏记阵亡弟子，且非教学局胜利/无损撤回为参战存活弟子累计历战', () => {
    const dead = makeDisciple('dead_fallback', 'water', {
      level: 3,
      expeditionsCompleted: 2,
      status: 'dead',
      treasureIds: ['treasure_004', null, null],
    });
    const survivor = makeDisciple('survivor', 'water', { level: 3, expeditionsCompleted: 1 });
    const outsider = makeDisciple('outsider', 'water', { level: 3, expeditionsCompleted: 0 });
    const save = makeSave([dead, survivor, outsider], {
      activeExpedition: makeExpedition([dead.id, survivor.id], { objectiveCompleted: true }),
    });
    const settled = settleExpedition(save, 'victory');
    expect(settled.nextState.memorials).toHaveLength(1);
    expect(settled.nextState.memorials![0].discipleId).toBe(dead.id);
    expect(settled.nextState.memorials![0].equippedTreasureIds).toEqual(['treasure_004']);
    expect(settled.nextState.disciples[survivor.id].expeditionsCompleted).toBe(2);
    expect(settled.nextState.disciples[outsider.id].expeditionsCompleted).toBe(0);

    // 无损撤回（悬赏达成）同样累计；未达成悬赏的撤回不累计
    const retreatSave = makeSave([makeDisciple('retreater', 'fire', { expeditionsCompleted: 0 })], {
      activeExpedition: makeExpedition(['retreater'], { objectiveCompleted: true }),
    });
    const retreated = settleExpedition(retreatSave, 'retreat');
    expect(retreated.nextState.disciples.retreater.expeditionsCompleted).toBe(1);
    const plainSave = makeSave([makeDisciple('plain', 'fire', { expeditionsCompleted: 0 })], {
      activeExpedition: makeExpedition(['plain'], { objectiveCompleted: false }),
    });
    const plainRetreat = settleExpedition(plainSave, 'retreat');
    expect(plainRetreat.nextState.disciples.plain.expeditionsCompleted).toBe(0);

    // 教学局不累计
    const tutorialSave = makeSave([makeDisciple('tutorial_star', 'water', { expeditionsCompleted: 0 })], {
      activeExpedition: makeExpedition(['tutorial_star'], { isTutorial: true }),
    });
    const tutorialVictory = settleExpedition(tutorialSave, 'victory');
    expect(tutorialVictory.nextState.disciples.tutorial_star.expeditionsCompleted).toBe(0);
  });
});

describe('SPEC-058 M4：传功玉简五折半级继承与一次性消耗', () => {
  function buildScrollSave(skillLevel = 5): { save: GameSave; memorialId: string; receiver: Disciple } {
    const fallen = makeDisciple('scroll_fallen', 'metal', {
      level: 4,
      expeditionsCompleted: 2,
      learnedSkillIds: ['skill_metal_1'],
      skillLevels: { skill_metal_1: skillLevel },
    });
    const record = createMemorialRecord(fallen, { deathTier: 'outer', deathTurn: 2 });
    const receiver = makeDisciple('receiver', 'metal', {
      level: 3,
      learnedSkillIds: ['skill_metal_2'],
      equippedSkillIds: ['skill_metal_2'],
      skillLevels: { skill_metal_2: 1 },
    });
    const save = makeSave([receiver], { memorials: [record], spiritStones: 1000 });
    return { save, memorialId: record.id, receiver };
  }

  it('费用为藏经阁学习价 5 折、继承 max(1, floor(原级/2)) 级，领取后置 claimed 且不可重复', () => {
    const { save, memorialId, receiver } = buildScrollSave(5);
    expect(getLegacyScrollInheritedLevel(5)).toBe(2);
    expect(getLegacyScrollInheritedLevel(1)).toBe(1);
    expect(getLegacyScrollInheritedLevel(0)).toBe(1);
    expect(getLegacyScrollInheritedLevel(undefined)).toBe(1);
    expect(getLegacyScrollLearnCost(save)).toBe(Math.round(getLibraryLearnCost(0) * 0.5));

    const result = claimLegacyScroll(save, memorialId, receiver.id, 'skill_metal_1');
    expect(result.ok).toBe(true);
    expect(result.cost).toBe(200);
    expect(result.nextSave.spiritStones).toBe(800);
    const learned = result.nextSave.disciples[receiver.id];
    expect(learned.learnedSkillIds).toContain('skill_metal_1');
    expect(learned.skillLevels.skill_metal_1).toBe(2);
    const scroll = result.nextSave.memorials![0].legacyScroll!;
    expect(scroll.claimed).toBe(true);
    expect(scroll.claimedByDiscipleId).toBe(receiver.id);
    expect(scroll.claimedSkillId).toBe('skill_metal_1');
    // 原存档不被就地修改
    expect(save.disciples[receiver.id].learnedSkillIds).not.toContain('skill_metal_1');
    expect(save.memorials![0].legacyScroll!.claimed).toBe(false);

    const again = claimLegacyScroll(result.nextSave, memorialId, receiver.id, 'skill_metal_1');
    expect(again.ok).toBe(false);
    expect(again.nextSave).toBe(result.nextSave);
    // 同一玉简也不可改领另一名弟子
    const other = makeDisciple('other', 'metal', { learnedSkillIds: [], skillLevels: {} });
    const withOther = { ...result.nextSave, disciples: { ...result.nextSave.disciples, other } };
    expect(claimLegacyScroll(withOther, memorialId, 'other', 'skill_metal_1').ok).toBe(false);
  });

  it('领取校验：异五行/非空闲/已学会/技能栏满/灵石不足/非玉简技能均拒绝', () => {
    const { save, memorialId } = buildScrollSave(3);
    const wrongElement = makeDisciple('wood_receiver', 'wood');
    const busy = makeDisciple('busy', 'metal', { status: 'meditating' });
    const already = makeDisciple('already', 'metal', { learnedSkillIds: ['skill_metal_1'] });
    const full = makeDisciple('full', 'metal', {
      learnedSkillIds: ['skill_metal_2', 'skill_metal_3', 'skill_metal_4', 'skill_metal_5', 'skill_metal_6', 'skill_wood_1'],
      skillLevels: {},
    });
    const extra = makeSave([wrongElement, busy, already, full], {
      memorials: save.memorials,
      spiritStones: 1000,
    });
    expect(claimLegacyScroll(extra, memorialId, wrongElement.id, 'skill_metal_1').ok).toBe(false);
    expect(claimLegacyScroll(extra, memorialId, busy.id, 'skill_metal_1').ok).toBe(false);
    expect(claimLegacyScroll(extra, memorialId, already.id, 'skill_metal_1').ok).toBe(false);
    expect(claimLegacyScroll(extra, memorialId, full.id, 'skill_metal_1').ok).toBe(false);
    const notInScroll = makeDisciple('not_in_scroll', 'metal', { learnedSkillIds: [], skillLevels: {} });
    const withNot = { ...extra, disciples: { ...extra.disciples, not_in_scroll: notInScroll } };
    expect(claimLegacyScroll(withNot, memorialId, 'not_in_scroll', 'skill_metal_2').ok).toBe(false);

    const poorReceiver = makeDisciple('poor', 'metal', { learnedSkillIds: [], skillLevels: {} });
    const poorSave = makeSave([poorReceiver], { memorials: save.memorials, spiritStones: 199 });
    const poor = claimLegacyScroll(poorSave, memorialId, 'poor', 'skill_metal_1');
    expect(poor.ok).toBe(false);
    expect(poor.reason).toContain('灵石不足');
    expect(poor.cost).toBe(200);
  });

  it('藏经阁 learnSkill 与 findAvailableLegacyScroll 自动使用传功玉简并统一走 claimLegacyScroll', () => {
    const { save, memorialId, receiver } = buildScrollSave(4);
    const option = findAvailableLegacyScroll(save, receiver.id, 'skill_metal_1');
    expect(option).toEqual({ memorialId, cost: 200, inheritedLevel: 2 });
    expect(findAvailableLegacyScroll(save, receiver.id, 'skill_metal_2')).toBeNull();

    const learned = learnSkill(save, receiver.id, 'skill_metal_1');
    expect(learned.ok).toBe(true);
    expect(learned.cost).toBe(200);
    expect(learned.nextSave.spiritStones).toBe(800);
    expect(learned.nextSave.disciples[receiver.id].skillLevels.skill_metal_1).toBe(2);
    expect(learned.nextSave.memorials![0].legacyScroll!.claimed).toBe(true);
    expect(findAvailableLegacyScroll(learned.nextSave, receiver.id, 'skill_metal_1')).toBeNull();
  });
});

describe('SPEC-058 M4：全宗门唯一遗志印记与五行×等级梯度聚合', () => {
  it('5 行 × 4 档梯度表数值完整且 getLegacyWillBonus 返回对应词条', () => {
    const expected: Record<ElementType, Record<3 | 4 | 5 | 6, Record<string, number>>> = {
      metal: { 3: { atkPct: 0.04, critRate: 2 }, 4: { atkPct: 0.06, critRate: 3 }, 5: { atkPct: 0.08, critRate: 4 }, 6: { atkPct: 0.1, critRate: 5 } },
      wood: { 3: { hpPct: 0.05, healPct: 0.05 }, 4: { hpPct: 0.07, healPct: 0.07 }, 5: { hpPct: 0.1, healPct: 0.1 }, 6: { hpPct: 0.12, healPct: 0.12 } },
      water: { 3: { speed: 1, evasion: 3 }, 4: { speed: 2, evasion: 4 }, 5: { speed: 2, evasion: 6 }, 6: { speed: 3, evasion: 7 } },
      fire: { 3: { skillDamagePct: 0.04, hitRate: 3 }, 4: { skillDamagePct: 0.06, hitRate: 4 }, 5: { skillDamagePct: 0.08, hitRate: 6 }, 6: { skillDamagePct: 0.1, hitRate: 7 } },
      earth: { 3: { resistPct: 0.04, deathDoorResist: 4 }, 4: { resistPct: 0.06, deathDoorResist: 6 }, 5: { resistPct: 0.08, deathDoorResist: 8 }, 6: { resistPct: 0.1, deathDoorResist: 10 } },
    };
    for (const element of Object.keys(expected) as ElementType[]) {
      for (const level of [3, 4, 5, 6] as const) {
        expect(LEGACY_WILL_GRADES[element][level]).toEqual(expected[element][level]);
        expect(getLegacyWillBonus(makeWill(element, level))).toEqual(expected[element][level]);
      }
    }
    expect(getLegacyWillBonus(null)).toEqual({});
  });

  it('computeDiscipleStats 实时按梯度聚合五行遗志（含治疗与技能伤害倍率）', () => {
    const disciple = makeDisciple('agg', 'earth', { level: 4, spiritRootValue: 30 });
    const base = computeDiscipleStats(disciple);
    for (const level of [3, 4, 5, 6] as const) {
      const metal = computeDiscipleStats(disciple, { activeLegacyWill: makeWill('metal', level) });
      const metalPct = LEGACY_WILL_GRADES.metal[level].atkPct!;
      expect(metal.atk).toBeCloseTo(Math.round(base.atk * (1 + metalPct) * 100) / 100, 2);
      expect(metal.critRate).toBeCloseTo(base.critRate + LEGACY_WILL_GRADES.metal[level].critRate!, 5);

      const wood = computeDiscipleStats(disciple, { activeLegacyWill: makeWill('wood', level) });
      const woodPct = LEGACY_WILL_GRADES.wood[level].hpPct!;
      expect(Math.abs(wood.maxHp - base.maxHp * (1 + woodPct))).toBeLessThanOrEqual(1);
      expect(wood.healMultiplier).toBeCloseTo(1 + LEGACY_WILL_GRADES.wood[level].healPct!, 5);

      const water = computeDiscipleStats(disciple, { activeLegacyWill: makeWill('water', level) });
      expect(water.speed).toBeCloseTo(base.speed + LEGACY_WILL_GRADES.water[level].speed!, 5);
      expect(water.evasion).toBeCloseTo(base.evasion + LEGACY_WILL_GRADES.water[level].evasion!, 5);

      const fire = computeDiscipleStats(disciple, { activeLegacyWill: makeWill('fire', level) });
      expect(fire.skillMultiplier).toBeCloseTo(base.skillMultiplier * (1 + LEGACY_WILL_GRADES.fire[level].skillDamagePct!), 5);
      expect(fire.hitRate).toBeCloseTo(base.hitRate + LEGACY_WILL_GRADES.fire[level].hitRate!, 5);

      const earth = computeDiscipleStats(disciple, { activeLegacyWill: makeWill('earth', level) });
      const earthPct = LEGACY_WILL_GRADES.earth[level].resistPct! * 100;
      for (const element of ['metal', 'wood', 'water', 'fire', 'earth'] as const) {
        expect(earth.resistances[element]).toBeCloseTo(base.resistances[element] + earthPct, 5);
      }
      expect(earth.deathDoorResist).toBeCloseTo(base.deathDoorResist + LEGACY_WILL_GRADES.earth[level].deathDoorResist!, 5);
    }
  });

  it('全宗唯一：切换遗志仅保留后挂接的一道，可随时免费卸下，不改写存档弟子面板', () => {
    const d1 = makeDisciple('d1', 'metal', { level: 3, expeditionsCompleted: 2 });
    const d2 = makeDisciple('d2', 'wood', { level: 5, expeditionsCompleted: 4 });
    const rec1 = createMemorialRecord(d1, { deathTier: 'outer', deathTurn: 1 });
    const rec2 = createMemorialRecord(d2, { deathTier: 'deep', deathTurn: 2 });
    const save = makeSave([makeDisciple('living', 'fire')], {
      memorials: [rec1, rec2],
      spiritStones: 500,
    });
    const will1 = rec1.legacyWill!;
    const will2 = rec2.legacyWill!;

    const attach1 = setActiveLegacyWill(save, will1.id);
    expect(attach1.ok).toBe(true);
    expect(attach1.nextSave.activeLegacyWillId).toBe(will1.id);
    expect(attach1.nextSave.spiritStones).toBe(500);
    expect(getActiveLegacyWill(attach1.nextSave)?.id).toBe(will1.id);

    const attach2 = setActiveLegacyWill(attach1.nextSave, will2.id);
    expect(attach2.ok).toBe(true);
    expect(attach2.nextSave.activeLegacyWillId).toBe(will2.id);
    const active = getActiveLegacyWill(attach2.nextSave);
    expect(active?.id).toBe(will2.id);
    // 仅生效后一道：木系遗志不应叠加金系
    const living = attach2.nextSave.disciples.living;
    const base = computeDiscipleStats(living);
    const withActive = computeDiscipleStats(living, { activeLegacyWill: active });
    expect(withActive.atk).toBe(base.atk);
    expect(withActive.maxHp).toBe(Math.round(base.maxHp * 1.1));

    // 不修改存档内的弟子面板
    const panelBefore = save.disciples.living.maxHp;
    expect(attach2.nextSave.disciples.living.maxHp).toBe(panelBefore);

    const detach = setActiveLegacyWill(attach2.nextSave, null);
    expect(detach.ok).toBe(true);
    expect(detach.nextSave.activeLegacyWillId).toBeNull();
    expect(getActiveLegacyWill(detach.nextSave)).toBeNull();

    const missing = setActiveLegacyWill(attach2.nextSave, 'will:not-found');
    expect(missing.ok).toBe(false);
    expect(missing.nextSave).toBe(attach2.nextSave);
  });

  it('hasPendingMemorialAction：未领玉简 / 有遗志未挂载 / 高阶未抉择时亮红点', () => {
    const eligibility = makeDisciple('e1', 'metal', { level: 3, expeditionsCompleted: 2 });
    const member = createMemorialRecord(eligibility, { deathTier: 'outer', deathTurn: 1 });
    expect(hasPendingMemorialAction(null)).toBe(false);
    const base = makeSave([makeDisciple('living', 'metal')], { memorials: [member] });
    expect(hasPendingMemorialAction(base)).toBe(true);
    const withWill = setActiveLegacyWill(base, member.legacyWill!.id).nextSave;
    expect(hasPendingMemorialAction(withWill)).toBe(true); // 仍有未领玉简
    const claimed = claimLegacyScroll(
      { ...withWill, disciples: { ...withWill.disciples, living: makeDisciple('living', 'metal', { learnedSkillIds: [], skillLevels: {} }) } },
      member.id,
      'living',
      'skill_metal_1',
    ).nextSave;
    expect(hasPendingMemorialAction(claimed)).toBe(false);

    // Lv1 空传承碑文不触发红点
    const emptyMemorial = createMemorialRecord(makeDisciple('novice', 'metal', { level: 1, expeditionsCompleted: 0 }), {
      deathTier: 'outer',
      deathTurn: 1,
    });
    expect(hasPendingMemorialAction(makeSave([], { memorials: [emptyMemorial] }))).toBe(false);
  });

  it('出战透传：createCombatState / DiscipleEntity 依据唯一遗志实时聚合属性，木系遗志提升实际治疗量', () => {
    const healer = syncDisciplePanel(makeDisciple('healer', 'water', {
      level: 3,
      skillLevels: { skill_water_2: 1 },
      learnedSkillIds: ['skill_water_2'],
      equippedSkillIds: ['skill_water_2'],
      maxHp: 100,
      hp: 100,
    }));
    healer.hp = healer.maxHp;
    const target = syncDisciplePanel(makeDisciple('target', 'wood', { level: 3 }));
    target.hp = target.maxHp;
    const woodWill = makeWill('wood', 3, 'heal');
    const baseCombat = createCombatState([healer, target], ['healer', 'target'], 'normal', 0, 7).nextState;
    const willCombat = createCombatState([healer, target], ['healer', 'target'], 'normal', 0, 7, undefined, 'outer', woodWill).nextState;
    const baseHealerStats = baseCombat.stats['player:healer'];
    const willHealerStats = willCombat.stats['player:healer'];
    expect(baseHealerStats.healMultiplier).toBe(1);
    expect(willHealerStats.healMultiplier).toBeCloseTo(1.05, 5);
    expect(Math.abs(willHealerStats.maxHp - Math.round(baseHealerStats.maxHp * 1.05))).toBeLessThanOrEqual(1);

    const targetId = 'player:target';
    const prep = (state: CombatState): CombatState => ({
      ...state,
      units: state.units.map((unit) => (unit.unitId === targetId ? { ...unit, hp: 1, maxHp: 9999 } : unit)),
    });
    const baseHeal = executeSkill(prep(baseCombat), 'player:healer', 'skill_water_2', [targetId], 9);
    const willHeal = executeSkill(prep(willCombat), 'player:healer', 'skill_water_2', [targetId], 9);
    const baseValue = baseHeal.events.find((event) => event.type === 'HEAL' && event.unitId === targetId)?.value ?? 0;
    const willValue = willHeal.events.find((event) => event.type === 'HEAL' && event.unitId === targetId)?.value ?? 0;
    expect(willValue).toBeGreaterThan(baseValue);
    expect(willValue).toBeGreaterThanOrEqual(Math.round(baseValue * 1.05));
    expect(willValue).toBeLessThanOrEqual(Math.round(baseValue * 1.05) + 1);

    const combatUnit = createCombatUnitFromDisciple(healer, 1, woodWill);
    const expectedStats = computeDiscipleStats(healer, { activeLegacyWill: woodWill });
    expect(combatUnit.maxHp).toBe(expectedStats.maxHp);
    expect(syncDisciplePanel(healer).maxHp).toBe(baseHealerStats.maxHp);
  });
});

describe('SPEC-058 M4：金丹/元婴二选一（本命遗物 / 师徒薪火）与先贤遗泽兼容', () => {
  it('先贤遗泽动态 ID 解析：名称、品阶、图标复用基础法宝并叠加五行微幅词条', () => {
    const metalId = makeLegacyRelicId('treasure_002', 'metal');
    expect(metalId).toBe('legacy_relic:treasure_002:metal');
    expect(isLegacyRelicId(metalId)).toBe(true);
    expect(isLegacyRelicId('treasure_002')).toBe(false);
    expect(getBaseTreasureId(metalId)).toBe('treasure_002');
    expect(makeLegacyRelicId(metalId, 'fire')).toBe('legacy_relic:treasure_002:fire');
    expect(getTreasureTier(metalId)).toBe('huang');
    const relic = getTreasure(metalId)!;
    expect(relic.name).toBe('先贤遗泽·淬锋短剑');
    expect(relic.tier).toBe('huang');
    expect(relic.modifiers.atkPct).toBeCloseTo(0.12, 5);

    const woodRelic = getTreasure(makeLegacyRelicId('treasure_001', 'wood'))!;
    expect(woodRelic.name).toBe('先贤遗泽·玄铁护臂');
    expect(woodRelic.modifiers.hpPct).toBeCloseTo(0.13, 5);
    const waterRelic = getTreasure(makeLegacyRelicId('treasure_004', 'water'))!;
    expect(waterRelic.modifiers.evasion).toBe(4);
    const fireRelic = getTreasure(makeLegacyRelicId('treasure_006', 'fire'))!;
    expect(fireRelic.modifiers.critRate).toBe(12);
    const earthRelic = getTreasure(makeLegacyRelicId('treasure_007', 'earth'))!;
    expect(earthRelic.modifiers.resistPct).toBeCloseTo(0.1, 5);
    // 保留本体词条与 flag
    const flagRelic = getTreasure(makeLegacyRelicId('treasure_025', 'earth'))!;
    expect(flagRelic.flags).toContain('scarecrow');
    expect(flagRelic.tier).toBe('di');
  });

  it('本命遗物：从未佩戴法宝快照择一铭刻入宝库；无佩戴禁选；选定后锁定不可兼得', () => {
    const fallen = makeDisciple('relic_fallen', 'metal', { level: 5, expeditionsCompleted: 4 });
    const ready = createMemorialRecord(fallen, { deathTier: 'abyss', deathTurn: 6 });
    ready.equippedTreasureIds = ['treasure_002', 'treasure_025'];
    const save = makeSave([makeDisciple('heir', 'metal', { level: 3 })], { memorials: [ready] });

    const wrongSource = claimHighTierRelic(save, ready.id, 'treasure_041');
    expect(wrongSource.ok).toBe(false);
    expect(wrongSource.nextSave).toBe(save);

    const result = claimHighTierRelic(save, ready.id, 'treasure_002');
    expect(result.ok).toBe(true);
    const relicId = 'legacy_relic:treasure_002:metal';
    expect(result.nextSave.inventoryTreasureIds).toContain(relicId);
    const record = result.nextSave.memorials![0];
    expect(record.highTierLegacyChoice).toBe('relic');
    expect(record.highTierRewardSummary).toContain('先贤遗泽·淬锋短剑');

    // 选后严格锁定：再次遗物或改选薪火均失败
    const secondRelic = claimHighTierRelic(result.nextSave, ready.id, 'treasure_025');
    expect(secondRelic.ok).toBe(false);
    expect(secondRelic.nextSave).toBe(result.nextSave);
    const switchHeir = claimHighTierHeir(result.nextSave, ready.id, 'heir');
    expect(switchHeir.ok).toBe(false);
    expect(switchHeir.nextSave).toBe(result.nextSave);
    expect(result.nextSave.memorials![0].highTierLegacyChoice).toBe('relic');

    // 无佩戴法宝：禁选并提示原因
    const emptyReady = { ...ready, id: 'mem:empty_relic', equippedTreasureIds: [] };
    const emptySave = makeSave([], { memorials: [emptyReady] });
    const noRelic = claimHighTierRelic(emptySave, emptyReady.id, 'treasure_002');
    expect(noRelic.ok).toBe(false);
    expect(noRelic.reason).toContain('未佩戴法宝');
    expect(emptySave.memorials![0].highTierLegacyChoice).toBeNull();
  });

  it('先贤遗泽法宝可正常穿脱、同名互斥、天级上限与洗髓灵根兼容', () => {
    const relicId = makeLegacyRelicId('treasure_002', 'metal');
    const owner = makeDisciple('owner', 'metal', { level: 3, learnedSkillIds: [], equippedSkillIds: [], skillLevels: {} });
    const baseSave = makeSave([owner], { inventoryTreasureIds: [relicId, 'treasure_002', 'treasure_041'] });
    const beforeStats = computeDiscipleStats(owner);

    const equipped = equipTreasure(baseSave, owner.id, 0, relicId);
    expect(equipped.ok).toBe(true);
    const after = equipped.nextSave.disciples[owner.id];
    expect(after.treasureIds[0]).toBe(relicId);
    expect(after.atk).toBeCloseTo(Math.round(beforeStats.atk * 1.12 * 100) / 100, 1);
    expect(computeDiscipleStats(after).atk).toBeCloseTo(after.atk, 1);

    // 同名冲突按基础法宝 ID 判定
    const conflict = equipTreasure(equipped.nextSave, owner.id, 1, 'treasure_002');
    expect(conflict.ok).toBe(false);
    expect(conflict.reason).toContain('同名');

    // 天级遗泽品阶复用基础法宝；同基础法宝仍按同名互斥
    const tianRelic = makeLegacyRelicId('treasure_041', 'fire');
    expect(getTreasureTier(tianRelic)).toBe('tian');
    const tianSave = makeSave([owner], { inventoryTreasureIds: [tianRelic, 'treasure_041'] });
    const firstTian = equipTreasure(tianSave, owner.id, 0, tianRelic);
    expect(firstTian.ok).toBe(true);
    const secondTian = equipTreasure(firstTian.nextSave, owner.id, 1, 'treasure_041');
    expect(secondTian.ok).toBe(false);
    expect(secondTian.reason).toBeTruthy();

    const returned = returnTreasuresToInventory(equipped.nextSave, owner.id);
    expect(returned.returnedTreasures).toEqual([relicId]);
    expect(returned.nextSave.inventoryTreasureIds).toContain(relicId);

    // 洗髓灵根：遗泽法宝品阶复用基础法宝，可作为高品阶洗髓材料被消耗
    const washDisciple = makeDisciple('wash', 'metal', {
      level: 2,
      spiritRootValue: 30,
      breakthroughReady: true,
    });
    const washSave = makeSave([washDisciple], {
      spiritStones: 5000,
      inventoryTreasureIds: [tianRelic],
      activeExpedition: null,
    });
    expect(getEligibleWashTreasures(washSave, washDisciple)).toContain(tianRelic);
    const washResult = attemptBreakthrough(washSave, washDisciple.id, 'wash_root', 17, tianRelic);
    expect(washResult.ok).toBe(true);
    expect(washResult.succeeded).toBe(true);
    expect(washResult.nextSave.inventoryTreasureIds).not.toContain(tianRelic);
    expect(washResult.nextSave.disciples[washDisciple.id].spiritRootValue).toBeGreaterThanOrEqual(90);
  });

  it('师徒薪火：优先继承先贤未拥有的破境命格，否则按下一级门槛 25% 传承经验并写入师承来源', () => {
    const fallen = makeDisciple('heir_fallen', 'metal', { level: 5, expeditionsCompleted: 4 });
    const ready = createMemorialRecord(fallen, { deathTier: 'outer', deathTurn: 4 });
    ready.realmPerksAtDeath = ['perk_foundation_ap_max', 'perk_golden_core_dao_guard'];
    const heir = makeDisciple('heir_living', 'metal', { level: 3, exp: 0 });
    const wrongElement = makeDisciple('heir_wrong', 'fire');
    const deadHeir = makeDisciple('heir_dead', 'metal', { status: 'dead' });
    const busyHeir = makeDisciple('heir_busy', 'metal', { status: 'meditating' });
    const save = makeSave([heir, wrongElement, deadHeir, busyHeir], { memorials: [ready] });

    expect(claimHighTierHeir(save, ready.id, wrongElement.id).ok).toBe(false);
    expect(claimHighTierHeir(save, ready.id, deadHeir.id).ok).toBe(false);
    expect(claimHighTierHeir(save, ready.id, busyHeir.id).ok).toBe(false);

    const inherited = claimHighTierHeir(save, ready.id, heir.id);
    expect(inherited.ok).toBe(true);
    const nextHeir = inherited.nextSave.disciples[heir.id];
    expect(nextHeir.realmPerks).toEqual(['perk_foundation_ap_max']);
    expect(nextHeir.mentorRecordId).toBe(ready.id);
    expect(nextHeir.exp).toBe(0);
    expect(inherited.nextSave.memorials![0].highTierLegacyChoice).toBe('heir');
    expect(inherited.nextSave.memorials![0].highTierRewardSummary).toContain('紫府初开');
    expect(claimHighTierHeir(inherited.nextSave, ready.id, 'heir_living').ok).toBe(false);
    expect(claimHighTierRelic(inherited.nextSave, ready.id, 'treasure_002').ok).toBe(false);

    // 若受徒已拥有先贤所有命格，则改发 25% 经验（按正常瓶颈规则）
    const expSave = {
      ...save,
      disciples: {
        ...save.disciples,
        [heir.id]: makeDisciple('heir_living', 'metal', {
          level: 3,
          exp: 0,
          realmPerks: ['perk_foundation_ap_max', 'perk_golden_core_dao_guard'],
        }),
      },
    };
    const expResult = claimHighTierHeir(expSave, ready.id, heir.id);
    expect(expResult.ok).toBe(true);
    const expHeir = expResult.nextSave.disciples[heir.id];
    const expectedGain = Math.max(60, Math.round(EXP_THRESHOLDS[2] * 0.25));
    expect(expHeir.exp).toBe(expectedGain);
    expect(expHeir.level).toBe(3);
    expect(expHeir.mentorRecordId).toBe(ready.id);

    // 非金丹/元婴碑不可选高阶
    const low = makeMemorial('metal', 4, { highTierEligible: false });
    const lowSave = makeSave([heir], { memorials: [low] });
    expect(claimHighTierRelic(lowSave, low.id, 'treasure_002').ok).toBe(false);
    expect(claimHighTierHeir(lowSave, low.id, heir.id).ok).toBe(false);
  });
});
