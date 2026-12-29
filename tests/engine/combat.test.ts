import { describe, expect, it } from 'vitest';
import type { CombatState, CombatUnit, ComputedStats, Disciple, ExpeditionState, GameEvent } from '../../src/core/types/common.types';
import { AP_INITIAL, FLEE_DAO_HEART, SHIELD_RATIO_CAP, SHIELD_TURN_DECAY_RATIO } from '../../src/core/constants/combat.constants';
import { createCombatState, dispatchCombatAction, stepEnemyTurn, stepSingleEnemyTurn } from '../../src/modules/combat/CombatEngine';
import { buildEncounter, getEncounterScaling } from '../../src/modules/enemies/EncounterBuilder';
import { chooseEnemyAction, previewEnemyIntent, selectMonsterSkill } from '../../src/modules/enemies/EnemyAI';
import { randomPick } from '../../src/core/utils/rng';
import { ENLIGHTENMENT_LIST } from '../../src/data/tables/enlightenment.table';
import { forceMove, refillPositions, swapPositions } from '../../src/modules/combat/PositionSystem';
import { computeDiscipleStats, applyStatuses } from '../../src/modules/stats/AttributeAggregator';
import { computeSplitDamage } from '../../src/modules/stats/CombatFormulas';
import { DiscipleEntity } from '../../src/modules/disciples/DiscipleEntity';
import { getDaoHeartPhase } from '../../src/modules/disciples/DaoHeartSystem';
import { daoHeartPhaseOf } from '../../src/scenes/overlays/SettlementModal';
import { hasTreasureFlag } from '../../src/data/tables/treasures.table';
import { SKILL_LIST, isAoeSkill, SKILLS, sortSkillIdsByApCost, type SkillDef } from '../../src/data/tables/skills.table';
import { describeSkillEffects, formatSkillCd } from '../../src/data/skillPresenter';
import { damageCombatUnit, executeMonsterSkill, executeSkill } from '../../src/modules/combat/SkillExecutor';
import { MONSTERS } from '../../src/data/tables/monsters.table';
import { beginTurn, buildTurnOrder } from '../../src/modules/combat/TurnTimeline';
import { POTION_IDS } from '../../src/modules/disciples/DiscipleEntity';
import { createInitialSave } from '../../src/modules/sect/SectManager';
import { useGameStore } from '../../src/store/useGameStore';
import { getNoTargetReason } from '../../src/scenes/combat/CombatHud';
import { syncCombatOutcomeToExpedition } from '../../src/modules/expedition/NodeEventResolver';

function makeDisciple(id: string, speed: number): Disciple {
  const learned = ['skill_metal_1', 'skill_metal_2', 'skill_metal_3', 'skill_metal_4'];
  return {
    id,
    name: id,
    avatarVariant: 1,
    element: 'metal',
    spiritRootValue: 50,
    level: 1,
    exp: 0,
    maxHp: 200,
    hp: 200,
    atk: 30,
    critRate: 5,
    hitRate: 100,
    evasion: 0,
    speed,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65,
    forgeTier: 0,
    learnedSkillIds: learned,
    equippedSkillIds: learned,
    skillLevels: Object.fromEntries(learned.map((skill) => [skill, 1])),
    positiveTraits: [],
    negativeTraits: [],
    treasureIds: [null, null, null],
    status: 'idle',
    recoveryTurnsLeft: 1,
    daoHeart: 0,
  };
}

describe('矩阵2/3：灵气多动、调息、编队与站位', () => {
  it('速度排序决定行动轴，同速我方优先且站位小者优先', () => {
    const slow = makeDisciple('slow', 8);
    const fast = makeDisciple('fast', 20);
    const result = createCombatState([slow, fast], [slow.id, fast.id], 'normal', 0, 3);
    expect(result.nextState.turnOrder[0]).toContain('fast');
    expect(result.nextState.activeUnitId).toContain('fast');
  });

  it('单回合连续释放多技能扣 AP；同技能 1 CD 禁止复读；手动结束保留余量', () => {
    const party = [makeDisciple('a', 30), makeDisciple('b', 5)];
    const initial = createCombatState(party, ['a', 'b'], 'normal', 0, 5).nextState;
    const actorId = initial.activeUnitId!;
    const apBefore = initial.units.find((unit) => unit.unitId === actorId)!.ap;
    expect(apBefore).toBe(AP_INITIAL);

    const first = dispatchCombatAction(initial, { type: 'USE_SKILL', unitId: actorId, skillId: 'skill_metal_1', targetUnitId: initial.units.find((unit) => unit.faction === 'enemy')!.unitId }, 5);
    const afterFirst = first.nextState.units.find((unit) => unit.unitId === actorId)!;
    expect(afterFirst.ap).toBe(apBefore - 1);
    expect(afterFirst.skillCooldowns.skill_metal_1).toBe(1);
    expect(first.nextState.activeUnitId).toBe(actorId);

    const second = dispatchCombatAction(first.nextState, { type: 'USE_SKILL', unitId: actorId, skillId: 'skill_metal_2', targetUnitId: first.nextState.units.find((unit) => unit.faction === 'enemy')!.unitId }, 6);
    const afterSecond = second.nextState.units.find((unit) => unit.unitId === actorId)!;
    expect(afterSecond.ap).toBe(apBefore - 3);

    const repeat = dispatchCombatAction(second.nextState, { type: 'USE_SKILL', unitId: actorId, skillId: 'skill_metal_1' }, 7);
    const afterRepeat = repeat.nextState.units.find((unit) => unit.unitId === actorId)!;
    expect(afterRepeat.ap).toBe(afterSecond.ap);
    expect(afterRepeat.skillCooldowns.skill_metal_1).toBe(1);

    const ended = dispatchCombatAction(second.nextState, { type: 'END_TURN', unitId: actorId }, 7);
    expect(ended.nextState.activeUnitId).not.toBe(actorId);
  });

  it('丹药固定 1 CD 且不同丹药 CD 各自独立', () => {
    const party = [makeDisciple('healer', 30), makeDisciple('ally', 5)];
    const initial = createCombatState(party, ['healer', 'ally'], 'normal', 0, 9).nextState;
    const withBackpack = {
      ...initial,
      backpack: POTION_IDS.map((itemId) => ({ itemId, kind: 'potion' as const, quantity: 3 })),
    };
    const actorId = withBackpack.activeUnitId!;
    const first = dispatchCombatAction(withBackpack, { type: 'USE_POTION', unitId: actorId, itemId: 'potion_heal', targetUnitId: actorId }, 9);
    const second = dispatchCombatAction(first.nextState, { type: 'USE_POTION', unitId: actorId, itemId: 'potion_clarity', targetUnitId: actorId }, 10);
    const unit = second.nextState.units.find((candidate) => candidate.unitId === actorId)!;
    expect(unit.potionCooldowns.potion_heal).toBe(1);
    expect(unit.potionCooldowns.potion_clarity).toBe(1);
    expect(unit.potionCooldowns.potion_purge).toBe(0);
    expect(unit.ap).toBe(AP_INITIAL - 2);
  });

  it('主动换位消耗 1 AP，定身时禁止换位', () => {
    const party = [makeDisciple('front', 30), makeDisciple('back', 5)];
    const initial = createCombatState(party, ['front', 'back'], 'normal', 0, 11).nextState;
    const actor = initial.units.find((unit) => unit.sourceId === 'front')!;
    const ally = initial.units.find((unit) => unit.sourceId === 'back')!;
    const swapped = dispatchCombatAction(initial, { type: 'SWAP_POSITION', unitId: actor.unitId, targetUnitId: ally.unitId }, 11);
    expect(swapped.nextState.units.find((unit) => unit.unitId === actor.unitId)!.position).toBe(2);
    expect(swapped.nextState.units.find((unit) => unit.unitId === actor.unitId)!.ap).toBe(AP_INITIAL - 1);

    const rooted = {
      ...initial,
      units: initial.units.map((unit) => unit.unitId === actor.unitId
        ? { ...unit, statuses: [...unit.statuses, { id: 'root-test', kind: 'root' as const, remainingTurns: 2, potency: 1 }] }
        : unit),
    };
    const blocked = dispatchCombatAction(rooted, { type: 'SWAP_POSITION', unitId: actor.unitId, targetUnitId: ally.unitId }, 11);
    expect(blocked.nextState.units.find((unit) => unit.unitId === actor.unitId)!.position).toBe(1);
  });

  it('前期外围普通战 3 怪、筑基及高阶普通战 4 怪，精英固定 4 怪编队', () => {
    const outerNormal = buildEncounter('normal', 21, 'outer').nextState;
    const deepNormal = buildEncounter('normal', 21, 'deep').nextState;
    const elite = buildEncounter('elite', 22).nextState;
    expect(outerNormal).toHaveLength(3);
    expect(deepNormal).toHaveLength(4);
    expect(elite.map((unit) => unit.sourceId)).toEqual([
      'monster_stone_smash_ape',
      'monster_rotten_wood_puppet',
      'monster_crimson_tail_fox',
      'monster_crimson_tail_fox',
    ]);
    expect(outerNormal.filter((unit) => unit.sourceId === 'monster_heart_corrupt_crow').length).toBeLessThanOrEqual(1);
    expect([...new Set(outerNormal.map((unit) => unit.position))]).toHaveLength(3);
    expect([...new Set(deepNormal.map((unit) => unit.position))]).toHaveLength(4);
  });

  it('1 号位阵亡后 2/3/4 自动补位；怪物每回合仅 1 动', () => {
    const party = [makeDisciple('a', 30), makeDisciple('b', 20), makeDisciple('c', 10), makeDisciple('d', 5)];
    const initial = createCombatState(party, ['a', 'b', 'c', 'd'], 'normal', 0, 31).nextState;
    const killed = refillPositions(
      initial.units.map((unit) => unit.sourceId === 'a' ? { ...unit, hp: 0, isAtDeathsDoor: false } : unit),
      'player',
    );
    expect(killed.filter((unit) => unit.faction === 'player' && unit.hp > 0).map((unit) => unit.position)).toEqual([1, 2, 3]);

    const enemyStep = stepEnemyTurn(initial, 31);
    const enemyCasts = enemyStep.events.filter((event) => event.type === 'SKILL_CAST').length;
    expect(enemyCasts).toBeLessThanOrEqual(4);
    expect(SKILL_LIST.every((skill) => skill.cd >= 1)).toBe(true);
  });

  it('治疗、护盾、回春、灼烧与伤害均与施法者灵力（atk）及技能等级挂钩', () => {
    const lowSpirit = { ...makeDisciple('water_low', 20), element: 'water' as const, spiritRootValue: 50, learnedSkillIds: ['skill_water_1', 'skill_water_2'], equippedSkillIds: ['skill_water_1', 'skill_water_2'], skillLevels: { skill_water_1: 1, skill_water_2: 1 } };
    const highSpirit = { ...lowSpirit, id: 'water_high', name: 'water_high', positiveTraits: [{ id: 'pos_006', locked: false }], skillLevels: { skill_water_1: 1, skill_water_2: 5 } };
    const allyHurt = { ...makeDisciple('earth_ally', 10), element: 'earth' as const, learnedSkillIds: ['skill_earth_1', 'skill_earth_3'], equippedSkillIds: ['skill_earth_1', 'skill_earth_3'], skillLevels: { skill_earth_1: 1, skill_earth_3: 3 } };

    const state = createCombatState([lowSpirit, highSpirit, allyHurt], ['water_low', 'water_high', 'earth_ally'], 'normal', 0, 77).nextState;
    const lowUnit = state.units.find((u) => u.sourceId === 'water_low')!;
    const highUnit = state.units.find((u) => u.sourceId === 'water_high')!;
    const earthUnit = state.units.find((u) => u.sourceId === 'earth_ally')!;

    // 压低目标生命以便观测治疗量
    const woundedState = {
      ...state,
      units: state.units.map((u) => (u.unitId === earthUnit.unitId ? { ...u, hp: 10 } : u)),
    };

    const healLow = executeSkill(woundedState, lowUnit.unitId, 'skill_water_2', [earthUnit.unitId], 1);
    const healHigh = executeSkill(woundedState, highUnit.unitId, 'skill_water_2', [earthUnit.unitId], 1);
    const lowHealVal = healLow.events.find((e) => e.type === 'HEAL')?.value ?? 0;
    const highHealVal = healHigh.events.find((e) => e.type === 'HEAL')?.value ?? 0;
    expect(lowHealVal).toBeGreaterThan(0);
    expect(highHealVal).toBeGreaterThan(lowHealVal);

    // 护盾随施法者灵力与技能等级（Lv.3）计算
    const shieldRes = executeSkill(state, earthUnit.unitId, 'skill_earth_3', [lowUnit.unitId], 2);
    const shieldVal = shieldRes.events.find((e) => e.type === 'SHIELD_GAINED')?.value ?? 0;
    expect(shieldVal).toBeGreaterThan(0);

    // 回春与灼烧挂钩施法者灵力
    const wood = { ...makeDisciple('wood_caster', 20), element: 'wood' as const, learnedSkillIds: ['skill_wood_1', 'skill_wood_2'], equippedSkillIds: ['skill_wood_1', 'skill_wood_2'], skillLevels: { skill_wood_1: 1, skill_wood_2: 4 } };
    const fire = { ...makeDisciple('fire_caster', 20), element: 'fire' as const, learnedSkillIds: ['skill_fire_1'], equippedSkillIds: ['skill_fire_1'], skillLevels: { skill_fire_1: 4 } };
    const statusState = createCombatState([wood, fire], ['wood_caster', 'fire_caster'], 'normal', 0, 88).nextState;
    const woodUnit = statusState.units.find((u) => u.sourceId === 'wood_caster')!;
    const fireUnit = statusState.units.find((u) => u.sourceId === 'fire_caster')!;
    const enemy = statusState.units.find((u) => u.faction === 'enemy')!;

    const regenRes = executeSkill(statusState, woodUnit.unitId, 'skill_wood_2', [woodUnit.unitId], 3);
    const regenStatus = regenRes.units.find((u) => u.unitId === woodUnit.unitId)!.statuses.find((s) => s.kind === 'regen');
    expect(regenStatus?.potency).toBeGreaterThan(20);

    const burnRes = executeSkill(statusState, fireUnit.unitId, 'skill_fire_1', [enemy.unitId], 4);
    const burnStatus = burnRes.units.find((u) => u.unitId === enemy.unitId)!.statuses.find((s) => s.kind === 'burn');
    expect(burnStatus?.potency).toBeGreaterThan(10);
  });

  it('CD 1 仅本轮不可复用、下轮轮到自己立即可用；CD 2 需隔 1 轮', () => {
    const party = [makeDisciple('fast', 99), makeDisciple('slow', 5)];
    let state = createCombatState(party, ['fast', 'slow'], 'normal', 0, 17).nextState;
    const fastUnit = state.units.find((unit) => unit.sourceId === 'fast')!;
    expect(state.activeUnitId).toBe(fastUnit.unitId);

    const enemyId = state.units.find((unit) => unit.faction === 'enemy')!.unitId;
    // 第 1 轮施放 CD 1（庚金剑气）与 CD 2（锋芒毕露）
    state = dispatchCombatAction(state, { type: 'USE_SKILL', unitId: fastUnit.unitId, skillId: 'skill_metal_1', targetUnitId: enemyId }, 17).nextState;
    state = dispatchCombatAction(state, { type: 'USE_SKILL', unitId: fastUnit.unitId, skillId: 'skill_metal_4' }, 18).nextState;

    const afterCast = state.units.find((unit) => unit.unitId === fastUnit.unitId)!;
    expect(afterCast.skillCooldowns.skill_metal_1).toBe(1);
    expect(afterCast.skillCooldowns.skill_metal_4).toBe(2);

    // 推进到第 2 轮再次轮到 fast 行动
    state = dispatchCombatAction(state, { type: 'END_TURN', unitId: fastUnit.unitId }, 19).nextState;
    let guard = 0;
    while (state.outcome === 'ongoing' && (state.round < 2 || state.activeUnitId !== fastUnit.unitId) && guard < 16) {
      guard += 1;
      const cur = state.units.find((unit) => unit.unitId === state.activeUnitId)!;
      if (cur.faction === 'player') {
        state = dispatchCombatAction(state, { type: 'END_TURN', unitId: cur.unitId }, 20 + guard).nextState;
      } else {
        state = stepEnemyTurn(state, 20 + guard).nextState;
      }
    }

    expect(state.round).toBe(2);
    expect(state.activeUnitId).toBe(fastUnit.unitId);
    const round2Fast = state.units.find((unit) => unit.unitId === fastUnit.unitId)!;
    expect(round2Fast.skillCooldowns.skill_metal_1).toBe(0);
    expect(round2Fast.skillCooldowns.skill_metal_4).toBe(1);

    // 第 2 轮立即可以再次释放 skill_metal_1
    const apR2Before = round2Fast.ap;
    const round2Target = state.units.find((unit) => unit.faction === 'enemy' && unit.hp > 0)!.unitId;
    state = dispatchCombatAction(state, { type: 'USE_SKILL', unitId: fastUnit.unitId, skillId: 'skill_metal_1', targetUnitId: round2Target }, 40).nextState;
    expect(state.units.find((unit) => unit.unitId === fastUnit.unitId)!.ap).toBe(apR2Before - 1);

    // 推进到第 3 轮再次轮到 fast 行动：CD 2 技能归 0 可用
    state = dispatchCombatAction(state, { type: 'END_TURN', unitId: fastUnit.unitId }, 41).nextState;
    guard = 0;
    while (state.outcome === 'ongoing' && (state.round < 3 || state.activeUnitId !== fastUnit.unitId) && guard < 16) {
      guard += 1;
      const cur = state.units.find((unit) => unit.unitId === state.activeUnitId)!;
      if (cur.faction === 'player') {
        state = dispatchCombatAction(state, { type: 'END_TURN', unitId: cur.unitId }, 50 + guard).nextState;
      } else {
        state = stepEnemyTurn(state, 50 + guard).nextState;
      }
    }

    expect(state.round).toBe(3);
    expect(state.activeUnitId).toBe(fastUnit.unitId);
    expect(state.units.find((unit) => unit.unitId === fastUnit.unitId)!.skillCooldowns.skill_metal_4).toBe(0);
  });

  it('全 30 个技能均可完整产出效果、数值、站位与调息文案', () => {
    expect(SKILL_LIST).toHaveLength(30);
    expect(formatSkillCd(1)).toBe('调息 1');
    for (const skill of SKILL_LIST) {
      const pres = describeSkillEffects(skill, 1, { atk: 30, skillMultiplier: 1 });
      expect(pres.compactSummary.trim().length).toBeGreaterThan(0);
      expect(pres.fullLines.length).toBeGreaterThan(0);
      expect(pres.positionText).toContain('施法');
      if (pres.cd === 1) {
        expect(pres.cdText).toBe('调息 1');
      }
    }
  });
});

/** SPEC-010：P0 战斗运行时状态/通明/迷障结算闭环 */
function mkUnit(id: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit {
  return {
    unitId: id, sourceId: id, faction, originalFaction: faction, position,
    element: 'metal', spiritRootValue: 50, hp: 100, maxHp: 100, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {},
    daoHeart: 0, lockedEnlightenmentId: null, hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false, scarecrowUsedInRun: false, statuses: [], ...overrides,
  };
}

function mkStats(overrides: Partial<ComputedStats> = {}): ComputedStats {
  return {
    maxHp: 100, atk: 30, critRate: 0, hitRate: 100, evasion: 0, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7,
    ...overrides,
  };
}

function mkState(units: CombatUnit[], stats: Record<string, ComputedStats> = {}, miasma = 50): CombatState {
  const all: Record<string, ComputedStats> = {};
  for (const unit of units) all[unit.unitId] = stats[unit.unitId] ?? mkStats();
  return {
    units, round: 1, activeUnitId: units[0]?.unitId ?? null, turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0, outcome: 'ongoing', encounterKind: 'normal', miasma, droppedTreasureIds: [],
    stats: all, treasureByDisciple: {}, skillLevelsByUnit: {},
  };
}

describe('SPEC-010 P0：战斗运行时状态与通明结算闭环', () => {
  it('resist_down / atk_down 通过运行时属性结算实效影响伤害', () => {
    const target = mkUnit('e', 'enemy', 1);
    const plain = mkState([mkUnit('c', 'player', 1), target], { e: mkStats({ resistances: { metal: 80, wood: 0, water: 0, fire: 0, earth: 0 } }) });
    const resistDown = mkState([
      mkUnit('c', 'player', 1),
      mkUnit('e', 'enemy', 1, { statuses: [{ id: 'rd', kind: 'resist_down', remainingTurns: 2, potency: 25, element: 'metal' }] }),
    ], { e: mkStats({ resistances: { metal: 80, wood: 0, water: 0, fire: 0, earth: 0 } }) });
    const dmg = (state: CombatState) => executeSkill(state, 'c', 'skill_metal_1', ['e'], 3).events.find((event) => event.type === 'DAMAGE')?.value ?? 0;
    expect(dmg(resistDown)).toBeGreaterThan(dmg(plain));

    const atkDown = mkState([
      mkUnit('c', 'player', 1, { statuses: [{ id: 'ad', kind: 'atk_down', remainingTurns: 2, potency: 25 }] }),
      mkUnit('e', 'enemy', 1),
    ]);
    expect(dmg(atkDown)).toBeLessThan(dmg(mkState([mkUnit('c', 'player', 1), mkUnit('e', 'enemy', 1)])));
  });

  it('pierce 真穿甲：施法者 pierce 状态穿透目标五行抗性', () => {
    const stats = { e: mkStats({ resistances: { metal: 80, wood: 0, water: 0, fire: 0, earth: 0 } }) };
    const pierced = mkState([
      mkUnit('c', 'player', 1, { statuses: [{ id: 'pc', kind: 'pierce', remainingTurns: 2, potency: 40 }] }),
      mkUnit('e', 'enemy', 1),
    ], stats);
    const plain = mkState([mkUnit('c', 'player', 1), mkUnit('e', 'enemy', 1)], stats);
    const dmg = (state: CombatState) => executeSkill(state, 'c', 'skill_metal_1', ['e'], 4).events.find((event) => event.type === 'DAMAGE')?.value ?? 0;
    expect(dmg(pierced)).toBeGreaterThan(dmg(plain));
  });

  it('崩山拳（敌向带 shield）把盾加在己方而非敌人', () => {
    const state = mkState([mkUnit('c', 'player', 1, { element: 'earth' }), mkUnit('e', 'enemy', 1)]);
    const result = executeSkill(state, 'c', 'skill_earth_1', ['e'], 5);
    expect(result.units.find((unit) => unit.unitId === 'c')!.shield).toBeGreaterThan(0);
    expect(result.units.find((unit) => unit.unitId === 'e')!.shield).toBe(0);
  });

  it('踏浪回身（敌向带 heal）奶己方；甘霖咒治疗己方目标', () => {
    const tide = mkState([
      mkUnit('c', 'player', 1, { element: 'water', hp: 40 }),
      mkUnit('e', 'enemy', 1),
    ]);
    const tideResult = executeSkill(tide, 'c', 'skill_water_4', ['e'], 6);
    expect(tideResult.units.find((unit) => unit.unitId === 'c')!.hp).toBeGreaterThan(40);
    expect(tideResult.units.find((unit) => unit.unitId === 'e')!.hp).toBeLessThan(100);

    const rain = mkState([
      mkUnit('c', 'player', 2, { element: 'water' }),
      mkUnit('a', 'player', 1, { element: 'earth', hp: 30 }),
      mkUnit('e', 'enemy', 1),
    ]);
    const rainResult = executeSkill(rain, 'c', 'skill_water_2', ['a'], 6);
    expect(rainResult.units.find((unit) => unit.unitId === 'a')!.hp).toBeGreaterThan(30);
  });

  it('引火焚身引爆灼烧并清除目标全部 burn 状态', () => {
    const state = mkState([
      mkUnit('c', 'player', 2, { element: 'fire' }),
      mkUnit('e', 'enemy', 1, { hp: 200, maxHp: 200, statuses: [{ id: 'burn:e', kind: 'burn', remainingTurns: 2, potency: 30, sourceId: 'c' }] }),
    ]);
    const result = executeSkill(state, 'c', 'skill_fire_4', ['e'], 7);
    const enemy = result.units.find((unit) => unit.unitId === 'e')!;
    expect(enemy.statuses.filter((status) => status.kind === 'burn')).toHaveLength(0);
    const damages = result.events.filter((event) => event.type === 'DAMAGE').map((event) => event.value ?? 0);
    expect(damages.some((value) => value >= 60)).toBe(true);
  });

  it('taunt 强制敌人 AI 锁定嘲讽者', () => {
    // 放在 2 号位避开古皮凝甲（castSlots[1,2] 但 targetSlots[1] 的自增益分支）
    const enemy = mkUnit('m', 'enemy', 2, { sourceId: 'monster_rotten_wood_puppet' });
    const opponents = [
      mkUnit('p1', 'player', 1),
      mkUnit('p2', 'player', 2, { statuses: [{ id: 'taunt:p2', kind: 'taunt', remainingTurns: 2, potency: 1 }] }),
    ];
    const decision = chooseEnemyAction(enemy, [], opponents, 11);
    expect(decision.action?.targetUnitId).toBe('p2');
  });

  it('通明祝福生效：atk_20 提伤、free_swap 零 AP 换位、cd_minus_1 缩短调息', () => {
    const stats = { e: mkStats({ resistances: { metal: 80, wood: 0, water: 0, fire: 0, earth: 0 } }) };
    const dmg = (unit: CombatUnit) => executeSkill(mkState([unit, mkUnit('e', 'enemy', 1)], stats), 'c', 'skill_metal_1', ['e'], 8)
      .events.find((event) => event.type === 'DAMAGE')?.value ?? 0;
    const plain = dmg(mkUnit('c', 'player', 1));
    const atk20 = dmg(mkUnit('c', 'player', 1, { daoHeart: 100, lockedEnlightenmentId: 'enlightenment_4' }));
    expect(atk20).toBeGreaterThan(plain);

    const swapper = mkUnit('c', 'player', 1, { daoHeart: 100, lockedEnlightenmentId: 'enlightenment_6', ap: 0 });
    const swapState = mkState([swapper, mkUnit('a', 'player', 2)], {});
    const swapped = dispatchCombatAction(swapState, { type: 'SWAP_POSITION', unitId: 'c', targetUnitId: 'a' }, 8);
    expect(swapped.nextState.units.find((unit) => unit.unitId === 'c')!.position).toBe(2);
    expect(swapped.nextState.units.find((unit) => unit.unitId === 'c')!.ap).toBe(0);

    const cdState = mkState([mkUnit('c', 'player', 1, { daoHeart: 100, lockedEnlightenmentId: 'enlightenment_8' }), mkUnit('e', 'enemy', 1)]);
    const cdResult = executeSkill(cdState, 'c', 'skill_metal_4', ['c'], 8);
    expect(cdResult.units.find((unit) => unit.unitId === 'c')!.skillCooldowns.skill_metal_4).toBe(1);
  });

  it('stepSingleEnemyTurn 仅令当前单个敌方行动一次并推进至下一行动者', () => {
    const state = mkState([
      mkUnit('e1', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' }),
      mkUnit('e2', 'enemy', 2, { sourceId: 'monster_stone_smash_ape' }),
      mkUnit('p', 'player', 1),
    ]);
    const stepped = stepSingleEnemyTurn(state, 13);
    const casts = stepped.events.filter((event) => event.type === 'SKILL_CAST');
    expect(casts).toHaveLength(1);
    expect(casts[0].unitId).toBe('e1');
    expect(stepped.nextState.activeUnitId).toBe('e2');

    const playerActive = { ...state, activeUnitId: 'p', turnIndex: 2 };
    const ignored = stepSingleEnemyTurn(playerActive, 13);
    expect(ignored.events).toHaveLength(0);
    expect(ignored.nextState.activeUnitId).toBe('p');
  });
});

describe('SPEC-012：敌方意图确定性预告', () => {
  it('腐木傀儡 1 号位无盾优先古皮凝甲，有盾转藤蔓重击并给出预计伤害', () => {
    const opponents = [mkUnit('p', 'player', 1)];
    const puppet = mkUnit('e', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const defend = previewEnemyIntent(puppet, opponents);
    expect(defend?.skillId).toBe('monster_skill_bark_skin');
    expect(defend?.kind).toBe('defend');
    expect(defend?.estimatedDamage).toBeUndefined();
    expect(defend?.summary).toContain('护盾');

    const attack = previewEnemyIntent({ ...puppet, shield: 10 }, opponents);
    expect(attack?.skillId).toBe('monster_skill_vine_slam');
    expect(attack?.kind).toBe('attack');
    expect(attack?.estimatedDamage).toBe(12);
    expect(attack?.summary).toContain('约12伤');
    expect(attack?.summary).toContain('减速');
  });

  it('赤尾炎狐低血量转灵狐隐遁，满血显示狐火弹与灼烧', () => {
    const opponents = [mkUnit('p', 'player', 1)];
    const fox = mkUnit('e', 'enemy', 2, { sourceId: 'monster_crimson_tail_fox' });
    const full = previewEnemyIntent(fox, opponents);
    expect(full?.skillId).toBe('monster_skill_fox_fire');
    expect(full?.kind).toBe('attack');
    expect(full?.estimatedDamage).toBe(12);
    expect(full?.summary).toContain('灼烧');

    const low = previewEnemyIntent({ ...fox, hp: 15 }, opponents);
    expect(low?.skillId).toBe('monster_skill_fox_hide');
    expect(low?.kind).toBe('retreat');
    expect(low?.estimatedDamage).toBeUndefined();
  });

  it('蚀心妖鸦按站位区分鸦爪掠袭与凄厉魔音，碎石魔猿按调息切换技能', () => {
    const opponents = [mkUnit('p', 'player', 1)];
    const crow = mkUnit('e', 'enemy', 3, { sourceId: 'monster_heart_corrupt_crow' });
    const wail = previewEnemyIntent(crow, opponents);
    expect(wail?.skillId).toBe('monster_skill_wail');
    expect(wail?.estimatedDamage).toBe(6);
    expect(wail?.summary).toContain('道心-20');
    expect(wail?.estimatedDaoDamage).toBe(20);
    expect(wail?.daoDamageOnCritOnly).toBe(false);
    const claw = previewEnemyIntent({ ...crow, position: 1 }, opponents, mkStats({ atk: 20 }));
    expect(claw?.skillId).toBe('monster_skill_claw');
    expect(claw?.estimatedDamage).toBe(17);

    const ape = mkUnit('a', 'enemy', 1, { sourceId: 'monster_stone_smash_ape' });
    const charge = previewEnemyIntent(ape, opponents);
    expect(charge?.skillId).toBe('monster_skill_charge');
    expect(charge?.estimatedDamage).toBe(23);
    expect(charge?.summary).toContain('击退');
    const cooled = previewEnemyIntent({ ...ape, skillCooldowns: { monster_skill_charge: 1 } }, opponents);
    expect(cooled?.skillId).toBe('monster_skill_chest_beat');
    expect(cooled?.estimatedDamage).toBe(17);
  });

  it('调息全满或未知怪物返回 null，且推导无副作用不消耗 RNG', () => {
    const opponents = [mkUnit('p', 'player', 1)];
    const ape = mkUnit('a', 'enemy', 1, {
      sourceId: 'monster_stone_smash_ape',
      skillCooldowns: { monster_skill_charge: 2, monster_skill_chest_beat: 2 },
    });
    expect(previewEnemyIntent(ape, opponents)).toBeNull();
    expect(previewEnemyIntent(mkUnit('x', 'enemy', 1, { sourceId: 'unknown_monster' }), opponents)).toBeNull();
    const fox = mkUnit('f', 'enemy', 2, { sourceId: 'monster_crimson_tail_fox' });
    expect(previewEnemyIntent(fox, opponents)).toEqual(previewEnemyIntent(fox, opponents));
    expect(fox.hp).toBe(100);
    expect(fox.skillCooldowns).toEqual({});
  });
});

describe('SPEC-015：AOE 群攻全量命中', () => {
  const mkAoeState = (casterPosition: 1 | 2 | 3 | 4 = 3): CombatState => {
    const caster = mkUnit('c', 'player', casterPosition, { element: 'fire', skillCooldowns: { skill_fire_5: 0, skill_fire_6: 0 } });
    const allies = [mkUnit('a1', 'player', 1), mkUnit('a2', 'player', 2)];
    const enemies = ([1, 2, 3, 4] as const).map((pos) =>
      mkUnit(`e${pos}`, 'enemy', pos, { hp: 500, maxHp: 500 }),
    );
    return mkState([caster, ...allies, ...enemies], {}, 0);
  };
  const damageTargets = (events: ReturnType<typeof executeSkill>['events']): string[] =>
    events.filter((event) => event.type === 'DAMAGE').map((event) => event.unitId ?? '');

  it('isAoeSkill 覆盖 all_enemies / all_allies / enemies_in_slots', () => {
    expect(isAoeSkill(SKILLS.skill_fire_5)).toBe(true);
    expect(isAoeSkill(SKILLS.skill_water_6)).toBe(true);
    expect(isAoeSkill(SKILLS.skill_fire_2)).toBe(true);
    expect(isAoeSkill(SKILLS.skill_fire_3)).toBe(true);
    expect(isAoeSkill(SKILLS.skill_wood_6)).toBe(true);
    expect(isAoeSkill(SKILLS.skill_fire_1)).toBe(false);
  });

  it('业火燎原 / 焚天煮海即使误传单个 targetUnitId 仍命中全体敌方', () => {
    const state = mkAoeState();
    const spread = executeSkill(state, 'c', 'skill_fire_5', ['e1'], 101);
    expect(new Set(damageTargets(spread.events))).toEqual(new Set(['e1', 'e2', 'e3', 'e4']));
    for (const pos of [1, 2, 3, 4]) {
      expect(spread.units.find((unit) => unit.unitId === `e${pos}`)!.statuses.some((s) => s.kind === 'burn')).toBe(true);
    }

    const holocaust = executeSkill(state, 'c', 'skill_fire_6', ['e2'], 102);
    expect(new Set(damageTargets(holocaust.events))).toEqual(new Set(['e1', 'e2', 'e3', 'e4']));

    const dispatched = dispatchCombatAction(state, { type: 'USE_SKILL', unitId: 'c', skillId: 'skill_fire_5', targetUnitId: 'e1' }, 103);
    expect(new Set(damageTargets(dispatched.events))).toEqual(new Set(['e1', 'e2', 'e3', 'e4']));
  });

  it('烈焰横扫命中敌 1–2 号位全部存活单位，缺位时只打现存目标', () => {
    const state = mkAoeState(1);
    const swept = executeSkill(state, 'c', 'skill_fire_2', ['e1'], 104);
    expect(new Set(damageTargets(swept.events))).toEqual(new Set(['e1', 'e2']));
    expect(swept.units.find((unit) => unit.unitId === 'e3')!.hp).toBe(500);
    expect(swept.units.find((unit) => unit.unitId === 'e4')!.hp).toBe(500);
    expect(swept.units.find((unit) => unit.unitId === 'e1')!.statuses.some((s) => s.kind === 'burn')).toBe(true);
    expect(swept.units.find((unit) => unit.unitId === 'e2')!.statuses.some((s) => s.kind === 'burn')).toBe(true);

    const single = mkState([state.units[0], state.units[1], state.units[2], state.units[3], state.units[5], state.units[6]], {}, 0);
    const onlyOne = executeSkill(single, 'c', 'skill_fire_2', ['e1'], 105);
    expect(new Set(damageTargets(onlyOne.events))).toEqual(new Set(['e1']));
  });

  it('火雨流星命中敌 2–4 号位、万木囚笼命中敌 1–3 号位全部存活单位', () => {
    const state = mkAoeState(3);
    const rain = executeSkill(state, 'c', 'skill_fire_3', ['e2'], 106);
    expect(new Set(damageTargets(rain.events))).toEqual(new Set(['e2', 'e3', 'e4']));
    expect(rain.units.find((unit) => unit.unitId === 'e1')!.hp).toBe(500);

    const cage = executeSkill(state, 'c', 'skill_wood_6', ['e1'], 107);
    expect(new Set(damageTargets(cage.events))).toEqual(new Set(['e1', 'e2', 'e3']));
    expect(cage.units.find((unit) => unit.unitId === 'e4')!.hp).toBe(500);
    for (const id of ['e1', 'e2', 'e3']) {
      const statuses = cage.units.find((unit) => unit.unitId === id)!.statuses;
      expect(statuses.some((s) => s.kind === 'slow' || s.kind === 'stun')).toBe(true);
    }
  });

  it('排位群攻逐目标独立判定命中，一只闪避不影响另一只受伤', () => {
    const state = mkState([
      mkUnit('c', 'player', 1, { element: 'fire' }),
      mkUnit('e1', 'enemy', 1, { hp: 500, maxHp: 500 }),
      mkUnit('e2', 'enemy', 2, { hp: 500, maxHp: 500 }),
    ], { e1: mkStats({ evasion: 100 }), e2: mkStats({ evasion: 0 }) }, 0);
    const result = executeSkill(state, 'c', 'skill_fire_2', ['e1'], 108);
    expect(result.events.some((event) => event.type === 'MISS' && event.targetId === 'e1')).toBe(true);
    expect(new Set(damageTargets(result.events))).toEqual(new Set(['e2']));
  });

  it('天河倒灌即使传入单个 targetUnitId 仍治疗全体我方', () => {
    const state = mkState([
      mkUnit('c', 'player', 3, { element: 'water' }),
      mkUnit('a1', 'player', 1, { hp: 50 }),
      mkUnit('a2', 'player', 2, { hp: 60 }),
      mkUnit('e1', 'enemy', 1),
    ], {}, 0);
    const result = executeSkill(state, 'c', 'skill_water_6', ['a1'], 109);
    const healed = result.events.filter((event) => event.type === 'HEAL').map((event) => event.unitId ?? '');
    expect(new Set(healed)).toEqual(new Set(['c', 'a1', 'a2']));
  });
});

describe('SPEC-016：遁走稳定结算', () => {
  it('当前行动单位眩晕或敌方回合时触发 FLEE 依然扣全队 -40 道心并置 fled', () => {
    const p1 = mkUnit('p1', 'player', 1, {
      statuses: [{ id: 'stun_1', kind: 'stun', remainingTurns: 1, potency: 1 }],
    });
    const p2 = mkUnit('p2', 'player', 2);
    const e1 = mkUnit('e1', 'enemy', 1);
    const stunned = mkState([p1, p2, e1]);
    stunned.activeUnitId = 'p1';
    const fleeStunned = dispatchCombatAction(stunned, { type: 'FLEE', unitId: 'p1' }, 7);
    expect(fleeStunned.nextState.outcome).toBe('fled');
    expect(fleeStunned.events.some((event) => event.type === 'FLEE')).toBe(true);
    expect(fleeStunned.nextState.units.find((unit) => unit.unitId === 'p1')!.daoHeart).toBe(FLEE_DAO_HEART);
    expect(fleeStunned.nextState.units.find((unit) => unit.unitId === 'p2')!.daoHeart).toBe(FLEE_DAO_HEART);
    expect(fleeStunned.nextState.units.find((unit) => unit.unitId === 'e1')!.daoHeart).toBe(0);

    const enemyTurn = mkState([mkUnit('p1', 'player', 1), mkUnit('p2', 'player', 2), mkUnit('e1', 'enemy', 1)]);
    enemyTurn.activeUnitId = 'e1';
    const fleeEnemyTurn = dispatchCombatAction(enemyTurn, { type: 'FLEE', unitId: 'e1' }, 8);
    expect(fleeEnemyTurn.nextState.outcome).toBe('fled');
    expect(fleeEnemyTurn.nextState.units.filter((unit) => unit.faction === 'player').map((unit) => unit.daoHeart))
      .toEqual([FLEE_DAO_HEART, FLEE_DAO_HEART]);
  });
});

describe('SPEC-017：濒死状态可行动与释放技能', () => {
  it('濒死弟子保留在行动轴，可释放技能、换位并结束回合；已阵亡单位仍被排除', () => {
    const dying = mkUnit('d', 'player', 1, {
      hp: 0,
      isAtDeathsDoor: true,
      ap: 7,
      skillCooldowns: { skill_metal_1: 0 },
    });
    const ally = mkUnit('a', 'player', 2);
    const enemy = mkUnit('e', 'enemy', 1, { hp: 400, maxHp: 400 });
    const dead = mkUnit('x', 'player', 3, { hp: 0, isAtDeathsDoor: false });

    const order = buildTurnOrder([dying, ally, enemy, dead]);
    expect(order).toContain('d');
    expect(order).toContain('a');
    expect(order).not.toContain('x');

    const state = mkState([dying, ally, enemy]);
    state.turnOrder = buildTurnOrder(state.units);
    state.activeUnitId = 'd';

    const cast = dispatchCombatAction(state, { type: 'USE_SKILL', unitId: 'd', skillId: 'skill_metal_1', targetUnitId: 'e' }, 7);
    expect(cast.events.some((event) => event.type === 'SKILL_CAST' && event.unitId === 'd')).toBe(true);
    expect(cast.events.some((event) => event.type === 'DAMAGE')).toBe(true);

    const swapped = dispatchCombatAction(state, { type: 'SWAP_POSITION', unitId: 'd', targetUnitId: 'a' }, 7);
    expect(swapped.events.some((event) => event.type === 'POSITION_SWAP' && event.unitId === 'd')).toBe(true);

    const ended = dispatchCombatAction(state, { type: 'END_TURN', unitId: 'd' }, 7);
    expect(ended.events.some((event) => event.type === 'TURN_END' && event.unitId === 'd')).toBe(true);
    expect(ended.nextState.turnOrder).toContain('d');
  });
});
describe('SPEC-020：魔化弟子入敌阵后正常施放技能', () => {
  const berserkUnit = (overrides: Partial<CombatUnit> = {}): CombatUnit => mkUnit('enemy:d_metal:1', 'enemy', 1, {
    sourceId: 'd_metal',
    originalFaction: 'player',
    element: 'metal',
    daoHeart: -200,
    ap: 7,
    maxAp: 7,
    skillCooldowns: { skill_metal_1: 0, skill_metal_2: 0, skill_metal_4: 0 },
    ...overrides,
  });
  const playerUnit = (): CombatUnit => mkUnit('player:p1', 'player', 1, { hp: 100, maxHp: 100 });

  it('stepSingleEnemyTurn 让魔化弟子消耗灵气、进入调息并命中我方目标', () => {
    const enemy = berserkUnit();
    const ally = playerUnit();
    const state: CombatState = {
      ...mkState([enemy, ally]),
      activeUnitId: enemy.unitId,
      turnOrder: [enemy.unitId, ally.unitId],
      turnIndex: 0,
    };
    const stepped = stepSingleEnemyTurn(state, 3);
    const cast = stepped.events.find((event) => event.type === 'SKILL_CAST');
    expect(cast?.unitId).toBe(enemy.unitId);
    expect(cast?.label).toBe('破甲锥');
    expect(stepped.events.some((event) => event.type === 'DAMAGE' && event.unitId === ally.unitId)).toBe(true);
    const after = stepped.nextState.units.find((unit) => unit.unitId === enemy.unitId)!;
    expect(after.ap).toBeLessThan(enemy.ap);
    expect(after.skillCooldowns.skill_metal_2 ?? 0).toBeGreaterThan(0);
  });

  it('stepEnemyTurn 对魔化弟子走 executeSkill 分支而非怪物技能表', () => {
    const enemy = berserkUnit();
    const ally = playerUnit();
    const state: CombatState = {
      ...mkState([enemy, ally]),
      activeUnitId: ally.unitId,
      turnOrder: [ally.unitId, enemy.unitId],
      turnIndex: 1,
    };
    const stepped = stepEnemyTurn(state, 11);
    expect(stepped.events.filter((event) => event.type === 'SKILL_CAST')).toHaveLength(1);
    expect(stepped.events.some((event) => event.type === 'SKILL_CAST' && event.unitId === enemy.unitId)).toBe(true);
    expect(stepped.events.some((event) => event.type === 'DAMAGE' && event.unitId === ally.unitId)).toBe(true);
    const after = stepped.nextState.units.find((unit) => unit.unitId === enemy.unitId)!;
    expect(after.ap).toBe(enemy.ap - 2);
    expect(after.skillCooldowns.skill_metal_2).toBe(1);
  });

  it('previewEnemyIntent 为魔化弟子返回确定性的攻击意图与预计伤害', () => {
    const enemy = berserkUnit();
    const preview = previewEnemyIntent(enemy, [playerUnit()], mkStats({ atk: 30 }), { skill_metal_2: 1 });
    expect(preview).not.toBeNull();
    expect(preview?.skillId).toBe('skill_metal_2');
    expect(preview?.kind).toBe('attack');
    expect(preview?.estimatedDamage).toBeGreaterThan(0);
    expect(preview?.summary).toContain('破甲锥');
  });
});


describe('SPEC-023：眩晕意图预告与阵亡清空残留状态', () => {
  it('眩晕中的怪物调用 previewEnemyIntent 返回 stunned 与眩晕跳过', () => {
    const stunned = mkUnit('e', 'enemy', 1, {
      sourceId: 'monster_stone_smash_ape',
      statuses: [{ id: 'stun:e', kind: 'stun', remainingTurns: 1, potency: 1 }],
    });
    const intent = previewEnemyIntent(stunned, [mkUnit('p', 'player', 1)]);
    expect(intent).not.toBeNull();
    expect(intent?.kind).toBe('stunned');
    expect(intent?.skillId).toBe('__stunned__');
    expect(intent?.skillName).toBe('眩晕跳过');
    expect(intent?.summary).toBe('眩晕中 · 本回合无法行动');
    expect(intent?.estimatedDamage).toBeUndefined();
  });

  it('敌方怪物在 applyDamage 阵亡后 statuses 被清空为 []', () => {
    const monster = mkUnit('e', 'enemy', 1, {
      sourceId: 'monster_rotten_wood_puppet',
      hp: 1,
      maxHp: 62,
      statuses: [
        { id: 'burn:e', kind: 'burn', remainingTurns: 2, potency: 8 },
        { id: 'slow:e', kind: 'slow', remainingTurns: 2, potency: 20 },
      ],
    });
    const caster = mkUnit('c', 'player', 1, { ap: 7 });
    const result = executeSkill(mkState([caster, monster]), 'c', 'skill_metal_1', ['e'], 5);
    expect(result.events.some((event) => event.type === 'DEATH' && event.unitId === 'e')).toBe(true);
    const dead = result.units.find((unit) => unit.unitId === 'e')!;
    expect(dead.hp).toBe(0);
    expect(dead.statuses).toEqual([]);
  });
});

describe('SPEC-024：Boss 狂猿怒相二阶段与后排狐狸 AI', () => {
  it('碎石魔猿基础生命 620，跌破半血首次受击触发狂猿怒相一次（护盾/状态/道心）', () => {
    expect(MONSTERS.monster_stone_smash_ape.hp).toBe(620);
    const ape = mkUnit('e', 'enemy', 1, { sourceId: 'monster_stone_smash_ape', hp: 310, maxHp: 620 });
    const p1 = mkUnit('p1', 'player', 1, { hp: 200, maxHp: 200 });
    const p2 = mkUnit('p2', 'player', 2, { hp: 0, isAtDeathsDoor: true });
    const dead = mkUnit('dead', 'player', 3, { hp: 0, isAtDeathsDoor: false });
    const state = mkState([ape, p1, p2, dead]);

    const first = damageCombatUnit(state, 'e', 20, 7);
    const enraged = first.units.find((unit) => unit.unitId === 'e')!;
    expect(enraged.hp).toBe(290);
    expect(enraged.shield).toBe(155);
    const atkUp = enraged.statuses.find((status) => status.id === 'boss_enrage:e')!;
    expect(atkUp.kind).toBe('atk_up');
    expect(atkUp.remainingTurns).toBe(99);
    expect(atkUp.potency).toBe(25);
    const resistUp = enraged.statuses.find((status) => status.id === 'boss_resist:e')!;
    expect(resistUp.kind).toBe('resist_up');
    expect(resistUp.remainingTurns).toBe(2);
    expect(resistUp.potency).toBe(20);
    expect(first.units.find((unit) => unit.unitId === 'p1')!.daoHeart).toBe(-15);
    expect(first.units.find((unit) => unit.unitId === 'p2')!.daoHeart).toBe(-15);
    expect(first.units.find((unit) => unit.unitId === 'dead')!.daoHeart).toBe(0);

    const second = damageCombatUnit({ ...state, units: first.units }, 'e', 10, 8);
    const after = second.units.find((unit) => unit.unitId === 'e')!;
    expect(after.shield).toBe(145);
    expect(after.statuses.filter((status) => status.id === 'boss_enrage:e')).toHaveLength(1);
    expect(second.units.find((unit) => unit.unitId === 'p1')!.daoHeart).toBe(-15);
  });

  it('二阶段意图优先裂地咆哮，executeMonsterSkill 命中全体存活我方并扣道心与迟缓', () => {
    const ape = mkUnit('e', 'enemy', 1, { sourceId: 'monster_stone_smash_ape', hp: 120, maxHp: 260 });
    const p1 = mkUnit('p1', 'player', 1, { hp: 400, maxHp: 400 });
    const p2 = mkUnit('p2', 'player', 2, { hp: 400, maxHp: 400 });
    const dead = mkUnit('dead', 'player', 3, { hp: 0, isAtDeathsDoor: false });
    const intent = previewEnemyIntent(ape, [p1, p2, dead]);
    expect(intent?.skillId).toBe('monster_skill_earth_quake');
    expect(intent?.kind).toBe('attack');
    expect(intent?.estimatedDamage).toBe(16);

    const state = mkState(
      [ape, p1, p2, dead],
      { e: mkStats({ maxHp: 260, atk: 18, critRate: 0, hitRate: 100 }) },
      50,
    );
    const skill = MONSTERS.monster_stone_smash_ape.skills.find((candidate) => candidate.id === 'monster_skill_earth_quake')!;
    const result = executeMonsterSkill(state, 'e', skill, 'p1', 5);
    const damaged = result.events.filter((event) => event.type === 'DAMAGE').map((event) => event.unitId);
    expect(new Set(damaged)).toEqual(new Set(['p1', 'p2']));
    for (const id of ['p1', 'p2']) {
      const unit = result.units.find((candidate) => candidate.unitId === id)!;
      expect(unit.hp).toBeLessThan(400);
      expect(unit.daoHeart).toBe(-15);
      expect(unit.statuses.some((status) => status.kind === 'slow')).toBe(true);
    }
    const corpse = result.units.find((candidate) => candidate.unitId === 'dead')!;
    expect(corpse.hp).toBe(0);
    expect(corpse.daoHeart).toBe(0);
  });

  it('狐狸 cd:1 满血预告仍为狐火弹；4 号位残血不空放隐遁；1 号位可选炎牙撕咬', () => {
    const opponents = [mkUnit('p', 'player', 1)];
    const cooledFull = mkUnit('f2', 'enemy', 2, {
      sourceId: 'monster_crimson_tail_fox',
      skillCooldowns: { monster_skill_fox_fire: 1 },
    });
    const fullIntent = previewEnemyIntent(cooledFull, opponents);
    expect(fullIntent?.skillId).toBe('monster_skill_fox_fire');
    expect(fullIntent?.estimatedDamage).toBe(12);

    const lowBack = mkUnit('f4', 'enemy', 4, { sourceId: 'monster_crimson_tail_fox', hp: 15 });
    expect(previewEnemyIntent(lowBack, opponents)?.skillId).not.toBe('monster_skill_fox_hide');
    expect(chooseEnemyAction(lowBack, [], opponents, 7).action?.skillId).not.toBe('monster_skill_fox_hide');

    const frontFox = mkUnit('f1', 'enemy', 1, { sourceId: 'monster_crimson_tail_fox' });
    expect(chooseEnemyAction(frontFox, [], opponents, 7).action?.skillId).toBe('monster_skill_fox_bite');
  });
});

describe('自身技能、单目标怪物技、位移方向与跳过阵亡回合回归', () => {
  it('锋芒毕露（self）即使传入错误敌方 targetIds 也只作用于施法者本人且不自耗破甲', () => {
    const caster = mkUnit('p1', 'player', 1, {
      ap: 7,
      skillCooldowns: { skill_metal_4: 0 },
    });
    const enemy = mkUnit('e1', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const first = executeSkill(mkState([caster, enemy]), 'p1', 'skill_metal_4', ['e1'], 7);
    const updatedCaster = first.units.find((unit) => unit.unitId === 'p1')!;
    const updatedEnemy = first.units.find((unit) => unit.unitId === 'e1')!;
    expect(updatedCaster.statuses.some((status) => status.kind === 'crit_up')).toBe(true);
    expect(updatedCaster.statuses.some((status) => status.kind === 'pierce')).toBe(true);
    expect(updatedEnemy.statuses).toEqual([]);
    expect(first.events.some((event) => event.type === 'STATUS_APPLIED' && event.unitId === 'p1' && event.label === 'crit_up')).toBe(true);
    expect(first.events.some((event) => event.type === 'STATUS_APPLIED' && event.unitId === 'p1' && event.label === 'pierce')).toBe(true);

    // 若施法者已带 pierce 再次施放非伤害型 self 技能，不可立即清除自身刚获得的 pierce
    const second = executeSkill(mkState([updatedCaster, updatedEnemy]), 'p1', 'skill_metal_4', [], 9);
    const recastCaster = second.units.find((unit) => unit.unitId === 'p1')!;
    expect(recastCaster.statuses.some((status) => status.kind === 'pierce')).toBe(true);
  });

  it('狐火弹等非裂地咆哮怪物技能仅命中指定单体目标（不群攻全体）', () => {
    const fox = mkUnit('e', 'enemy', 2, { sourceId: 'monster_crimson_tail_fox' });
    const p1 = mkUnit('p1', 'player', 1, { hp: 200, maxHp: 200 });
    const p2 = mkUnit('p2', 'player', 2, { hp: 200, maxHp: 200 });
    const p3 = mkUnit('p3', 'player', 3, { hp: 200, maxHp: 200 });
    const state = mkState([fox, p1, p2, p3], { e: mkStats({ atk: 13, hitRate: 100, critRate: 0 }) });
    const foxFire = MONSTERS.monster_crimson_tail_fox.skills.find((skill) => skill.id === 'monster_skill_fox_fire')!;
    const result = executeMonsterSkill(state, 'e', foxFire, 'p1', 11);
    const damagedIds = result.events.filter((event) => event.type === 'DAMAGE').map((event) => event.unitId);
    expect(damagedIds).toEqual(['p1']);
    expect(result.units.find((unit) => unit.unitId === 'p2')!.hp).toBe(200);
    expect(result.units.find((unit) => unit.unitId === 'p3')!.hp).toBe(200);
  });

  it('self_advance / self_retreat / retreat_self 位移方向正确（1号前排 <-> 4号后排）', () => {
    const p1 = mkUnit('p1', 'player', 1, { ap: 7, skillCooldowns: { skill_water_4: 0 } });
    const p2 = mkUnit('p2', 'player', 2, { ap: 7, skillCooldowns: { skill_earth_5: 0 } });
    const e1 = mkUnit('e1', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const e2 = mkUnit('e2', 'enemy', 2, { sourceId: 'monster_crimson_tail_fox' });
    const e3 = mkUnit('e3', 'enemy', 3, { sourceId: 'monster_rotten_wood_puppet' });

    // 2号位施放铜墙铁壁（self_advance）应前压至 1 号位
    const adv = executeSkill(mkState([p1, p2, e1]), 'p2', 'skill_earth_5', [], 5);
    expect(adv.units.find((unit) => unit.unitId === 'p2')!.position).toBe(1);

    // 1号位施放踏浪回身（self_retreat）应后撤至 2 号位
    const ret = executeSkill(mkState([p1, p2, e1]), 'p1', 'skill_water_4', ['e1'], 5);
    expect(ret.units.find((unit) => unit.unitId === 'p1')!.position).toBe(2);

    // 2号位狐狸施放灵狐隐遁（retreat_self）应后撤至 3 号位
    const foxHide = MONSTERS.monster_crimson_tail_fox.skills.find((skill) => skill.id === 'monster_skill_fox_hide')!;
    const hide = executeMonsterSkill(mkState([p1, e1, e2, e3]), 'e2', foxHide, 'p1', 5);
    expect(hide.units.find((unit) => unit.unitId === 'e2')!.position).toBe(3);
  });

  it('END_TURN 推进下一行动者时自动跳过已阵亡单位，不给尸体回灵气', () => {
    const p1 = mkUnit('p1', 'player', 1, { ap: 4 });
    const deadEnemy = mkUnit('e_dead', 'enemy', 1, { hp: 0, maxHp: 62, isAtDeathsDoor: false });
    const aliveEnemy = mkUnit('e_alive', 'enemy', 2, { hp: 62, maxHp: 62 });
    const state = mkState([p1, deadEnemy, aliveEnemy]);
    state.activeUnitId = 'p1';
    state.turnOrder = ['p1', 'e_dead', 'e_alive'];
    state.turnIndex = 0;

    const next = dispatchCombatAction(state, { type: 'END_TURN', unitId: 'p1' }, 7);
    expect(next.nextState.activeUnitId).toBe('e_alive');
    expect(next.events.some((event) => event.type === 'AP_GAINED' && event.unitId === 'e_dead')).toBe(false);
  });

  it('太白诛仙剑击杀敌方怪物后回复 +2 AP（叠加天人感应共 +3 AP）', () => {
    const caster = mkUnit('p1', 'player', 1, {
      ap: 6,
      maxAp: 7,
      skillCooldowns: { skill_metal_6: 0 },
    });
    const enemy = mkUnit('e1', 'enemy', 1, {
      sourceId: 'monster_rotten_wood_puppet',
      hp: 10,
      maxHp: 62,
    });
    const baseResult = executeSkill(
      mkState([caster, enemy], {
        p1: mkStats({ atk: 30, hitRate: 100, critRate: 0 }),
        e1: mkStats({ maxHp: 62, evasion: 0 }),
      }),
      'p1',
      'skill_metal_6',
      ['e1'],
      7,
    );
    const updatedCaster = baseResult.units.find((unit) => unit.unitId === 'p1')!;
    expect(updatedCaster.ap).toBe(3);
    expect(baseResult.events.some((event) => event.type === 'AP_GAINED' && event.unitId === 'p1' && event.value === 2)).toBe(true);

    const enlightenedCaster = mkUnit('p1', 'player', 1, {
      ap: 6,
      maxAp: 7,
      daoHeart: 150,
      lockedEnlightenmentId: 'enlightenment_8',
      skillCooldowns: { skill_metal_6: 0 },
    });
    const bonusResult = executeSkill(
      mkState([enlightenedCaster, enemy], {
        p1: mkStats({ atk: 30, hitRate: 100, critRate: 0 }),
        e1: mkStats({ maxHp: 62, evasion: 0 }),
      }),
      'p1',
      'skill_metal_6',
      ['e1'],
      7,
    );
    const updatedEnlightened = bonusResult.units.find((unit) => unit.unitId === 'p1')!;
    expect(updatedEnlightened.ap).toBe(4);
    expect(bonusResult.events.some((event) => event.type === 'AP_GAINED' && event.unitId === 'p1' && event.value === 3)).toBe(true);
  });
});

describe('SPEC-028：敌方阵亡自动前补位序', () => {
  it('击杀 1 号位与 2 号位敌人后，存活敌人立即前补为紧凑 1/2/3 号位', () => {
    const caster = mkUnit('c', 'player', 1, { ap: 7 });
    const e1 = mkUnit('e1', 'enemy', 1, { hp: 1, maxHp: 62, sourceId: 'monster_rotten_wood_puppet' });
    const e2 = mkUnit('e2', 'enemy', 2, { hp: 1, maxHp: 62, sourceId: 'monster_rotten_wood_puppet' });
    const e3 = mkUnit('e3', 'enemy', 3, { hp: 62, maxHp: 62, sourceId: 'monster_rotten_wood_puppet' });
    const e4 = mkUnit('e4', 'enemy', 4, { hp: 62, maxHp: 62, sourceId: 'monster_rotten_wood_puppet' });
    const state = mkState([caster, e1, e2, e3, e4]);

    const killFirst = executeSkill(state, 'c', 'skill_metal_1', ['e1'], 5);
    expect(killFirst.events.some((event) => event.type === 'DEATH' && event.unitId === 'e1')).toBe(true);
    const enemiesAfterFirst = killFirst.units
      .filter((unit) => unit.faction === 'enemy' && unit.hp > 0)
      .sort((a, b) => a.position - b.position);
    expect(enemiesAfterFirst.map((unit) => unit.unitId)).toEqual(['e2', 'e3', 'e4']);
    expect(enemiesAfterFirst.map((unit) => unit.position)).toEqual([1, 2, 3]);
    expect(killFirst.units.find((unit) => unit.unitId === 'e1')!.hp).toBe(0);

    const nextState: CombatState = { ...state, units: killFirst.units };
    const killSecond = executeSkill(nextState, 'c', 'skill_metal_1', ['e2'], 6);
    expect(killSecond.events.some((event) => event.type === 'DEATH' && event.unitId === 'e2')).toBe(true);
    const enemiesAfterSecond = killSecond.units
      .filter((unit) => unit.faction === 'enemy' && unit.hp > 0)
      .sort((a, b) => a.position - b.position);
    expect(enemiesAfterSecond.map((unit) => unit.unitId)).toEqual(['e3', 'e4']);
    expect(enemiesAfterSecond.map((unit) => unit.position)).toEqual([1, 2]);
  });

  it('敌方 1 号位回合初被灼烧跳死后发射 DEATH 事件且后排自动前补', () => {
    const e1 = mkUnit('e1', 'enemy', 1, {
      hp: 5,
      maxHp: 62,
      sourceId: 'monster_rotten_wood_puppet',
      statuses: [{ id: 'burn:e1', kind: 'burn', remainingTurns: 2, potency: 20 }],
    });
    const e2 = mkUnit('e2', 'enemy', 2, { hp: 62, maxHp: 62, sourceId: 'monster_rotten_wood_puppet' });
    const e3 = mkUnit('e3', 'enemy', 3, { hp: 62, maxHp: 62, sourceId: 'monster_rotten_wood_puppet' });
    const p1 = mkUnit('p1', 'player', 1, { hp: 100, maxHp: 100 });
    const result = beginTurn([p1, e1, e2, e3], 'e1', 9);

    expect(result.events.some((event) => event.type === 'DEATH' && event.unitId === 'e1')).toBe(true);
    expect(result.canAct).toBe(false);
    const dead = result.units.find((unit) => unit.unitId === 'e1')!;
    expect(dead.hp).toBe(0);
    expect(dead.statuses).toEqual([]);
    const alive = result.units
      .filter((unit) => unit.faction === 'enemy' && unit.hp > 0)
      .sort((a, b) => a.position - b.position);
    expect(alive.map((unit) => unit.unitId)).toEqual(['e2', 'e3']);
    expect(alive.map((unit) => unit.position)).toEqual([1, 2]);
  });
});

describe('SPEC-032：P0 止血修复与性格/法宝词条全量实装', () => {
  it('P0-1：forceMove 拒绝阵亡位移者与免疫标记，占格查找忽略尸体', () => {
    const a = mkUnit('e1', 'enemy', 1);
    const corpse = mkUnit('e2', 'enemy', 2, { hp: 0 });
    const c = mkUnit('e3', 'enemy', 3);
    const units = [a, corpse, c];
    expect(forceMove(units, 'e2', 1).ok).toBe(false);
    const immune = forceMove(units, 'e1', 1, { immuneToForcedMove: true });
    expect(immune.ok).toBe(false);
    expect(immune.units).toBe(units);
    const overCorpse = forceMove(units, 'e3', -1);
    expect(overCorpse.ok).toBe(true);
    expect(overCorpse.units.find((unit) => unit.unitId === 'e3')!.position).toBe(2);
    expect(overCorpse.units.find((unit) => unit.unitId === 'e1')!.position).toBe(1);
  });

  it('P0-1：击杀 3 号位敌人同时带 target_pull 时，剩余存活敌人站位严格为 1,2,3 且无重复', () => {
    const caster = mkUnit('c', 'player', 2);
    const enemies = ([1, 2, 3, 4] as const).map((pos) => mkUnit(`e${pos}`, 'enemy', pos, {
      hp: pos === 3 ? 1 : 120,
      maxHp: 120,
      sourceId: 'monster_rotten_wood_puppet',
    }));
    const state = mkState([caster, ...enemies], { c: mkStats({ atk: 100, hitRate: 100, critRate: 0 }) });
    const res = executeSkill(state, 'c', 'skill_wood_3', ['e3'], 1);
    expect(res.events.some((event) => event.type === 'DEATH' && event.unitId === 'e3')).toBe(true);
    expect(res.events.some((event) => event.type === 'FORCED_MOVE' && event.unitId === 'e3')).toBe(false);
    const alive = res.units
      .filter((unit) => unit.faction === 'enemy' && unit.hp > 0)
      .sort((a, b) => a.position - b.position);
    expect(alive.map((unit) => unit.unitId)).toEqual(['e1', 'e2', 'e4']);
    expect(alive.map((unit) => unit.position)).toEqual([1, 2, 3]);
    expect(new Set(alive.map((unit) => unit.position)).size).toBe(3);
  });

  it('P0-1：装备定岳印且处于 taunt 状态的单位免疫 target_pull 强制位移', () => {
    const caster = mkUnit('c', 'player', 2);
    const enemies = ([1, 2, 3] as const).map((pos) => mkUnit(`e${pos}`, 'enemy', pos, {
      hp: 200,
      maxHp: 200,
      statuses: pos === 3
        ? [{ id: 'taunt:e3', kind: 'taunt', remainingTurns: 2, potency: 1 }]
        : [],
    }));
    const state = mkState([caster, ...enemies], { c: mkStats({ atk: 20, hitRate: 100, critRate: 0 }) });
    state.treasureByDisciple = { e3: ['treasure_024'] };
    const immune = executeSkill(state, 'c', 'skill_wood_3', ['e3'], 1);
    expect(immune.events.some((event) => event.type === 'FORCED_MOVE' && event.unitId === 'e3')).toBe(false);
    expect(immune.units.find((unit) => unit.unitId === 'e3')!.position).toBe(3);
    const plain = executeSkill({ ...state, treasureByDisciple: {} }, 'c', 'skill_wood_3', ['e3'], 1);
    expect(plain.events.some((event) => event.type === 'FORCED_MOVE' && event.unitId === 'e3')).toBe(true);
    expect(plain.units.find((unit) => unit.unitId === 'e3')!.position).toBe(2);
  });

  it('P0-2：技能被完全闪避（MISS）时事件列表绝不包含 CRIT，也不触发暴击回道心', () => {
    const caster = mkUnit('c', 'player', 2, { daoHeart: 0 });
    const enemy = mkUnit('e1', 'enemy', 1);
    const state = mkState([caster, enemy], {
      c: mkStats({ atk: 30, hitRate: 10, critRate: 100 }),
      e1: mkStats({ evasion: 100 }),
    });
    const res = executeSkill(state, 'c', 'skill_metal_1', ['e1'], 1);
    expect(res.events.some((event) => event.type === 'MISS' && event.targetId === 'e1')).toBe(true);
    expect(res.events.some((event) => event.type === 'CRIT')).toBe(false);
    expect(res.events.some((event) => event.type === 'DAOHART_SHIFT' && event.unitId === 'c')).toBe(false);
  });

  it('P0-2：AOE 全员闪避时零 CRIT、零暴击回道心，至少命中 1 个目标才允许 CRIT', () => {
    const caster = mkUnit('c', 'player', 2, { daoHeart: 0 });
    const e1 = mkUnit('e1', 'enemy', 1);
    const e2 = mkUnit('e2', 'enemy', 2);
    const allMiss = mkState([caster, e1, e2], {
      c: mkStats({ atk: 30, hitRate: 10, critRate: 100 }),
      e1: mkStats({ evasion: 100 }),
      e2: mkStats({ evasion: 100 }),
    });
    const missRes = executeSkill(allMiss, 'c', 'skill_fire_5', [], 2);
    expect(missRes.events.filter((event) => event.type === 'MISS')).toHaveLength(2);
    expect(missRes.events.some((event) => event.type === 'CRIT')).toBe(false);
    const allHit = mkState([caster, e1, e2], {
      c: mkStats({ atk: 30, hitRate: 100, critRate: 100 }),
    });
    const hitRes = executeSkill(allHit, 'c', 'skill_fire_5', [], 1);
    expect(hitRes.events.filter((event) => event.type === 'CRIT')).toHaveLength(1);
  });

  it('P0-4：道心 -15 / -100 / -200 / 100 结算与特写四态标签完全统一', () => {
    const cases = [
      [-15, 'clear', '澄澈'],
      [-100, 'dusty', '蒙尘'],
      [-200, 'broken', '破碎'],
      [100, 'enlightened', '通明'],
    ] as const;
    for (const [value, key, label] of cases) {
      expect(getDaoHeartPhase(value)).toBe(key);
      expect(daoHeartPhaseOf(value)).toEqual({ key, label });
    }
  });

  it('P0-5：AttributeAggregator 汇总 traitFlags/treasureFlags 并预览站位与低血加成；DiscipleEntity 不预叠动态加成', () => {
    const disciple = makeDisciple('a', 10);
    disciple.positiveTraits = [{ id: 'pos_041', locked: false }, { id: 'pos_046', locked: false }];
    disciple.negativeTraits = [{ id: 'neg_041', locked: false }];
    disciple.treasureIds = ['treasure_013', 'treasure_039', null];
    const base = computeDiscipleStats(disciple);
    const preview = computeDiscipleStats(disciple, { position: 1, hpRatio: 0.2 });
    expect(preview.traitFlags).toEqual(expect.arrayContaining(['frontline_resist_12', 'low_hp_atk_25', 'frontline_atk_minus_15']));
    expect(preview.treasureFlags).toEqual(expect.arrayContaining(['post_battle_dao_heart_15', 'battle_start_shield_20']));
    expect(preview.resistances.metal).toBe(base.resistances.metal + 12);
    expect(preview.atk).toBeCloseTo(Math.round(base.atk * 0.85 * 1.25 * 100) / 100, 2);
    const entityStats = new DiscipleEntity(disciple, 1).getStats();
    expect(entityStats.traitFlags).toEqual(preview.traitFlags);
    expect(entityStats.treasureFlags).toEqual(preview.treasureFlags);
    expect(entityStats.resistances).toEqual(base.resistances);
    expect(entityStats.atk).toBe(disciple.atk);
  });

  function singleStrike(options: {
    casterTraitFlags?: string[];
    casterTreasureFlags?: string[];
    casterEnlightenment?: string | null;
    targetResistance?: number;
    critRate?: number;
    casterHp?: number;
    casterMaxHp?: number;
    casterPosition?: 1 | 2 | 3 | 4;
    seed?: number;
  } = {}): { damage: number; crit: boolean; events: GameEvent[]; casterHpAfter: number } {
    const caster = mkUnit('c', 'player', options.casterPosition ?? 2, {
      hp: options.casterHp ?? 100,
      maxHp: options.casterMaxHp ?? 100,
      daoHeart: options.casterEnlightenment ? 150 : 0,
      lockedEnlightenmentId: options.casterEnlightenment ?? null,
    });
    const target = mkUnit('e', 'enemy', 1, { hp: 500, maxHp: 500 });
    const state = mkState([caster, target], {
      c: mkStats({
        atk: 40,
        hitRate: 100,
        critRate: options.critRate ?? 0,
        traitFlags: options.casterTraitFlags,
        treasureFlags: options.casterTreasureFlags,
      }),
      e: mkStats({ atk: 10, resistances: { metal: options.targetResistance ?? 0, wood: 0, water: 0, fire: 0, earth: 0 } }),
    });
    const res = executeSkill(state, 'c', 'skill_metal_1', ['e'], options.seed ?? 1);
    return {
      damage: res.events.find((event) => event.type === 'DAMAGE' && event.unitId === 'e')?.value ?? 0,
      crit: res.events.some((event) => event.type === 'CRIT'),
      events: res.events,
      casterHpAfter: res.units.find((unit) => unit.unitId === 'c')!.hp,
    };
  }

  it('P0-5：阵前无畏 / 畏首畏尾 / 绝地反击在战中按站位与血量实时生效', () => {
    const base = singleStrike();
    const incomingDamage = (traitFlags?: string[], metalResist = 0): number => {
      const enemy = mkUnit('e', 'enemy', 2);
      const front = mkUnit('p', 'player', 1, { hp: 500, maxHp: 500 });
      const state = mkState([enemy, front], {
        e: mkStats({ atk: 40, hitRate: 100, critRate: 0 }),
        p: mkStats({ traitFlags, resistances: { metal: metalResist, wood: 0, water: 0, fire: 0, earth: 0 } }),
      });
      const res = executeSkill(state, 'e', 'skill_metal_1', ['p'], 1);
      return res.events.find((event) => event.type === 'DAMAGE' && event.unitId === 'p')?.value ?? 0;
    };
    expect(incomingDamage(['frontline_resist_12'])).toBe(incomingDamage(undefined, 12));
    expect(incomingDamage(['frontline_resist_12'])).toBeLessThan(incomingDamage());

    const timid = singleStrike({ casterTraitFlags: ['frontline_atk_minus_15'], casterPosition: 1 });
    expect(timid.damage).toBeLessThan(base.damage);

    const lowHp = singleStrike({ casterTraitFlags: ['low_hp_atk_25'], casterHp: 20, casterMaxHp: 100 });
    const normalHp = singleStrike({ casterTraitFlags: ['low_hp_atk_25'], casterHp: 50, casterMaxHp: 100 });
    expect(lowHp.damage).toBeGreaterThan(normalHp.damage);
    expect(singleStrike({ critRate: 90, casterHp: 20, casterMaxHp: 100, seed: 10 }).crit).toBe(false);
    expect(singleStrike({ critRate: 90, casterTraitFlags: ['low_hp_atk_25'], casterHp: 20, casterMaxHp: 100, seed: 10 }).crit).toBe(true);
  });

  it('P0-5：破妄之瞳与通明 crit_damage_25 可叠加，灵脉漏泄与裂甲针影响伤害', () => {
    const plain = singleStrike({ critRate: 100 });
    const trait = singleStrike({ critRate: 100, casterTraitFlags: ['crit_damage_25'] });
    const enlight = singleStrike({ critRate: 100, casterEnlightenment: 'enlightenment_1' });
    const both = singleStrike({ critRate: 100, casterEnlightenment: 'enlightenment_1', casterTraitFlags: ['crit_damage_25'] });
    expect(plain.crit).toBe(true);
    expect(trait.damage).toBeGreaterThan(plain.damage);
    expect(enlight.damage).toBeGreaterThan(plain.damage);
    expect(both.damage).toBeGreaterThan(trait.damage);
    expect(both.damage).toBeGreaterThan(enlight.damage);

    const leaky = singleStrike({ casterTraitFlags: ['skill_damage_10'] });
    expect(leaky.damage).toBeLessThan(plain.damage);

    const armored = singleStrike({ targetResistance: 50 });
    const pierced = singleStrike({ targetResistance: 50, casterTreasureFlags: ['metal_pierce_20'] });
    expect(pierced.damage).toBeGreaterThan(armored.damage);
  });

  it('P0-5：浴血奋战暴击回血 6% 最大生命', () => {
    const noTrait = singleStrike({ critRate: 100, casterHp: 50, casterMaxHp: 100 });
    const withTrait = singleStrike({ critRate: 100, casterHp: 50, casterMaxHp: 100, casterTraitFlags: ['crit_heal_6'] });
    expect(noTrait.casterHpAfter).toBe(50);
    expect(withTrait.casterHpAfter).toBe(56);
    expect(withTrait.events.some((event) => event.type === 'HEAL' && event.unitId === 'c' && event.value === 6)).toBe(true);
  });

  it('P0-5：妙手仁心治疗加成、净水瓶净化、翠玉生机枝回春延长', () => {
    const caster = mkUnit('c', 'player', 3);
    const ally = mkUnit('a', 'player', 1, { hp: 10, maxHp: 100, statuses: [
      { id: 'burn:a:x', kind: 'burn', remainingTurns: 2, potency: 5 },
      { id: 'slow:a:x', kind: 'slow', remainingTurns: 2, potency: 20 },
    ] });
    const baseState = mkState([caster, ally], { c: mkStats({ atk: 40 }), a: mkStats() });
    const plainHeal = executeSkill(baseState, 'c', 'skill_water_2', ['a'], 1);
    const boostedState = mkState([caster, ally], {
      c: mkStats({ atk: 40, traitFlags: ['heal_bonus_18'] }),
      a: mkStats(),
    });
    const boostedHeal = executeSkill(boostedState, 'c', 'skill_water_2', ['a'], 1);
    expect(boostedHeal.events.find((event) => event.type === 'HEAL')!.value!)
      .toBeGreaterThan(plainHeal.events.find((event) => event.type === 'HEAL')!.value!);

    const cleanseState = mkState([caster, ally], {
      c: mkStats({ atk: 40, treasureFlags: ['heal_cleanse'] }),
      a: mkStats(),
    });
    cleanseState.treasureByDisciple = { c: ['treasure_022'] };
    const cleansed = executeSkill(cleanseState, 'c', 'skill_water_2', ['a'], 1);
    expect(cleansed.events.some((event) => event.type === 'STATUS_APPLIED' && event.unitId === 'a' && event.label === 'cleanse')).toBe(true);
    const cleansedAlly = cleansed.units.find((unit) => unit.unitId === 'a')!;
    expect(cleansedAlly.statuses.some((status) => status.kind === 'burn')).toBe(false);
    expect(cleansedAlly.statuses.some((status) => status.kind === 'slow')).toBe(true);

    const regenState = mkState([caster, ally], {
      c: mkStats({ atk: 40, treasureFlags: ['regen_duration_plus1'] }),
      a: mkStats(),
    });
    const regen = executeSkill(regenState, 'c', 'skill_wood_2', ['a'], 1);
    expect(regen.units.find((unit) => unit.unitId === 'a')!.statuses.find((status) => status.kind === 'regen')!.remainingTurns).toBe(4);
    const plainRegen = executeSkill(baseState, 'c', 'skill_wood_2', ['a'], 1);
    expect(plainRegen.units.find((unit) => unit.unitId === 'a')!.statuses.find((status) => status.kind === 'regen')!.remainingTurns).toBe(3);
  });

  it('P0-5：助燃符附加独立灼烧且能被引火焚身汇总引爆清除，缚灵藤单次控制只返 1 AP', () => {
    const caster = mkUnit('c', 'player', 2);
    const enemy = mkUnit('e', 'enemy', 1, { hp: 400, maxHp: 400 });
    const burnState = mkState([caster, enemy], {
      c: mkStats({ atk: 40, hitRate: 100, critRate: 0, treasureFlags: ['burn_double_chance'] }),
      e: mkStats(),
    });
    burnState.treasureByDisciple = { c: ['treasure_023'] };
    const burned = executeSkill(burnState, 'c', 'skill_fire_1', ['e'], 2);
    const burns = burned.units.find((unit) => unit.unitId === 'e')!.statuses.filter((status) => status.kind === 'burn');
    expect(burns.length).toBe(2);
    expect(burns.some((status) => status.id.startsWith('burn_extra:e:c'))).toBe(true);
    const igniteState = { ...burnState, units: burned.units };
    const ignited = executeSkill(igniteState, 'c', 'skill_fire_4', ['e'], 1);
    expect(ignited.units.find((unit) => unit.unitId === 'e')!.statuses.some((status) => status.kind === 'burn')).toBe(false);
    expect(ignited.events.some((event) => event.type === 'DAMAGE' && event.unitId === 'e')).toBe(true);

    const controlCaster = mkUnit('c2', 'player', 3, { ap: 7 });
    const e1 = mkUnit('e1', 'enemy', 1, { hp: 400, maxHp: 400 });
    const e2 = mkUnit('e2', 'enemy', 2, { hp: 400, maxHp: 400 });
    const controlState = mkState([controlCaster, e1, e2], {
      c2: mkStats({ atk: 20, hitRate: 100, critRate: 0, treasureFlags: ['control_ap_refund'] }),
      e1: mkStats(),
      e2: mkStats(),
    });
    controlState.treasureByDisciple = { c2: ['treasure_021'] };
    const reflected = executeSkill(controlState, 'c2', 'skill_wood_6', [], 1);
    expect(reflected.events.filter((event) => event.type === 'AP_GAINED' && event.unitId === 'c2' && event.label === 'control_ap_refund'))
      .toHaveLength(1);
    expect(reflected.units.find((unit) => unit.unitId === 'c2')!.ap).toBe(3);
  });

  it('P0-5：魔种深植入场扣道心、玄武重盾开局护盾、独断专行换位耗 2 灵气（通明免耗仍优先）', () => {
    const curse = makeDisciple('curse', 30);
    curse.negativeTraits = [{ id: 'neg_033', locked: false }];
    curse.treasureIds = ['treasure_039', null, null];
    const plain = makeDisciple('plain', 5);
    const created = createCombatState([curse, plain], [curse.id, plain.id], 'normal', 0, 1).nextState;
    const cursedUnit = created.units.find((unit) => unit.sourceId === 'curse')!;
    expect(cursedUnit.daoHeart).toBe(-30);
    expect(cursedUnit.shield).toBe(Math.round(cursedUnit.maxHp * 0.2));

    const stubborn = makeDisciple('stubborn', 30);
    stubborn.negativeTraits = [{ id: 'neg_048', locked: false }];
    const partner = makeDisciple('partner', 5);
    let state = createCombatState([stubborn, partner], [stubborn.id, partner.id], 'normal', 0, 1).nextState;
    const actorId = `player:${stubborn.id}`;
    const partnerId = `player:${partner.id}`;
    state = {
      ...state,
      activeUnitId: actorId,
      units: state.units.map((unit) => (unit.unitId === actorId ? { ...unit, ap: 1 } : unit)),
    };
    const blockedSwap = dispatchCombatAction(state, { type: 'SWAP_POSITION', unitId: actorId, targetUnitId: partnerId }, 1);
    expect(blockedSwap.nextState.activeUnitId).toBe(actorId);
    expect(blockedSwap.events.some((event) => event.type === 'POSITION_SWAP')).toBe(false);
    const swapped = dispatchCombatAction(
      { ...blockedSwap.nextState, units: blockedSwap.nextState.units.map((unit) => (unit.unitId === actorId ? { ...unit, ap: 2 } : unit)) },
      { type: 'SWAP_POSITION', unitId: actorId, targetUnitId: partnerId },
      1,
    );
    expect(swapped.events.some((event) => event.type === 'AP_SPENT' && event.unitId === actorId && event.value === 2)).toBe(true);
    expect(swapped.nextState.units.find((unit) => unit.unitId === actorId)!.ap).toBe(0);

    const freeSwapState: CombatState = {
      ...swapped.nextState,
      activeUnitId: actorId,
      units: swapped.nextState.units.map((unit) => (unit.unitId === actorId
        ? { ...unit, ap: 0, daoHeart: 150, lockedEnlightenmentId: 'enlightenment_6' }
        : unit)),
    };
    const freeSwap = dispatchCombatAction(freeSwapState, { type: 'SWAP_POSITION', unitId: actorId, targetUnitId: partnerId }, 1);
    expect(freeSwap.events.some((event) => event.type === 'POSITION_SWAP')).toBe(true);
    expect(freeSwap.events.some((event) => event.type === 'AP_SPENT')).toBe(false);
  });

  it('P0-5：天煞孤星阵亡时队友承受额外 -30 道心扣减', () => {
    const makeAllyState = (withTrait: boolean): CombatState => {
      const doomed = mkUnit('p1', 'player', 1, {
        isAtDeathsDoor: true, hp: 0, deathDoorResist: 0,
      });
      const ally = mkUnit('p2', 'player', 2, { daoHeart: 0 });
      const enemy = mkUnit('e', 'enemy', 1, { hp: 100, maxHp: 100 });
      const state = mkState([doomed, ally, enemy], {
        p1: mkStats({ traitFlags: withTrait ? ['death_extra_ally_dao_heart_30'] : [] }),
        p2: mkStats(),
      });
      return state;
    };
    const normal = damageCombatUnit(makeAllyState(false), 'p1', 999, 1);
    const cursed = damageCombatUnit(makeAllyState(true), 'p1', 999, 1);
    expect(normal.events.some((event) => event.type === 'DAOHART_SHIFT' && event.value === -50)).toBe(true);
    expect(cursed.events.some((event) => event.type === 'DAOHART_SHIFT' && event.value === -80)).toBe(true);
    expect(normal.units.find((unit) => unit.unitId === 'p2')!.daoHeart).toBe(-50);
    expect(cursed.units.find((unit) => unit.unitId === 'p2')!.daoHeart).toBe(-80);
  });
});

describe('SPEC-057：旧版蒙尘减益与心魔反噬已移除', () => {
  it('P1-1 覆盖：蒙尘我方弟子不再有命中 -10%、灵力 -10% 的旧版减益', () => {
    const caster = (daoHeart: number) => mkUnit('c', 'player', 2, { daoHeart });
    const target = mkUnit('e', 'enemy', 1, { hp: 500, maxHp: 500 });
    const clear = mkState([caster(0), target], {
      c: mkStats({ atk: 40, hitRate: 100, critRate: 0 }),
      e: mkStats(),
    }, 50);
    const dusty = mkState([caster(-100), target], {
      c: mkStats({ atk: 40, hitRate: 100, critRate: 0 }),
      e: mkStats(),
    }, 50);
    const clearDamage = executeSkill(clear, 'c', 'skill_metal_1', ['e'], 1)
      .events.find((event) => event.type === 'DAMAGE' && event.unitId === 'e')!.value!;
    const dustyDamage = executeSkill(dusty, 'c', 'skill_metal_1', ['e'], 1)
      .events.find((event) => event.type === 'DAMAGE' && event.unitId === 'e')!.value!;
    expect(dustyDamage).toBe(clearDamage);

    // 命中 50：蒙尘不再扣命中，种子 14 的掷骰下仍应命中
    const hitDusty = mkState([caster(-100), target], {
      c: mkStats({ atk: 40, hitRate: 50, critRate: 0 }),
      e: mkStats(),
    }, 50);
    const hitRes = executeSkill(hitDusty, 'c', 'skill_metal_1', ['e'], 14);
    expect(hitRes.events.some((event) => event.type === 'DAMAGE')).toBe(true);
  });

  it('P1-1 覆盖：蒙尘主动施技不再触发 25% 心魔反噬', () => {
    const setup = (daoHeart: number, hp = 100): CombatState => {
      const disciple = makeDisciple('dusty', 30);
      disciple.daoHeart = daoHeart;
      disciple.hp = hp;
      const state = createCombatState([disciple], [disciple.id], 'normal', 50, 1).nextState;
      return {
        ...state,
        units: state.units.map((unit) => (unit.originalFaction === 'player' ? { ...unit, daoHeart, hp } : unit)),
      };
    };
    const actorId = 'player:dusty';
    const enemyId = setup(0).units.find((unit) => unit.faction === 'enemy')!.unitId;
    const action = { type: 'USE_SKILL' as const, unitId: actorId, skillId: 'skill_metal_1', targetUnitId: enemyId };
    for (const seed of [5, 7]) {
      const result = dispatchCombatAction(setup(-100), action, seed);
      expect(result.events.some((event) => event.label === '心魔反噬')).toBe(false);
      const caster = result.nextState.units.find((unit) => unit.unitId === actorId)!;
      expect(caster.daoHeart).toBe(-100);
      expect(caster.hp).toBe(100);
    }
  });

  it('P1-4：buildEncounter 与 createCombatState 按 outer→deep→abyss→ancient 严格递增缩放 HP/ATK/SPD', () => {
    const tiers = ['outer', 'deep', 'abyss', 'ancient'] as const;
    const hps: number[] = [];
    const atks: number[] = [];
    const speeds: number[] = [];
    for (const tier of tiers) {
      const party = [makeDisciple('a', 1)];
      const state = createCombatState(party, [party[0].id], 'elite', 0, 22, undefined, tier).nextState;
      const enemies = state.units.filter((unit) => unit.faction === 'enemy');
      expect(enemies).toHaveLength(4);
      hps.push(enemies[0].maxHp);
      atks.push(state.stats[enemies[0].unitId].atk);
      speeds.push(state.stats[enemies[0].unitId].speed);
      const direct = buildEncounter('elite', 22, tier).nextState;
      expect(direct[0].maxHp).toBe(enemies[0].maxHp);
      expect(direct[0].hp).toBe(enemies[0].maxHp);
    }
    for (let index = 1; index < tiers.length; index += 1) {
      expect(hps[index]).toBeGreaterThan(hps[index - 1]);
      expect(atks[index]).toBeGreaterThan(atks[index - 1]);
      expect(speeds[index]).toBeGreaterThan(speeds[index - 1]);
    }
    expect(hps).toEqual([341, 608, 1302, 1984]);
    expect(speeds).toEqual([11, 12, 13, 14]);
  });
});

describe('SPEC-035：暴击增益按技能独立叠层', () => {
  it('沧澜神谕 + 激流涌动 连续施放后同时存在两条 crit_up 状态且暴击率累加 +40%', () => {
    const caster = mkUnit('c', 'player', 3, { element: 'water' });
    const ally = mkUnit('a', 'player', 2, { element: 'water' });
    const baseStats = { c: mkStats({ critRate: 10 }), a: mkStats({ critRate: 5 }) };

    const base = mkState([caster, ally], baseStats);
    const first = executeSkill(base, 'c', 'skill_water_5', [], 5);
    const casterAfterFirst = first.units.find((unit) => unit.unitId === 'c')!;
    expect(casterAfterFirst.statuses.filter((status) => status.kind === 'crit_up')).toHaveLength(1);
    expect(applyStatuses(baseStats.c, casterAfterFirst.statuses).critRate).toBe(30);

    const second = executeSkill({ ...base, units: first.units }, 'c', 'skill_water_3', ['c'], 6);
    const casterAfterSecond = second.units.find((unit) => unit.unitId === 'c')!;
    const critStatuses = casterAfterSecond.statuses.filter((status) => status.kind === 'crit_up');
    expect(critStatuses).toHaveLength(2);
    expect(critStatuses.map((status) => status.potency)).toEqual([20, 20]);
    expect(new Set(critStatuses.map((status) => status.id)).size).toBe(2);
    expect(applyStatuses(baseStats.c, casterAfterSecond.statuses).critRate).toBe(50);

    // 同技能重复施放只刷新持续回合，不产生第三条也不无限叠加
    const third = executeSkill({ ...base, units: second.units }, 'c', 'skill_water_3', ['c'], 7);
    const casterAfterThird = third.units.find((unit) => unit.unitId === 'c')!;
    expect(casterAfterThird.statuses.filter((status) => status.kind === 'crit_up')).toHaveLength(2);
    expect(applyStatuses(baseStats.c, casterAfterThird.statuses).critRate).toBe(50);

    // 沧澜神谕对全队施加的 crit_up 与激流涌动对单体的 crit_up 独立
    const allyAfterSecond = second.units.find((unit) => unit.unitId === 'a')!;
    expect(allyAfterSecond.statuses.filter((status) => status.kind === 'crit_up')).toHaveLength(1);
    expect(applyStatuses(baseStats.a, allyAfterSecond.statuses).critRate).toBe(25);
  });
});

describe('SPEC-037 P0-3：道心循环闭环', () => {
  it('玩家击杀普通/精英怪按档回复自身与存活队友道心', () => {
    const run = (sourceId: string) => {
      const caster = mkUnit('c', 'player', 1, { element: 'metal' });
      const ally = mkUnit('a', 'player', 2, { element: 'water' });
      const enemy = mkUnit('e', 'enemy', 1, { sourceId, hp: 1, maxHp: 100 });
      const state = mkState(
        [caster, ally, enemy],
        {
          c: mkStats({ atk: 50, hitRate: 100, critRate: 0 }),
          a: mkStats(),
          e: mkStats({ evasion: 0, resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 } }),
        },
        30,
      );
      const result = executeSkill(state, 'c', 'skill_metal_1', ['e'], 3);
      return {
        caster: result.units.find((unit) => unit.unitId === 'c')!,
        ally: result.units.find((unit) => unit.unitId === 'a')!,
        enemy: result.units.find((unit) => unit.unitId === 'e')!,
      };
    };
    const normal = run('monster_rotten_wood_puppet');
    expect(normal.enemy.hp).toBe(0);
    expect(normal.caster.daoHeart).toBe(10);
    expect(normal.ally.daoHeart).toBe(5);

    const elite = run('monster_stone_smash_ape');
    expect(elite.enemy.hp).toBe(0);
    expect(elite.caster.daoHeart).toBe(25);
    expect(elite.ally.daoHeart).toBe(15);
  });

  it('击杀己方魔化弟子不触发击杀回道心', () => {
    const caster = mkUnit('c', 'player', 1, { element: 'metal' });
    const ally = mkUnit('a', 'player', 2);
    const berserk = mkUnit('b', 'enemy', 1, { originalFaction: 'player', sourceId: 'player:fallen', hp: 1, maxHp: 100 });
    const state = mkState(
      [caster, ally, berserk],
      {
        c: mkStats({ atk: 50, hitRate: 100, critRate: 0 }),
        a: mkStats(),
        b: mkStats({ evasion: 0 }),
      },
      30,
    );
    const result = executeSkill(state, 'c', 'skill_metal_1', ['b'], 3);
    expect(result.units.find((unit) => unit.unitId === 'c')!.daoHeart).toBe(0);
    expect(result.units.find((unit) => unit.unitId === 'a')!.daoHeart).toBe(0);
  });

  it('首次进入濒死自身 -40 后，存活队友连带 -15', () => {
    const attacker = mkUnit('e', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const victim = mkUnit('w1', 'player', 1, { hp: 20, maxHp: 100, daoHeart: 10 });
    const ally = mkUnit('w2', 'player', 2, { hp: 100, maxHp: 100, daoHeart: 10 });
    const state = mkState(
      [attacker, victim, ally],
      { e: mkStats({ atk: 30, hitRate: 100, critRate: 0 }), w1: mkStats({ evasion: 0 }), w2: mkStats() },
      30,
    );
    const skill = MONSTERS.monster_rotten_wood_puppet.skills.find((candidate) => candidate.id === 'monster_skill_vine_slam')!;
    const result = executeMonsterSkill(state, 'e', skill, 'w1', 5);
    const w1 = result.units.find((unit) => unit.unitId === 'w1')!;
    const w2 = result.units.find((unit) => unit.unitId === 'w2')!;
    expect(w1.hp).toBe(0);
    expect(w1.isAtDeathsDoor).toBe(true);
    expect(w1.daoHeart).toBe(-30);
    expect(w2.daoHeart).toBe(-5);
    expect(result.events.some((event) => event.type === 'DAOHART_SHIFT' && event.unitId === 'w2' && event.value === -15)).toBe(true);
  });

  it('带着 daoHeart=120 进战开局即确定性锁定通明词条，锁到玄门护体时赋护盾与免疫标记', () => {
    const disciple: Disciple = { ...makeDisciple('enlight', 10), daoHeart: 120 };
    const first = createCombatState([disciple], ['enlight'], 'normal', 0, 42);
    const unit = first.nextState.units.find((candidate) => candidate.sourceId === 'enlight')!;
    expect(unit.lockedEnlightenmentId).not.toBeNull();
    expect(ENLIGHTENMENT_LIST.some((entry) => entry.id === unit.lockedEnlightenmentId)).toBe(true);
    expect(first.events.some((event) => event.type === 'ENLIGHTENMENT_LOCKED')).toBe(true);
    expect(first.events.some((event) => event.type === 'DAOHART_PHASE_SHIFT' && event.label === 'enlightened')).toBe(true);
    const second = createCombatState([disciple], ['enlight'], 'normal', 0, 42);
    expect(second.nextState.units.find((candidate) => candidate.sourceId === 'enlight')!.lockedEnlightenmentId)
      .toBe(unit.lockedEnlightenmentId);

    let shieldSeed = -1;
    for (let seed = 1; seed < 500; seed += 1) {
      const picked = randomPick(seed, ENLIGHTENMENT_LIST);
      if (picked.value?.id === 'enlightenment_7') {
        shieldSeed = seed;
        break;
      }
    }
    expect(shieldSeed).toBeGreaterThan(0);
    const shielded = createCombatState([disciple], ['enlight'], 'normal', 0, shieldSeed);
    const guardUnit = shielded.nextState.units.find((candidate) => candidate.sourceId === 'enlight')!;
    expect(guardUnit.lockedEnlightenmentId).toBe('enlightenment_7');
    expect(guardUnit.shield).toBe(Math.round(guardUnit.maxHp * 0.25));
    expect(guardUnit.statuses.some((status) => status.id === `guard:forced_move_immune:${guardUnit.unitId}`)).toBe(true);
  });

  it('怪物技能扣道心打至 <= -100 / <= -200 时连锁扣减队友 -20 / -45', () => {
    const crow = mkUnit('e', 'enemy', 2, { sourceId: 'monster_heart_corrupt_crow' });
    const skill = MONSTERS.monster_heart_corrupt_crow.skills.find((candidate) => candidate.id === 'monster_skill_wail')!;
    const runWail = (victimDaoHeart: number, triggeredDusty: boolean) => {
      const victim = mkUnit('w1', 'player', 3, {
        hp: 400,
        maxHp: 400,
        daoHeart: victimDaoHeart,
        hasTriggeredDustyChain: triggeredDusty,
      });
      const ally = mkUnit('w2', 'player', 1, { hp: 400, maxHp: 400, daoHeart: 0 });
      const state = mkState(
        [crow, victim, ally],
        { e: mkStats({ atk: 10, hitRate: 100, critRate: 0 }), w1: mkStats({ evasion: 0 }), w2: mkStats() },
        30,
      );
      return executeMonsterSkill(state, 'e', skill, 'w1', 5).units;
    };

    const dusty = runWail(-90, false);
    expect(dusty.find((unit) => unit.unitId === 'w1')!.daoHeart).toBe(-110);
    expect(dusty.find((unit) => unit.unitId === 'w2')!.daoHeart).toBe(-20);

    const broken = runWail(-190, true);
    expect(broken.find((unit) => unit.unitId === 'w1')!.daoHeart).toBe(-200);
    expect(broken.find((unit) => unit.unitId === 'w2')!.daoHeart).toBe(-45);
  });
});

describe('SPEC-037 P0-4：敌方意图诚实与 Boss 轮转', () => {
  it('腐木傀儡 1 号位无盾时 chooseEnemyAction 100% 与 previewEnemyIntent 一致选古皮凝甲', () => {
    const opponents = [mkUnit('p', 'player', 1)];
    const puppet = mkUnit('e', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const preview = previewEnemyIntent(puppet, opponents);
    expect(preview?.skillId).toBe('monster_skill_bark_skin');
    for (let seed = 1; seed <= 60; seed += 1) {
      const decision = chooseEnemyAction(puppet, [], opponents, seed);
      expect(decision.action?.skillId).toBe(preview?.skillId);
    }
  });

  it('碎石魔猿裂石冲撞 CD 为 2，一阶段自然轮转裂石冲撞与狂猿捶胸', () => {
    const apeDef = MONSTERS.monster_stone_smash_ape;
    const charge = apeDef.skills.find((skill) => skill.id === 'monster_skill_charge')!;
    expect(charge.cd).toBe(2);
    const ape = mkUnit('a', 'enemy', 1, { sourceId: 'monster_stone_smash_ape', hp: 260, maxHp: 260 });
    expect(selectMonsterSkill(ape, apeDef, false)?.id).toBe('monster_skill_charge');
    // 裂石冲撞后 CD=2；下一回合开始 -1 仍为 1，狂猿捶胸可用
    expect(selectMonsterSkill({ ...ape, skillCooldowns: { monster_skill_charge: 1 } }, apeDef, false)?.id)
      .toBe('monster_skill_chest_beat');
    // 狂猿捶胸后 CD=1；再下一回合开始两者都转好，回到裂石冲撞
    expect(selectMonsterSkill({ ...ape, skillCooldowns: { monster_skill_charge: 0, monster_skill_chest_beat: 1 } }, apeDef, false)?.id)
      .toBe('monster_skill_charge');
  });
});

describe('SPEC-038 Phase 1：战斗节奏与四档九维怪物成长', () => {
  it('节奏基准：AP_INITIAL = 3，四种怪物基础血量为 95 / 115 / 160 / 620', () => {
    expect(AP_INITIAL).toBe(3);
    expect(MONSTERS.monster_heart_corrupt_crow.hp).toBe(95);
    expect(MONSTERS.monster_crimson_tail_fox.hp).toBe(115);
    expect(MONSTERS.monster_rotten_wood_puppet.hp).toBe(160);
    expect(MONSTERS.monster_stone_smash_ape.hp).toBe(620);
  });

  it('四档分离缩放：普通怪用 hpMul、精英 Boss 用 eliteHpMul，九维属性精确匹配配置且外围<筑基<深渊<太古单调递增', () => {
    const expected = {
      outer: { hpMul: 0.52, eliteHpMul: 0.55, atkMul: 0.9, speedBonus: 0, resistBonus: 0, penetration: 0, hitBonus: 0, evasionBonus: 0, critBonus: 0, bossControlResist: 0 },
      deep: { hpMul: 0.92, eliteHpMul: 0.98, atkMul: 2.85, speedBonus: 1, resistBonus: 6, penetration: 12, hitBonus: 3, evasionBonus: 2, critBonus: 2, bossControlResist: 0.2 },
      abyss: { hpMul: 1.95, eliteHpMul: 2.1, atkMul: 3.55, speedBonus: 2, resistBonus: 14, penetration: 18, hitBonus: 6, evasionBonus: 4, critBonus: 4, bossControlResist: 0.35 },
      ancient: { hpMul: 3.0, eliteHpMul: 3.2, atkMul: 4.15, speedBonus: 3, resistBonus: 20, penetration: 24, hitBonus: 10, evasionBonus: 6, critBonus: 6, bossControlResist: 0.5 },
    } as const;
    const elements = ['metal', 'wood', 'water', 'fire', 'earth'] as const;
    const apeDef = MONSTERS.monster_stone_smash_ape;
    const puppetDef = MONSTERS.monster_rotten_wood_puppet;
    for (const tier of ['outer', 'deep', 'abyss', 'ancient'] as const) {
      const exp = expected[tier];
      expect(getEncounterScaling(tier)).toEqual(exp);
      const party = [makeDisciple('a', 1)];
      const state = createCombatState(party, [party[0].id], 'elite', 0, 22, undefined, tier).nextState;
      const ape = state.units.find((u) => u.sourceId === 'monster_stone_smash_ape')!;
      const puppet = state.units.find((u) => u.sourceId === 'monster_rotten_wood_puppet')!;
      expect(ape.maxHp).toBe(Math.round(620 * exp.eliteHpMul));
      expect(ape.hp).toBe(ape.maxHp);
      expect(puppet.maxHp).toBe(Math.round(160 * exp.hpMul));
      expect(puppet.hp).toBe(puppet.maxHp);

      const apeStats = state.stats[ape.unitId];
      expect(apeStats.atk).toBe(Math.round(apeDef.atk * exp.atkMul * 100) / 100);
      expect(apeStats.speed).toBe(apeDef.speed + exp.speedBonus);
      expect(apeStats.hitRate).toBe(apeDef.hitRate + exp.hitBonus);
      expect(apeStats.evasion).toBe(apeDef.evasion + exp.evasionBonus);
      expect(apeStats.critRate).toBe(apeDef.critRate + exp.critBonus);
      expect(apeStats.penetration).toBe(exp.penetration);
      expect(apeStats.controlResist).toBe(exp.bossControlResist);
      for (const element of elements) {
        expect(apeStats.resistances[element]).toBe(Math.min(80, Math.max(-50, apeDef.resistances[element] + exp.resistBonus)));
      }

      const puppetStats = state.stats[puppet.unitId];
      expect(puppetStats.atk).toBe(Math.round(puppetDef.atk * exp.atkMul * 100) / 100);
      expect(puppetStats.speed).toBe(puppetDef.speed + exp.speedBonus);
      expect(puppetStats.hitRate).toBe(puppetDef.hitRate + exp.hitBonus);
      expect(puppetStats.evasion).toBe(puppetDef.evasion + exp.evasionBonus);
      expect(puppetStats.critRate).toBe(puppetDef.critRate + exp.critBonus);
      expect(puppetStats.penetration).toBe(exp.penetration);
      expect(puppetStats.controlResist).toBe(0);
      for (const element of elements) {
        expect(puppetStats.resistances[element]).toBe(Math.min(80, Math.max(-50, puppetDef.resistances[element] + exp.resistBonus)));
      }
    }
  });

  it('怪物穿甲生效：ancient 档 penetration 24 攻击 60% 土抗目标按 36% 有效抗性结算，显著高于无穿甲', () => {
    const tank = mkUnit('tank', 'player', 1, { hp: 5000, maxHp: 5000, element: 'earth' });
    const monster = mkUnit('monster', 'enemy', 1, { sourceId: 'monster_stone_smash_ape', hp: 5000, maxHp: 5000 });
    const skill = MONSTERS.monster_stone_smash_ape.skills.find((candidate) => candidate.id === 'monster_skill_chest_beat')!;
    const run = (penetration: number): number => {
      const state = mkState(
        [tank, monster],
        {
          tank: mkStats({ maxHp: 5000, evasion: 0, resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 60 } }),
          monster: mkStats({ atk: 30, critRate: 0, hitRate: 100, penetration }),
        },
        0,
      );
      const result = executeMonsterSkill(state, 'monster', skill, 'tank', 3);
      return result.events.find((event) => event.type === 'DAMAGE')!.value!;
    };
    const withPenetration = run(24);
    const withoutPenetration = run(0);
    // 60% 土抗经 24 穿甲后有效抗性 36%，伤害 = round(30 * 0.95 * (1 - 0.36)) = 18
    expect(withPenetration).toBe(Math.round(30 * 0.95 * (1 - 0.36)));
    expect(withoutPenetration).toBe(Math.round(30 * 0.95 * (1 - 0.6)));
    expect(withPenetration).toBeGreaterThan(withoutPenetration);
  });

  it('Boss 首领控抗：ancient 档 Boss controlResist 0.5 面对 skill_wood_3（controlChance 1）200 次既有定身命中也有抵抗', () => {
    const caster = mkUnit('c', 'player', 2, { element: 'wood' });
    const boss = mkUnit('boss', 'enemy', 2, { sourceId: 'monster_stone_smash_ape', hp: 100000, maxHp: 100000 });
    const state = mkState(
      [caster, boss],
      {
        c: mkStats({ atk: 30, critRate: 0, hitRate: 100 }),
        boss: mkStats({ maxHp: 100000, evasion: 0, controlResist: 0.5, resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 } }),
      },
    );
    let rooted = 0;
    const trials = 200;
    for (let seed = 1; seed <= trials; seed += 1) {
      const result = executeSkill(state, 'c', 'skill_wood_3', ['boss'], seed);
      const after = result.units.find((unit) => unit.unitId === 'boss')!;
      if (after.statuses.some((status) => status.kind === 'root')) rooted += 1;
    }
    expect(rooted).toBeGreaterThan(40);
    expect(rooted).toBeLessThan(trials - 40);
  });

  it('灼烧受火抗减免：火抗 50 目标每跳灼烧约为火抗 0 目标的 50%（玩家与怪物技能均生效）', () => {
    const caster = mkUnit('c', 'player', 2, { element: 'fire' });
    const target0 = mkUnit('e0', 'enemy', 1, { hp: 1000, maxHp: 1000 });
    const target50 = mkUnit('e50', 'enemy', 1, { hp: 1000, maxHp: 1000 });
    const playerBurn = (fireResist: number, target: CombatUnit): number => {
      const state = mkState(
        [caster, target],
        {
          c: mkStats({ atk: 30, critRate: 0, hitRate: 100 }),
          [target.unitId]: mkStats({ maxHp: 1000, evasion: 0, resistances: { metal: 0, wood: 0, water: 0, fire: fireResist, earth: 0 } }),
        },
      );
      const result = executeSkill(state, 'c', 'skill_fire_1', [target.unitId], 5);
      return result.units.find((unit) => unit.unitId === target.unitId)!.statuses.find((status) => status.kind === 'burn')!.potency;
    };
    const plain = playerBurn(0, target0);
    const resisted = playerBurn(50, target50);
    expect(plain).toBe(Math.round(30 * 0.45));
    expect(resisted).toBe(Math.round(30 * 0.45 * 0.5));
    expect(resisted / plain).toBeCloseTo(0.5, 1);

    const fox = mkUnit('fox', 'enemy', 2, { sourceId: 'monster_crimson_tail_fox', hp: 1000, maxHp: 1000 });
    const foxSkill = MONSTERS.monster_crimson_tail_fox.skills.find((candidate) => candidate.id === 'monster_skill_fox_fire')!;
    const monsterBurn = (fireResist: number): number => {
      const victim = mkUnit('v', 'player', 1, { hp: 1000, maxHp: 1000 });
      const state = mkState(
        [victim, fox],
        {
          v: mkStats({ maxHp: 1000, evasion: 0, resistances: { metal: 0, wood: 0, water: 0, fire: fireResist, earth: 0 } }),
          fox: mkStats({ atk: 40, critRate: 0, hitRate: 100, penetration: 0 }),
        },
      );
      const result = executeMonsterSkill(state, 'fox', foxSkill, 'v', 3);
      return result.units.find((unit) => unit.unitId === 'v')!.statuses.find((status) => status.kind === 'burn')!.potency;
    };
    expect(monsterBurn(0)).toBe(10);
    expect(monsterBurn(50)).toBe(5);
  });

  it('护盾上限收敛至 0.6 maxHp，且回合开始护盾自然衰减 25%（不触发 SHIELD_BREAK）', () => {
    expect(SHIELD_RATIO_CAP).toBe(0.6);
    expect(SHIELD_TURN_DECAY_RATIO).toBe(0.25);
    const caster = mkUnit('c', 'player', 1, { element: 'earth' });
    const ally = mkUnit('a', 'player', 2, { hp: 100, maxHp: 100 });
    const state = mkState(
      [caster, ally],
      {
        c: mkStats({ atk: 100, skillMultiplier: 1 }),
        a: mkStats({ maxHp: 100 }),
      },
    );
    const result = executeSkill(state, 'c', 'skill_earth_3', ['a'], 1);
    const shielded = result.units.find((unit) => unit.unitId === 'a')!;
    expect(shielded.shield).toBe(Math.round(100 * 0.6));

    const withShield = { ...mkUnit('s', 'player', 1), shield: 100 };
    const started = beginTurn([withShield], 's', 1);
    expect(started.units[0].shield).toBe(75);
    expect(started.events.some((event) => event.type === 'SHIELD_BREAK')).toBe(false);
  });
});

describe('SPEC-039：首轮 3 AP / 通明失活 / 方案 B 护盾 / 土系重平衡', () => {
  it('首轮 3 AP 与护盾不误衰减：高速敌人先手后四名弟子首次行动严格 3 AP 且玄武重盾护盾完整，第 2 轮才 +2 AP 并衰减 25%', () => {
    const tank: Disciple = {
      ...makeDisciple('tank', 5),
      element: 'earth',
      treasureIds: ['treasure_039', null, null],
    };
    const party: Disciple[] = [
      tank,
      makeDisciple('p2', 5),
      makeDisciple('p3', 5),
      makeDisciple('p4', 5),
    ];
    let state = createCombatState(party, party.map((d) => d.id), 'normal', 0, 41).nextState;
    const initialTank = state.units.find((unit) => unit.sourceId === 'tank')!;
    expect(initialTank.shield).toBe(Math.round(initialTank.maxHp * 0.2));
    expect(initialTank.shield).toBeGreaterThan(0);

    // 高速敌人（turnIndex = 0）先手结束回合，避免随机攻击干扰护盾断言
    let guard = 0;
    while (guard < 12) {
      const active = state.units.find((unit) => unit.unitId === state.activeUnitId);
      if (!active || active.faction !== 'enemy') break;
      state = dispatchCombatAction(state, { type: 'END_TURN', unitId: active.unitId }, 100 + guard).nextState;
      guard += 1;
    }

    const seen: string[] = [];
    while (state.round === 1 && seen.length < 4 && guard < 40) {
      const active = state.units.find((unit) => unit.unitId === state.activeUnitId)!;
      if (active.faction === 'player' && !seen.includes(active.sourceId)) {
        seen.push(active.sourceId);
        expect(active.ap).toBe(3);
        if (active.sourceId === 'tank') {
          expect(active.shield).toBe(initialTank.shield);
        }
      }
      state = dispatchCombatAction(state, { type: 'END_TURN', unitId: active.unitId }, 200 + guard).nextState;
      guard += 1;
    }
    expect(seen).toHaveLength(4);

    // 进入第 2 轮：土坦再次行动时恢复正常 +2 AP 且护盾衰减 25%
    let round2Tank: CombatUnit | undefined;
    while (guard < 80) {
      const active = state.units.find((unit) => unit.unitId === state.activeUnitId)!;
      if (state.round === 2 && active.sourceId === 'tank') {
        round2Tank = active;
        break;
      }
      expect(state.round).toBeLessThanOrEqual(2);
      state = dispatchCombatAction(state, { type: 'END_TURN', unitId: active.unitId }, 300 + guard).nextState;
      guard += 1;
    }
    expect(round2Tank).toBeDefined();
    expect(round2Tank!.ap).toBe(5);
    expect(round2Tank!.shield).toBe(Math.floor(initialTank.shield * 0.75));
  });

  it('首轮眩晕：beginTurn(..., { isFirstRound: true }) 仍消耗 stun 并返回 canAct=false，且不发放 AP / 不衰减护盾', () => {
    const stunned = mkUnit('slow', 'player', 1, {
      ap: 3,
      shield: 40,
      statuses: [{ id: 'stun:slow', kind: 'stun', remainingTurns: 1, potency: 1 }],
    });
    const result = beginTurn([stunned], 'slow', 7, { isFirstRound: true });
    const after = result.units[0];
    expect(result.canAct).toBe(false);
    expect(after.ap).toBe(3);
    expect(after.shield).toBe(40);
    expect(after.statuses.some((status) => status.kind === 'stun')).toBe(false);
    expect(result.events.some((event) => event.type === 'AP_GAINED')).toBe(false);
  });

  it('通明失活不发回合增益：道心 50 锁定 enlightenment_2 / enlightenment_5 时仅回复基础 2 AP 且不回血', () => {
    const apUnit = mkUnit('u2', 'player', 1, {
      ap: 1,
      maxAp: 7,
      daoHeart: 50,
      lockedEnlightenmentId: 'enlightenment_2',
    });
    const apResult = beginTurn([apUnit], 'u2', 3);
    expect(apResult.units[0].ap).toBe(3);
    expect(apResult.events.some((event) => event.type === 'AP_GAINED' && event.value === 2)).toBe(true);

    const healUnit = mkUnit('u5', 'player', 1, {
      hp: 50,
      maxHp: 100,
      daoHeart: 50,
      lockedEnlightenmentId: 'enlightenment_5',
    });
    const healResult = beginTurn([healUnit], 'u5', 4);
    expect(healResult.units[0].hp).toBe(50);
    expect(healResult.events.some((event) => event.type === 'HEAL')).toBe(false);

    // 对照：道心 100 激活态仍然生效
    const activeAp = beginTurn([{ ...apUnit, daoHeart: 100 }], 'u2', 3);
    expect(activeAp.units[0].ap).toBe(4);
    const activeHeal = beginTurn([{ ...healUnit, daoHeart: 100 }], 'u5', 4);
    expect(activeHeal.units[0].hp).toBe(58);
  });

  it('方案 B 护盾吃原始伤害：computeSplitDamage 先以未减免原始伤害击盾，溢出再按 60% 抗性折算', () => {
    const resist60 = { metal: 0, wood: 0, water: 0, fire: 0, earth: 60 };
    const first = computeSplitDamage(
      { atk: 25, power: 1, skillMultiplier: 1, resistance: 60, crit: false },
      30,
    );
    expect(first).toEqual({ absorbed: 25, hpDamage: 0, shieldAfter: 5, shieldBroken: false, totalDamage: 25 });
    expect(first.shieldAfter).toBe(5);
    expect(first.shieldAfter).not.toBe(20);

    const second = computeSplitDamage(
      { atk: 40, power: 1, skillMultiplier: 1, resistance: 60, crit: false },
      20,
    );
    expect(second.absorbed).toBe(20);
    expect(second.shieldBroken).toBe(true);
    expect(second.shieldAfter).toBe(0);
    expect(second.hpDamage).toBe(Math.round((40 - 20) * 0.4));
    expect(second.hpDamage).toBe(8);
    expect(second.totalDamage).toBe(28);

    // 无盾场景与 computeDamage 同口径（含抗性）
    const noShield = computeSplitDamage({ atk: 25, power: 1, skillMultiplier: 1, resistance: 60, crit: false }, 0);
    expect(noShield).toEqual({
      absorbed: 0,
      hpDamage: Math.round(25 * 0.4),
      shieldAfter: 0,
      shieldBroken: false,
      totalDamage: Math.round(25 * 0.4),
    });
    void resist60;
  });

  it('方案 B 实战闭环：60% 抗性目标 30 盾受 26 原始伤害盾降为 4；20 盾受 26 原始伤害破盾溢出 2 点 HP 伤害', () => {
    const caster = mkUnit('c', 'player', 1, { ap: 5 });
    const targetWith30 = mkUnit('e30', 'enemy', 1, { hp: 100, maxHp: 100, shield: 30 });
    const targetWith20 = mkUnit('e20', 'enemy', 1, { hp: 100, maxHp: 100, shield: 20 });
    const stats = (targetId: string) => ({
      c: mkStats({ atk: 20, critRate: 0, hitRate: 100 }),
      [targetId]: mkStats({ maxHp: 100, evasion: 0, resistances: { metal: 60, wood: 0, water: 0, fire: 0, earth: 0 } }),
    });
    const state30 = mkState([caster, targetWith30], stats('e30'), 30);
    const res30 = executeSkill(state30, 'c', 'skill_metal_2', ['e30'], 9);
    const after30 = res30.units.find((unit) => unit.unitId === 'e30')!;
    expect(after30.shield).toBe(4);
    expect(after30.hp).toBe(100);
    expect(res30.events.some((event) => event.type === 'SHIELD_BREAK')).toBe(false);
    expect(res30.events.find((event) => event.type === 'DAMAGE')!.value).toBe(26);

    const state20 = mkState([caster, targetWith20], stats('e20'), 30);
    const res20 = executeSkill(state20, 'c', 'skill_metal_2', ['e20'], 9);
    const after20 = res20.units.find((unit) => unit.unitId === 'e20')!;
    expect(after20.shield).toBe(0);
    expect(after20.hp).toBe(98);
    expect(res20.events.some((event) => event.type === 'SHIELD_BREAK')).toBe(true);
    expect(res20.events.find((event) => event.type === 'DAMAGE')!.value).toBe(22);
  });

  it('不动如山去盾留空窗：ap 3 / cd 3、移除护盾与 shieldRatio、施加 taunt 与 +15 resist_up；铜墙铁壁 cd 3 / shieldRatio 1.4', () => {
    const earth2 = SKILLS.skill_earth_2;
    expect(earth2.ap).toBe(3);
    expect(earth2.cd).toBe(3);
    expect(earth2.shieldRatio).toBeUndefined();
    expect(earth2.effects).toEqual(['taunt', 'resist_up']);
    expect(earth2.effects).not.toContain('shield');

    const caster = mkUnit('tank', 'player', 1, { ap: 6, skillCooldowns: { skill_earth_2: 0 } });
    const state = mkState([caster], { tank: mkStats({ atk: 30 }) });
    const result = executeSkill(state, 'tank', 'skill_earth_2', [], 5);
    const after = result.units[0];
    expect(after.shield).toBe(0);
    expect(result.events.some((event) => event.type === 'SHIELD_GAINED')).toBe(false);
    const taunt = after.statuses.find((status) => status.kind === 'taunt')!;
    const resistUp = after.statuses.find((status) => status.kind === 'resist_up')!;
    expect(taunt).toBeDefined();
    expect(resistUp.potency).toBe(15);
    expect(resistUp.remainingTurns).toBe(2);
    expect(after.skillCooldowns.skill_earth_2).toBe(3);
    expect(after.ap).toBe(3);

    const earth5 = SKILLS.skill_earth_5;
    expect(earth5.cd).toBe(3);
    expect(earth5.shieldRatio).toBe(1.4);
    expect(SKILLS.skill_earth_1.shieldRatio).toBe(0.35);
    expect(SKILLS.skill_earth_3.shieldRatio).toBe(1.35);
    expect(SKILLS.skill_earth_6.shieldRatio).toBe(1.45);
    expect(describeSkillEffects(earth2, 1, { atk: 30, skillMultiplier: 1 }).compactSummary).toContain('全抗+15');
  });
});

describe('SPEC-041：中段强敌领头怪加成', () => {
  it('miniboss 固定编队 [傀儡,傀儡,炎狐,妖鸦]，1 号位领头 HP×1.35 / ATK×1.15 且控抗为半额首领控抗', () => {
    const tiers = ['outer', 'deep', 'abyss', 'ancient'] as const;
    const def = MONSTERS.monster_rotten_wood_puppet;
    for (const tier of tiers) {
      const party = [makeDisciple('a', 10)];
      const state = createCombatState(party, ['a'], 'miniboss', 0, 7, undefined, tier).nextState;
      const enemies = state.units
        .filter((unit) => unit.faction === 'enemy')
        .sort((a, b) => a.position - b.position);
      expect(enemies.map((unit) => unit.sourceId)).toEqual([
        'monster_rotten_wood_puppet',
        'monster_rotten_wood_puppet',
        'monster_crimson_tail_fox',
        'monster_heart_corrupt_crow',
      ]);
      const scaling = getEncounterScaling(tier);
      const leader = enemies[0];
      const second = enemies[1];
      expect(leader.maxHp).toBe(Math.round(def.hp * scaling.hpMul * 1.35));
      expect(state.stats[leader.unitId].atk).toBe(Math.round(def.atk * scaling.atkMul * 1.15 * 100) / 100);
      expect(state.stats[leader.unitId].controlResist).toBe(Math.round(scaling.bossControlResist * 50) / 100);
      expect(second.maxHp).toBe(Math.round(def.hp * scaling.hpMul));
      expect(state.stats[second.unitId].atk).toBe(Math.round(def.atk * scaling.atkMul * 100) / 100);
      expect(state.stats[second.unitId].controlResist).toBe(0);
    }
  });
});

describe('魔化弟子敌方 AI 选技边界回归', () => {
  it('我方仅剩 1 号位存活时，1 号位魔化火系弟子不会误选限打 2-4 号位的火雨流星导致空放', () => {
    const berserkFire = mkUnit('enemy_fire', 'enemy', 1, {
      sourceId: 'd_fire',
      originalFaction: 'player',
      element: 'fire',
      ap: 5,
      skillCooldowns: { skill_fire_3: 0, skill_fire_1: 0 },
    });
    const lonePlayer = mkUnit('p1', 'player', 1, { hp: 300, maxHp: 300 });
    const state = {
      ...mkState([berserkFire, lonePlayer]),
      activeUnitId: berserkFire.unitId,
      turnOrder: [berserkFire.unitId, lonePlayer.unitId],
      turnIndex: 0,
    };
    const stepped = stepSingleEnemyTurn(state, 7);
    const cast = stepped.events.find((event) => event.type === 'SKILL_CAST');
    expect(cast?.label).toBe('赤焰诀');
    expect(stepped.events.some((event) => event.type === 'DAMAGE' || event.type === 'MISS')).toBe(true);
  });
});

describe('SPEC-047：敌方意图道心伤害、战斗破障珠与技能按灵气升序', () => {
  it('敌方意图透露道心伤害：必扣类显示道心-20、暴击类仅标注暴击道心-20', () => {
    const opponents = [mkUnit('p1', 'player', 1)];
    const crow = mkUnit('e', 'enemy', 3, { sourceId: 'monster_heart_corrupt_crow' });
    const wail = previewEnemyIntent(crow, opponents);
    expect(wail?.skillId).toBe('monster_skill_wail');
    expect(wail?.estimatedDaoDamage).toBe(20);
    expect(wail?.daoDamageOnCritOnly).toBe(false);
    expect(wail?.summary).toContain('道心-20');
    expect(wail?.summary).not.toContain('暴击道心-20');

    const ape = mkUnit('a', 'enemy', 1, { sourceId: 'monster_stone_smash_ape' });
    const charge = previewEnemyIntent(ape, opponents);
    expect(charge?.skillId).toBe('monster_skill_charge');
    expect(charge?.estimatedDaoDamage).toBe(20);
    expect(charge?.daoDamageOnCritOnly).toBe(true);
    expect(charge?.summary).toContain('暴击道心-20');

    const enraged = previewEnemyIntent({ ...ape, hp: 100, maxHp: 260 }, opponents);
    expect(enraged?.skillId).toBe('monster_skill_earth_quake');
    expect(enraged?.estimatedDaoDamage).toBe(15);
    expect(enraged?.daoDamageOnCritOnly).toBe(false);
    expect(enraged?.summary).toContain('道心-15');

    const puppet = mkUnit('p', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const defend = previewEnemyIntent(puppet, opponents);
    expect(defend?.skillId).toBe('monster_skill_bark_skin');
    expect(defend?.estimatedDaoDamage).toBeUndefined();
    expect(defend?.daoDamageOnCritOnly).toBeUndefined();
  });

  it('USE_WARD_ORB 降迷障 25、扣 1 颗珠，不耗灵气不结束回合；0 迷障或无珠/敌方时状态不变', () => {
    const orbBag = [{ itemId: 'ward_orb', kind: 'ward_orb' as const, quantity: 2 }];
    const player = mkUnit('p', 'player', 1, { ap: 3, maxAp: 7 });
    const state = mkState([player, mkUnit('e', 'enemy', 1)], {}, 50);
    state.backpack = orbBag.map((slot) => ({ ...slot }));

    const used = dispatchCombatAction(state, { type: 'USE_WARD_ORB', unitId: 'p' }, 101);
    expect(used.nextState.miasma).toBe(25);
    expect(used.nextState.backpack).toEqual([{ itemId: 'ward_orb', kind: 'ward_orb', quantity: 1 }]);
    expect(used.nextState.activeUnitId).toBe('p');
    expect(used.nextState.units.find((unit) => unit.unitId === 'p')!.ap).toBe(3);
    expect(used.events.some((event) => event.type === 'TURN_END')).toBe(false);
    expect(used.events).toContainEqual({ type: 'MIASMA_CHANGED', unitId: 'p', value: 25, label: 'ward_orb' });

    const floor = dispatchCombatAction({ ...state, miasma: 10 }, { type: 'USE_WARD_ORB', unitId: 'p' }, 102);
    expect(floor.nextState.miasma).toBe(0);

    const zero = dispatchCombatAction({ ...state, miasma: 0 }, { type: 'USE_WARD_ORB', unitId: 'p' }, 103);
    expect(zero.nextState.miasma).toBe(0);
    expect(zero.nextState.backpack).toEqual(state.backpack);
    expect(zero.events).toHaveLength(0);

    const noOrb = dispatchCombatAction({ ...state, backpack: [] }, { type: 'USE_WARD_ORB', unitId: 'p' }, 104);
    expect(noOrb.nextState.miasma).toBe(50);
    expect(noOrb.events).toHaveLength(0);

    const enemyActive = { ...state, activeUnitId: 'e' };
    const enemyUse = dispatchCombatAction(enemyActive, { type: 'USE_WARD_ORB', unitId: 'e' }, 105);
    expect(enemyUse.nextState.miasma).toBe(50);
    expect(enemyUse.nextState.backpack).toEqual(state.backpack);
    expect(enemyUse.events).toHaveLength(0);
  });

  it('战中降下的迷障在撤退/胜利同步回秘境后保留，不回弹', () => {
    const save = createInitialSave(42);
    const discipleId = Object.keys(save.disciples)[0];
    const exp: ExpeditionState = {
      tier: 'outer',
      objectiveType: 'battle_hardened',
      objectiveCompleted: false,
      nodes: {
        n0: { id: 'n0', layer: 1, type: 'battle', nextIds: ['n1'], visited: true, unlocked: true, cleared: false },
        n1: { id: 'n1', layer: 2, type: 'elite', nextIds: [], visited: false, unlocked: true, cleared: false },
      },
      currentNodeId: 'n0',
      unlockedNewNodeCount: 0,
      miasma: 50,
      partyOrder: [discipleId],
      backpack: [{ itemId: 'ward_orb', kind: 'ward_orb', quantity: 2 }],
      earnedSpiritStones: 0,
      droppedTreasureIds: [],
    };
    const withExp = { ...save, activeExpedition: exp };
    const player = mkUnit(`player:${discipleId}`, 'player', 1, { sourceId: discipleId, hp: 80, maxHp: 100 });
    const fledCombat = mkState([player, mkUnit('e', 'enemy', 1)], {}, 50);
    fledCombat.backpack = [{ itemId: 'ward_orb', kind: 'ward_orb', quantity: 2 }];
    const used = dispatchCombatAction(fledCombat, { type: 'USE_WARD_ORB', unitId: player.unitId }, 7);
    const fled = dispatchCombatAction(used.nextState, { type: 'FLEE', unitId: player.unitId }, used.rngState);

    const afterFlee = syncCombatOutcomeToExpedition(withExp, fled.nextState);
    expect(afterFlee.activeExpedition!.miasma).toBe(25);
    expect(afterFlee.activeExpedition!.backpack).toEqual([{ itemId: 'ward_orb', kind: 'ward_orb', quantity: 1 }]);

    const victoryBase = dispatchCombatAction(fledCombat, { type: 'USE_WARD_ORB', unitId: player.unitId }, 8);
    const victoryCombat = {
      ...victoryBase.nextState,
      outcome: 'victory' as const,
      units: victoryBase.nextState.units.map((unit) => (unit.unitId === 'e' ? { ...unit, hp: 0 } : unit)),
    };
    const afterWin = syncCombatOutcomeToExpedition(withExp, victoryCombat);
    expect(afterWin.activeExpedition!.miasma).toBe(25);
    expect(afterWin.activeExpedition!.backpack).toEqual([{ itemId: 'ward_orb', kind: 'ward_orb', quantity: 1 }]);
  });

  it('sortSkillIdsByApCost 按实际灵气升序、同耗费按定义顺序、未知排末尾且不改原数组', () => {
    const input = ['skill_fire_6', 'skill_unknown_x', 'skill_fire_3', 'skill_fire_1', 'skill_fire_5', 'skill_fire_2', 'skill_fire_4'];
    const snapshot = input.slice();
    const sorted = sortSkillIdsByApCost(input, { skill_fire_2: 1 });
    expect(sorted).toEqual([
      'skill_fire_1',
      'skill_fire_4',
      'skill_fire_2',
      'skill_fire_3',
      'skill_fire_5',
      'skill_fire_6',
      'skill_unknown_x',
    ]);
    expect(input).toEqual(snapshot);

    const tied = sortSkillIdsByApCost(['skill_earth_4', 'skill_earth_3', 'skill_earth_1']);
    expect(tied).toEqual(['skill_earth_1', 'skill_earth_3', 'skill_earth_4']);
  });
});

describe('SPEC-051：无目标技能原因判定与战利品批次 openId', () => {
  it('getNoTargetReason 区分敌方/我方前后排为空与通用无目标', () => {
    const enemyFront: SkillDef = { ...SKILLS.skill_metal_1, targetKind: 'enemy', targetSlots: [1, 2] };
    const enemyBack: SkillDef = { ...SKILLS.skill_metal_3, targetKind: 'enemy', targetSlots: [3, 4] };
    const enemyMixed: SkillDef = { ...SKILLS.skill_fire_3, targetKind: 'enemies_in_slots', targetSlots: [2, 3, 4] };
    const allyFront: SkillDef = { ...SKILLS.skill_metal_1, targetKind: 'ally', targetSlots: [1, 2] };
    const allyBack: SkillDef = { ...SKILLS.skill_metal_1, targetKind: 'ally', targetSlots: [3, 4] };
    const allyAll: SkillDef = { ...SKILLS.skill_wood_2 };
    const selfSkill: SkillDef = { ...SKILLS.skill_metal_1, targetKind: 'self', targetSlots: [1] };

    expect(getNoTargetReason(enemyFront)).toBe('敌方前排为空');
    expect(getNoTargetReason(enemyBack)).toBe('敌方后排为空');
    expect(getNoTargetReason(enemyMixed)).toBe('无可选目标');
    expect(getNoTargetReason(allyFront)).toBe('我方前排为空');
    expect(getNoTargetReason(allyBack)).toBe('我方后排为空');
    expect(getNoTargetReason(allyAll)).toBe('无可选目标');
    expect(getNoTargetReason(selfSkill)).toBe('无可选目标');
  });

  it('openPendingLoot 分配递增 openId；领取/丢弃/全部领取均保留同一批次 openId', () => {
    const save = createInitialSave(42);
    const discipleId = Object.keys(save.disciples)[0];
    const expedition: ExpeditionState = {
      tier: 'outer',
      objectiveType: 'battle_hardened',
      objectiveCompleted: false,
      nodes: {
        n0: { id: 'n0', layer: 0, type: 'start', nextIds: ['n1'], visited: true, unlocked: true, cleared: false },
        n1: { id: 'n1', layer: 1, type: 'elite', nextIds: [], visited: false, unlocked: true, cleared: false },
      },
      currentNodeId: 'n0',
      unlockedNewNodeCount: 0,
      miasma: 0,
      partyOrder: [discipleId],
      backpack: [],
      earnedSpiritStones: 0,
      droppedTreasureIds: [],
    };
    useGameStore.setState({
      save: { ...save, activeExpedition: expedition },
      pendingLoot: null,
    });

    useGameStore.getState().openPendingLoot({
      source: 'battle',
      title: '击溃敌人 · 战利品',
      spiritStones: 10,
      items: [
        { key: 'a', itemId: 'relic_jade_fragment', kind: 'relic', quantity: 1, status: 'pending' },
        { key: 'b', itemId: 'relic_ancient_scroll', kind: 'relic', quantity: 1, status: 'pending' },
      ],
    });
    const firstId = useGameStore.getState().pendingLoot?.openId;
    expect(typeof firstId).toBe('number');

    useGameStore.getState().claimPendingLoot('a');
    expect(useGameStore.getState().pendingLoot?.openId).toBe(firstId);
    useGameStore.getState().discardPendingLoot('b');
    expect(useGameStore.getState().pendingLoot?.openId).toBe(firstId);

    useGameStore.getState().openPendingLoot({
      source: 'chest',
      title: '开启古匣 · 战利品',
      spiritStones: 20,
      items: [
        { key: 'c', itemId: 'relic_bronze_tripod', kind: 'relic', quantity: 1, status: 'pending' },
      ],
    });
    const secondId = useGameStore.getState().pendingLoot?.openId;
    expect(secondId).toBe((firstId as number) + 1);
    useGameStore.getState().claimAllPendingLoot();
    expect(useGameStore.getState().pendingLoot?.openId).toBe(secondId);
    useGameStore.setState({ pendingLoot: null });
  });
});

describe('SPEC-063：少人队伍强位移不越界站位', () => {
  const livingPositions = (units: CombatUnit[], faction: CombatUnit['faction']): number[] => units
    .filter((unit) => unit.faction === faction && (unit.hp > 0 || unit.isAtDeathsDoor))
    .map((unit) => unit.position)
    .sort((a, b) => a - b);

  it('2 人队 1 号位被 delta=+2 击退：落位 2 号位，原 2 号位前移 1 号位，绝不出现 3/4 号位且仍可换位', () => {
    const p1 = mkUnit('p1', 'player', 1);
    const p2 = mkUnit('p2', 'player', 2);
    const enemy = mkUnit('e1', 'enemy', 1);
    const units = [p1, p2, enemy];
    const moved = forceMove(units, 'p1', 2);
    expect(moved.ok).toBe(true);
    expect(moved.units.find((unit) => unit.unitId === 'p1')!.position).toBe(2);
    expect(moved.units.find((unit) => unit.unitId === 'p2')!.position).toBe(1);
    expect(livingPositions(moved.units, 'player')).toEqual([1, 2]);
    expect(moved.events.some((event) => event.type === 'FORCED_MOVE' && event.unitId === 'p1')).toBe(true);

    const swapped = swapPositions(moved.units, 'p1', 'p2');
    expect(swapped.ok).toBe(true);
    expect(livingPositions(swapped.units, 'player')).toEqual([1, 2]);
  });

  it('3 人队 1 号位被 delta=+2 击退：全员重排连续占满 1..3 且无空洞，3 号位再被击退不越界', () => {
    const units = [mkUnit('p1', 'player', 1), mkUnit('p2', 'player', 2), mkUnit('p3', 'player', 3)];
    const pushed = forceMove(units, 'p1', 2);
    expect(pushed.ok).toBe(true);
    expect(livingPositions(pushed.units, 'player')).toEqual([1, 2, 3]);
    const byId = new Map(pushed.units.map((unit) => [unit.unitId, unit.position]));
    expect(byId.get('p1')).toBe(3);
    expect(byId.get('p2')).toBe(1);
    expect(byId.get('p3')).toBe(2);

    const clamped = forceMove(pushed.units, 'p1', 2);
    expect(clamped.ok).toBe(false);
    expect(livingPositions(clamped.units, 'player')).toEqual([1, 2, 3]);
  });

  it('单人队伍 forceMove 始终返回 ok:false', () => {
    const solo = [mkUnit('p1', 'player', 1), mkUnit('e1', 'enemy', 1)];
    expect(forceMove(solo, 'p1', 2).ok).toBe(false);
    expect(forceMove(solo, 'p1', -1).ok).toBe(false);
  });
});
