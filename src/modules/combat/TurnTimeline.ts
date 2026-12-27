import { AP_PER_ROUND, SHIELD_TURN_DECAY_RATIO } from '../../core/constants/combat.constants';
import type { CombatUnit, ComputedStats, GameEvent, StatusInstance } from '../../core/types/common.types';
import { ENLIGHTENMENTS } from '../../data/tables/enlightenment.table';
import { isEnlightenmentActive } from '../disciples/DaoHeartSystem';
import { refillPositions } from './PositionSystem';

export interface TurnStartResult {
  units: CombatUnit[];
  events: GameEvent[];
  rngState: number;
  canAct: boolean;
}

export function buildTurnOrder(units: CombatUnit[], stats: Record<string, ComputedStats> = {}): string[] {
  return units
    .filter((unit) => unit.hp > 0 || unit.isAtDeathsDoor)
    .slice()
    .sort((a, b) => {
      const speedDiff = speedOf(b, stats[b.unitId]?.speed ?? 10) - speedOf(a, stats[a.unitId]?.speed ?? 10);
      if (speedDiff !== 0) return speedDiff;
      if (a.faction !== b.faction) return a.faction === 'player' ? -1 : 1;
      if (a.position !== b.position) return a.position - b.position;
      return a.unitId.localeCompare(b.unitId);
    })
    .map((unit) => unit.unitId);
}

function speedOf(unit: CombatUnit, baseSpeed: number): number {
  const slow = unit.statuses.find((status) => status.kind === 'slow');
  const haste = isEnlightenmentActive(unit) && Boolean(ENLIGHTENMENTS[unit.lockedEnlightenmentId ?? '']?.flags.includes('speed_25'));
  const slowMul = slow ? Math.max(0.1, 1 - slow.potency / 100) : 1;
  return baseSpeed * (haste ? 1.25 : 1) * slowMul + positionTiebreak(unit);
}

function positionTiebreak(unit: CombatUnit): number {
  return (5 - unit.position) * 0.001;
}

export function beginTurn(
  units: CombatUnit[],
  unitId: string,
  rngState: number,
  options?: { isFirstRound?: boolean },
): TurnStartResult {
  const events: GameEvent[] = [];
  let next = units.map((unit) => ({ ...unit, statuses: unit.statuses.map((status) => ({ ...status })) }));
  const index = next.findIndex((unit) => unit.unitId === unitId);
  if (index < 0) return { units: next, events, rngState, canAct: false };
  const current = next[index];

  // 首轮首次出手：初始 AP 与开局护盾已在进战时发放，跳过衰减 / CD / 回合增益，仅结算已挂状态
  if (!options?.isFirstRound) {
    if (current.shield > 0) {
      current.shield = Math.floor(current.shield * (1 - SHIELD_TURN_DECAY_RATIO));
    }

    const cooldownDelta = (value: number) => Math.max(0, value - 1);
    current.skillCooldowns = Object.fromEntries(
      Object.entries(current.skillCooldowns).map(([key, value]) => [key, cooldownDelta(value)]),
    );
    current.potionCooldowns = Object.fromEntries(
      Object.entries(current.potionCooldowns).map(([key, value]) => [key, cooldownDelta(value)]),
    );

    const buff = isEnlightenmentActive(current)
      ? ENLIGHTENMENTS[current.lockedEnlightenmentId ?? '']
      : undefined;
    let apGain = AP_PER_ROUND;
    if (buff?.flags.includes('turn_ap_1')) apGain += 1;
    current.ap = Math.min(current.maxAp, current.ap + apGain);
    events.push({ type: 'AP_GAINED', unitId, value: apGain });

    if (buff?.flags.includes('turn_heal_8')) {
      const heal = Math.round(current.maxHp * 0.08);
      current.hp = Math.min(current.maxHp, current.hp + heal);
      events.push({ type: 'HEAL', unitId, value: heal });
    }
  }

  const remaining: StatusInstance[] = [];
  let canAct = true;
  for (const status of current.statuses) {
    if (status.kind === 'burn') {
      current.hp = Math.max(0, current.hp - Math.round(status.potency));
      events.push({ type: 'STATUS_TICK', unitId, label: 'burn', value: Math.round(status.potency) });
    } else if (status.kind === 'regen') {
      current.hp = Math.min(current.maxHp, current.hp + Math.round(status.potency));
      if (current.hp > 0) current.isAtDeathsDoor = false;
      events.push({ type: 'STATUS_TICK', unitId, label: 'regen', value: Math.round(status.potency) });
    } else if (status.kind === 'stun' && canAct) {
      canAct = false;
      current.hp = current.hp;
      events.push({ type: 'STATUS_TICK', unitId, label: 'stun', value: 0 });
      const stunResist = current.statuses.find((candidate) => candidate.kind === 'stun_resist');
      if (!stunResist) {
        remaining.push({ id: `stun_resist:${unitId}:${rngState}`, kind: 'stun_resist', remainingTurns: 2, potency: 50 });
      }
    }
    status.remainingTurns -= 1;
    if (status.remainingTurns > 0) remaining.push(status);
  }
  current.statuses = remaining;

  if (current.originalFaction === 'enemy' && current.hp <= 0 && !current.isAtDeathsDoor) {
    current.statuses = [];
    events.push({ type: 'DEATH', unitId });
    canAct = false;
    next[index] = current;
    next = refillPositions(next, current.faction);
    return { units: next, events, rngState, canAct };
  }

  next[index] = current;
  return { units: next, events, rngState, canAct };
}

export function decrementCooldowns(unit: CombatUnit): CombatUnit {
  return {
    ...unit,
    skillCooldowns: Object.fromEntries(Object.entries(unit.skillCooldowns).map(([key, value]) => [key, Math.max(0, value - 1)])),
    potionCooldowns: Object.fromEntries(Object.entries(unit.potionCooldowns).map(([key, value]) => [key, Math.max(0, value - 1)])),
  };
}
