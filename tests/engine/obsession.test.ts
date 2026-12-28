import { describe, expect, it } from 'vitest';
import type { CombatState, CombatUnit, ComputedStats, Disciple, ExpeditionState, GameEvent } from '../../src/core/types/common.types';
import {
  OBSESSION_LIST,
  OBSESSIONS,
  formatObsessionTooltip,
  getObsession,
  resolveDiscipleObsession,
  rollDiscipleObsession,
} from '../../src/data/tables/obsessions.table';
import {
  buildAllPartyHeartDemons,
  buildHeartDemonProjection,
  syncHeartDemonProjections,
} from '../../src/modules/combat/HeartDemonSystem';
import {
  applyDustyTurnEndObsession,
  applyDustyTurnStartObsession,
  applyLoveTrialReaction,
  tryEnlightenedFollowUp,
  tryEnlightenedGuard,
} from '../../src/modules/combat/AutonomousBehavior';
import { createCombatState, dispatchCombatAction } from '../../src/modules/combat/CombatEngine';
import { damageCombatUnit, effectiveUnitStats, executeSkill } from '../../src/modules/combat/SkillExecutor';
import { createInitialSave } from '../../src/modules/sect/SectManager';
import { DiscipleEntity } from '../../src/modules/disciples/DiscipleEntity';
import { resolveChestChoice } from '../../src/modules/expedition/NodeEventResolver';
import { generateChestChoiceLoot } from '../../src/modules/items/LootGenerator';

function mkUnit(id: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit {
  return {
    unitId: id,
    sourceId: id,
    faction,
    originalFaction: faction,
    position,
    element: 'metal',
    spiritRootValue: 50,
    hp: 100,
    maxHp: 100,
    deathDoorResist: 65,
    shield: 0,
    isAtDeathsDoor: false,
    ap: 7,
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

function mkStats(overrides: Partial<ComputedStats> = {}): ComputedStats {
  return {
    maxHp: 100,
    atk: 30,
    critRate: 0,
    hitRate: 100,
    evasion: 0,
    speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65,
    skillMultiplier: 1,
    daoHeartTakenMultiplier: 1,
    apBonus: 0,
    apMax: 7,
    ...overrides,
  };
}

function mkState(
  units: CombatUnit[],
  stats: Record<string, ComputedStats> = {},
  overrides: Partial<CombatState> = {},
): CombatState {
  const all: Record<string, ComputedStats> = {};
  for (const unit of units) all[unit.unitId] = stats[unit.unitId] ?? mkStats();
  return {
    units,
    round: 1,
    activeUnitId: units[0]?.unitId ?? null,
    turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0,
    outcome: 'ongoing',
    encounterKind: 'normal',
    miasma: 50,
    droppedTreasureIds: [],
    stats: all,
    treasureByDisciple: {},
    skillLevelsByUnit: {},
    ...overrides,
  };
}

function projection(id: string, position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit {
  return mkUnit(id, 'enemy', position, {
    originalFaction: 'enemy',
    isHeartDemonProjection: true,
    autonomousTriggersLeft: 0,
    ...overrides,
  });
}

describe('SPEC-057：六大执念表与旧档确定性补齐', () => {
  it('6 大执念齐全且描述无旧术语', () => {
    expect(OBSESSION_LIST).toHaveLength(6);
    expect(Object.keys(OBSESSIONS)).toEqual(['greed', 'fear_death', 'envy', 'bloodlust', 'dao_seeking', 'love_trial']);
    for (const def of OBSESSION_LIST) {
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.tagline.length).toBeGreaterThan(0);
      expect(def.dustyBiasDesc.length).toBeGreaterThan(0);
      expect(def.projectionPassiveDesc.length).toBeGreaterThan(0);
      const tip = formatObsessionTooltip(def.id);
      const text = `${tip.title}${tip.content}${def.dustyBiasTitle}${def.dustyBiasDesc}${def.projectionPassiveTitle}${def.projectionPassiveDesc}`;
      for (const banned of ['AP', 'CD', 'Boss', 'boss', '冷却', '行动点']) {
        expect(text.includes(banned)).toBe(false);
      }
    }
    expect(getObsession(undefined).id).toBe('greed');
    expect(getObsession('envy').name).toBe('嫉妒');
  });

  it('旧存档缺失/非法执念时按弟子 ID 确定性补齐，合法值原样保留', () => {
    const legacy = { id: 'disciple_metal_7421' };
    const first = resolveDiscipleObsession(legacy);
    const second = resolveDiscipleObsession({ id: 'disciple_metal_7421', obsessionId: undefined });
    expect(first).toBe(second);
    expect(OBSESSION_LIST.some((entry) => entry.id === first)).toBe(true);
    expect(resolveDiscipleObsession({ id: 'disciple_metal_7421', obsessionId: 'envy' })).toBe('envy');
    expect(resolveDiscipleObsession({ id: 'x', obsessionId: 'invalid' as never })).toBe(resolveDiscipleObsession({ id: 'x' }));
  });

  it('rollDiscipleObsession 按五行权重点确定性抽取且消耗 RNG', () => {
    for (const element of ['metal', 'wood', 'water', 'fire', 'earth'] as const) {
      const rolled = rollDiscipleObsession(element, 12345);
      expect(OBSESSION_LIST.some((entry) => entry.id === rolled.obsessionId)).toBe(true);
      expect(rolled.rngState).not.toBe(12345);
    }
    expect(rollDiscipleObsession('fire', 99)).toEqual(rollDiscipleObsession('fire', 99));
  });

  it('新建弟子写入 obsessionId，转战斗单位时带入执念与自主次数', () => {
    const save = createInitialSave(2025);
    for (const disciple of Object.values(save.disciples)) {
      expect(disciple.obsessionId).toBeDefined();
      expect(OBSESSION_LIST.some((entry) => entry.id === disciple.obsessionId)).toBe(true);
      const unit = new DiscipleEntity(disciple).toCombatUnit();
      expect(unit.obsessionId).toBe(disciple.obsessionId);
      expect(unit.isHeartDemonProjection).toBe(false);
      expect(unit.hasSpawnedHeartDemon).toBe(false);
      expect(unit.autonomousTriggersLeft).toBe(2);
    }
  });
});

describe('SPEC-057：心魔化身生成、4 人上限与击杀正反馈', () => {
  it('buildHeartDemonProjection 继承模板属性与随机 2 个已装配技能', () => {
    const owner = mkUnit('player:o', 'player', 2, {
      sourceId: 'o',
      maxHp: 200,
      element: 'fire',
      obsessionId: 'greed',
      skillCooldowns: { skill_fire_1: 0, skill_fire_2: 0, skill_fire_3: 0, skill_fire_4: 0 },
    });
    const ownerStats = mkStats({
      maxHp: 200,
      atk: 50.123,
      speed: 13,
      critRate: 12,
      hitRate: 95,
      evasion: 7,
      resistances: { metal: 5, wood: 10, water: 15, fire: 20, earth: 25 },
    });
    const built = buildHeartDemonProjection(owner, ownerStats, 1, {
      skill_fire_1: 2,
      skill_fire_2: 1,
      skill_fire_3: 1,
      skill_fire_4: 3,
    }, 99);
    expect(built.unit.unitId).toContain('heart_demon');
    expect(built.unit.sourceId).toBe('o');
    expect(built.unit.faction).toBe('enemy');
    expect(built.unit.originalFaction).toBe('enemy');
    expect(built.unit.isHeartDemonProjection).toBe(true);
    expect(built.unit.projectionOwnerUnitId).toBe('player:o');
    expect(built.unit.obsessionId).toBe('greed');
    expect(built.unit.position).toBe(1);
    expect(built.unit.maxHp).toBe(110);
    expect(built.unit.hp).toBe(110);
    expect(built.stats.maxHp).toBe(110);
    expect(built.stats.atk).toBe(Math.round(50.123 * 0.7 * 100) / 100);
    expect(built.stats.speed).toBe(13);
    expect(built.stats.critRate).toBe(12);
    expect(Object.keys(built.unit.skillCooldowns)).toHaveLength(2);
    expect(Object.keys(built.unit.skillCooldowns).every((skillId) => skillId in owner.skillCooldowns)).toBe(true);
    expect(Object.keys(built.skillLevels)).toHaveLength(2);
    expect(built.skillLevels.skill_fire_1 === 2 || built.skillLevels.skill_fire_2 === 1 || built.skillLevels.skill_fire_3 === 1 || built.skillLevels.skill_fire_4 === 3).toBe(true);

    // 最小生命保底 40
    const tiny = buildHeartDemonProjection(mkUnit('player:t', 'player', 1, { maxHp: 50 }), mkStats({ maxHp: 50 }), 2, {}, 5);
    expect(tiny.unit.maxHp).toBe(40);
  });

  it('syncHeartDemonProjections：敌方存活 4 人时不新增，空位后补齐且每人每场仅具象 1 次', () => {
    const owner = mkUnit('player:o', 'player', 1, { daoHeart: -200, maxHp: 200, hasSpawnedHeartDemon: false, skillCooldowns: { skill_metal_1: 0 } });
    const enemies = [1, 2, 3, 4].map((position) => mkUnit(`m${position}`, 'enemy', position as 1 | 2 | 3 | 4, { hp: 50, maxHp: 50 }));
    const full = mkState([owner, ...enemies]);
    const blocked = syncHeartDemonProjections(full, 7);
    expect(blocked.state.units.filter((unit) => unit.isHeartDemonProjection)).toHaveLength(0);
    expect(blocked.state.units.find((unit) => unit.unitId === owner.unitId)!.hasSpawnedHeartDemon).toBe(false);
    expect(blocked.events).toHaveLength(0);

    const withGap = mkState([owner, ...enemies.map((enemy, index) => (index === 2 ? { ...enemy, hp: 0 } : enemy))]);
    const synced = syncHeartDemonProjections(withGap, 7);
    const spawned = synced.state.units.filter((unit) => unit.isHeartDemonProjection);
    expect(spawned).toHaveLength(1);
    expect(spawned[0].position).toBe(3);
    expect(spawned[0].projectionOwnerUnitId).toBe(owner.unitId);
    expect(synced.state.units.find((unit) => unit.unitId === owner.unitId)!.hasSpawnedHeartDemon).toBe(true);
    expect(synced.events.some((event) => event.type === 'BERSERK_CONVERTED' && event.unitId === spawned[0].unitId)).toBe(true);

    const again = syncHeartDemonProjections(synced.state, synced.rngState);
    expect(again.state.units.filter((unit) => unit.isHeartDemonProjection)).toHaveLength(1);
    expect(again.events).toHaveLength(0);
  });

  it('buildAllPartyHeartDemons 为 1–4 名存活弟子各具象 1 个投影', () => {
    const players = [1, 2, 3].map((index) => mkUnit(`p${index}`, 'player', index as 1 | 2 | 3, { skillCooldowns: { skill_metal_1: 0 } }));
    const dead = mkUnit('p4', 'player', 4, { hp: 0, isAtDeathsDoor: false });
    const stats: Record<string, ComputedStats> = {};
    for (const unit of [...players, dead]) stats[unit.unitId] = mkStats({ maxHp: unit.maxHp });
    const built = buildAllPartyHeartDemons([...players, dead], stats, {}, 31);
    expect(built.units).toHaveLength(3);
    expect(built.units.map((unit) => unit.position)).toEqual([1, 2, 3]);
    expect(built.units.every((unit) => unit.isHeartDemonProjection && unit.faction === 'enemy')).toBe(true);
    expect(built.units.map((unit) => unit.projectionOwnerUnitId)).toEqual(['p1', 'p2', 'p3']);
    for (const unit of built.units) {
      expect(built.stats[unit.unitId].maxHp).toBe(unit.maxHp);
      expect(built.skillLevelsByUnit[unit.unitId]).toBeDefined();
    }
  });

  it('心魔幻境 heart_demon_trial：不生成怪物，直接以全员投影作为敌方阵容', () => {
    const save = createInitialSave(77);
    const party = Object.values(save.disciples).slice(0, 2);
    const state = createCombatState(party, party.map((disciple) => disciple.id), 'heart_demon_trial', 0, 5).nextState;
    expect(state.encounterKind).toBe('heart_demon_trial');
    expect(state.outcome).toBe('ongoing');
    const players = state.units.filter((unit) => unit.faction === 'player');
    const projections = state.units.filter((unit) => unit.isHeartDemonProjection);
    expect(players).toHaveLength(2);
    expect(projections).toHaveLength(2);
    expect(state.units).toHaveLength(4);
    expect(projections.map((unit) => unit.position)).toEqual([1, 2]);
    for (const unit of projections) {
      const owner = players.find((candidate) => candidate.unitId === unit.projectionOwnerUnitId)!;
      expect(owner).toBeDefined();
      expect(unit.sourceId).toBe(owner.sourceId);
      expect(unit.obsessionId).toBe(owner.obsessionId);
      expect(owner.hasSpawnedHeartDemon).toBe(true);
    }
    expect(players.every((unit) => unit.faction === 'player')).toBe(true);
    expect(state.turnOrder).toHaveLength(4);
  });

  it('击杀心魔化身：本体 +50 道心、+2 灵气，派发三事件且保留本体负面状态', () => {
    const owner = mkUnit('player:o', 'player', 1, {
      daoHeart: -200,
      ap: 1,
      maxAp: 7,
      statuses: [{ id: 'atk_down:o', kind: 'atk_down', remainingTurns: 2, potency: 25 }],
    });
    const others = mkUnit('player:ally', 'player', 2);
    const proj = projection('enemy:heart_demon:o', 1, {
      projectionOwnerUnitId: 'player:o',
      hp: 1,
      maxHp: 55,
      shield: 0,
    });
    const state = mkState([owner, others, proj]);
    const killed = damageCombatUnit(state, proj.unitId, 999, 9);
    const ownerAfter = killed.units.find((unit) => unit.unitId === 'player:o')!;
    expect(ownerAfter.daoHeart).toBe(-150);
    expect(ownerAfter.ap).toBe(3);
    expect(ownerAfter.statuses.some((status) => status.id === 'atk_down:o')).toBe(true);
    expect(killed.events.some((event) => event.type === 'DAOHART_SHIFT' && event.unitId === 'player:o' && event.value === 50)).toBe(true);
    expect(killed.events.some((event) => event.type === 'AP_GAINED' && event.unitId === 'player:o' && event.value === 2)).toBe(true);
    expect(killed.events.some((event) => event.type === 'BERSERK_CLEARED' && event.unitId === proj.unitId && event.label === '心魔破灭')).toBe(true);
  });
});

describe('SPEC-057：通明自主高光（护道替挡 / 灵犀协击）', () => {
  it('护道替挡：相邻队友濒死前给 18% 护盾并分摊 40% 溢出，护道者保底 1 HP 且次数 -1', () => {
    const target = mkUnit('player:t', 'player', 1, { hp: 10, maxHp: 100 });
    const guard = mkUnit('player:g', 'player', 2, { hp: 60, maxHp: 100, daoHeart: 120, autonomousTriggersLeft: 2 });
    const direct = tryEnlightenedGuard([target, guard], target.unitId, 50, []);
    expect(direct.guarded).toBe(true);
    expect(direct.units.find((unit) => unit.unitId === guard.unitId)!.hp).toBe(51);
    expect(direct.units.find((unit) => unit.unitId === guard.unitId)!.autonomousTriggersLeft).toBe(1);
    expect(direct.hpDamage).toBe(23);
    // 护盾 18 先吸收，再分摊 40% 溢出（overflow 22 → 9）
    expect(direct.units.find((unit) => unit.unitId === target.unitId)!.shield).toBe(0);

    // 护道者气血保底 1
    const nearDeathGuard = mkUnit('player:g2', 'player', 2, { hp: 41, maxHp: 100, daoHeart: 150, autonomousTriggersLeft: 1 });
    const floor = tryEnlightenedGuard([mkUnit('player:t2', 'player', 1, { hp: 1, maxHp: 100 }), nearDeathGuard], 'player:t2', 1000, []);
    expect(floor.units.find((unit) => unit.unitId === 'player:g2')!.hp).toBe(1);
  });

  it('护道替挡：非相邻 / 气血不足 40% / 非通明 / 次数耗尽的队友不会触发', () => {
    const cases: Array<Partial<CombatUnit>> = [
      { position: 3 },
      { hp: 40, maxHp: 100 },
      { daoHeart: 99 },
      { autonomousTriggersLeft: 0 },
    ];
    for (const override of cases) {
      const target = mkUnit('player:t', 'player', 1, { hp: 10 });
      const guard = mkUnit('player:g', 'player', 2, { hp: 80, daoHeart: 120, autonomousTriggersLeft: 2, ...override });
      const result = tryEnlightenedGuard([target, guard], target.unitId, 50, []);
      expect(result.guarded).toBe(false);
      expect(result.hpDamage).toBe(50);
    }
  });

  it('护道替挡接入伤害结算：致命一击被护道者分摊后按正常濒死流程结算', () => {
    const target = mkUnit('player:t', 'player', 1, { hp: 10, maxHp: 100 });
    const guard = mkUnit('player:g', 'player', 2, { hp: 60, maxHp: 100, daoHeart: 120, autonomousTriggersLeft: 2 });
    const state = mkState([target, guard]);
    const result = damageCombatUnit(state, target.unitId, 50, 3);
    const guardAfter = result.units.find((unit) => unit.unitId === guard.unitId)!;
    expect(guardAfter.hp).toBe(51);
    expect(guardAfter.autonomousTriggersLeft).toBe(1);
    expect(result.events.some((event) => event.type === 'SHIELD_GAINED' && event.unitId === target.unitId)).toBe(true);
  });

  it('灵犀协击：暴击 35% 概率触发合法站位通明队友免费追击，不耗灵气不进调息不二次触发', () => {
    const attacker = mkUnit('player:a', 'player', 1, { skillCooldowns: { skill_metal_1: 0 } });
    const ally = mkUnit('player:ally', 'player', 2, {
      daoHeart: 120,
      autonomousTriggersLeft: 2,
      ap: 4,
      maxAp: 7,
      skillCooldowns: { skill_metal_1: 0 },
    });
    const target = mkUnit('enemy:e', 'enemy', 1, { hp: 500, maxHp: 500, originalFaction: 'enemy' });
    const state = mkState([attacker, ally, target], { 'player:ally': mkStats({ atk: 40, skillMultiplier: 1 }) });
    let triggeredSeed = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const probe = tryEnlightenedFollowUp(state, state.units, attacker.unitId, target.unitId, true, false, seed, []);
      if (probe.triggered) {
        triggeredSeed = seed;
        break;
      }
    }
    expect(triggeredSeed).toBeGreaterThan(0);
    const events: GameEvent[] = [];
    const result = tryEnlightenedFollowUp(state, state.units, attacker.unitId, target.unitId, true, false, triggeredSeed, events);
    expect(result.triggered).toBe(true);
    const targetAfter = result.units.find((unit) => unit.unitId === target.unitId)!;
    expect(targetAfter.hp).toBe(500 - Math.round(40 * 0.55));
    const allyAfter = result.units.find((unit) => unit.unitId === ally.unitId)!;
    expect(allyAfter.ap).toBe(4);
    expect(allyAfter.skillCooldowns.skill_metal_1).toBe(0);
    expect(allyAfter.autonomousTriggersLeft).toBe(1);
    expect(events.filter((event) => event.type === 'SKILL_CAST' && event.label === '灵犀协击')).toHaveLength(1);
    expect(events.some((event) => event.type === 'AP_SPENT' && event.unitId === ally.unitId)).toBe(false);

    // 非暴击或自主攻击不触发
    expect(tryEnlightenedFollowUp(state, state.units, attacker.unitId, target.unitId, false, false, triggeredSeed, []).triggered).toBe(false);
    expect(tryEnlightenedFollowUp(state, state.units, attacker.unitId, target.unitId, true, true, triggeredSeed, []).triggered).toBe(false);

    // 无通明队友不触发
    const noAlly = mkState([attacker, target]);
    expect(tryEnlightenedFollowUp(noAlly, noAlly.units, attacker.unitId, target.unitId, true, false, triggeredSeed, []).triggered).toBe(false);
  });
});

describe('SPEC-057：蒙尘六执念双刃偏执', () => {
  it('杀念：回合末追加 0.9× 灵力重击最低血敌方，自身道心 -15', () => {
    const self = mkUnit('player:u', 'player', 1, { daoHeart: -100, obsessionId: 'bloodlust', hasTriggeredDustyChain: true });
    const enemyHigh = mkUnit('enemy:high', 'enemy', 1, { hp: 80, maxHp: 100 });
    const enemyLow = mkUnit('enemy:low', 'enemy', 2, { hp: 50, maxHp: 100 });
    const state = mkState([self, enemyHigh, enemyLow], { 'player:u': mkStats({ atk: 40, skillMultiplier: 1 }) });
    const result = applyDustyTurnEndObsession(state, self.unitId, 5);
    expect(result.units.find((unit) => unit.unitId === 'enemy:low')!.hp).toBe(50 - 36);
    expect(result.units.find((unit) => unit.unitId === 'enemy:high')!.hp).toBe(80);
    expect(result.units.find((unit) => unit.unitId === self.unitId)!.daoHeart).toBe(-115);
    expect(result.events.some((event) => event.type === 'DAOHART_SHIFT' && event.unitId === self.unitId && event.value === -15)).toBe(true);
  });

  it('杀念回合末偏执可通过结束回合指令自动触发', () => {
    const self = mkUnit('player:u', 'player', 1, { daoHeart: -100, obsessionId: 'bloodlust', hasTriggeredDustyChain: true });
    const enemy = mkUnit('enemy:e', 'enemy', 1, { hp: 100, maxHp: 100 });
    const ally = mkUnit('player:ally', 'player', 2);
    const state = mkState([self, ally, enemy], { 'player:u': mkStats({ atk: 40, skillMultiplier: 1 }) }, {
      activeUnitId: self.unitId,
      turnOrder: [self.unitId, ally.unitId, enemy.unitId],
      turnIndex: 0,
    });
    const result = dispatchCombatAction(state, { type: 'END_TURN', unitId: self.unitId }, 7);
    expect(result.nextState.units.find((unit) => unit.unitId === 'enemy:e')!.hp).toBe(64);
    expect(result.nextState.units.find((unit) => unit.unitId === self.unitId)!.daoHeart).toBe(-115);
  });

  it('畏死：回合末生命低于 50% 后撤 1 格并获得 15% 最大生命护盾，存活队友道心 -5', () => {
    const self = mkUnit('player:u', 'player', 1, { hp: 40, maxHp: 100, daoHeart: -100, obsessionId: 'fear_death', hasTriggeredDustyChain: true });
    const ally = mkUnit('player:ally', 'player', 3, { hp: 100, maxHp: 100, daoHeart: 10 });
    const enemy = mkUnit('enemy:e', 'enemy', 2);
    const state = mkState([self, ally, enemy]);
    const result = applyDustyTurnEndObsession(state, self.unitId, 3);
    const selfAfter = result.units.find((unit) => unit.unitId === self.unitId)!;
    expect(selfAfter.position).toBe(2);
    expect(selfAfter.shield).toBe(15);
    expect(result.units.find((unit) => unit.unitId === ally.unitId)!.daoHeart).toBe(5);

    const healthy = mkState([mkUnit('player:h', 'player', 1, { hp: 60, maxHp: 100, daoHeart: -100, obsessionId: 'fear_death', hasTriggeredDustyChain: true })]);
    const noRetreat = applyDustyTurnEndObsession(healthy, 'player:h', 3);
    expect(noRetreat.units.find((unit) => unit.unitId === 'player:h')!.position).toBe(1);
    expect(noRetreat.units.find((unit) => unit.unitId === 'player:h')!.shield).toBe(0);
  });

  it('嫉妒：队内有通明队友时回合开始道心 -8，且技能攻击倍率 +12%', () => {
    const self = mkUnit('player:u', 'player', 1, { daoHeart: -100, obsessionId: 'envy', hasTriggeredDustyChain: true });
    const enlightenedAlly = mkUnit('player:e', 'player', 2, { daoHeart: 120 });
    const withAlly = mkState([self, enlightenedAlly]);
    const started = applyDustyTurnStartObsession(withAlly, self.unitId, 2);
    expect(started.units.find((unit) => unit.unitId === self.unitId)!.daoHeart).toBe(-108);
    expect(started.events.some((event) => event.type === 'DAOHART_SHIFT' && event.unitId === self.unitId && event.value === -8)).toBe(true);

    const withoutAlly = mkState([mkUnit('player:u', 'player', 1, { daoHeart: -100, obsessionId: 'envy', hasTriggeredDustyChain: true })]);
    expect(applyDustyTurnStartObsession(withoutAlly, 'player:u', 2).units.find((unit) => unit.unitId === 'player:u')!.daoHeart).toBe(-100);

    const damageOf = (daoHeart: number, withEnlightened: boolean) => {
      const caster = mkUnit('c', 'player', 2, { daoHeart, obsessionId: 'envy', hasTriggeredDustyChain: true });
      const target = mkUnit('enemy:t', 'enemy', 1, { hp: 500, maxHp: 500 });
      const units = withEnlightened ? [caster, mkUnit('player:ally', 'player', 3, { daoHeart: 120 }), target] : [caster, target];
      const state = mkState(units, { c: mkStats({ atk: 40, hitRate: 100, critRate: 0 }) });
      return executeSkill(state, 'c', 'skill_metal_1', ['enemy:t'], 1).events.find((event) => event.type === 'DAMAGE' && event.unitId === 'enemy:t')!.value!;
    };
    const base = damageOf(0, true);
    const dusty = damageOf(-100, true);
    expect(dusty).toBe(Math.round(base * 1.12));
    expect(dusty).toBeGreaterThan(base);
  });

  it('求道：apCost >= 2 技能伤害 +15%，自身无法获得护盾', () => {
    const damageOf = (daoHeart: number) => {
      const caster = mkUnit('c', 'player', 2, { daoHeart, obsessionId: 'dao_seeking', hasTriggeredDustyChain: true });
      const target = mkUnit('enemy:t', 'enemy', 1, { hp: 500, maxHp: 500 });
      const state = mkState([caster, target], { c: mkStats({ atk: 40, hitRate: 100, critRate: 0 }) });
      return executeSkill(state, 'c', 'skill_metal_2', ['enemy:t'], 1).events.find((event) => event.type === 'DAMAGE' && event.unitId === 'enemy:t')!.value!;
    };
    expect(damageOf(0)).toBe(52);
    expect(damageOf(-100)).toBe(Math.round(40 * 1.3 * 1.15));

    const shieldOf = (daoHeart: number) => {
      const caster = mkUnit('c', 'player', 1, {
        daoHeart,
        obsessionId: 'dao_seeking',
        hasTriggeredDustyChain: true,
        ap: 6,
        maxAp: 7,
        skillCooldowns: { skill_earth_3: 0 },
      });
      const state = mkState([caster]);
      const result = executeSkill(state, 'c', 'skill_earth_3', ['c'], 1);
      return result.units.find((unit) => unit.unitId === 'c')!;
    };
    expect(shieldOf(0).shield).toBeGreaterThan(0);
    expect(shieldOf(-100).shield).toBe(0);
  });

  it('情劫：存活队友受伤时自身回 1 灵气（每大轮限 1 次），自身道心 -10', () => {
    const enemy = mkUnit('enemy:e', 'enemy', 1, { skillCooldowns: { skill_metal_1: 0 } });
    const victim = mkUnit('player:v', 'player', 1, { hp: 100, maxHp: 100 });
    const love = mkUnit('player:lt', 'player', 2, { ap: 2, maxAp: 7, daoHeart: -100, obsessionId: 'love_trial', hasTriggeredDustyChain: true });
    const state = mkState([enemy, victim, love], {
      'enemy:e': mkStats({ atk: 20, hitRate: 100, critRate: 0 }),
    }, { miasma: 0 });
    const first = executeSkill(state, 'enemy:e', 'skill_metal_1', [victim.unitId], 1);
    expect(first.events.some((event) => event.type === 'DAMAGE' && event.unitId === victim.unitId)).toBe(true);
    expect(first.units.find((unit) => unit.unitId === love.unitId)!.ap).toBe(3);
    expect(first.units.find((unit) => unit.unitId === love.unitId)!.daoHeart).toBe(-110);
    expect(first.events.some((event) => event.type === 'AP_GAINED' && event.unitId === love.unitId && event.value === 1)).toBe(true);

    // 同大轮第二次受伤不再回灵/扣道心
    const second = executeSkill({ ...state, units: first.units }, 'enemy:e', 'skill_metal_1', [victim.unitId], 2);
    expect(second.units.find((unit) => unit.unitId === love.unitId)!.ap).toBe(3);
    expect(second.units.find((unit) => unit.unitId === love.unitId)!.daoHeart).toBe(-110);

    // 下一大轮恢复触发
    const nextRound = executeSkill({ ...state, round: 2, units: first.units }, 'enemy:e', 'skill_metal_1', [victim.unitId], 3);
    expect(nextRound.units.find((unit) => unit.unitId === love.unitId)!.ap).toBe(4);
    expect(nextRound.units.find((unit) => unit.unitId === love.unitId)!.daoHeart).toBe(-120);
  });

  it('情劫反应接口自身只作用于存活队友受击，不误伤自己', () => {
    const victim = mkUnit('player:v', 'player', 1, { hp: 100 });
    const love = mkUnit('player:lt', 'player', 2, { ap: 2, daoHeart: -110, obsessionId: 'love_trial', hasTriggeredDustyChain: true });
    const state = mkState([victim, love]);
    const reaction = applyLoveTrialReaction(state.units, love, 1, 3, []);
    expect(reaction.units.find((unit) => unit.unitId === love.unitId)!.ap).toBe(2);
    const onVictim = applyLoveTrialReaction(state.units, victim, 1, 3, []);
    expect(onVictim.units.find((unit) => unit.unitId === love.unitId)!.ap).toBe(3);
  });

  it('贪婪：队内蒙尘贪婪弟子深探古匣时迷障额外 +6、法宝掉率 +0.10', () => {
    const save = createInitialSave(31);
    const baseDisciple = Object.values(save.disciples)[0];
    const makeExp = (): ExpeditionState => ({
      tier: 'outer',
      objectiveType: 'battle_hardened',
      objectiveCompleted: false,
      nodes: { chest1: { id: 'chest1', layer: 1, type: 'chest', nextIds: [], visited: true, unlocked: true, cleared: false } },
      currentNodeId: 'chest1',
      unlockedNewNodeCount: 0,
      miasma: 0,
      partyOrder: [baseDisciple.id],
      backpack: [],
      earnedSpiritStones: 0,
      droppedTreasureIds: [],
    });
    const clearDisciple: Disciple = { ...baseDisciple, obsessionId: 'greed', daoHeart: 0 };
    const dustyGreedy: Disciple = { ...baseDisciple, obsessionId: 'greed', daoHeart: -120 };
    const normalDeep = resolveChestChoice(makeExp(), { [baseDisciple.id]: clearDisciple }, 'chest1', 'deep', 5);
    const greedyDeep = resolveChestChoice(makeExp(), { [baseDisciple.id]: dustyGreedy }, 'chest1', 'deep', 5);
    expect(normalDeep.nextState.expedition.miasma).toBe(12);
    expect(greedyDeep.nextState.expedition.miasma).toBe(18);
    const chestEvent = greedyDeep.events.find((event) => event.type === 'CHEST_OPENED');
    expect(chestEvent?.data?.miasma).toBe(18);

    // 用确定性种子验证掉率 +0.10 确实提高法宝命中
    let flipSeed = 0;
    for (let seed = 1; seed <= 2000; seed += 1) {
      const baseLoot = generateChestChoiceLoot(seed, 'deep', { dropBonus: 0, expeditionTier: 'outer' });
      const bonusLoot = generateChestChoiceLoot(seed, 'deep', { dropBonus: 0.10, expeditionTier: 'outer' });
      if (baseLoot.treasureId === null && bonusLoot.treasureId !== null) {
        flipSeed = seed;
        break;
      }
    }
    expect(flipSeed).toBeGreaterThan(0);
    const normalLoot = resolveChestChoice(makeExp(), { [baseDisciple.id]: clearDisciple }, 'chest1', 'deep', flipSeed);
    const greedyLoot = resolveChestChoice(makeExp(), { [baseDisciple.id]: dustyGreedy }, 'chest1', 'deep', flipSeed);
    expect(normalLoot.nextState.loot.treasureId).toBeNull();
    expect(greedyLoot.nextState.loot.treasureId).not.toBeNull();
  });
});

describe('SPEC-057：心魔化身执念被动', () => {
  it('贪婪投影：本击灵力 +15% 并窃取目标 1 点灵气', () => {
    const caster = projection('enemy:heart_demon:g', 1, { obsessionId: 'greed', skillCooldowns: { skill_metal_1: 0 }, ap: 3, maxAp: 7 });
    const target = mkUnit('player:t', 'player', 2, { hp: 200, maxHp: 200, ap: 3, maxAp: 7 });
    const state = mkState([caster, target], { [caster.unitId]: mkStats({ atk: 40, hitRate: 100, critRate: 0 }) }, { miasma: 0 });
    const result = executeSkill(state, caster.unitId, 'skill_metal_1', [target.unitId], 1);
    expect(result.events.find((event) => event.type === 'DAMAGE' && event.unitId === target.unitId)!.value).toBe(Math.round(40 * 0.85 * 1.15));
    expect(result.units.find((unit) => unit.unitId === target.unitId)!.ap).toBe(2);
    expect(result.events.some((event) => event.type === 'AP_SPENT' && event.unitId === target.unitId && event.value === 1)).toBe(true);

    const plain = mkUnit('enemy:plain', 'enemy', 1, { skillCooldowns: { skill_metal_1: 0 }, ap: 3, maxAp: 7 });
    const plainState = mkState([plain, mkUnit('player:t2', 'player', 2, { hp: 200, maxHp: 200 })], { [plain.unitId]: mkStats({ atk: 40, hitRate: 100, critRate: 0 }) }, { miasma: 0 });
    expect(executeSkill(plainState, plain.unitId, 'skill_metal_1', ['player:t2'], 1).events.find((event) => event.type === 'DAMAGE')!.value).toBe(Math.round(40 * 0.85));
  });

  it('嫉妒投影：命中后额外扣 15 道心，且优先锁定道心最高弟子', () => {
    const caster = projection('enemy:heart_demon:e', 1, { obsessionId: 'envy', skillCooldowns: { skill_metal_1: 0 }, ap: 3, maxAp: 7 });
    const target = mkUnit('player:t', 'player', 2, { hp: 200, maxHp: 200, daoHeart: 30 });
    const state = mkState([caster, target], { [caster.unitId]: mkStats({ atk: 30, hitRate: 100, critRate: 0 }) }, { miasma: 50 });
    const result = executeSkill(state, caster.unitId, 'skill_metal_1', [target.unitId], 1);
    expect(result.units.find((unit) => unit.unitId === target.unitId)!.daoHeart).toBe(15);
    expect(result.events.some((event) => event.type === 'DAOHART_SHIFT' && event.unitId === target.unitId && event.value === -15)).toBe(true);
  });

  it('杀念投影：更易暴击、攻击附带易伤、自身承受伤害 +15%', () => {
    const caster = projection('enemy:heart_demon:b', 1, { obsessionId: 'bloodlust', skillCooldowns: { skill_metal_1: 0 }, ap: 3, maxAp: 7 });
    const target = mkUnit('player:t', 'player', 2, { hp: 200, maxHp: 200 });
    const state = mkState([caster, target], { [caster.unitId]: mkStats({ atk: 30, hitRate: 100, critRate: 0 }) }, { miasma: 0 });
    expect(effectiveUnitStats(state, caster).critRate).toBe(20);
    const result = executeSkill(state, caster.unitId, 'skill_metal_1', [target.unitId], 1);
    const targetAfter = result.units.find((unit) => unit.unitId === target.unitId)!;
    expect(targetAfter.statuses.some((status) => status.kind === 'damage_taken_up')).toBe(true);

    const normalTarget = mkUnit('enemy:normal', 'enemy', 1, { hp: 300, maxHp: 300 });
    const lustTarget = projection('enemy:heart_demon:l', 1, { hp: 300, maxHp: 300, obsessionId: 'bloodlust' });
    const attacker = mkUnit('player:a', 'player', 2, { skillCooldowns: { skill_metal_1: 0 } });
    const normalState = mkState([attacker, normalTarget], { [attacker.unitId]: mkStats({ atk: 40, hitRate: 100, critRate: 0 }) });
    const lustState = mkState([attacker, lustTarget], { [attacker.unitId]: mkStats({ atk: 40, hitRate: 100, critRate: 0 }) });
    const normalDamage = executeSkill(normalState, attacker.unitId, 'skill_metal_1', [normalTarget.unitId], 1).events.find((event) => event.type === 'DAMAGE')!.value!;
    const lustDamage = executeSkill(lustState, attacker.unitId, 'skill_metal_1', [lustTarget.unitId], 1).events.find((event) => event.type === 'DAMAGE')!.value!;
    expect(normalDamage).toBe(Math.round(40 * 0.85));
    expect(lustDamage).toBe(Math.round(40 * 0.85 * 1.15));
  });

  it('求道投影：免疫控制，全五行抗性 -20%', () => {
    const caster = projection('enemy:heart_demon:d', 1, { obsessionId: 'dao_seeking', hp: 500, maxHp: 500 });
    const attacker = mkUnit('player:a', 'player', 2, { skillCooldowns: { skill_wood_4: 0 }, ap: 7, maxAp: 7 });
    const state = mkState([attacker, caster], { [attacker.unitId]: mkStats({ atk: 30, hitRate: 100, critRate: 0 }) });
    const stats = effectiveUnitStats(state, caster);
    expect(stats.controlResist).toBe(1);
    expect(stats.resistances.metal).toBe(-20);
    expect(stats.resistances.wood).toBe(-20);
    for (let seed = 1; seed <= 12; seed += 1) {
      const result = executeSkill(state, attacker.unitId, 'skill_wood_4', [caster.unitId], seed);
      const after = result.units.find((unit) => unit.unitId === caster.unitId)!;
      expect(after.statuses.some((status) => status.kind === 'stun')).toBe(false);
    }
  });

  it('情劫投影：本体受伤时 25% 伤害波及一名随机存活队友且不递归', () => {
    const owner = mkUnit('player:o', 'player', 1, { hp: 100, maxHp: 100 });
    const ally = mkUnit('player:ally', 'player', 2, { hp: 100, maxHp: 100 });
    const proj = projection('enemy:heart_demon:love', 3, {
      obsessionId: 'love_trial',
      projectionOwnerUnitId: owner.unitId,
      hp: 100,
      maxHp: 100,
    });
    const state = mkState([owner, ally, proj]);
    const result = damageCombatUnit(state, owner.unitId, 40, 7);
    expect(result.units.find((unit) => unit.unitId === owner.unitId)!.hp).toBe(60);
    expect(result.units.find((unit) => unit.unitId === ally.unitId)!.hp).toBe(90);
    expect(result.events.filter((event) => event.type === 'DAMAGE' && event.unitId === ally.unitId)).toHaveLength(1);
  });
});
