import { describe, expect, it } from 'vitest';
import type { CombatState, CombatUnit } from '../../src/core/types/common.types';
import {
  applyDaoHeartChange,
  clearBerserkByAlly,
  convertBerserkToEnemy,
  getDaoHeartPhase,
} from '../../src/modules/disciples/DaoHeartSystem';
import { damageCombatUnit } from '../../src/modules/combat/SkillExecutor';
import { ENLIGHTENMENT_LIST } from '../../src/data/tables/enlightenment.table';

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

  it('魔化转阵营后被队友打空：回 10% 血、道心 -100，不判濒死', () => {
    const berserk = convertBerserkToEnemy(unit('berserk', { daoHeart: -200, hp: 0, isAtDeathsDoor: true }));
    const state: CombatState = {
      units: [berserk],
      round: 1,
      activeUnitId: 'attacker',
      turnOrder: ['attacker'],
      turnIndex: 0,
      outcome: 'ongoing',
      encounterKind: 'elite',
      miasma: 0,
      droppedTreasureIds: [],
      stats: {},
      treasureByDisciple: {},
      skillLevelsByUnit: {},
    };
    const result = damageCombatUnit(state, berserk.unitId, 999, 13);
    const cleared = result.units.find((candidate) => candidate.unitId === berserk.unitId)!;
    expect(cleared.faction).toBe('player');
    expect(cleared.hp).toBe(10);
    expect(cleared.daoHeart).toBe(-100);
    expect(cleared.isAtDeathsDoor).toBe(false);
    expect(result.events.some((event) => event.type === 'BERSERK_CLEARED')).toBe(true);
    expect(result.events.some((event) => event.type === 'DEATH')).toBe(false);
    expect(clearBerserkByAlly(berserk).daoHeart).toBe(-100);
  });
});
