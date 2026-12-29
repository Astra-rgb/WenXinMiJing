import type { CombatUnit, GameEvent, PositionSlot } from '../../core/types/common.types';
import { POSITION_SLOTS } from '../../core/constants/combat.constants';

export interface PositionResult {
  units: CombatUnit[];
  events: GameEvent[];
  ok: boolean;
}

export function findUnit(units: CombatUnit[], unitId: string): CombatUnit | undefined {
  return units.find((unit) => unit.unitId === unitId);
}

export function swapPositions(units: CombatUnit[], unitId: string, targetUnitId: string): PositionResult {
  const unit = findUnit(units, unitId);
  const target = findUnit(units, targetUnitId);
  if (!unit || !target || unit.faction !== target.faction || Math.abs(unit.position - target.position) !== 1) {
    return { units, events: [], ok: false };
  }
  const positionA = unit.position;
  const positionB = target.position;
  const next = units.map((candidate) => {
    if (candidate.unitId === unitId) return { ...candidate, position: positionB };
    if (candidate.unitId === targetUnitId) return { ...candidate, position: positionA };
    return candidate;
  });
  return {
    units: next,
    events: [{ type: 'POSITION_SWAP', unitId, targetId: targetUnitId, data: { from: positionA, to: positionB } }],
    ok: true,
  };
}

export function forceMove(
  units: CombatUnit[],
  unitId: string,
  delta: -1 | 1 | -2 | 2,
  options?: { immuneToForcedMove?: boolean },
): PositionResult {
  const unit = findUnit(units, unitId);
  if (!unit || (unit.hp <= 0 && !unit.isAtDeathsDoor)) return { units, events: [], ok: false };
  if (options?.immuneToForcedMove === true) return { units, events: [], ok: false };
  if (unit.statuses.some((status) => status.kind === 'root' || status.kind === 'guard')) {
    return { units, events: [], ok: false };
  }
  const living = units
    .filter((candidate) => candidate.faction === unit.faction && (candidate.hp > 0 || candidate.isAtDeathsDoor))
    .slice()
    .sort((a, b) => a.position - b.position);
  if (living.length <= 1) return { units, events: [], ok: false };
  const maxSlot = Math.min(4, Math.max(1, living.length));
  const destination = Math.max(1, Math.min(maxSlot, unit.position + delta)) as PositionSlot;
  if (destination === unit.position) return { units, events: [], ok: false };
  const others = living.filter((candidate) => candidate.unitId !== unitId);
  const ordered: CombatUnit[] = [];
  let otherIndex = 0;
  for (let slot = 1; slot <= maxSlot; slot += 1) {
    if (slot === destination) ordered.push(unit);
    else {
      ordered.push(others[otherIndex]);
      otherIndex += 1;
    }
  }
  const positionMap = new Map(ordered.map((candidate, index) => [candidate.unitId, (index + 1) as PositionSlot]));
  const next = units.map((candidate) => {
    const position = positionMap.get(candidate.unitId);
    return position !== undefined && position !== candidate.position ? { ...candidate, position } : candidate;
  });
  return {
    units: next,
    events: [{ type: 'FORCED_MOVE', unitId, data: { from: unit.position, to: destination } }],
    ok: true,
  };
}

export function refillPositions(units: CombatUnit[], faction: CombatUnit['faction']): CombatUnit[] {
  const alive = units
    .filter((unit) => unit.faction === faction && (unit.hp > 0 || unit.isAtDeathsDoor))
    .sort((a, b) => a.position - b.position);
  const dead = units.filter((unit) => unit.faction === faction && !(unit.hp > 0 || unit.isAtDeathsDoor));
  const other = units.filter((unit) => unit.faction !== faction);
  const refilled = alive.map((unit, index) => ({
    ...unit,
    position: POSITION_SLOTS[Math.min(index, POSITION_SLOTS.length - 1)],
  }));
  return [...refilled, ...dead, ...other];
}

export function positionAvailable(units: CombatUnit[], faction: CombatUnit['faction'], position: PositionSlot): boolean {
  return !units.some((unit) => unit.faction === faction && unit.hp > 0 && unit.position === position);
}
