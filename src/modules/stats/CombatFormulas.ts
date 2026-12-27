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
  /** 通明暴击伤害加成（如 crit_damage_25 传 0.25），默认 0 */
  critDamageBonus?: number;
}

export function computeDamage(input: DamageInput): number {
  const resist = effectiveResistance(input.resistance, input.penetration ?? 0);
  const critMultiplier = input.crit ? CRIT_MULTIPLIER + (input.critDamageBonus ?? 0) : 1;
  const takenMultiplier = 1 + (input.damageTakenUp ?? 0);
  return Math.max(1, Math.round(input.atk * input.power * input.skillMultiplier * (1 - resist) * critMultiplier * takenMultiplier));
}

export interface ShieldAbsorbResult {
  absorbed: number;
  hpDamage: number;
  shieldAfter: number;
  shieldBroken: boolean;
}

export interface SplitShieldDamageResult {
  absorbed: number;
  hpDamage: number;
  shieldAfter: number;
  shieldBroken: boolean;
  totalDamage: number;
}

/**
 * 方案 B：伤害先以未经抗性减免的原始伤害击打护盾，击穿后的溢出部分再按有效抗性折算扣 HP。
 * shield <= 0 时直接退回 computeDamage，保证无盾场景与原公式逐点一致。
 */
export function computeSplitDamage(input: DamageInput, shield: number): SplitShieldDamageResult {
  if (shield <= 0) {
    const dmg = computeDamage(input);
    return { absorbed: 0, hpDamage: dmg, shieldAfter: 0, shieldBroken: false, totalDamage: dmg };
  }
  const resist = effectiveResistance(input.resistance, input.penetration ?? 0);
  const critMultiplier = input.crit ? CRIT_MULTIPLIER + (input.critDamageBonus ?? 0) : 1;
  const takenMultiplier = 1 + (input.damageTakenUp ?? 0);
  const rawFloat = input.atk * input.power * input.skillMultiplier * critMultiplier * takenMultiplier;
  const rawDamage = Math.max(1, Math.round(rawFloat));
  if (rawDamage < shield) {
    return { absorbed: rawDamage, hpDamage: 0, shieldAfter: shield - rawDamage, shieldBroken: false, totalDamage: rawDamage };
  }
  let hpDamage = 0;
  if (rawFloat > shield) {
    hpDamage = Math.max(1, Math.round((rawFloat - shield) * (1 - resist)));
  }
  return { absorbed: shield, hpDamage, shieldAfter: 0, shieldBroken: true, totalDamage: shield + hpDamage };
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
