import {
  CRIT_MULTIPLIER,
  DEATH_DOOR_RESIST_MAX,
  HIT_RATE_MAX,
  HIT_RATE_MIN,
  RESISTANCE_MAX,
  RESISTANCE_MIN,
} from '../../core/constants/combat.constants';
import { clamp } from '../../core/utils/math';

export function hitChance(attackerHit: number, targetEvasion: number, bonus = 0): number {
  return clamp(attackerHit + bonus - targetEvasion, HIT_RATE_MIN, HIT_RATE_MAX);
}

export function critChance(attackerCrit: number, bonus = 0): number {
  return clamp(attackerCrit + bonus, 0, HIT_RATE_MAX);
}

export function effectiveResistance(resistance: number, penetration = 0): number {
  return clamp(resistance - penetration, RESISTANCE_MIN, RESISTANCE_MAX) / 100;
}

export interface DamageInput {
  atk: number;
  power: number;
  skillMultiplier: number;
  resistance: number;
  penetration?: number;
  crit?: boolean;
  damageTakenUp?: number;
}

export function computeDamage(input: DamageInput): number {
  const resist = effectiveResistance(input.resistance, input.penetration ?? 0);
  const critMultiplier = input.crit ? CRIT_MULTIPLIER : 1;
  const takenMultiplier = 1 + (input.damageTakenUp ?? 0);
  return Math.max(1, Math.round(input.atk * input.power * input.skillMultiplier * (1 - resist) * critMultiplier * takenMultiplier));
}

export interface ShieldAbsorbResult {
  absorbed: number;
  hpDamage: number;
  shieldAfter: number;
  shieldBroken: boolean;
}

export function absorbShield(shield: number, damage: number): ShieldAbsorbResult {
  const absorbed = Math.min(shield, damage);
  return {
    absorbed,
    hpDamage: damage - absorbed,
    shieldAfter: Math.max(0, shield - damage),
    shieldBroken: shield > 0 && damage >= shield,
  };
}

export function deathDoorResist(baseResist: number, extra = 0): number {
  return clamp(baseResist + extra, 0, DEATH_DOOR_RESIST_MAX);
}
