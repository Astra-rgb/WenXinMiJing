import {
  AP_MAX,
  CRIT_DAO_HEART_GAIN,
  CRIT_DAO_HEART_LOSS,
  DEATH_DAO_HEART_TO_ALLIES,
  DEATH_DOOR_ALLY_DAO_HEART,
  DEATH_DOOR_SELF_DAO_HEART,
  KILL_ELITE_ALLY_DAO_HEART,
  KILL_ELITE_SELF_DAO_HEART,
  KILL_NORMAL_ALLY_DAO_HEART,
  KILL_NORMAL_SELF_DAO_HEART,
  MIN_COOLDOWN,
  POTION_AP_COST,
  POTION_COOLDOWN,
  SCARECROW_RECOVERY_RATIO,
  SHIELD_RATIO_CAP,
  STUN_RESIST_BONUS,
} from '../../core/constants/combat.constants';
import { CLEAR_MIASMA_CRIT_BONUS, CLEAR_MIASMA_HIT_BONUS, CLEAR_MIASMA_DAO_HEART_REDUCTION } from '../../core/constants/combat.constants';
import type {
  CombatState,
  CombatUnit,
  ComputedStats,
  GameEvent,
  PositionSlot,
  StatusInstance,
} from '../../core/types/common.types';
import { clamp } from '../../core/utils/math';
import { randomChance } from '../../core/utils/rng';
import { getItem } from '../../data/tables/items.table';
import { MONSTERS, type MonsterSkillDef } from '../../data/tables/monsters.table';
import { SKILLS, getSkillAtLevel, type SkillDef } from '../../data/tables/skills.table';
import { applyDaoHeartChange, clearBerserkByAlly } from '../disciples/DaoHeartSystem';
import { absorbShield, computeDamage, critChance, deathDoorResist, hitChance } from '../stats/CombatFormulas';
import { forceMove, refillPositions } from './PositionSystem';

export interface ExecuteResult {
  units: CombatUnit[];
  events: GameEvent[];
  rngState: number;
  droppedTreasureIds: string[];
}

interface DamageParams {
  targetId: string;
  damage: number;
  rngState: number;
  events: GameEvent[];
  units: CombatUnit[];
  stats: Record<string, ComputedStats>;
  treasureByDisciple: Record<string, string[]>;
  droppedTreasureIds: string[];
  critByEnemy: boolean;
}

function cloneUnits(units: CombatUnit[]): CombatUnit[] {
  return units.map((unit) => ({ ...unit, statuses: unit.statuses.map((status) => ({ ...status })), skillCooldowns: { ...unit.skillCooldowns }, potionCooldowns: { ...unit.potionCooldowns } }));
}

function replace(units: CombatUnit[], unit: CombatUnit): CombatUnit[] {
  return units.map((candidate) => (candidate.unitId === unit.unitId ? unit : candidate));
}

function find(units: CombatUnit[], unitId: string): CombatUnit | undefined {
  return units.find((unit) => unit.unitId === unitId);
}

function addStatus(unit: CombatUnit, status: StatusInstance): CombatUnit {
  const existing = unit.statuses.find((candidate) => candidate.id === status.id);
  if (!existing) return { ...unit, statuses: [...unit.statuses, status] };
  return {
    ...unit,
    statuses: unit.statuses.map((candidate) =>
      candidate.id === status.id
        ? { ...candidate, remainingTurns: Math.max(candidate.remainingTurns, status.remainingTurns), potency: Math.max(candidate.potency, status.potency) }
        : candidate,
    ),
  };
}

function removeStatuses(unit: CombatUnit, kinds: StatusInstance['kind'][]): CombatUnit {
  return { ...unit, statuses: unit.statuses.filter((status) => !kinds.includes(status.kind)) };
}

function defaultStats(unit: CombatUnit): ComputedStats {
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
    apMax: unit.maxAp,
  };
}

function syncDaoHeart(
  units: CombatUnit[],
  updatedUnit: CombatUnit,
  updatedAllies: CombatUnit[],
  events: GameEvent[],
): CombatUnit[] {
  let next = replace(units, updatedUnit);
  for (const ally of updatedAllies) next = replace(next, ally);
  return next;
}

function applyDamage(params: DamageParams): { units: CombatUnit[]; rngState: number; killed: boolean } {
  let units = params.units;
  let rngState = params.rngState;
  let target = find(units, params.targetId);
  if (!target) return { units, rngState, killed: false };

  const absorbed = absorbShield(target.shield, params.damage);
  if (absorbed.absorbed > 0) params.events.push({ type: 'SHIELD_ABSORB', unitId: target.unitId, value: absorbed.absorbed });
  if (absorbed.shieldBroken) params.events.push({ type: 'SHIELD_BREAK', unitId: target.unitId });
  target = { ...target, shield: absorbed.shieldAfter };

  const allies = units.filter((candidate) => candidate.faction === target!.faction && candidate.unitId !== target!.unitId && candidate.hp > 0);

  if (!target.isAtDeathsDoor && absorbed.hpDamage > 0) {
    const remaining = target.hp - absorbed.hpDamage;
    if (remaining > 0) {
      target = { ...target, hp: remaining };
    } else if (target.originalFaction === 'enemy') {
      target = { ...target, hp: 0, isAtDeathsDoor: false };
      params.events.push({ type: 'DEATH', unitId: target.unitId });
    } else {
      target = { ...target, hp: 0, isAtDeathsDoor: true };
      params.events.push({ type: 'DEATH_DOOR', unitId: target.unitId });
      const change = applyDaoHeartChange(target, DEATH_DOOR_SELF_DAO_HEART, allies, rngState);
      rngState = change.rngState;
      params.events.push(...change.events);
      target = change.updatedUnit;
      units = syncDaoHeart(units, target, change.updatedAllies, params.events);
    }
  } else if (target.isAtDeathsDoor && absorbed.hpDamage > 0 && target.faction === 'enemy' && target.originalFaction === 'player' && target.daoHeart <= -200) {
    target = clearBerserkByAlly(target);
    params.events.push({ type: 'BERSERK_CLEARED', unitId: target.unitId, label: '打醒' });
  } else if (target.isAtDeathsDoor && absorbed.hpDamage > 0) {
    const roll = randomChance(rngState, deathDoorResist(target.deathDoorResist) / 100);
    rngState = roll.rngState;
    if (roll.value) {
      target = { ...target, hp: 0 };
      params.events.push({ type: 'DEATH_DOOR_SAVE', unitId: target.unitId });
    } else {
      const targetStats = params.stats[target.unitId];
      if (targetStats?.hasScarecrow && !target.scarecrowUsedInRun) {
        target = { ...target, hp: Math.round(target.maxHp * SCARECROW_RECOVERY_RATIO), isAtDeathsDoor: false, scarecrowUsedInRun: true };
        params.events.push({ type: 'DEATH_DOOR_SAVE', unitId: target.unitId, label: '替死稻草人' });
      } else {
        target = { ...target, hp: 0, isAtDeathsDoor: false };
        params.events.push({ type: 'DEATH', unitId: target.unitId });
        const dropped = params.treasureByDisciple[target.sourceId] ?? [];
        params.droppedTreasureIds.push(...dropped);
        if (dropped.length > 0) params.events.push({ type: 'TREASURE_DROPPED', unitId: target.unitId, data: { treasureIds: dropped } });
        const change = applyDaoHeartChange(target, 0, allies, rngState);
        rngState = change.rngState;
        params.events.push({ type: 'DAOHART_SHIFT', unitId: target.unitId, value: DEATH_DAO_HEART_TO_ALLIES });
        const allyChange = applyDaoHeartChange(change.updatedUnit, 0, change.updatedAllies.map((ally) => ({ ...ally, daoHeart: ally.daoHeart + DEATH_DAO_HEART_TO_ALLIES })), rngState);
        rngState = allyChange.rngState;
        params.events.push(...allyChange.events);
        target = allyChange.updatedUnit;
        units = syncDaoHeart(units, target, allyChange.updatedAllies, params.events);
        return { units: refillPositions(replace(units, target), target.faction), rngState, killed: true };
      }
    }
  }

  if (params.damage > 0) params.events.push({ type: 'DAMAGE', unitId: target.unitId, value: params.damage });
  return { units: replace(units, target), rngState, killed: false };
}

function healUnit(units: CombatUnit[], targetId: string, amount: number, events: GameEvent[]): CombatUnit[] {
  const target = find(units, targetId);
  if (!target) return units;
  const healed = Math.min(target.maxHp, target.hp + Math.round(amount));
  events.push({ type: 'HEAL', unitId: targetId, value: healed - target.hp });
  return replace(units, { ...target, hp: healed, isAtDeathsDoor: healed > 0 ? false : target.isAtDeathsDoor });
}

function shieldUnit(units: CombatUnit[], targetId: string, ratio: number, events: GameEvent[]): CombatUnit[] {
  const target = find(units, targetId);
  if (!target) return units;
  const amount = Math.round(target.maxHp * ratio);
  const shield = Math.min(target.maxHp * SHIELD_RATIO_CAP, target.shield + amount);
  events.push({ type: 'SHIELD_GAINED', unitId: targetId, value: shield - target.shield });
  return replace(units, { ...target, shield });
}

function selectTargets(state: CombatState, caster: CombatUnit, skill: SkillDef): CombatUnit[] {
  const opposing = caster.faction === 'player' ? 'enemy' : 'player';
  if (skill.targetKind === 'self') return [caster];
  const source = skill.targetKind === 'ally' || skill.targetKind === 'all_allies' ? caster.faction : opposing;
  const pool = state.units.filter((unit) => unit.faction === source && (unit.hp > 0 || unit.isAtDeathsDoor));
  if (skill.targetKind === 'all_allies' || skill.targetKind === 'all_enemies') return pool;
  return pool.filter((unit) => skill.targetSlots.includes(unit.position));
}

function applyStatusEffects(
  units: CombatUnit[],
  caster: CombatUnit,
  targetIds: string[],
  skill: SkillDef,
  events: GameEvent[],
): CombatUnit[] {
  let next = units;
  const has = (tag: SkillDef['effects'][number]) => skill.effects.includes(tag);
  const casterStats = skill.element;

  if (has('self_advance') || has('self_retreat')) {
    const move = forceMove(next, caster.unitId, has('self_advance') ? 1 : -1);
    next = move.units;
    events.push(...move.events);
  }
  if (has('target_pull') || has('target_push')) {
    for (const targetId of targetIds) {
      const move = forceMove(next, targetId, has('target_pull') ? -1 : 1);
      next = move.units;
      events.push(...move.events);
    }
  }

  for (const targetId of targetIds) {
    let target = find(next, targetId);
    if (!target) continue;
    if (has('burn')) target = addStatus(target, { id: `burn:${targetId}:${caster.unitId}`, kind: 'burn', remainingTurns: 2, potency: Math.round(10), sourceId: caster.unitId });
    if (has('slow')) target = addStatus(target, { id: `slow:${targetId}:${caster.unitId}`, kind: 'slow', remainingTurns: 2, potency: 20, sourceId: caster.unitId });
    if (has('root')) target = addStatus(target, { id: `root:${targetId}:${caster.unitId}`, kind: 'root', remainingTurns: 2, potency: 1, sourceId: caster.unitId });
    if (has('stun') && !target.statuses.some((status) => status.kind === 'stun_resist')) {
      target = addStatus(target, { id: `stun:${targetId}:${caster.unitId}`, kind: 'stun', remainingTurns: 1, potency: 1, sourceId: caster.unitId });
      target = addStatus(target, { id: `stun_resist:${targetId}`, kind: 'stun_resist', remainingTurns: 2, potency: STUN_RESIST_BONUS });
    }
    if (has('resist_down')) target = addStatus(target, { id: `resist_down:${targetId}:${caster.unitId}`, kind: 'resist_down', remainingTurns: 2, potency: 25, sourceId: caster.unitId, element: casterStats });
    if (has('resist_up')) target = addStatus(target, { id: `resist_up:${targetId}:${caster.unitId}`, kind: 'resist_up', remainingTurns: 2, potency: 25, sourceId: caster.unitId });
    if (has('atk_down')) target = addStatus(target, { id: `atk_down:${targetId}:${caster.unitId}`, kind: 'atk_down', remainingTurns: 2, potency: 25, sourceId: caster.unitId });
    if (has('damage_taken_up')) target = addStatus(target, { id: `damage_taken_up:${targetId}:${caster.unitId}`, kind: 'damage_taken_up', remainingTurns: 2, potency: 0.15, sourceId: caster.unitId });
    if (has('heal') && skill.healRatio) next = healUnit(next, targetId, target.maxHp * skill.healRatio, events);
    if (has('shield') && skill.shieldRatio) target = addStatus(target, { id: `shield_marker:${targetId}`, kind: 'guard', remainingTurns: 1, potency: 0 });
    if (has('cleanse')) target = removeStatuses(target, ['burn', 'slow', 'root', 'stun', 'resist_down', 'atk_down']);
    if (has('taunt')) target = addStatus(target, { id: `taunt:${targetId}`, kind: 'taunt', remainingTurns: 2, potency: 1 });
    if (has('guard')) target = addStatus(target, { id: `guard:${targetId}`, kind: 'guard', remainingTurns: 2, potency: 1 });
    if (has('crit_up')) target = addStatus(target, { id: `crit_up:${targetId}:${caster.unitId}`, kind: 'crit_up', remainingTurns: 2, potency: skill.id === 'skill_metal_4' ? 30 : 20, sourceId: caster.unitId });
    if (has('pierce')) target = addStatus(target, { id: `pierce:${targetId}:${caster.unitId}`, kind: 'crit_up', remainingTurns: 2, potency: 40, sourceId: caster.unitId });
    if (has('regen')) target = addStatus(target, { id: `regen:${targetId}:${caster.unitId}`, kind: 'regen', remainingTurns: 3, potency: Math.round(target.maxHp * (skill.id === 'skill_wood_5' ? 0.15 : 0.18)), sourceId: caster.unitId });
    if (has('dao_heart') && target.faction === 'player') {
      const change = applyDaoHeartChange(target, 15, [], 0);
      events.push(...change.events);
      target = change.updatedUnit;
    }
    if (has('shield') && skill.shieldRatio && find(next, targetId)) {
      next = shieldUnit(next, targetId, skill.shieldRatio, events);
    }
    next = replace(next, target);
  }

  if (has('ap_gain')) {
    next = next.map((unit) => {
      if (unit.unitId === caster.unitId || unit.faction !== caster.faction || unit.hp <= 0) return unit;
      events.push({ type: 'AP_GAINED', unitId: unit.unitId, value: 1 });
      return { ...unit, ap: Math.min(unit.maxAp, unit.ap + 1) };
    });
  }
  return next;
}

function consumeSkillResources(unit: CombatUnit, skillId: string, effectiveAp: number, effectiveCd: number, events: GameEvent[]): CombatUnit {
  events.push({ type: 'AP_SPENT', unitId: unit.unitId, value: effectiveAp });
  events.push({ type: 'COOLDOWN_SET', unitId: unit.unitId, label: skillId, value: Math.max(MIN_COOLDOWN, effectiveCd) });
  return {
    ...unit,
    ap: Math.max(0, unit.ap - effectiveAp),
    skillCooldowns: { ...unit.skillCooldowns, [skillId]: Math.max(MIN_COOLDOWN, effectiveCd) },
  };
}

export function executeSkill(state: CombatState, casterId: string, skillId: string, targetIds: string[], rngState: number): ExecuteResult {
  const events: GameEvent[] = [];
  const droppedTreasureIds = state.droppedTreasureIds.slice();
  let units = cloneUnits(state.units);
  let caster = find(units, casterId);
  const skill = SKILLS[skillId];
  if (!caster || !skill) return { units, events, rngState, droppedTreasureIds };

  const effective = getSkillAtLevel(skill, 1);
  units = replace(units, consumeSkillResources(caster, skillId, effective.ap, effective.cd, events));
  caster = find(units, casterId)!;
  events.push({ type: 'SKILL_CAST', unitId: casterId, label: skill.name });

  let targets = targetIds.length > 0 ? targetIds : selectTargets(state, caster, skill).map((unit) => unit.unitId);
  if (targets.length === 0) targets = selectTargets(state, caster, skill).map((unit) => unit.unitId);

  const casterStats = state.stats[casterId] ?? defaultStats(caster);
  const miasmaClear = state.miasma <= 20 && caster.faction === 'player';
  const hit = hitChance(casterStats.hitRate, 0, miasmaClear ? CLEAR_MIASMA_HIT_BONUS : 0);
  const hitRoll = randomChance(rngState, hit / 100);
  rngState = hitRoll.rngState;
  if (!hitRoll.value && skill.power > 0) {
    events.push({ type: 'MISS', unitId: casterId, data: { targetIds } });
    return { units, events, rngState, droppedTreasureIds };
  }

  const pierceStatus = caster.statuses.find((status) => status.kind === 'pierce');
  const critBonus = (skill.effects.includes('crit_bonus') ? 20 : 0) + (caster.statuses.find((status) => status.kind === 'crit_up')?.potency ?? 0);
  const critRoll = randomChance(rngState, critChance(casterStats.critRate, critBonus + (miasmaClear ? CLEAR_MIASMA_CRIT_BONUS : 0)) / 100);
  rngState = critRoll.rngState;
  const isCrit = critRoll.value && skill.power > 0;
  if (isCrit) events.push({ type: 'CRIT', unitId: casterId });

  let killedAny = false;
  if (skill.power > 0) {
    for (const targetId of targets) {
      const target = find(units, targetId);
      if (!target) continue;
      const targetStats = state.stats[targetId] ?? defaultStats(target);
      const resistance = skill.element === 'metal' || skill.element === 'wood' || skill.element === 'water' || skill.element === 'fire' || skill.element === 'earth'
        ? targetStats.resistances[skill.element]
        : 0;
      const damageTakenUp = target.statuses.find((status) => status.kind === 'damage_taken_up')?.potency ?? 0;
      const damage = computeDamage({
        atk: casterStats.atk,
        power: effective.power,
        skillMultiplier: casterStats.skillMultiplier,
        resistance,
        penetration: pierceStatus?.potency ?? (skill.effects.includes('pierce') ? 35 : 0),
        crit: isCrit,
        damageTakenUp,
      });
      const result = applyDamage({ targetId, damage, rngState, events, units, stats: state.stats, treasureByDisciple: state.treasureByDisciple, droppedTreasureIds, critByEnemy: caster.faction === 'enemy' });
      units = result.units;
      rngState = result.rngState;
      killedAny = killedAny || result.killed;
    }
  }

  units = applyStatusEffects(units, caster, targets, skill, events);
  if (pierceStatus) units = replace(units, removeStatuses(find(units, casterId)!, ['pierce']));

  if (isCrit) {
    const change = applyDaoHeartChange(find(units, casterId)!, CRIT_DAO_HEART_GAIN, [], rngState);
    rngState = change.rngState;
    units = replace(units, change.updatedUnit);
    events.push(...change.events);
  }
  if (killedAny && skill.effects.includes('kill_ap')) {
    const current = find(units, casterId)!;
    units = replace(units, { ...current, ap: Math.min(AP_MAX, current.ap + 2) });
    events.push({ type: 'AP_GAINED', unitId: casterId, value: 2 });
  }

  return { units, events, rngState, droppedTreasureIds };
}

export function executePotion(state: CombatState, casterId: string, itemId: string, targetId: string, rngState: number): ExecuteResult {
  const events: GameEvent[] = [];
  const droppedTreasureIds = state.droppedTreasureIds.slice();
  let units = cloneUnits(state.units);
  const caster = find(units, casterId);
  const item = getItem(itemId);
  if (!caster || !item?.potionEffect) return { units, events, rngState, droppedTreasureIds };

  events.push({ type: 'AP_SPENT', unitId: casterId, value: POTION_AP_COST });
  events.push({ type: 'COOLDOWN_SET', unitId: casterId, label: itemId, value: POTION_COOLDOWN });
  units = replace(units, {
    ...caster,
    ap: Math.max(0, caster.ap - POTION_AP_COST),
    potionCooldowns: { ...caster.potionCooldowns, [itemId]: POTION_COOLDOWN },
  });
  events.push({ type: 'POTION_USED', unitId: casterId, targetId, label: item.name });

  let target = find(units, targetId);
  if (!target) return { units, events, rngState, droppedTreasureIds };
  if (item.potionEffect === 'heal') units = healUnit(units, targetId, target.maxHp * 0.25, events);
  if (item.potionEffect === 'clarity') {
    target = find(units, targetId)!;
    const change = applyDaoHeartChange(target, 35, [], rngState);
    rngState = change.rngState;
    units = replace(units, change.updatedUnit);
    events.push(...change.events);
  }
  if (item.potionEffect === 'purge') {
    target = find(units, targetId)!;
    units = replace(units, removeStatuses(target, ['burn', 'slow', 'root', 'stun', 'resist_down', 'atk_down', 'damage_taken_up']));
  }
  return { units, events, rngState, droppedTreasureIds };
}

export function executeMonsterSkill(
  state: CombatState,
  casterId: string,
  skill: MonsterSkillDef,
  targetId: string,
  rngState: number,
): ExecuteResult {
  const events: GameEvent[] = [];
  const droppedTreasureIds = state.droppedTreasureIds.slice();
  let units = cloneUnits(state.units);
  let caster = find(units, casterId);
  if (!caster) return { units, events, rngState, droppedTreasureIds };
  units = replace(units, consumeSkillResources(caster, skill.id, 0, skill.cd, events));
  caster = find(units, casterId)!;
  events.push({ type: 'SKILL_CAST', unitId: casterId, label: skill.name });

  const casterStats = state.stats[casterId] ?? defaultStats(caster);
  const target = find(units, targetId);
  if (!target) return { units, events, rngState, droppedTreasureIds };
  const targetStats = state.stats[targetId] ?? defaultStats(target);
  let isCrit = false;

  if (skill.power > 0) {
    const hitRoll = randomChance(rngState, hitChance(casterStats.hitRate, targetStats.evasion) / 100);
    rngState = hitRoll.rngState;
    if (!hitRoll.value) {
      events.push({ type: 'MISS', unitId: casterId, targetId });
      return { units, events, rngState, droppedTreasureIds };
    }
    const critRoll = randomChance(rngState, casterStats.critRate / 100);
    rngState = critRoll.rngState;
    isCrit = critRoll.value;
    if (isCrit) events.push({ type: 'CRIT', unitId: casterId });
    const element = skill.element === 'none' ? undefined : skill.element;
    const damage = computeDamage({
      atk: casterStats.atk,
      power: skill.power,
      skillMultiplier: casterStats.skillMultiplier,
      resistance: element ? targetStats.resistances[element] : 0,
      crit: isCrit,
    });
    const result = applyDamage({ targetId, damage, rngState, events, units, stats: state.stats, treasureByDisciple: state.treasureByDisciple, droppedTreasureIds, critByEnemy: true });
    units = result.units;
    rngState = result.rngState;
    if (isCrit && find(units, targetId)?.faction === 'player') {
      let victim = find(units, targetId)!;
      const change = applyDaoHeartChange(victim, CRIT_DAO_HEART_LOSS, [], rngState, { takenMultiplier: victimStatsMultiplier(state, victim) });
      rngState = change.rngState;
      victim = change.updatedUnit;
      units = replace(units, victim);
      events.push(...change.events);
    }
  }

  for (const effect of skill.effects) {
    if (effect === 'shield') units = shieldUnit(units, casterId, 0.25, events);
    if (effect === 'resist_up') {
      let self = find(units, casterId)!;
      self = addStatus(self, { id: `resist_up:${casterId}`, kind: 'resist_up', remainingTurns: 2, potency: 15 });
      units = replace(units, self);
    }
    if (effect === 'slow') {
      let victim = find(units, targetId);
      if (victim) {
        victim = addStatus(victim, { id: `slow:${targetId}:${casterId}`, kind: 'slow', remainingTurns: 2, potency: 20 });
        units = replace(units, victim);
      }
    }
    if (effect === 'burn') {
      let victim = find(units, targetId);
      if (victim) {
        victim = addStatus(victim, { id: `burn:${targetId}:${casterId}`, kind: 'burn', remainingTurns: 2, potency: Math.round(casterStats.atk * 0.25) });
        units = replace(units, victim);
      }
    }
    if (effect === 'dao_heart' && skill.daoHeart) {
      let victim = find(units, targetId);
      if (victim) {
        const change = applyDaoHeartChange(victim, skill.daoHeart, [], rngState, { takenMultiplier: victimStatsMultiplier(state, victim) });
        rngState = change.rngState;
        units = replace(units, change.updatedUnit);
        events.push(...change.events);
      }
    }
    if (effect === 'retreat_self' || effect === 'advance_self') {
      const move = forceMove(units, casterId, effect === 'retreat_self' ? -1 : 1);
      units = move.units;
      events.push(...move.events);
    }
    if (effect === 'push') {
      const move = forceMove(units, targetId, 2);
      units = move.units;
      events.push(...move.events);
    }
    if (effect === 'crit_dao_heart' && isCrit && skill.daoHeart) {
      let victim = find(units, targetId);
      if (victim) {
        const change = applyDaoHeartChange(victim, skill.daoHeart, [], rngState, { takenMultiplier: victimStatsMultiplier(state, victim) });
        rngState = change.rngState;
        units = replace(units, change.updatedUnit);
        events.push(...change.events);
      }
    }
  }

  return { units, events, rngState, droppedTreasureIds };
}

function victimStatsMultiplier(state: CombatState, victim: CombatUnit): number {
  const stats = state.stats[victim.unitId];
  const clearReduction = state.miasma <= 20 ? CLEAR_MIASMA_DAO_HEART_REDUCTION : 0;
  return Math.max(0, (stats?.daoHeartTakenMultiplier ?? 1) - clearReduction);
}

export function isCritVariable(_skill: MonsterSkillDef): boolean {
  return true;
}

export function monsterSkillById(monsterId: string, skillId: string): MonsterSkillDef | undefined {
  return MONSTERS[monsterId]?.skills.find((skill) => skill.id === skillId);
}

export function clampPosition(value: number): PositionSlot {
  return clamp(Math.round(value), 1, 4) as PositionSlot;
}


export function damageCombatUnit(
  state: CombatState,
  targetId: string,
  damage: number,
  rngState: number,
): ExecuteResult & { killed: boolean } {
  const events: GameEvent[] = [];
  const droppedTreasureIds = state.droppedTreasureIds.slice();
  const units = cloneUnits(state.units);
  const result = applyDamage({
    targetId,
    damage,
    rngState,
    events,
    units,
    stats: state.stats,
    treasureByDisciple: state.treasureByDisciple,
    droppedTreasureIds,
    critByEnemy: false,
  });
  return { units: result.units, events, rngState: result.rngState, droppedTreasureIds, killed: result.killed };
}
