import { SHIELD_RATIO_CAP as REAL_SHIELD_RATIO_CAP } from '../../core/constants/combat.constants';
import type {
  CombatState,
  CombatUnit,
  ComputedStats,
  GameEvent,
} from '../../core/types/common.types';
import { randomChance } from '../../core/utils/rng';
import { SKILLS } from '../../data/tables/skills.table';
import { applyStatuses } from '../stats/AttributeAggregator';
import { applyDaoHeartChange, getDaoHeartPhase } from '../disciples/DaoHeartSystem';
import { absorbShield } from '../stats/CombatFormulas';
import { forceMove, refillPositions } from './PositionSystem';
import { resolveHeartDemonKill } from './HeartDemonSystem';

/** 通明护道替挡：护盾按护道者最大生命 18% 计 */
export const ENLIGHTENED_GUARD_SHIELD_RATIO = 0.18;
/** 通明护道替挡：分摊溢出伤害比例 40% */
export const ENLIGHTENED_GUARD_SHARE_RATIO = 0.4;
/** 通明护道替挡：护道者自身生命必须高于 40% 才会出手 */
export const ENLIGHTENED_GUARD_HP_THRESHOLD = 0.4;
/** 灵犀协击：队友暴击后的触发概率 35% */
export const ENLIGHTENED_FOLLOW_UP_CHANCE = 0.35;
/** 灵犀协击：追击伤害倍率 0.55× 灵力 */
export const ENLIGHTENED_FOLLOW_UP_RATIO = 0.55;
/** 杀念偏执：回合末追加 0.9× 灵力攻击，自身道心 -15 */
export const BLOODLUST_TURN_END_RATIO = 0.9;
export const BLOODLUST_SELF_DAO_HEART = -15;
/** 畏死偏执：生命低于 50% 后撤并获 15% 最大生命护盾，同队道心 -5 */
export const FEAR_DEATH_HP_THRESHOLD = 0.5;
export const FEAR_DEATH_SHIELD_RATIO = 0.15;
export const FEAR_DEATH_ALLY_DAO_HEART = -5;
/** 嫉妒偏执：队内有通明队友时技能伤害 +12%（在 effectiveUnitStats 中结算），回合开始自身道心 -8 */
export const ENVY_SKILL_DAMAGE_BONUS = 0.12;
export const ENVY_TURN_START_DAO_HEART = -8;
/** 求道偏执：apCost >= 2 技能伤害 +15% */
export const DAO_SEEKING_DAMAGE_BONUS = 0.15;
/** 情劫偏执：队友受伤时自身回 1 灵气、道心 -10 */
export const LOVE_TRIAL_SELF_DAO_HEART = -10;

/** 供 consistent 命名：避免魔法字符串散落 */
export const AUTONOMOUS_EVENT_LABEL = {
  guard: '护道替挡',
  followUp: '灵犀协击',
  bloodlust: '杀性难遏',
  fearDeath: '惊弓惜命',
  loveTrial: '情丝缠心',
  envy: '妒火攻心',
} as const;

const SHIELD_CAP = REAL_SHIELD_RATIO_CAP;

function isAlive(unit: CombatUnit): boolean {
  return unit.hp > 0 || unit.isAtDeathsDoor;
}

function fallbackStats(unit: CombatUnit): ComputedStats {
  return {
    maxHp: unit.maxHp,
    atk: 10,
    critRate: 5,
    hitRate: 90,
    evasion: 5,
    speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: unit.deathDoorResist,
    skillMultiplier: 1,
    daoHeartTakenMultiplier: 1,
    apBonus: 0,
    apMax: Math.max(unit.maxAp, 7),
  };
}

function unitStats(state: CombatState, unit: CombatUnit): ComputedStats {
  const base = state.stats[unit.unitId] ?? fallbackStats(unit);
  return applyStatuses(base, unit.statuses);
}

function replaceUnit(units: CombatUnit[], updated: CombatUnit): CombatUnit[] {
  return units.map((candidate) => (candidate.unitId === updated.unitId ? updated : candidate));
}

/** 对敌方目标施加一次原始伤害（心魔化身、回合末偏执追加攻击等无技能上下文场景） */
function applyRawDamage(
  state: CombatState,
  units: CombatUnit[],
  targetId: string,
  amount: number,
  events: GameEvent[],
  rngState: number,
): { units: CombatUnit[]; rngState: number; killed: boolean } {
  let next = units;
  let rng = rngState;
  const target = next.find((unit) => unit.unitId === targetId);
  if (!target || !isAlive(target) || amount <= 0) return { units: next, rngState: rng, killed: false };
  const absorbed = absorbShield(target.shield, amount);
  if (absorbed.absorbed > 0) events.push({ type: 'SHIELD_ABSORB', unitId: targetId, value: absorbed.absorbed });
  if (absorbed.shieldBroken) events.push({ type: 'SHIELD_BREAK', unitId: targetId });
  events.push({ type: 'DAMAGE', unitId: targetId, value: amount });
  if (absorbed.hpDamage <= 0) {
    next = replaceUnit(next, { ...target, shield: absorbed.shieldAfter });
    return { units: next, rngState: rng, killed: false };
  }
  const remaining = target.hp - absorbed.hpDamage;
  if (remaining > 0) {
    next = replaceUnit(next, { ...target, shield: absorbed.shieldAfter, hp: remaining });
    return { units: next, rngState: rng, killed: false };
  }
  const dead: CombatUnit = { ...target, shield: absorbed.shieldAfter, hp: 0, isAtDeathsDoor: false, statuses: [] };
  next = replaceUnit(next, dead);
  events.push({ type: 'DEATH', unitId: targetId });
  if (dead.isHeartDemonProjection) {
    const reward = resolveHeartDemonKill(next, dead, rng, events);
    next = reward.units;
    rng = reward.rngState;
  }
  next = refillPositions(next, 'enemy');
  return { units: next, rngState: rng, killed: true };
}

/**
 * 通明护道替挡：相邻 1 格我方队友即将跌入濒死，且通明护道者生命 > 40% 时，
 * 为目标施加 18% 最大生命护盾并分摊 40% 溢出伤害（护道者扣血保底 >= 1 HP）。
 */
export function tryEnlightenedGuard(
  units: CombatUnit[],
  targetId: string,
  hpDamage: number,
  events: GameEvent[],
): { units: CombatUnit[]; hpDamage: number; guarded: boolean } {
  let next = units;
  const target = next.find((unit) => unit.unitId === targetId);
  if (!target || target.faction !== 'player' || target.isHeartDemonProjection) {
    return { units: next, hpDamage, guarded: false };
  }
  if (target.isAtDeathsDoor || hpDamage <= 0 || target.hp - hpDamage > 0) {
    return { units: next, hpDamage, guarded: false };
  }
  const candidates = next
    .filter((unit) => unit.faction === 'player'
      && !unit.isHeartDemonProjection
      && unit.unitId !== target.unitId
      && isAlive(unit)
      && getDaoHeartPhase(unit.daoHeart) === 'enlightened'
      && (unit.autonomousTriggersLeft ?? 0) > 0
      && Math.abs(unit.position - target.position) === 1
      && unit.hp > unit.maxHp * ENLIGHTENED_GUARD_HP_THRESHOLD)
    .sort((a, b) => b.daoHeart - a.daoHeart || a.unitId.localeCompare(b.unitId));
  if (candidates.length === 0) return { units: next, hpDamage, guarded: false };
  const guard = candidates[0];
  const guardShield = Math.round(guard.maxHp * ENLIGHTENED_GUARD_SHIELD_RATIO);
  if (guardShield <= 0) return { units: next, hpDamage, guarded: false };

  let remainingDamage = hpDamage;
  const shieldCap = Math.round(target.maxHp * SHIELD_CAP);
  const newShield = Math.min(shieldCap, target.shield + guardShield);
  const shieldGain = newShield - target.shield;
  const absorbed = Math.min(newShield, remainingDamage);
  remainingDamage -= absorbed;
  const afterShield = newShield - absorbed;
  let share = 0;
  if (remainingDamage > target.hp) {
    const overflow = remainingDamage - target.hp;
    const rawShare = Math.max(1, Math.round(overflow * ENLIGHTENED_GUARD_SHARE_RATIO));
    share = Math.min(rawShare, Math.max(0, guard.hp - 1));
  }
  if (shieldGain > 0) {
    events.push({
      type: 'SHIELD_GAINED',
      unitId: target.unitId,
      targetId: guard.unitId,
      value: shieldGain,
      label: AUTONOMOUS_EVENT_LABEL.guard,
      data: { guardUnitId: guard.unitId, targetUnitId: target.unitId, sharedDamage: share },
    });
  }
  if (absorbed > 0) events.push({ type: 'SHIELD_ABSORB', unitId: target.unitId, value: absorbed });
  if (newShield > 0 && afterShield === 0 && absorbed > 0) events.push({ type: 'SHIELD_BREAK', unitId: target.unitId });

  let nextTarget: CombatUnit = { ...target, shield: afterShield };
  let nextGuard: CombatUnit = { ...guard };

  if (share > 0) {
    nextGuard = { ...nextGuard, hp: Math.max(1, guard.hp - share) };
    remainingDamage -= share;
    events.push({ type: 'DAMAGE', unitId: guard.unitId, value: share, label: AUTONOMOUS_EVENT_LABEL.guard });
    events.push({ type: 'STATUS_APPLIED', unitId: guard.unitId, label: 'guard_share' });
  }
  nextGuard = { ...nextGuard, autonomousTriggersLeft: Math.max(0, (guard.autonomousTriggersLeft ?? 0) - 1) };
  next = replaceUnit(next, nextTarget);
  next = replaceUnit(next, nextGuard);
  return { units: next, hpDamage: remainingDamage, guarded: true };
}

function canAttackFromPosition(unit: CombatUnit): boolean {
  const equipped = Object.keys(unit.skillCooldowns ?? {});
  if (equipped.length === 0) return unit.position <= 2;
  return equipped.some((skillId) => {
    const skill = SKILLS[skillId];
    if (!skill || skill.power <= 0) return false;
    return skill.castSlots.includes(unit.position);
  });
}

/**
 * 灵犀协击：队友非自主攻击暴击时，35% 概率由合法攻击站位上的通明队友免费追击 0.55× 灵力伤害。
 * 不耗灵气、不进调息、不二次触发协击。
 */
export function tryEnlightenedFollowUp(
  state: CombatState,
  units: CombatUnit[],
  attackerId: string,
  targetId: string,
  isCrit: boolean,
  isAutonomous: boolean,
  rngState: number,
  events: GameEvent[],
): { units: CombatUnit[]; rngState: number; triggered: boolean } {
  let rng = rngState;
  if (!isCrit || isAutonomous) return { units, rngState: rng, triggered: false };
  const attacker = units.find((unit) => unit.unitId === attackerId);
  if (!attacker || attacker.faction !== 'player' || attacker.isHeartDemonProjection) {
    return { units, rngState: rng, triggered: false };
  }
  const target = units.find((unit) => unit.unitId === targetId);
  if (!target || target.faction !== 'enemy' || !isAlive(target)) {
    return { units, rngState: rng, triggered: false };
  }
  const candidates = units
    .filter((unit) => unit.faction === 'player'
      && !unit.isHeartDemonProjection
      && unit.unitId !== attackerId
      && isAlive(unit)
      && getDaoHeartPhase(unit.daoHeart) === 'enlightened'
      && (unit.autonomousTriggersLeft ?? 0) > 0
      && canAttackFromPosition(unit))
    .sort((a, b) => b.daoHeart - a.daoHeart || a.unitId.localeCompare(b.unitId));
  if (candidates.length === 0) return { units, rngState: rng, triggered: false };
  const roll = randomChance(rng, ENLIGHTENED_FOLLOW_UP_CHANCE);
  rng = roll.rngState;
  if (!roll.value) return { units, rngState: rng, triggered: false };
  const ally = candidates[0];
  const allyStats = unitStats(state, ally);
  const damage = Math.max(1, Math.round(allyStats.atk * ENLIGHTENED_FOLLOW_UP_RATIO * allyStats.skillMultiplier));
  events.push({ type: 'SKILL_CAST', unitId: ally.unitId, label: AUTONOMOUS_EVENT_LABEL.followUp });
  const applied = applyRawDamage(state, units, targetId, damage, events, rng);
  rng = applied.rngState;
  let next = applied.units;
  const currentAlly = next.find((unit) => unit.unitId === ally.unitId);
  if (currentAlly) {
    next = replaceUnit(next, { ...currentAlly, autonomousTriggersLeft: Math.max(0, (currentAlly.autonomousTriggersLeft ?? 0) - 1) });
  }
  return { units: next, rngState: rng, triggered: true };
}

/**
 * 蒙尘回合开始偏执：仅嫉妒（队内存在通明队友时自身道心 -8）。
 * 其余执念在回合末或受击/施法时结算。
 */
export function applyDustyTurnStartObsession(
  state: CombatState,
  unitId: string,
  rngState: number,
): { units: CombatUnit[]; events: GameEvent[]; rngState: number } {
  const events: GameEvent[] = [];
  let rng = rngState;
  let units = state.units;
  const unit = units.find((candidate) => candidate.unitId === unitId);
  if (!unit || unit.faction !== 'player' || unit.isHeartDemonProjection || !isAlive(unit)) {
    return { units, events, rngState: rng };
  }
  if (getDaoHeartPhase(unit.daoHeart) !== 'dusty') return { units, events, rngState: rng };
  if (unit.obsessionId !== 'envy') return { units, events, rngState: rng };
  const hasEnlightenedAlly = units.some((candidate) => candidate.faction === 'player'
    && !candidate.isHeartDemonProjection
    && candidate.unitId !== unit.unitId
    && isAlive(candidate)
    && getDaoHeartPhase(candidate.daoHeart) === 'enlightened');
  if (!hasEnlightenedAlly) return { units, events, rngState: rng };
  const change = applyDaoHeartChange(unit, ENVY_TURN_START_DAO_HEART, [], rng);
  rng = change.rngState;
  units = replaceUnit(units, change.updatedUnit);
  events.push(...change.events.map((event) => (
    event.type === 'DAOHART_SHIFT' ? { ...event, label: AUTONOMOUS_EVENT_LABEL.envy } : event
  )));
  return { units, events, rngState: rng };
}

/**
 * 蒙尘回合末偏执：杀念（自动重击最低血敌方，自身道心 -15）与畏死（半血以下后撤 + 15% 护盾，队友道心 -5）。
 */
export function applyDustyTurnEndObsession(
  state: CombatState,
  unitId: string,
  rngState: number,
): { units: CombatUnit[]; events: GameEvent[]; rngState: number } {
  const events: GameEvent[] = [];
  let rng = rngState;
  let units = state.units;
  const unit = units.find((candidate) => candidate.unitId === unitId);
  if (!unit || unit.faction !== 'player' || unit.isHeartDemonProjection || !isAlive(unit)) {
    return { units, events, rngState: rng };
  }
  if (getDaoHeartPhase(unit.daoHeart) !== 'dusty') return { units, events, rngState: rng };
  const obsessionId = unit.obsessionId;

  if (obsessionId === 'bloodlust') {
    const foes = units
      .filter((candidate) => candidate.faction === 'enemy' && isAlive(candidate))
      .sort((a, b) => a.hp - b.hp || a.position - b.position || a.unitId.localeCompare(b.unitId));
    const victim = foes[0];
    if (victim) {
      const stats = unitStats(state, unit);
      const damage = Math.max(1, Math.round(stats.atk * BLOODLUST_TURN_END_RATIO * stats.skillMultiplier));
      events.push({ type: 'SKILL_CAST', unitId: unit.unitId, label: AUTONOMOUS_EVENT_LABEL.bloodlust });
      const applied = applyRawDamage(state, units, victim.unitId, damage, events, rng);
      units = applied.units;
      rng = applied.rngState;
    }
    const self = units.find((candidate) => candidate.unitId === unitId);
    if (self && isAlive(self)) {
      const allies = units.filter((candidate) => candidate.faction === 'player'
        && candidate.unitId !== unitId
        && isAlive(candidate));
      const change = applyDaoHeartChange(self, BLOODLUST_SELF_DAO_HEART, allies, rng);
      rng = change.rngState;
      units = replaceUnit(units, change.updatedUnit);
      for (const ally of change.updatedAllies) units = replaceUnit(units, ally);
      events.push(...change.events.map((event) => (
        event.type === 'DAOHART_SHIFT' && event.unitId === unitId
          ? { ...event, label: AUTONOMOUS_EVENT_LABEL.bloodlust }
          : event
      )));
    }
    return { units, events, rngState: rng };
  }

  if (obsessionId === 'fear_death') {
    if (unit.hp >= unit.maxHp * FEAR_DEATH_HP_THRESHOLD) return { units, events, rngState: rng };
    if (unit.position < 4) {
      const moved = forceMove(units, unitId, 1, {});
      if (moved.ok) {
        units = moved.units;
        events.push(...moved.events);
      }
    }
    const afterMove = units.find((candidate) => candidate.unitId === unitId);
    if (afterMove) {
      const shieldAmount = Math.round(afterMove.maxHp * FEAR_DEATH_SHIELD_RATIO);
      const cap = Math.round(afterMove.maxHp * SHIELD_CAP);
      const newShield = Math.min(cap, afterMove.shield + shieldAmount);
      const gain = newShield - afterMove.shield;
      if (gain > 0) {
        units = replaceUnit(units, { ...afterMove, shield: newShield });
        events.push({ type: 'SHIELD_GAINED', unitId, value: gain, label: AUTONOMOUS_EVENT_LABEL.fearDeath });
      }
    }
    const livingAllies = units.filter((candidate) => candidate.faction === 'player'
      && !candidate.isHeartDemonProjection
      && candidate.unitId !== unitId
      && isAlive(candidate));
    for (const ally of livingAllies) {
      const change = applyDaoHeartChange(ally, FEAR_DEATH_ALLY_DAO_HEART, [], rng);
      rng = change.rngState;
      units = replaceUnit(units, change.updatedUnit);
      events.push(...change.events);
    }
    return { units, events, rngState: rng };
  }

  return { units, events, rngState: rng };
}

/**
 * 情劫蒙尘偏执：存活队友受伤时，蒙尘情劫弟子自动回复 1 点灵气（每大轮限 1 次），自身道心 -10。
 */
export function applyLoveTrialReaction(
  units: CombatUnit[],
  victim: CombatUnit,
  round: number,
  rngState: number,
  events: GameEvent[],
): { units: CombatUnit[]; rngState: number } {
  let next = units;
  let rng = rngState;
  const candidates = next.filter((candidate) => candidate.faction === 'player'
    && !candidate.isHeartDemonProjection
    && candidate.unitId !== victim.unitId
    && isAlive(candidate)
    && candidate.obsessionId === 'love_trial'
    && getDaoHeartPhase(candidate.daoHeart) === 'dusty'
    && candidate.loveTrialTriggeredRound !== round)
    .sort((a, b) => a.unitId.localeCompare(b.unitId));
  for (const caster of candidates) {
    let updated: CombatUnit = {
      ...caster,
      ap: Math.min(caster.maxAp, caster.ap + 1),
      loveTrialTriggeredRound: round,
    };
    if (updated.ap > caster.ap) {
      events.push({ type: 'AP_GAINED', unitId: caster.unitId, value: updated.ap - caster.ap, label: AUTONOMOUS_EVENT_LABEL.loveTrial });
    }
    const change = applyDaoHeartChange(updated, LOVE_TRIAL_SELF_DAO_HEART, [], rng);
    rng = change.rngState;
    updated = change.updatedUnit;
    next = replaceUnit(next, updated);
    events.push(...change.events.map((event) => (
      event.type === 'DAOHART_SHIFT' && event.unitId === caster.unitId
        ? { ...event, label: AUTONOMOUS_EVENT_LABEL.loveTrial }
        : event
    )));
  }
  return { units: next, rngState: rng };
}

/** 供外部判定：单位是否处于蒙尘且拥有指定执念 */
export function isDustyObsession(unit: CombatUnit, obsessionId: string): boolean {
  if (unit.faction !== 'player' || unit.isHeartDemonProjection) return false;
  if (getDaoHeartPhase(unit.daoHeart) !== 'dusty') return false;
  return unit.obsessionId === obsessionId;
}
