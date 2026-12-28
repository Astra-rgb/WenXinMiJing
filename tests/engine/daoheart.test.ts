import { describe, expect, it } from 'vitest';
import type { CombatState, CombatUnit, ComputedStats } from '../../src/core/types/common.types';
import {
  applyDaoHeartChange,
  getDaoHeartPhase,
} from '../../src/modules/disciples/DaoHeartSystem';
import { damageCombatUnit, executeMonsterSkill } from '../../src/modules/combat/SkillExecutor';
import { MONSTERS } from '../../src/data/tables/monsters.table';
import { dispatchCombatAction } from '../../src/modules/combat/CombatEngine';
import { ENLIGHTENMENT_LIST } from '../../src/data/tables/enlightenment.table';
import { getDaoHeartBarGradient } from '../../src/ui/primitives/BrushProgressBar';

function unit(id: string, overrides: Partial<CombatUnit> = {}): CombatUnit {
  return {
    unitId: id,
    sourceId: id,
    faction: 'player',
    originalFaction: 'player',
    position: 1,
    element: 'metal',
    spiritRootValue: 50,
    hp: 100,
    maxHp: 100,
    deathDoorResist: 65,
    shield: 0,
    isAtDeathsDoor: false,
    ap: 4,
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

describe('矩阵5：道心连锁、通明锁定与魔化打醒', () => {
  it('首次跨越 +100 锁定 1 个通明 Buff，掉下再升回不重抽', () => {
    const first = applyDaoHeartChange(unit('u'), 100, [], 123);
    expect(first.updatedUnit.lockedEnlightenmentId).not.toBeNull();
    expect(ENLIGHTENMENT_LIST.some((entry) => entry.id === first.updatedUnit.lockedEnlightenmentId)).toBe(true);
    expect(first.events.some((event) => event.type === 'ENLIGHTENMENT_LOCKED')).toBe(true);

    const dropped = applyDaoHeartChange(first.updatedUnit, -60, [], first.rngState);
    expect(dropped.updatedUnit.lockedEnlightenmentId).toBe(first.updatedUnit.lockedEnlightenmentId);
    const regained = applyDaoHeartChange(dropped.updatedUnit, 60, [], dropped.rngState);
    expect(regained.updatedUnit.lockedEnlightenmentId).toBe(first.updatedUnit.lockedEnlightenmentId);
    expect(regained.events.some((event) => event.type === 'ENLIGHTENMENT_LOCKED')).toBe(false);
  });

  it('蒙尘与破碎全队连锁每场各限 1 次', () => {
    const dusty = applyDaoHeartChange(unit('u', { daoHeart: -99 }), -1, [unit('ally1'), unit('ally2')], 7);
    expect(dusty.updatedUnit.hasTriggeredDustyChain).toBe(true);
    expect(dusty.updatedAllies[0].daoHeart).toBe(-20);
    const dustyAgain = applyDaoHeartChange(dusty.updatedUnit, -10, dusty.updatedAllies, dusty.rngState);
    expect(dustyAgain.updatedAllies[0].daoHeart).toBe(-20);
    expect(dustyAgain.events.filter((event) => event.type === 'CORRUPTION_CHAIN')).toHaveLength(0);

    const broken = applyDaoHeartChange(unit('u', { daoHeart: -199 }), -1, [unit('ally1'), unit('ally2')], 9);
    expect(broken.updatedUnit.hasTriggeredBrokenChain).toBe(true);
    expect(broken.updatedAllies[0].daoHeart).toBe(-45);
    const brokenAgain = applyDaoHeartChange(broken.updatedUnit, 0, broken.updatedAllies, broken.rngState);
    expect(brokenAgain.events.filter((event) => event.type === 'BERSERK_CHAIN')).toHaveLength(0);
  });

  it('道心钳制在 [-200,200]，全队破碎判定团灭', () => {
    expect(getDaoHeartPhase(-200)).toBe('broken');
    expect(getDaoHeartPhase(-100)).toBe('dusty');
    expect(getDaoHeartPhase(0)).toBe('clear');
    expect(getDaoHeartPhase(100)).toBe('enlightened');

    const wipe = applyDaoHeartChange(
      unit('last', { daoHeart: -199 }),
      -10,
      [unit('a1', { daoHeart: -200 }), unit('a2', { daoHeart: -200 })],
      3,
    );
    expect(wipe.updatedUnit.daoHeart).toBe(-200);
    expect(wipe.allWipedByCorruption).toBe(true);
  });

  it('M3 破碎：单人破碎不转阵营，而在敌方空位剥离具象心魔投影；击杀投影令本体 +50 道心、+2 灵气', () => {
    const brokenOwner = unit('owner', { daoHeart: -200, ap: 2, maxAp: 7, obsessionId: 'bloodlust', statuses: [{ id: 'atk_down:x', kind: 'atk_down', remainingTurns: 2, potency: 25 }] });
    const ally = unit('ally', { position: 2, daoHeart: 0 });
    const foe = unit('foe', {
      faction: 'enemy',
      originalFaction: 'enemy',
      position: 1,
      sourceId: 'monster_stone_smash_ape',
      hp: 80,
      maxHp: 80,
    });
    const state: CombatState = {
      units: [brokenOwner, ally, foe],
      round: 1,
      activeUnitId: ally.unitId,
      turnOrder: [brokenOwner.unitId, ally.unitId, foe.unitId],
      turnIndex: 1,
      outcome: 'ongoing',
      encounterKind: 'normal',
      miasma: 0,
      droppedTreasureIds: [],
      stats: {
        owner: { maxHp: 100, atk: 40, critRate: 5, hitRate: 90, evasion: 5, speed: 10, resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 }, deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7 },
        foe: { maxHp: 80, atk: 10, critRate: 0, hitRate: 100, evasion: 0, speed: 5, resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 }, deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 0 },
      },
      treasureByDisciple: {},
      skillLevelsByUnit: {},
    };
    const result = dispatchCombatAction(state, { type: 'END_TURN', unitId: ally.unitId }, 21);
    expect(result.nextState.outcome).toBe('ongoing');
    const owner = result.nextState.units.find((candidate) => candidate.unitId === 'owner')!;
    expect(owner.faction).toBe('player');
    expect(owner.isHeartDemonProjection).not.toBe(true);
    expect(owner.hasSpawnedHeartDemon).toBe(true);
    const projection = result.nextState.units.find((candidate) => candidate.isHeartDemonProjection === true)!;
    expect(projection).toBeDefined();
    expect(projection.faction).toBe('enemy');
    expect(projection.originalFaction).toBe('enemy');
    expect(projection.projectionOwnerUnitId).toBe('owner');
    expect(projection.obsessionId).toBe('bloodlust');
    expect(projection.position).not.toBe(foe.position);
    expect(projection.maxHp).toBe(55);
    expect(result.events.some((event) => event.type === 'BERSERK_CONVERTED' && event.unitId === projection.unitId)).toBe(true);

    // 击杀投影：本体 +50 道心（-200 → -150）、+2 灵气（2 → 4），不净化负面状态
    const killState: CombatState = {
      ...result.nextState,
      units: result.nextState.units.map((candidate) => (
        candidate.unitId === projection.unitId ? { ...candidate, hp: 1, shield: 0 } : candidate
      )),
    };
    const killed = damageCombatUnit(killState, projection.unitId, 999, 13);
    const ownerAfter = killed.units.find((candidate) => candidate.unitId === 'owner')!;
    expect(ownerAfter.daoHeart).toBe(-150);
    expect(ownerAfter.ap).toBe(4);
    expect(ownerAfter.statuses.some((status) => status.id === 'atk_down:x')).toBe(true);
    expect(killed.events.some((event) => event.type === 'DAOHART_SHIFT' && event.unitId === 'owner' && event.value === 50)).toBe(true);
    expect(killed.events.some((event) => event.type === 'AP_GAINED' && event.unitId === 'owner' && event.value === 2)).toBe(true);
    expect(killed.events.some((event) => event.type === 'BERSERK_CLEARED' && event.unitId === projection.unitId && event.label === '心魔破灭')).toBe(true);
    expect(killed.events.some((event) => event.type === 'DEATH' && event.unitId === projection.unitId)).toBe(true);
  });

  it('首次及再次跨过 +100 均派发 DAOHART_PHASE_SHIFT(enlightened)', () => {
    const first = applyDaoHeartChange(unit('u'), 100, [], 77);
    expect(first.events.filter((event) => event.type === 'DAOHART_PHASE_SHIFT' && event.label === 'enlightened')).toHaveLength(1);

    const dropped = applyDaoHeartChange(first.updatedUnit, -60, [], first.rngState);
    const regained = applyDaoHeartChange(dropped.updatedUnit, 60, [], dropped.rngState);
    expect(regained.events.filter((event) => event.type === 'DAOHART_PHASE_SHIFT' && event.label === 'enlightened')).toHaveLength(1);
  });

  it('战斗中存在敌军时单人破碎：不转 faction:enemy，而是在敌方空位具象心魔投影', () => {
    // 入魔阈值 BROKEN_THRESHOLD=-200：尚未转阵营、仍在 player 池中的临界单位
    const berserk = unit('berserk', { daoHeart: -200 });
    const healthy = unit('healthy', { daoHeart: 0 });
    const enemy = unit('foe', { faction: 'enemy', originalFaction: 'enemy', sourceId: 'monster_stone_smash_ape' });
    const state: CombatState = {
      units: [berserk, healthy, enemy],
      round: 1,
      activeUnitId: healthy.unitId,
      turnOrder: [berserk.unitId, healthy.unitId, enemy.unitId],
      turnIndex: 1,
      outcome: 'ongoing',
      encounterKind: 'normal',
      miasma: 0,
      droppedTreasureIds: [],
      stats: {},
      treasureByDisciple: {},
      skillLevelsByUnit: {},
    };
    const result = dispatchCombatAction(state, { type: 'END_TURN', unitId: healthy.unitId }, 21);
    const convertEvent = result.events.find((event) => event.type === 'BERSERK_CONVERTED');
    expect(convertEvent).toBeDefined();
    const original = result.nextState.units.find((candidate) => candidate.unitId === 'berserk')!;
    expect(original.faction).toBe('player');
    expect(original.hasSpawnedHeartDemon).toBe(true);
    const projection = result.nextState.units.find((candidate) => candidate.isHeartDemonProjection === true)!;
    expect(projection.projectionOwnerUnitId).toBe('berserk');
    expect(projection.faction).toBe('enemy');
    expect(convertEvent?.unitId).toBe(projection.unitId);
    expect(result.nextState.outcome).toBe('ongoing');
  });

  it('道心进度条随数值区段生成差异化渐变色', () => {
    const brokenColor = getDaoHeartBarGradient(0);
    const dustyColor = getDaoHeartBarGradient(0.25);
    const clearColor = getDaoHeartBarGradient(0.5);
    const brightColor = getDaoHeartBarGradient(0.75);
    const enlightenedColor = getDaoHeartBarGradient(1);
    const distinct = new Set([brokenColor, dustyColor, clearColor, brightColor, enlightenedColor]);
    expect(distinct.size).toBe(5);
    expect(getDaoHeartBarGradient(-0.5)).toBe(brokenColor);
    expect(getDaoHeartBarGradient(1.8)).toBe(enlightenedColor);
  });
});

describe('SPEC-037 P0-3：怪物技能扣道心走完整连锁', () => {
  const st = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
    maxHp: 400,
    atk: 10,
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
  });

  it('怪物技能把玩家打至跨过 -100 / -200 时，存活队友各受 -20 / -45 连锁', () => {
    const crow: CombatUnit = unit('crow', {
      faction: 'enemy',
      originalFaction: 'enemy',
      sourceId: 'monster_heart_corrupt_crow',
      position: 2,
    });
    const victim: CombatUnit = unit('w1', { position: 3, hp: 400, maxHp: 400, daoHeart: -90 });
    const ally: CombatUnit = unit('w2', { position: 1, hp: 400, maxHp: 400, daoHeart: 0 });
    const state: CombatState = {
      units: [crow, victim, ally],
      round: 1,
      activeUnitId: 'crow',
      turnOrder: ['crow', 'w1', 'w2'],
      turnIndex: 0,
      outcome: 'ongoing',
      encounterKind: 'normal',
      miasma: 30,
      droppedTreasureIds: [],
      stats: { crow: st(), w1: st(), w2: st() },
      treasureByDisciple: {},
      skillLevelsByUnit: {},
    };
    const skill = MONSTERS.monster_heart_corrupt_crow.skills.find((candidate) => candidate.id === 'monster_skill_wail')!;
    const dusty = executeMonsterSkill(state, 'crow', skill, 'w1', 5);
    expect(dusty.units.find((candidate) => candidate.unitId === 'w1')!.daoHeart).toBe(-110);
    expect(dusty.units.find((candidate) => candidate.unitId === 'w2')!.daoHeart).toBe(-20);

    const brokenState: CombatState = {
      ...state,
      units: [
        crow,
        { ...victim, daoHeart: -190, hasTriggeredDustyChain: true },
        { ...ally, daoHeart: 0 },
      ],
    };
    const broken = executeMonsterSkill(brokenState, 'crow', skill, 'w1', 5);
    expect(broken.units.find((candidate) => candidate.unitId === 'w1')!.daoHeart).toBe(-200);
    expect(broken.units.find((candidate) => candidate.unitId === 'w2')!.daoHeart).toBe(-45);
  });
});
