import {
  BROKEN_CHAIN_DAMAGE,
  BROKEN_THRESHOLD,
  DAO_HEART_MAX,
  DAO_HEART_MIN,
  DUSTY_CHAIN_DAMAGE,
  DUSTY_THRESHOLD,
  ENLIGHTENMENT_THRESHOLD,
} from '../../core/constants/combat.constants';
import type { CombatUnit, EngineResult, GameEvent } from '../../core/types/common.types';
import { clamp } from '../../core/utils/math';
import { randomPick } from '../../core/utils/rng';
import { ENLIGHTENMENT_LIST } from '../../data/tables/enlightenment.table';

export interface DaoHeartChangeResult {
  updatedUnit: CombatUnit;
  updatedAllies: CombatUnit[];
  events: GameEvent[];
  rngState: number;
  allWipedByCorruption: boolean;
}

export interface DaoHeartOptions {
  takenMultiplier?: number;
}

function shift(target: CombatUnit, delta: number): CombatUnit {
  return { ...target, daoHeart: Math.round(clamp(target.daoHeart + delta, DAO_HEART_MIN, DAO_HEART_MAX)) };
}

/** 连锁扣减队友道心：跨过 -100 / -200 时补发阶段事件并标记已连锁，不二次扩散 */
function applyChainDamageToAllies(allies: CombatUnit[], delta: number, events: GameEvent[]): CombatUnit[] {
  return allies.map((ally) => {
    const before = ally.daoHeart;
    let next = shift(ally, delta);
    if (before > DUSTY_THRESHOLD && next.daoHeart <= DUSTY_THRESHOLD) {
      next = { ...next, hasTriggeredDustyChain: true };
      events.push({ type: 'DAOHART_PHASE_SHIFT', unitId: ally.unitId, label: 'dusty' });
    }
    if (before > BROKEN_THRESHOLD && next.daoHeart <= BROKEN_THRESHOLD) {
      next = { ...next, hasTriggeredBrokenChain: true };
      events.push({ type: 'DAOHART_PHASE_SHIFT', unitId: ally.unitId, label: 'broken' });
    }
    return next;
  });
}

export function applyDaoHeartChange(
  unit: CombatUnit,
  delta: number,
  allies: CombatUnit[],
  rngState: number,
  options: DaoHeartOptions = {},
): DaoHeartChangeResult {
  const events: GameEvent[] = [];
  let rng = rngState;
  const multiplier = options.takenMultiplier ?? 1;
  const scaledDelta = delta < 0 ? delta * multiplier : delta;
  const before = unit.daoHeart;
  let updatedUnit = shift(unit, scaledDelta);
  let updatedAllies = allies.map((ally) => ({ ...ally }));

  if (scaledDelta !== 0) {
    events.push({ type: 'DAOHART_SHIFT', unitId: unit.unitId, value: Math.round(scaledDelta) });
  }

  const crossedEnlightenment = updatedUnit.daoHeart >= ENLIGHTENMENT_THRESHOLD && before < ENLIGHTENMENT_THRESHOLD;
  if (crossedEnlightenment && !updatedUnit.lockedEnlightenmentId) {
    const picked = randomPick(rng, ENLIGHTENMENT_LIST);
    rng = picked.rngState;
    if (picked.value) {
      updatedUnit = { ...updatedUnit, lockedEnlightenmentId: picked.value.id };
      events.push({
        type: 'ENLIGHTENMENT_LOCKED',
        unitId: unit.unitId,
        label: picked.value.name,
        data: { id: picked.value.id },
      });
      // 首次锁定玄门护体：25% 最大生命护盾 + 2 回合 guard 免疫标记
      if (picked.value.flags.includes('start_shield_25')) {
        updatedUnit = {
          ...updatedUnit,
          shield: Math.round(updatedUnit.maxHp * 0.25),
          statuses: [
            ...updatedUnit.statuses,
            { id: `guard:forced_move_immune:${unit.unitId}`, kind: 'guard', remainingTurns: 2, potency: 1 },
          ],
        };
      }
    }
  }
  // 首次锁定或再次跨越 +100 均派发通明阶段事件
  if (crossedEnlightenment) {
    events.push({ type: 'DAOHART_PHASE_SHIFT', unitId: unit.unitId, label: 'enlightened' });
  }

  if (scaledDelta < 0) {
    if (before > DUSTY_THRESHOLD && updatedUnit.daoHeart <= DUSTY_THRESHOLD && !updatedUnit.hasTriggeredDustyChain) {
      updatedUnit = { ...updatedUnit, hasTriggeredDustyChain: true };
      events.push({ type: 'CORRUPTION_CHAIN', unitId: unit.unitId, value: DUSTY_CHAIN_DAMAGE });
      updatedAllies = applyChainDamageToAllies(updatedAllies, DUSTY_CHAIN_DAMAGE, events);
      events.push({ type: 'DAOHART_PHASE_SHIFT', unitId: unit.unitId, label: 'dusty' });
    }
    if (before > BROKEN_THRESHOLD && updatedUnit.daoHeart <= BROKEN_THRESHOLD && !updatedUnit.hasTriggeredBrokenChain) {
      updatedUnit = { ...updatedUnit, hasTriggeredBrokenChain: true };
      events.push({ type: 'BERSERK_CHAIN', unitId: unit.unitId, value: BROKEN_CHAIN_DAMAGE });
      updatedAllies = applyChainDamageToAllies(updatedAllies, BROKEN_CHAIN_DAMAGE, events);
      events.push({ type: 'DAOHART_PHASE_SHIFT', unitId: unit.unitId, label: 'broken' });
    }
  }

  const participants = [updatedUnit, ...updatedAllies].filter(
    (candidate) => candidate.hp > 0 && candidate.originalFaction === 'player',
  );
  const allWipedByCorruption =
    participants.length > 0 && participants.every((candidate) => candidate.daoHeart <= BROKEN_THRESHOLD);

  return { updatedUnit, updatedAllies, events, rngState: rng, allWipedByCorruption };
}

export function isEnlightenmentActive(unit: CombatUnit): boolean {
  return unit.lockedEnlightenmentId !== null && unit.daoHeart >= ENLIGHTENMENT_THRESHOLD;
}

export type DaoHeartPhaseResult = 'broken' | 'dusty' | 'clear' | 'enlightened';

export function getDaoHeartPhase(value: number): DaoHeartPhaseResult {
  if (value <= BROKEN_THRESHOLD) return 'broken';
  if (value <= DUSTY_THRESHOLD) return 'dusty';
  if (value >= ENLIGHTENMENT_THRESHOLD) return 'enlightened';
  return 'clear';
}

export function convertBerserkToEnemy(unit: CombatUnit): CombatUnit {
  if (unit.daoHeart > BROKEN_THRESHOLD) return unit;
  return { ...unit, faction: 'enemy' };
}

export function clearBerserkByAlly(unit: CombatUnit): CombatUnit {
  return {
    ...unit,
    faction: 'player',
    daoHeart: -100,
    hp: Math.max(1, Math.round(unit.maxHp * 0.1)),
    isAtDeathsDoor: false,
    lockedEnlightenmentId: null,
  };
}

export function applyDaoHeartSimple(unit: CombatUnit, delta: number): CombatUnit {
  return shift(unit, delta);
}

export function emptyDaoHeartResult(unit: CombatUnit, allies: CombatUnit[], rngState: number): DaoHeartChangeResult {
  return { updatedUnit: unit, updatedAllies: allies, events: [], rngState, allWipedByCorruption: false };
}

export type DaoHeartEngineResult = EngineResult<CombatUnit>;
