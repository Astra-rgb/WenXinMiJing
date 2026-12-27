import { afterEach, describe, expect, it } from 'vitest';
import { forecastSkillAgainstTarget } from '../../src/modules/combat/CombatForecast';
import { chooseEnemyAction, previewEnemyIntent } from '../../src/modules/enemies/EnemyAI';
import { executeSkill } from '../../src/modules/combat/SkillExecutor';
import { buildTurnOrder } from '../../src/modules/combat/TurnTimeline';
import { audioManager, type SfxKind } from '../../src/services/AudioManager';
import { VfxDirector } from '../../src/vfx/VfxDirector';
import type { CombatState, CombatUnit, ComputedStats, ElementType } from '../../src/core/types/common.types';

const mkStats = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
  maxHp: 120,
  atk: 30,
  critRate: 15,
  hitRate: 95,
  evasion: 10,
  speed: 12,
  resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
  deathDoorResist: 65,
  skillMultiplier: 1,
  daoHeartTakenMultiplier: 1,
  apBonus: 0,
  apMax: 7,
  ...overrides,
});

const mkUnit = (
  unitId: string,
  faction: 'player' | 'enemy',
  position: 1 | 2 | 3 | 4,
  overrides: Partial<CombatUnit> = {},
): CombatUnit => ({
  unitId,
  sourceId: unitId,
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
  ap: 5,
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
});

const mkState = (units: CombatUnit[], stats: Record<string, ComputedStats> = {}, miasma = 30): CombatState => ({
  units,
  round: 1,
  activeUnitId: units[0]?.unitId ?? null,
  turnOrder: units.map((u) => u.unitId),
  turnIndex: 0,
  outcome: 'ongoing',
  encounterKind: 'normal',
  miasma,
  droppedTreasureIds: [],
  stats: Object.fromEntries(units.map((u) => [u.unitId, stats[u.unitId] ?? mkStats()])),
  treasureByDisciple: {},
  skillLevelsByUnit: {},
});

const directors: VfxDirector[] = [];
afterEach(() => {
  while (directors.length > 0) directors.pop()?.dispose();
});

describe('组合 A：战前预报 / 敌方威胁槽位 / 战斗短台词 / 国风音效', () => {
  it('forecastSkillAgainstTarget 精确计算命中、暴击、抗性与斩杀及位移标签', () => {
    const caster = mkUnit('player:metal', 'player', 1, { element: 'metal' });
    const enemy = mkUnit('enemy:puppet:1', 'enemy', 1, { hp: 20, maxHp: 60 });
    const state = mkState(
      [caster, enemy],
      {
        [caster.unitId]: mkStats({ atk: 30, hitRate: 92, critRate: 15 }),
        [enemy.unitId]: mkStats({ evasion: 12, resistances: { metal: 20, wood: 0, water: 0, fire: 0, earth: 0 } }),
      },
      30,
    );

    const slashForecast = forecastSkillAgainstTarget(state, caster, enemy, 'skill_metal_1')!;
    expect(slashForecast.kind).toBe('attack');
    expect(slashForecast.hitRate).toBe(80);
    expect(slashForecast.critRate).toBe(15);
    expect(slashForecast.normalDamage).toBe(20); // round(30 * 0.85 * 0.8) = 20
    expect(slashForecast.critDamage).toBe(31); // round(30 * 0.85 * 0.8 * 1.5) = 31
    expect(slashForecast.resistNote).toBe('金抗 20%');
    expect(slashForecast.lethal).toBe(true);

    const pullForecast = forecastSkillAgainstTarget(state, caster, enemy, 'skill_wood_3')!;
    expect(pullForecast.displacementTag).toBe('←拉1');
    expect(pullForecast.tags).toContain('←拉1');

    const healForecast = forecastSkillAgainstTarget(state, caster, caster, 'skill_water_2')!;
    expect(healForecast.kind).toBe('support');
    expect(healForecast.healAmount).toBe(47); // round(30 * 1.55)
  });

  it('previewEnemyIntent 返回威胁阵位 targetSlots 与 targetsPlayers', () => {
    const fox = mkUnit('enemy:monster_crimson_tail_fox:2', 'enemy', 2, {
      sourceId: 'monster_crimson_tail_fox',
      skillCooldowns: { monster_skill_fox_fire: 0 },
    });
    const player = mkUnit('player:metal', 'player', 1);
    const foxIntent = previewEnemyIntent(fox, [player], mkStats({ atk: 13 }))!;
    expect(foxIntent.targetsPlayers).toBe(true);
    expect(foxIntent.targetSlots).toEqual([2, 3, 4]);

    const tauntTank = mkUnit('player:earth', 'player', 1, {
      statuses: [{ id: 'taunt:player:earth', kind: 'taunt', remainingTurns: 2, potency: 1 }],
    });
    const backline = mkUnit('player:water', 'player', 3);
    const foxDecision = chooseEnemyAction(fox, [], [tauntTank, backline], 7);
    expect(foxDecision.action?.skillId).toBe('monster_skill_fox_fire');
    expect(foxDecision.action?.targetUnitId).toBe('player:water');

    const barkPuppet = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1, {
      sourceId: 'monster_rotten_wood_puppet',
      skillCooldowns: { monster_skill_vine_slam: 0, monster_skill_bark_skin: 0 },
    });
    const puppetIntent = previewEnemyIntent(barkPuppet, [player], mkStats({ atk: 12 }))!;
    expect(puppetIntent.skillId).toBe('monster_skill_bark_skin');
    expect(puppetIntent.targetsPlayers).toBe(false);
    expect(puppetIntent.targetSlots).toBeUndefined();
  });

  it('VfxDirector 在暴击/闪避/濒死/豁免/道心阶段变化时推送短台词并可在 resetTransient 清空', () => {
    const director = new VfxDirector();
    directors.push(director);
    director.setUnitMetaResolver((id) => ({
      name: id,
      element: 'metal' as ElementType,
      faction: id.startsWith('enemy:') ? 'enemy' : 'player',
      originalFaction: id.startsWith('enemy:') ? 'enemy' : 'player',
      sourceId: id,
    }));

    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:metal', label: '庚金剑气' });
    director.dispatch({ type: 'CRIT', unitId: 'enemy:puppet:1' });
    expect(director.getSnapshot().barks.find((b) => b.unitId === 'player:metal')?.text).toBe('剑出无回。');

    director.dispatch({ type: 'MISS', unitId: 'enemy:puppet:1', targetId: 'player:metal' });
    expect(director.getSnapshot().barks.find((b) => b.unitId === 'player:metal')?.tone).toBe('evade');

    director.dispatch({ type: 'DEATH_DOOR', unitId: 'player:wood' });
    expect(director.getSnapshot().barks.find((b) => b.unitId === 'player:wood')?.tone).toBe('crisis');

    director.dispatch({ type: 'DEATH_DOOR_SAVE', unitId: 'player:wood' });
    expect(director.getSnapshot().barks.find((b) => b.unitId === 'player:wood')?.tone).toBe('heroic');

    director.dispatch({ type: 'DAOHART_PHASE_SHIFT', unitId: 'player:fire', label: 'dusty' });
    expect(director.getSnapshot().barks.find((b) => b.unitId === 'player:fire')?.tone).toBe('corrupt');

    director.resetTransient();
    expect(director.getSnapshot().barks).toEqual([]);
  });

  it('AudioManager 在无 AudioContext 环境下安全静默执行全部新增国风音效类型', () => {
    const kinds: SfxKind[] = [
      'hit_metal', 'hit_wood', 'hit_water', 'hit_fire', 'hit_earth', 'hit_dark',
      'crit', 'evade', 'swap', 'heal', 'shield', 'dao_loss', 'death_door', 'death_door_save',
    ];
    expect(() => {
      for (const k of kinds) audioManager.play(k);
    }).not.toThrow();
  });
});

describe('SPEC-037 P0-2：战前预报与实战结算口径统一 + 迟缓百分比减速', () => {
  const noResist = { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 };
  const zeroCritStats = (overrides: Partial<ComputedStats> = {}) => mkStats({ atk: 30, critRate: 0, hitRate: 100, ...overrides });

  it('skill_metal_3 的 crit_bonus 按 +20% 计入预报，且普通/暴击伤害与 executeSkill 实测一致', () => {
    const caster = mkUnit('c', 'player', 2, { element: 'metal' });
    const enemy = mkUnit('e', 'enemy', 3, { hp: 500, maxHp: 500 });
    const lowCritState = mkState(
      [caster, enemy],
      { c: zeroCritStats(), e: mkStats({ evasion: 0, resistances: { ...noResist, metal: 20 } }) },
      30,
    );
    const lowForecast = forecastSkillAgainstTarget(lowCritState, caster, enemy, 'skill_metal_3')!;
    expect(lowForecast.critRate).toBe(20);
    let noCritSeed = 0;
    for (let seed = 1; seed < 200; seed += 1) {
      const probe = executeSkill(lowCritState, 'c', 'skill_metal_3', ['e'], seed);
      if (!probe.events.some((event) => event.type === 'CRIT')) {
        noCritSeed = seed;
        break;
      }
    }
    expect(noCritSeed).toBeGreaterThan(0);
    const lowActual = executeSkill(lowCritState, 'c', 'skill_metal_3', ['e'], noCritSeed);
    expect(lowActual.events.some((event) => event.type === 'CRIT')).toBe(false);
    expect(lowActual.events.find((event) => event.type === 'DAMAGE')!.value).toBe(lowForecast.normalDamage);

    const highCritState = mkState(
      [caster, enemy],
      { c: zeroCritStats({ critRate: 100 }), e: mkStats({ evasion: 0, resistances: { ...noResist, metal: 20 } }) },
      30,
    );
    const highForecast = forecastSkillAgainstTarget(highCritState, caster, enemy, 'skill_metal_3')!;
    expect(highForecast.critRate).toBe(100);
    const highActual = executeSkill(highCritState, 'c', 'skill_metal_3', ['e'], 7);
    expect(highActual.events.some((event) => event.type === 'CRIT')).toBe(true);
    expect(highActual.events.find((event) => event.type === 'DAMAGE')!.value).toBe(highForecast.critDamage);
  });

  it('skill_metal_6 的 35 破甲与裂甲针 +20 叠加为 55%，预报伤害与实测一致', () => {
    const caster = mkUnit('c', 'player', 1, { element: 'metal' });
    const enemy = mkUnit('e', 'enemy', 2, { hp: 500, maxHp: 500 });
    const state = mkState(
      [caster, enemy],
      { c: zeroCritStats(), e: mkStats({ evasion: 0, resistances: { ...noResist, metal: 40 } }) },
      30,
    );
    state.treasureByDisciple.c = ['treasure_020'];
    const forecast = forecastSkillAgainstTarget(state, caster, enemy, 'skill_metal_6')!;
    expect(forecast.resistNote).toBe('破甲 -55%');
    const actual = executeSkill(state, 'c', 'skill_metal_6', ['e'], 11);
    expect(actual.events.find((event) => event.type === 'DAMAGE')!.value).toBe(forecast.normalDamage);
  });

  it('damage_taken_up(0.15) 按 15% 易伤计入预报，与实测一致', () => {
    const caster = mkUnit('c', 'player', 1, { element: 'metal' });
    const enemy = mkUnit('e', 'enemy', 1, {
      hp: 500,
      maxHp: 500,
      statuses: [{ id: 'vuln', kind: 'damage_taken_up', remainingTurns: 2, potency: 0.15 }],
    });
    const state = mkState(
      [caster, enemy],
      { c: zeroCritStats(), e: mkStats({ evasion: 0, resistances: { ...noResist } }) },
      30,
    );
    const forecast = forecastSkillAgainstTarget(state, caster, enemy, 'skill_metal_1')!;
    expect(forecast.normalDamage).toBe(Math.round(30 * 0.85 * 1.15));
    const actual = executeSkill(state, 'c', 'skill_metal_1', ['e'], 9);
    expect(actual.events.find((event) => event.type === 'DAMAGE')!.value).toBe(forecast.normalDamage);
  });

  it('skill_water_2 治疗量计入 skillMultiplier、heal_bonus_18 与受治者 heal_bonus_20，与实测一致', () => {
    const healer = mkUnit('c', 'player', 3, { element: 'water' });
    const wounded = mkUnit('a', 'player', 1, { element: 'metal', hp: 50, maxHp: 300 });
    const baseState = mkState(
      [healer, wounded],
      { c: mkStats({ atk: 50, skillMultiplier: 1.25, traitFlags: ['heal_bonus_18'] }), a: mkStats({ maxHp: 300 }) },
      30,
    );
    const baseForecast = forecastSkillAgainstTarget(baseState, healer, wounded, 'skill_water_2')!;
    expect(baseForecast.kind).toBe('support');
    const rawHeal = Math.round(50 * 1.55 * 1.25 * 1.18);
    expect(baseForecast.healAmount).toBe(rawHeal);
    const baseActual = executeSkill(baseState, 'c', 'skill_water_2', ['a'], 13);
    expect(baseActual.events.find((event) => event.type === 'HEAL')!.value).toBe(rawHeal);
    expect(baseActual.events.find((event) => event.type === 'HEAL')!.value).toBe(baseForecast.healAmount);

    const enlight = { ...wounded, daoHeart: 100, lockedEnlightenmentId: 'enlightenment_5' };
    const enlightState = mkState(
      [healer, enlight],
      { c: mkStats({ atk: 50, skillMultiplier: 1.25, traitFlags: ['heal_bonus_18'] }), a: mkStats({ maxHp: 300 }) },
      30,
    );
    const enlightForecast = forecastSkillAgainstTarget(enlightState, healer, enlight, 'skill_water_2')!;
    expect(enlightForecast.healAmount).toBe(Math.round(rawHeal * 1.2));
    const enlightActual = executeSkill(enlightState, 'c', 'skill_water_2', ['a'], 13);
    expect(enlightActual.events.find((event) => event.type === 'HEAL')!.value).toBe(enlightForecast.healAmount);
  });

  it('buildTurnOrder 中 slow(potency 20) 按 ×0.8 减速，加速仅对激活通明生效', () => {
    const fast = mkUnit('fast', 'enemy', 2, {
      statuses: [{ id: 'slow:fast', kind: 'slow', remainingTurns: 2, potency: 20 }],
    });
    const steady = mkUnit('steady', 'player', 1);
    // 14 × 0.8 = 11.2 > 10 → 被迟缓者仍先手（旧实现 14 - 20 = -6 会落到后手）
    expect(buildTurnOrder([steady, fast], { fast: mkStats({ speed: 14 }), steady: mkStats({ speed: 10 }) })[0]).toBe('fast');

    const dormant = mkUnit('enlight', 'player', 1, { lockedEnlightenmentId: 'enlightenment_6', daoHeart: 0 });
    const rival = mkUnit('rival', 'enemy', 2);
    expect(buildTurnOrder([dormant, rival], { enlight: mkStats({ speed: 10 }), rival: mkStats({ speed: 11 }) })[0]).toBe('rival');
    const active = { ...dormant, daoHeart: 100 };
    // 10 × 1.25 = 12.5 > 11 → 通明激活后先手
    expect(buildTurnOrder([active, rival], { enlight: mkStats({ speed: 10 }), rival: mkStats({ speed: 11 }) })[0]).toBe('enlight');
  });
});

describe('SPEC-038 Phase 1：Boss 首领控抗预报', () => {

  it('SPEC-038 Boss 首领控抗：ancient 档 controlResist 0.5 时 skill_wood_3 预报定身 50%，与实战口径一致', () => {
    const caster = mkUnit('c', 'player', 2, { element: 'wood' });
    const boss = mkUnit('boss', 'enemy', 2, { hp: 100000, maxHp: 100000 });
    const state = mkState(
      [caster, boss],
      {
        c: mkStats({ atk: 30, critRate: 0, hitRate: 100 }),
        boss: mkStats({ maxHp: 100000, evasion: 0, controlResist: 0.5, resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 } }),
      },
    );
    const forecast = forecastSkillAgainstTarget(state, caster, boss, 'skill_wood_3')!;
    expect(forecast.tags).toContain('定身 50%');
    // 无控抗目标仍为 100%
    const noResistState = mkState(
      [caster, boss],
      {
        c: mkStats({ atk: 30, critRate: 0, hitRate: 100 }),
        boss: mkStats({ maxHp: 100000, evasion: 0, resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 } }),
      },
    );
    expect(forecastSkillAgainstTarget(noResistState, caster, boss, 'skill_wood_3')!.tags).toContain('定身 100%');
  });
});

describe('SPEC-039 方案 B：护盾预报与实战口径一致', () => {
  it('60% 抗性目标带 20 盾时预报总伤 22（破盾溢出 2 点 HP 伤害），与 executeSkill 实测 DAMAGE 一致；30 盾时预报 26', () => {
    const caster = mkUnit('c', 'player', 1, { ap: 5 });
    const target20 = mkUnit('e20', 'enemy', 1, { hp: 100, maxHp: 100, shield: 20 });
    const target30 = mkUnit('e30', 'enemy', 1, { hp: 100, maxHp: 100, shield: 30 });
    const resistStats = mkStats({ maxHp: 100, evasion: 0, resistances: { metal: 60, wood: 0, water: 0, fire: 0, earth: 0 } });
    const state20 = mkState(
      [caster, target20],
      { c: mkStats({ atk: 20, critRate: 0, hitRate: 100 }), e20: resistStats },
      30,
    );
    const forecast20 = forecastSkillAgainstTarget(state20, caster, target20, 'skill_metal_2')!;
    expect(forecast20.normalDamage).toBe(22);
    expect(forecast20.lethal).toBe(false);
    const actual20 = executeSkill(state20, 'c', 'skill_metal_2', ['e20'], 9);
    expect(actual20.events.find((event) => event.type === 'DAMAGE')!.value).toBe(forecast20.normalDamage);
    expect(actual20.units.find((unit) => unit.unitId === 'e20')!.hp).toBe(98);

    const state30 = mkState(
      [caster, target30],
      { c: mkStats({ atk: 20, critRate: 0, hitRate: 100 }), e30: resistStats },
      30,
    );
    const forecast30 = forecastSkillAgainstTarget(state30, caster, target30, 'skill_metal_2')!;
    expect(forecast30.normalDamage).toBe(26);
    const actual30 = executeSkill(state30, 'c', 'skill_metal_2', ['e30'], 9);
    expect(actual30.events.find((event) => event.type === 'DAMAGE')!.value).toBe(forecast30.normalDamage);
    expect(actual30.units.find((unit) => unit.unitId === 'e30')!.shield).toBe(4);
  });

  it('斩杀预报：护盾未破或溢出不足以击杀时不为 lethal，破盾且溢出 >= 剩余生命才 lethal', () => {
    const caster = mkUnit('c', 'player', 1, { ap: 5 });
    const resistStats = mkStats({ maxHp: 100, evasion: 0, resistances: { metal: 60, wood: 0, water: 0, fire: 0, earth: 0 } });
    const fullShield = mkUnit('e1', 'enemy', 1, { hp: 3, maxHp: 100, shield: 30 });
    const state1 = mkState([caster, fullShield], { c: mkStats({ atk: 20, critRate: 0, hitRate: 100 }), e1: resistStats }, 30);
    expect(forecastSkillAgainstTarget(state1, caster, fullShield, 'skill_metal_2')!.lethal).toBe(false);

    // 20 盾受 26 原始伤害，溢出仅 2 点 <= 3 点生命，不 lethal
    const notEnough = mkUnit('e2', 'enemy', 1, { hp: 3, maxHp: 100, shield: 20 });
    const state2 = mkState([caster, notEnough], { c: mkStats({ atk: 20, critRate: 0, hitRate: 100 }), e2: resistStats }, 30);
    expect(forecastSkillAgainstTarget(state2, caster, notEnough, 'skill_metal_2')!.lethal).toBe(false);

    // 20 盾受 26 原始伤害，溢出 2 点 >= 剩余 2 点生命且破盾，lethal
    const lethalTarget = mkUnit('e3', 'enemy', 1, { hp: 2, maxHp: 100, shield: 20 });
    const state3 = mkState([caster, lethalTarget], { c: mkStats({ atk: 20, critRate: 0, hitRate: 100 }), e3: resistStats }, 30);
    expect(forecastSkillAgainstTarget(state3, caster, lethalTarget, 'skill_metal_2')!.lethal).toBe(true);
  });
});
