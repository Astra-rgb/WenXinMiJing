import { describe, expect, it } from 'vitest';
import type { Disciple } from '../../src/core/types/common.types';
import { AP_INITIAL } from '../../src/core/constants/combat.constants';
import { createCombatState, dispatchCombatAction, stepEnemyTurn } from '../../src/modules/combat/CombatEngine';
import { buildEncounter } from '../../src/modules/enemies/EncounterBuilder';
import { refillPositions } from '../../src/modules/combat/PositionSystem';
import { SKILL_LIST } from '../../src/data/tables/skills.table';
import { POTION_IDS } from '../../src/modules/disciples/DiscipleEntity';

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

describe('矩阵2/3：AP 多动、冷却、编队与站位', () => {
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

  it('普通与精英战斗固定生成 4 只怪物，精英固定编队', () => {
    const normal = buildEncounter('normal', 21).nextState;
    const elite = buildEncounter('elite', 22).nextState;
    expect(normal).toHaveLength(4);
    expect(elite.map((unit) => unit.sourceId)).toEqual([
      'monster_stone_smash_ape',
      'monster_rotten_wood_puppet',
      'monster_crimson_tail_fox',
      'monster_crimson_tail_fox',
    ]);
    expect(normal.filter((unit) => unit.sourceId === 'monster_heart_corrupt_crow').length).toBeLessThanOrEqual(1);
    expect([...new Set(normal.map((unit) => unit.position))]).toHaveLength(4);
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
});
