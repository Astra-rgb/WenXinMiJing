import {
  AP_MAX,
  CRIT_DAO_HEART_GAIN,
  CRIT_DAO_HEART_LOSS,
  DEATH_DAO_HEART_TO_ALLIES,
  DEATH_DOOR_ALLY_DAO_HEART,
  DEATH_DOOR_SELF_DAO_HEART,
  ELEMENTS,
  KILL_ELITE_ALLY_DAO_HEART,
  KILL_ELITE_SELF_DAO_HEART,
  KILL_NORMAL_ALLY_DAO_HEART,
  KILL_NORMAL_SELF_DAO_HEART,
  MIN_COOLDOWN,
  POTION_AP_COST,
  POTION_COOLDOWN,
  RESISTANCE_MAX,
  RESISTANCE_MIN,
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
import { randomChance, randomPick } from '../../core/utils/rng';
import { getItem } from '../../data/tables/items.table';
import { MONSTERS, type MonsterSkillDef } from '../../data/tables/monsters.table';
import { SKILLS, getSkillAtLevel, isAoeSkill, type EffectiveSkill, type SkillDef } from '../../data/tables/skills.table';
import { hasTreasureFlag } from '../../data/tables/treasures.table';
import { applyDaoHeartChange, getDaoHeartPhase, isEnlightenmentActive } from '../disciples/DaoHeartSystem';
import {
  DAO_SEEKING_DAMAGE_BONUS,
  ENVY_SKILL_DAMAGE_BONUS,
  applyLoveTrialReaction,
  tryEnlightenedFollowUp,
  tryEnlightenedGuard,
} from './AutonomousBehavior';
import { DAO_SEEKING_AOE_POWER, DAO_SEEKING_AOE_SKILL_NAME } from '../enemies/EnemyAI';
import { resolveHeartDemonKill } from './HeartDemonSystem';
import { applyStatuses } from '../stats/AttributeAggregator';
import { ENLIGHTENMENTS } from '../../data/tables/enlightenment.table';
import { absorbShield, computeDamage, computeSplitDamage, critChance, deathDoorResist, effectiveResistance, hitChance, type SplitShieldDamageResult } from '../stats/CombatFormulas';
import { forceMove, refillPositions } from './PositionSystem';

export interface ExecuteResult {
  units: CombatUnit[];
  events: GameEvent[];
  rngState: number;
  droppedTreasureIds: string[];
}

/** 可被「净化」清除的负面状态集合 */
const CLEANSE_STATUS_KINDS: StatusInstance['kind'][] = ['burn', 'slow', 'root', 'stun', 'resist_down', 'atk_down'];

/** 畏死心魔化身受击后撤概率 */
export const FEAR_DEATH_PROJECTION_RETREAT_CHANCE = 0.4;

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
  /** 方案 B：调用方已用 computeSplitDamage 预结算护盾与 HP 分裂伤害时直接采用 */
  preResolvedShield?: SplitShieldDamageResult;
  /** 情劫执念按大轮限次；调用方传入当前回合数 */
  round?: number;
  /** 情劫心魔化身的 25% 伤害波及不得再次触发波及 */
  isSplash?: boolean;
  /** 伤害事件附加标签（如「情劫牵丝」） */
  damageLabel?: string;
  /** 伤害来源单位（情劫转嫁时记录心魔化身 ID，附带 targetId 与 data.sourceProjectionId） */
  damageSourceUnitId?: string;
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

function unitTraitFlags(state: CombatState, unit: CombatUnit): readonly string[] {
  return state.stats[unit.unitId]?.traitFlags ?? [];
}

function unitHasTreasureFlag(state: CombatState, unit: CombatUnit, flag: string): boolean {
  if (unit.isHeartDemonProjection) return false;
  return hasTreasureFlag(state.treasureByDisciple[unit.sourceId] ?? [], flag)
    || (state.stats[unit.unitId]?.treasureFlags ?? []).includes(flag);
}

function isTauntImmuneForcedMove(state: CombatState, unit: CombatUnit): boolean {
  return unit.statuses.some((status) => status.kind === 'taunt')
    && unitHasTreasureFlag(state, unit, 'taunt_immune_forced_move');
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

/**
 * 运行时属性：基础面板（或存档快照）先过状态结算，再叠加通明 flags 与敌方迷障环境加成。
 * 纯函数，不修改 state.stats；每次调用返回独立对象。
 */
export function effectiveUnitStats(state: CombatState, unit: CombatUnit): ComputedStats {
  const base = state.stats[unit.unitId] ?? defaultStats(unit);
  const stats = applyStatuses(base, unit.statuses);
  const traitFlags = unitTraitFlags(state, unit);
  if (traitFlags.includes('frontline_resist_12') && unit.position === 1) {
    for (const element of ELEMENTS) {
      stats.resistances[element] = clamp(stats.resistances[element] + 12, RESISTANCE_MIN, RESISTANCE_MAX);
    }
  }
  if (traitFlags.includes('frontline_atk_minus_15') && unit.position === 1) {
    stats.atk *= 0.85;
  }
  if (traitFlags.includes('low_hp_atk_25') && unit.maxHp > 0 && unit.hp / unit.maxHp < 0.35) {
    stats.atk *= 1.25;
    stats.critRate += 15;
  }
  if (isEnlightenmentActive(unit)) {
    const flags = ENLIGHTENMENTS[unit.lockedEnlightenmentId ?? '']?.flags ?? [];
    if (flags.includes('crit_15')) stats.critRate += 15;
    if (flags.includes('resist_20')) {
      for (const element of ELEMENTS) {
        stats.resistances[element] = clamp(stats.resistances[element] + 20, RESISTANCE_MIN, RESISTANCE_MAX);
      }
    }
    if (flags.includes('dao_heart_taken_minus_30')) {
      stats.daoHeartTakenMultiplier = Math.max(0, stats.daoHeartTakenMultiplier - 0.3);
    }
    if (flags.includes('atk_20')) stats.atk *= 1.2;
    if (flags.includes('hit_15')) stats.hitRate += 15;
    if (flags.includes('evasion_15')) stats.evasion += 15;
  }
  // M3：蒙尘执念偏执（嫉妒：自身灵力 +12%，不再要求队内存在通明队友）
  if (unit.faction === 'player' && !unit.isHeartDemonProjection && getDaoHeartPhase(unit.daoHeart) === 'dusty') {
    if (unit.obsessionId === 'envy') {
      stats.atk *= 1 + ENVY_SKILL_DAMAGE_BONUS;
    }
  }
  // M3：心魔化身被动（杀念更易暴击；求道免疫控制、五行抗性 -20%）
  if (unit.isHeartDemonProjection) {
    if (unit.obsessionId === 'bloodlust') stats.critRate += 20;
    if (unit.obsessionId === 'dao_seeking') {
      stats.controlResist = 1;
      for (const element of ELEMENTS) {
        stats.resistances[element] = clamp(stats.resistances[element] - 20, RESISTANCE_MIN, RESISTANCE_MAX);
      }
    }
  }
  if (unit.faction === 'enemy') {
    if (state.miasma >= 91) {
      stats.atk *= 1.15;
      stats.critRate += 15;
    } else if (state.miasma >= 71) {
      stats.atk *= 1.1;
      stats.critRate += 10;
    } else if (state.miasma >= 46) {
      stats.critRate += 5;
    }
  }
  return stats;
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

function applyDamage(params: DamageParams): { units: CombatUnit[]; rngState: number; killed: boolean; killedVictim?: CombatUnit } {
  let units = params.units;
  let rngState = params.rngState;
  let target = find(units, params.targetId);
  if (!target) return { units, rngState, killed: false };
  let killed = false;
  let killedVictim: CombatUnit | undefined;

  // M3：情劫心魔化身 —— 受击时将 25% 伤害转嫁给一名随机存活我方弟子（心魔自身减免该部分，至少承伤 1 点）
  if (
    target.isHeartDemonProjection
    && target.obsessionId === 'love_trial'
    && params.damage > 0
    && !params.isSplash
  ) {
    const alliesPool = units.filter((candidate) => candidate.faction === 'player'
      && candidate.originalFaction === 'player'
      && (candidate.hp > 0 || candidate.isAtDeathsDoor));
    if (alliesPool.length > 0 && params.damage >= 2) {
      const transfer = Math.min(params.damage - 1, Math.max(1, Math.round(params.damage * 0.25)));
      const selfDamage = params.damage - transfer;
      // 心魔自身先按减免后的伤害结算（忽略调用方预结算的护盾拆分，避免按全额扣血）
      const selfResult = applyDamage({
        ...params,
        damage: selfDamage,
        preResolvedShield: undefined,
        isSplash: true,
      });
      units = selfResult.units;
      rngState = selfResult.rngState;
      killed = selfResult.killed;
      killedVictim = selfResult.killedVictim;
      const picked = randomPick(rngState, alliesPool);
      rngState = picked.rngState;
      if (picked.value) {
        const splashResult = applyDamage({
          targetId: picked.value.unitId,
          damage: transfer,
          rngState,
          events: params.events,
          units,
          stats: params.stats,
          treasureByDisciple: params.treasureByDisciple,
          droppedTreasureIds: params.droppedTreasureIds,
          critByEnemy: params.critByEnemy,
          round: params.round,
          isSplash: true,
          damageLabel: '情劫牵丝',
          damageSourceUnitId: target.unitId,
        });
        units = splashResult.units;
        rngState = splashResult.rngState;
      }
      return { units, rngState, killed, killedVictim };
    }
  }

  const absorbed = params.preResolvedShield ?? absorbShield(target.shield, params.damage);
  if (absorbed.absorbed > 0) params.events.push({ type: 'SHIELD_ABSORB', unitId: target.unitId, value: absorbed.absorbed });
  if (absorbed.shieldBroken) params.events.push({ type: 'SHIELD_BREAK', unitId: target.unitId });
  target = { ...target, shield: absorbed.shieldAfter };
  let hpDamage = absorbed.hpDamage;

  // M3：情劫蒙尘偏执（存活队友受伤 → 自身回 1 灵气且道心 -10，每大轮限 1 次）
  if (hpDamage > 0 && target.faction === 'player' && !target.isHeartDemonProjection && !params.isSplash) {
    const reaction = applyLoveTrialReaction(units, target, params.round ?? 0, rngState, params.events);
    units = reaction.units;
    rngState = reaction.rngState;
    target = find(units, params.targetId) ?? target;
  }
  // M3：通明护道替挡（相邻队友濒死前由通明护道者直接替承本次致命伤害，受护方免伤）
  let guardedFull = false;
  if (hpDamage > 0 && target.faction === 'player' && !params.isSplash) {
    units = replace(units, target);
    const guarded = tryEnlightenedGuard(units, params.targetId, hpDamage, params.events);
    if (guarded.guarded) {
      units = guarded.units;
      target = find(units, params.targetId) ?? target;
      hpDamage = guarded.hpDamage;
      if (hpDamage === 0) guardedFull = true;
    }
  }

  const allies = units.filter((candidate) => candidate.faction === target!.faction && candidate.unitId !== target!.unitId && candidate.hp > 0);

  if (!target.isAtDeathsDoor && hpDamage > 0) {
    const remaining = target.hp - hpDamage;
    if (remaining > 0) {
      target = { ...target, hp: remaining };
    } else if (target.originalFaction === 'enemy') {
      killedVictim = target;
      target = { ...target, hp: 0, isAtDeathsDoor: false, statuses: [] };
      params.events.push({ type: 'DEATH', unitId: target.unitId });
      killed = true;
      units = replace(units, target);
      // M3：击杀心魔化身 → 本体 +50 道心、+2 灵气，不动任何负面性格
      if (target.isHeartDemonProjection) {
        const reward = resolveHeartDemonKill(units, target, rngState, params.events);
        units = reward.units;
        rngState = reward.rngState;
      }
    } else {
      target = { ...target, hp: 0, isAtDeathsDoor: true };
      params.events.push({ type: 'DEATH_DOOR', unitId: target.unitId });
      const change = applyDaoHeartChange(target, DEATH_DOOR_SELF_DAO_HEART, allies, rngState);
      rngState = change.rngState;
      params.events.push(...change.events);
      target = change.updatedUnit;
      units = syncDaoHeart(units, target, change.updatedAllies, params.events);
      // P0-3：首次濒死自身 -40 后，每个存活我方队友连带 -15 并走完整连锁
      if (target.faction === 'player') {
        const deathDoorAllies = units.filter(
          (candidate) => candidate.faction === 'player' && candidate.unitId !== target!.unitId && (candidate.hp > 0 || candidate.isAtDeathsDoor),
        );
        for (const ally of deathDoorAllies) {
          const allyChange = applyDaoHeartChange(ally, DEATH_DOOR_ALLY_DAO_HEART, [], rngState);
          rngState = allyChange.rngState;
          params.events.push(...allyChange.events);
          units = replace(units, allyChange.updatedUnit);
        }
      }
    }
  } else if (target.isAtDeathsDoor && hpDamage > 0) {
    const roll = randomChance(rngState, deathDoorResist(target.deathDoorResist) / 100);
    rngState = roll.rngState;
    if (roll.value) {
      target = { ...target, hp: 0 };
      params.events.push({ type: 'DEATH_DOOR_SAVE', unitId: target.unitId });
    } else {
      const targetStats = params.stats[target.unitId];
      if (targetStats?.hasScarecrow && !target.scarecrowUsedInRun) {
        target = { ...target, hp: Math.round(target.maxHp * SCARECROW_RECOVERY_RATIO), isAtDeathsDoor: false, scarecrowUsedInRun: true };
        params.events.push({ type: 'DEATH_DOOR_SAVE', unitId: target.unitId, label: '替命草人' });
      } else {
        killedVictim = target;
        target = { ...target, hp: 0, isAtDeathsDoor: false, ...(target.faction === 'enemy' ? { statuses: [] } : {}) };
        if (params.damage > 0) {
          params.events.push({
            type: 'DAMAGE',
            unitId: target.unitId,
            value: params.damage,
            ...(params.damageLabel ? { label: params.damageLabel } : {}),
            ...(params.damageSourceUnitId ? {
              targetId: params.damageSourceUnitId,
              data: { sourceProjectionId: params.damageSourceUnitId },
            } : {}),
          });
        }
        params.events.push({ type: 'DEATH', unitId: target.unitId });
        const dropped = params.treasureByDisciple[target.sourceId] ?? [];
        params.droppedTreasureIds.push(...dropped);
        if (dropped.length > 0) params.events.push({ type: 'TREASURE_DROPPED', unitId: target.unitId, data: { treasureIds: dropped } });
        const change = applyDaoHeartChange(target, 0, allies, rngState);
        rngState = change.rngState;
        const allyDaoHeartDelta = (params.stats[target.unitId]?.traitFlags ?? []).includes('death_extra_ally_dao_heart_30')
          ? DEATH_DAO_HEART_TO_ALLIES - 30
          : DEATH_DAO_HEART_TO_ALLIES;
        params.events.push({ type: 'DAOHART_SHIFT', unitId: target.unitId, value: allyDaoHeartDelta });
        // P0-3：逐个对存活队友施加阵亡牵连并同步连锁，避免直接改写裸值绕过连锁事件
        let updatedUnit = change.updatedUnit;
        let updatedAllies = change.updatedAllies;
        params.events.push(...change.events);
        const livingAllies = updatedAllies.filter((ally) => ally.hp > 0 && ally.faction === 'player');
        for (const ally of livingAllies) {
          const allyChange = applyDaoHeartChange(ally, allyDaoHeartDelta, [], rngState);
          rngState = allyChange.rngState;
          params.events.push(...allyChange.events);
          updatedAllies = updatedAllies.map((candidate) => (candidate.unitId === ally.unitId ? allyChange.updatedUnit : candidate));
        }
        units = syncDaoHeart(units, updatedUnit, updatedAllies, params.events);
        return { units: refillPositions(replace(units, updatedUnit), updatedUnit.faction), rngState, killed: true, killedVictim };
      }
    }
  }

  if (params.damage > 0 && !guardedFull) {
    params.events.push({
      type: 'DAMAGE',
      unitId: target.unitId,
      value: params.damage,
      ...(params.damageLabel ? { label: params.damageLabel } : {}),
      ...(params.damageSourceUnitId ? {
        targetId: params.damageSourceUnitId,
        data: { sourceProjectionId: params.damageSourceUnitId },
      } : {}),
    });
  }

  // M3：畏死心魔化身 —— 惊魂护身：受击时有概率后撤 1 格
  if (
    params.damage > 0
    && !killed
    && !params.isSplash
    && target.isHeartDemonProjection
    && target.obsessionId === 'fear_death'
    && target.position < 4
  ) {
    units = replace(units, target);
    const retreatRoll = randomChance(rngState, FEAR_DEATH_PROJECTION_RETREAT_CHANCE);
    rngState = retreatRoll.rngState;
    if (retreatRoll.value) {
      const moved = forceMove(units, target.unitId, 1, {});
      if (moved.ok) {
        units = moved.units;
        params.events.push(...moved.events.map((event) => (
          event.type === 'FORCED_MOVE' ? { ...event, label: '惊魂护身' } : event
        )));
        target = find(units, target.unitId) ?? target;
      }
    }
  }

  // 精英 Boss 二阶段「狂猿怒相」：首次被打至 <= 50% 生命且存活时触发一次
  const monsterDef = MONSTERS[target.sourceId];
  const enrageId = `boss_enrage:${target.unitId}`;
  if (
    monsterDef?.elite === true
    && target.hp > 0
    && target.hp <= target.maxHp * 0.5
    && !target.statuses.some((status) => status.id === enrageId)
  ) {
    units = replace(units, target);
    units = shieldUnit(units, target.unitId, Math.round(target.maxHp * 0.25), params.events);
    let enraged = find(units, target.unitId);
    if (enraged) {
      enraged = addStatus(enraged, { id: enrageId, kind: 'atk_up', remainingTurns: 99, potency: 25 });
      enraged = addStatus(enraged, { id: `boss_resist:${target.unitId}`, kind: 'resist_up', remainingTurns: 2, potency: 20 });
      units = replace(units, enraged);
    }
    params.events.push({ type: 'STATUS_APPLIED', unitId: target.unitId, label: 'atk_up' });
    params.events.push({ type: 'STATUS_APPLIED', unitId: target.unitId, label: 'resist_up' });
    for (const player of units.filter((unit) => unit.originalFaction === 'player' && (unit.hp > 0 || unit.isAtDeathsDoor))) {
      const change = applyDaoHeartChange(player, -15, [], rngState);
      rngState = change.rngState;
      units = replace(units, change.updatedUnit);
      params.events.push(...change.events);
    }
    return { units, rngState, killed: false };
  }

  const nextUnits = replace(units, target);
  return { units: killed ? refillPositions(nextUnits, target.faction) : nextUnits, rngState, killed, killedVictim };
}

function healUnit(units: CombatUnit[], targetId: string, amount: number, events: GameEvent[]): CombatUnit[] {
  const target = find(units, targetId);
  if (!target) return units;
  let finalAmount = amount;
  if (isEnlightenmentActive(target)) {
    const flags = ENLIGHTENMENTS[target.lockedEnlightenmentId ?? '']?.flags ?? [];
    if (flags.includes('heal_bonus_20')) finalAmount *= 1.2;
  }
  const healed = Math.min(target.maxHp, target.hp + Math.round(finalAmount));
  events.push({ type: 'HEAL', unitId: targetId, value: healed - target.hp });
  return replace(units, { ...target, hp: healed, isAtDeathsDoor: healed > 0 ? false : target.isAtDeathsDoor });
}

function shieldUnit(units: CombatUnit[], targetId: string, amount: number, events: GameEvent[]): CombatUnit[] {
  const target = find(units, targetId);
  if (!target) return units;
  // M3 求道蒙尘偏执：执理偏锋，自身无法获得护盾
  if (target.faction === 'player'
    && !target.isHeartDemonProjection
    && target.obsessionId === 'dao_seeking'
    && getDaoHeartPhase(target.daoHeart) === 'dusty') {
    events.push({ type: 'STATUS_TICK', unitId: targetId, label: '求道偏执·无法获盾' });
    return units;
  }
  const shield = Math.min(target.maxHp * SHIELD_RATIO_CAP, target.shield + Math.round(amount));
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
  state: CombatState,
  units: CombatUnit[],
  caster: CombatUnit,
  casterStats: ComputedStats,
  targetIds: string[],
  skill: SkillDef,
  effective: EffectiveSkill,
  events: GameEvent[],
  rngState: number,
): { units: CombatUnit[]; rngState: number } {
  let next = units;
  let rng = rngState;
  const has = (tag: SkillDef['effects'][number]) => skill.effects.includes(tag);
  const skillElement = skill.element;
  const casterTraitFlags = unitTraitFlags(state, caster);
  const casterHasTreasure = (flag: string): boolean => unitHasTreasureFlag(state, caster, flag);
  const healMultiplier = (casterTraitFlags.includes('heal_bonus_18') ? 1.18 : 1) * (casterStats.healMultiplier ?? 1);
  let controlRefunded = false;
  const cleansedTargets = new Set<string>();
  // 敌向技能携带 heal/shield 时，治疗/护盾对象回施法者，且只施加一次（不按敌人数重复）
  const benefitSelf = skill.targetKind === 'enemy' || skill.targetKind === 'all_enemies' || skill.targetKind === 'enemies_in_slots';
  const controlledFor = (targetUnit: CombatUnit): boolean => {
    // M3 求道心魔化身：绝尘道躯，免疫控制
    if (targetUnit.isHeartDemonProjection && targetUnit.obsessionId === 'dao_seeking') return false;
    const resist = clamp(effectiveUnitStats(state, targetUnit).controlResist ?? 0, 0, 0.9);
    const finalChance = clamp(effective.controlChance * (1 - resist), 0, 1);
    if (finalChance <= 0) return false;
    if (finalChance >= 1) return true;
    const roll = randomChance(rng, finalChance);
    rng = roll.rngState;
    return roll.value;
  };
  const cleanseFirstDebuff = (targetId: string): void => {
    if (!casterHasTreasure('heal_cleanse') || cleansedTargets.has(targetId)) return;
    const current = find(next, targetId);
    if (!current || current.faction !== caster.faction) return;
    const first = current.statuses.find((status) => CLEANSE_STATUS_KINDS.includes(status.kind));
    if (!first) return;
    cleansedTargets.add(targetId);
    next = replace(next, { ...current, statuses: current.statuses.filter((status) => status.id !== first.id) });
    events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'cleanse' });
  };
  const markControlRefund = (isFriendly: boolean): void => {
    if (!isFriendly && casterHasTreasure('control_ap_refund')) controlRefunded = true;
  };

  if (has('self_advance') || has('self_retreat')) {
    const move = forceMove(next, caster.unitId, has('self_advance') ? -1 : 1, {
      immuneToForcedMove: isTauntImmuneForcedMove(state, caster),
    });
    next = move.units;
    events.push(...move.events);
  }
  if (has('target_pull') || has('target_push')) {
    const aliveTargetIds = targetIds.filter((targetId) => {
      const target = find(next, targetId);
      return target && (target.hp > 0 || target.isAtDeathsDoor);
    });
    for (const targetId of aliveTargetIds) {
      const target = find(next, targetId);
      if (!target) continue;
      const move = forceMove(next, targetId, has('target_pull') ? -1 : 1, {
        immuneToForcedMove: isTauntImmuneForcedMove(state, target),
      });
      next = move.units;
      events.push(...move.events);
    }
  }

  for (const targetId of targetIds) {
    let target = find(next, targetId);
    if (!target) continue;
    // 已阵亡的敌方单位不再承接后续状态，避免残留过期状态回到尸体上
    if (target.faction === 'enemy' && target.hp <= 0 && !target.isAtDeathsDoor) continue;
    const isFriendly = target.faction === caster.faction;
    if (has('burn')) {
      const fireResist = effectiveResistance(effectiveUnitStats(state, target).resistances.fire, 0);
      const burnAmount = Math.max(1, Math.round(casterStats.atk * (effective.burnRatio || 0.45) * casterStats.skillMultiplier * (1 - fireResist)));
      target = addStatus(target, { id: `burn:${targetId}:${caster.unitId}`, kind: 'burn', remainingTurns: 2, potency: burnAmount, sourceId: caster.unitId });
      if (!isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'burn' });
      if (casterHasTreasure('burn_double_chance')) {
        const extra = randomChance(rng, 0.35);
        rng = extra.rngState;
        if (extra.value) {
          target = addStatus(target, { id: `burn_extra:${targetId}:${caster.unitId}`, kind: 'burn', remainingTurns: 2, potency: burnAmount, sourceId: caster.unitId });
          events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'burn' });
        }
      }
    }
    if (has('slow') && controlledFor(target)) {
      target = addStatus(target, { id: `slow:${targetId}:${caster.unitId}`, kind: 'slow', remainingTurns: 2, potency: 20, sourceId: caster.unitId });
      if (!isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'slow' });
      markControlRefund(isFriendly);
    }
    if (has('root') && controlledFor(target)) {
      target = addStatus(target, { id: `root:${targetId}:${caster.unitId}`, kind: 'root', remainingTurns: 2, potency: 1, sourceId: caster.unitId });
      if (!isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'root' });
      markControlRefund(isFriendly);
    }
    if (has('stun') && controlledFor(target) && !target.statuses.some((status) => status.kind === 'stun_resist')) {
      target = addStatus(target, { id: `stun:${targetId}:${caster.unitId}`, kind: 'stun', remainingTurns: 1, potency: 1, sourceId: caster.unitId });
      target = addStatus(target, { id: `stun_resist:${targetId}`, kind: 'stun_resist', remainingTurns: 2, potency: STUN_RESIST_BONUS });
      if (!isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'stun' });
      markControlRefund(isFriendly);
    }
    if (has('resist_down')) {
      target = addStatus(target, { id: `resist_down:${targetId}:${caster.unitId}`, kind: 'resist_down', remainingTurns: 2, potency: 25, sourceId: caster.unitId, element: skillElement });
      if (!isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'resist_down' });
    }
    if (has('resist_up')) {
      target = addStatus(target, { id: `resist_up:${skill.id}:${targetId}:${caster.unitId}`, kind: 'resist_up', remainingTurns: 2, potency: 15, sourceId: caster.unitId });
      if (isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'resist_up' });
    }
    if (has('atk_down')) {
      target = addStatus(target, { id: `atk_down:${targetId}:${caster.unitId}`, kind: 'atk_down', remainingTurns: 2, potency: 25, sourceId: caster.unitId });
      if (!isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'atk_down' });
    }
    if (has('damage_taken_up')) {
      target = addStatus(target, { id: `damage_taken_up:${targetId}:${caster.unitId}`, kind: 'damage_taken_up', remainingTurns: 2, potency: 0.15, sourceId: caster.unitId });
      if (!isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'damage_taken_up' });
    }
    if (has('cleanse')) {
      const hadDebuff = target.statuses.some((status) => CLEANSE_STATUS_KINDS.includes(status.kind));
      target = removeStatuses(target, CLEANSE_STATUS_KINDS);
      if (isFriendly && hadDebuff) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'cleanse' });
    }
    if (has('taunt')) {
      target = addStatus(target, { id: `taunt:${targetId}`, kind: 'taunt', remainingTurns: 2, potency: 1 });
      if (isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'taunt' });
    }
    if (has('guard')) {
      target = addStatus(target, { id: `guard:${targetId}`, kind: 'guard', remainingTurns: 2, potency: 1 });
      if (isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'guard' });
    }
    if (has('crit_up')) {
      target = addStatus(target, { id: `crit_up:${skill.id}:${targetId}:${caster.unitId}`, kind: 'crit_up', remainingTurns: 2, potency: skill.id === 'skill_metal_4' ? 30 : 20, sourceId: caster.unitId });
      if (isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'crit_up' });
    }
    if (has('pierce')) {
      target = addStatus(target, { id: `pierce:${targetId}:${caster.unitId}`, kind: 'pierce', remainingTurns: 2, potency: 40, sourceId: caster.unitId });
      if (isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'pierce' });
    }
    if (has('regen')) {
      const regenRatio = effective.regenRatio > 0 ? effective.regenRatio : (skill.id === 'skill_wood_5' ? 0.8 : 0.95);
      const regenAmount = Math.max(1, Math.round(casterStats.atk * regenRatio * casterStats.skillMultiplier * healMultiplier));
      target = addStatus(target, {
        id: `regen:${targetId}:${caster.unitId}`,
        kind: 'regen',
        remainingTurns: casterHasTreasure('regen_duration_plus1') ? 4 : 3,
        potency: regenAmount,
        sourceId: caster.unitId,
      });
      if (isFriendly) events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'regen' });
    }
    if (has('dao_heart') && target.faction === 'player') {
      const change = applyDaoHeartChange(target, 15, [], rng);
      rng = change.rngState;
      events.push(...change.events);
      target = change.updatedUnit;
    }
    // 顺序铁律：先把累积的状态变更写回 next，再施加 heal/shield，避免旧 target 覆写 hp/shield。
    next = replace(next, target);
    if (!benefitSelf && has('heal') && effective.healRatio > 0 && find(next, targetId)) {
      const healAmount = Math.max(1, Math.round(casterStats.atk * effective.healRatio * casterStats.skillMultiplier * healMultiplier));
      next = healUnit(next, targetId, healAmount, events);
    }
    if (!benefitSelf && has('shield') && effective.shieldRatio > 0 && find(next, targetId)) {
      const shieldAmount = Math.max(1, Math.round(casterStats.atk * effective.shieldRatio * casterStats.skillMultiplier));
      next = shieldUnit(next, targetId, shieldAmount, events);
    }
    if (isFriendly && (has('heal') || has('regen'))) cleanseFirstDebuff(targetId);
  }

  if (benefitSelf && (has('heal') || has('shield')) && find(next, caster.unitId)) {
    let self = find(next, caster.unitId)!;
    if (has('heal') && effective.healRatio > 0) {
      const healAmount = Math.max(1, Math.round(casterStats.atk * effective.healRatio * casterStats.skillMultiplier * healMultiplier));
      next = healUnit(next, self.unitId, healAmount, events);
      self = find(next, caster.unitId)!;
    }
    if (has('shield') && effective.shieldRatio > 0) {
      const shieldAmount = Math.max(1, Math.round(casterStats.atk * effective.shieldRatio * casterStats.skillMultiplier));
      next = shieldUnit(next, self.unitId, shieldAmount, events);
    }
    if (has('heal')) cleanseFirstDebuff(caster.unitId);
  }

  if (controlRefunded) {
    const current = find(next, caster.unitId);
    if (current && (current.hp > 0 || current.isAtDeathsDoor)) {
      next = replace(next, { ...current, ap: Math.min(current.maxAp, current.ap + 1) });
      events.push({ type: 'AP_GAINED', unitId: caster.unitId, value: 1, label: 'control_ap_refund' });
    }
  }

  if (has('ap_gain')) {
    next = next.map((unit) => {
      if (unit.unitId === caster.unitId || unit.faction !== caster.faction || (unit.hp <= 0 && !unit.isAtDeathsDoor)) return unit;
      events.push({ type: 'AP_GAINED', unitId: unit.unitId, value: 1, label: 'ap_gain' });
      return { ...unit, ap: Math.min(unit.maxAp, unit.ap + 1) };
    });
  }
  return { units: next, rngState: rng };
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

export function executeSkill(
  state: CombatState,
  casterId: string,
  skillId: string,
  targetIds: string[],
  rngState: number,
  options: { isAutonomous?: boolean } = {},
): ExecuteResult {
  const isAutonomous = options.isAutonomous === true;
  const events: GameEvent[] = [];
  const droppedTreasureIds = state.droppedTreasureIds.slice();
  let units = cloneUnits(state.units);
  let caster = find(units, casterId);
  const skill = SKILLS[skillId];
  if (!caster || !skill) return { units, events, rngState, droppedTreasureIds };

  const casterEnlightened = isEnlightenmentActive(caster);
  const casterFlags = casterEnlightened ? (ENLIGHTENMENTS[caster.lockedEnlightenmentId ?? '']?.flags ?? []) : [];
  const casterTraitFlags = unitTraitFlags(state, caster);
  const skillLevel = state.skillLevelsByUnit?.[casterId]?.[skillId] ?? 1;
  let effective = getSkillAtLevel(skill, skillLevel);
  if (casterTraitFlags.includes('skill_damage_10')) {
    effective = { ...effective, power: effective.power * 0.9 };
  }
  // M3：求道蒙尘偏执（apCost >= 2 技能伤害 +15%）与贪婪心魔化身（本击灵力 +15%）
  if (caster.faction === 'player'
    && !caster.isHeartDemonProjection
    && caster.obsessionId === 'dao_seeking'
    && getDaoHeartPhase(caster.daoHeart) === 'dusty'
    && effective.ap >= 2) {
    effective = { ...effective, power: effective.power * (1 + DAO_SEEKING_DAMAGE_BONUS) };
  }
  if (caster.isHeartDemonProjection && caster.obsessionId === 'greed' && effective.power > 0) {
    effective = { ...effective, power: effective.power * 1.15 };
  }
  const finalCd = casterFlags.includes('cd_minus_1') ? Math.max(MIN_COOLDOWN, effective.cd - 1) : effective.cd;
  units = replace(units, consumeSkillResources(caster, skillId, effective.ap, finalCd, events));
  caster = find(units, casterId)!;
  events.push({ type: 'SKILL_CAST', unitId: casterId, label: skill.name });

  // 自身技能强制锁定施法者；AOE 群攻强制按全部存活目标结算；单体技能校验阵营合法性
  let targets: string[];
  if (skill.targetKind === 'self') {
    targets = [caster.unitId];
  } else if (isAoeSkill(skill)) {
    targets = selectTargets(state, caster, skill).map((unit) => unit.unitId);
  } else {
    const expectedFaction = skill.targetKind === 'ally' ? caster.faction : (caster.faction === 'player' ? 'enemy' : 'player');
    const filtered = targetIds.filter((id) => find(units, id)?.faction === expectedFaction);
    targets = filtered.length > 0 ? filtered : selectTargets(state, caster, skill).map((unit) => unit.unitId);
  }

  const casterStats = effectiveUnitStats(state, caster);
  const miasmaClear = state.miasma <= 20 && caster.faction === 'player';
  const pierceStatus = caster.statuses.find((status) => status.kind === 'pierce');

  // 逐目标命中判定：仅命中目标承受伤害与敌向负面状态
  const hitTargetIds: string[] = [];
  if (skill.power > 0) {
    for (const targetId of targets) {
      const target = find(units, targetId);
      if (!target) continue;
      const targetStats = effectiveUnitStats(state, target);
      const hit = hitChance(casterStats.hitRate, targetStats.evasion, miasmaClear ? CLEAR_MIASMA_HIT_BONUS : 0);
      const hitRoll = randomChance(rngState, hit / 100);
      rngState = hitRoll.rngState;
      if (hitRoll.value) hitTargetIds.push(targetId);
      else events.push({ type: 'MISS', unitId: casterId, targetId });
    }
    if (hitTargetIds.length === 0) return { units, events, rngState, droppedTreasureIds };
  } else {
    hitTargetIds.push(...targets);
  }

  // 命中判定完成后才掷暴击：全员闪避时绝不派发 CRIT 事件
  let isCrit = false;
  if (skill.power > 0 && hitTargetIds.length > 0) {
    // crit_up 已由 applyStatuses 计入 casterStats.critRate，此处严禁重复叠加
    const critBonus = skill.effects.includes('crit_bonus') ? 20 : 0;
    const critRoll = randomChance(rngState, critChance(casterStats.critRate, critBonus + (miasmaClear ? CLEAR_MIASMA_CRIT_BONUS : 0)) / 100);
    rngState = critRoll.rngState;
    isCrit = critRoll.value;
    if (isCrit) events.push({ type: 'CRIT', unitId: casterId });
  }
  let critDamageBonus = 0;
  if (isCrit) {
    if (casterFlags.includes('crit_damage_25')) critDamageBonus += 0.25;
    if (casterTraitFlags.includes('crit_damage_25')) critDamageBonus += 0.25;
  }

  let killedAny = false;
  const killedVictims: CombatUnit[] = [];
  if (skill.power > 0) {
    for (const targetId of hitTargetIds) {
      const target = find(units, targetId);
      if (!target) continue;
      const targetStats = effectiveUnitStats(state, target);
      const resistance = skill.element === 'metal' || skill.element === 'wood' || skill.element === 'water' || skill.element === 'fire' || skill.element === 'earth'
        ? targetStats.resistances[skill.element]
        : 0;
      const damageTakenUp = target.statuses.find((status) => status.kind === 'damage_taken_up')?.potency ?? 0;
      // M3 杀念心魔化身：自身承受伤害 +15%
      const projectionVulnerability = target.isHeartDemonProjection && target.obsessionId === 'bloodlust' ? 1.15 : 1;
      const split = computeSplitDamage({
        atk: casterStats.atk,
        power: effective.power * projectionVulnerability,
        skillMultiplier: casterStats.skillMultiplier,
        resistance,
        penetration: (pierceStatus?.potency ?? (skill.effects.includes('pierce') ? 35 : 0))
          + (skill.element === 'metal' && unitHasTreasureFlag(state, caster, 'metal_pierce_20') ? 20 : 0),
        crit: isCrit,
        damageTakenUp,
        critDamageBonus,
      }, target.shield);
      const result = applyDamage({ targetId, damage: split.totalDamage, preResolvedShield: split, rngState, events, units, stats: state.stats, treasureByDisciple: state.treasureByDisciple, droppedTreasureIds, critByEnemy: caster.faction === 'enemy', round: state.round });
      units = result.units;
      rngState = result.rngState;
      killedAny = killedAny || result.killed;
      if (result.killedVictim) killedVictims.push(result.killedVictim);
      // M3：心魔化身命中被动（贪婪窃灵、杀念易伤、嫉妒夺心）
      if (caster.isHeartDemonProjection) {
        if (caster.obsessionId === 'greed') {
          const hitUnit = find(units, targetId);
          if (hitUnit && hitUnit.faction === 'player' && (hitUnit.hp > 0 || hitUnit.isAtDeathsDoor) && hitUnit.ap > 0) {
            units = replace(units, { ...hitUnit, ap: Math.max(0, hitUnit.ap - 1) });
            events.push({ type: 'AP_SPENT', unitId: hitUnit.unitId, value: 1, label: '噬灵贪相' });
            const casterNow = find(units, caster.unitId);
            if (casterNow && (casterNow.hp > 0 || casterNow.isAtDeathsDoor) && casterNow.ap < casterNow.maxAp) {
              units = replace(units, { ...casterNow, ap: Math.min(casterNow.maxAp, casterNow.ap + 1) });
              events.push({ type: 'AP_GAINED', unitId: casterNow.unitId, value: 1, label: '噬灵贪相' });
            }
          }
        }
        if (caster.obsessionId === 'bloodlust') {
          const hitUnit = find(units, targetId);
          if (hitUnit && (hitUnit.hp > 0 || hitUnit.isAtDeathsDoor)) {
            units = replace(units, addStatus(hitUnit, {
              id: `damage_taken_up:${hitUnit.unitId}:${caster.unitId}`,
              kind: 'damage_taken_up',
              remainingTurns: 2,
              potency: 0.15,
              sourceId: caster.unitId,
            }));
            events.push({ type: 'STATUS_APPLIED', unitId: hitUnit.unitId, label: 'damage_taken_up' });
          }
        }
        if (caster.obsessionId === 'envy') {
          const hitUnit = find(units, targetId);
          if (hitUnit && hitUnit.faction === 'player' && (hitUnit.hp > 0 || hitUnit.isAtDeathsDoor)) {
            const envyChange = applyDaoHeartChange(hitUnit, -15, livingPlayerAllies(units, hitUnit), rngState, { takenMultiplier: victimStatsMultiplier(state, hitUnit) });
            rngState = envyChange.rngState;
            units = syncDaoHeart(units, envyChange.updatedUnit, envyChange.updatedAllies, events);
            events.push(...envyChange.events.map((event) => (
              event.type === 'DAOHART_SHIFT' && event.unitId === hitUnit.unitId
                ? { ...event, label: '妒影夺心' }
                : event
            )));
          }
        }
      }
    }
  }

  // 引火焚身：引爆目标身上已有灼烧并清除全部 burn
  if (skill.effects.includes('ignite')) {
    for (const targetId of hitTargetIds) {
      const victim = find(units, targetId);
      if (!victim) continue;
      const burns = victim.statuses.filter((status) => status.kind === 'burn');
      if (burns.length === 0) continue;
      const detonate = Math.max(1, burns.reduce((sum, status) => sum + Math.round(status.potency) * Math.max(1, status.remainingTurns), 0));
      const result = applyDamage({ targetId, damage: detonate, rngState, events, units, stats: state.stats, treasureByDisciple: state.treasureByDisciple, droppedTreasureIds, critByEnemy: caster.faction === 'enemy', round: state.round });
      units = result.units;
      rngState = result.rngState;
      killedAny = killedAny || result.killed;
      if (result.killedVictim) killedVictims.push(result.killedVictim);
      const after = find(units, targetId);
      if (after) units = replace(units, removeStatuses(after, ['burn']));
    }
  }

  const statusResult = applyStatusEffects(state, units, caster, casterStats, hitTargetIds, skill, effective, events, rngState);
  units = statusResult.units;
  rngState = statusResult.rngState;
  if (pierceStatus && skill.power > 0) units = replace(units, removeStatuses(find(units, casterId)!, ['pierce']));

  // P0-3：玩家方击杀原敌方单位（含直接伤害与 ignite 引爆）通过完整 applyDaoHeartChange 结算回道心
  if (killedVictims.length > 0 && caster.faction === 'player') {
    for (const victim of killedVictims) {
      if (victim.originalFaction !== 'enemy') continue;
      const elite = Boolean(MONSTERS[victim.sourceId]?.elite);
      const selfDelta = elite ? KILL_ELITE_SELF_DAO_HEART : KILL_NORMAL_SELF_DAO_HEART;
      const allyDelta = elite ? KILL_ELITE_ALLY_DAO_HEART : KILL_NORMAL_ALLY_DAO_HEART;
      const currentCaster = find(units, casterId);
      if (currentCaster && currentCaster.faction === 'player' && (currentCaster.hp > 0 || currentCaster.isAtDeathsDoor)) {
        const selfChange = applyDaoHeartChange(currentCaster, selfDelta, [], rngState);
        rngState = selfChange.rngState;
        units = replace(units, selfChange.updatedUnit);
        events.push(...selfChange.events);
      }
      const livingAllies = units.filter(
        (candidate) => candidate.faction === 'player' && candidate.unitId !== casterId && (candidate.hp > 0 || candidate.isAtDeathsDoor),
      );
      for (const ally of livingAllies) {
        const allyChange = applyDaoHeartChange(ally, allyDelta, [], rngState);
        rngState = allyChange.rngState;
        units = replace(units, allyChange.updatedUnit);
        events.push(...allyChange.events);
      }
    }
  }

  // M3：通明灵犀协击（队友非自主攻击暴击后 35% 概率免费追击 0.55× 灵力）
  if (isCrit && hitTargetIds.length > 0) {
    const followTarget = hitTargetIds.find((id) => {
      const candidate = find(units, id);
      return Boolean(candidate && candidate.faction === 'enemy' && (candidate.hp > 0 || candidate.isAtDeathsDoor));
    });
    if (followTarget) {
      const follow = tryEnlightenedFollowUp(state, units, casterId, followTarget, isCrit, isAutonomous, rngState, events);
      units = follow.units;
      rngState = follow.rngState;
    }
  }

  if (isCrit && hitTargetIds.length > 0 && casterTraitFlags.includes('crit_heal_6')) {
    const current = find(units, casterId);
    if (current) {
      const healAmount = Math.max(1, Math.round(current.maxHp * 0.06));
      const healed = Math.min(current.maxHp, current.hp + healAmount);
      events.push({ type: 'HEAL', unitId: casterId, value: healed - current.hp });
      units = replace(units, { ...current, hp: healed, isAtDeathsDoor: healed > 0 ? false : current.isAtDeathsDoor });
    }
  }
  if (isCrit) {
    const change = applyDaoHeartChange(find(units, casterId)!, CRIT_DAO_HEART_GAIN, [], rngState);
    rngState = change.rngState;
    units = replace(units, change.updatedUnit);
    events.push(...change.events);
  }
  if (killedAny) {
    let apGain = skill.effects.includes('kill_ap') ? 2 : 0;
    if (casterFlags.includes('kill_ap_1')) apGain += 1;
    if (apGain > 0) {
      const current = find(units, casterId)!;
      units = replace(units, { ...current, ap: Math.min(Math.max(AP_MAX, current.maxAp), current.ap + apGain) });
      events.push({ type: 'AP_GAINED', unitId: casterId, value: apGain });
    }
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
    units = replace(units, removeStatuses(target, CLEANSE_STATUS_KINDS));
    events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'cleanse' });
  }
  return { units, events, rngState, droppedTreasureIds };
}

/** 怪物技能扣道心时连带连锁的其他存活我方队友（不含受击者本人） */
function livingPlayerAllies(units: CombatUnit[], victim: CombatUnit): CombatUnit[] {
  if (victim.faction !== 'player') return [];
  return units.filter(
    (candidate) => candidate.faction === 'player'
      && candidate.unitId !== victim.unitId
      && (candidate.hp > 0 || candidate.isAtDeathsDoor),
  );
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

  const casterStats = effectiveUnitStats(state, caster);
  const isMultiTarget = skill.id === 'monster_skill_earth_quake';
  if (isMultiTarget) {
    let rng = rngState;
    // 施法者自身增益/位移每技能只结算一次（全体压制技不随目标数重复）
    for (const effect of skill.effects) {
      if (effect === 'shield') units = shieldUnit(units, casterId, Math.round(caster.maxHp * 0.25), events);
      if (effect === 'resist_up') {
        const self = find(units, casterId);
        if (self) {
          units = replace(units, addStatus(self, { id: `resist_up:${casterId}`, kind: 'resist_up', remainingTurns: 2, potency: 15 }));
          events.push({ type: 'STATUS_APPLIED', unitId: casterId, label: 'resist_up' });
        }
      }
      if (effect === 'retreat_self' || effect === 'advance_self') {
        const move = forceMove(units, casterId, effect === 'retreat_self' ? 1 : -1, {
          immuneToForcedMove: isTauntImmuneForcedMove(state, caster),
        });
        units = move.units;
        events.push(...move.events);
      }
    }
    const livingOpponents = units
      .filter((unit) => unit.faction !== caster.faction && (unit.hp > 0 || unit.isAtDeathsDoor))
      .sort((a, b) => a.position - b.position || a.unitId.localeCompare(b.unitId));
    const slotOpponents = livingOpponents.filter((unit) => skill.targetSlots.includes(unit.position));
    const targets = slotOpponents.length > 0 ? slotOpponents : livingOpponents;
    for (const targetUnit of targets) {
      const currentTarget = find(units, targetUnit.unitId);
      if (!currentTarget) continue;
      let isCrit = false;
      if (skill.power > 0) {
        const targetStats = effectiveUnitStats(state, currentTarget);
        const hitRoll = randomChance(rng, hitChance(casterStats.hitRate, targetStats.evasion) / 100);
        rng = hitRoll.rngState;
        if (!hitRoll.value) {
          events.push({ type: 'MISS', unitId: casterId, targetId: currentTarget.unitId });
          continue;
        }
        const critRoll = randomChance(rng, casterStats.critRate / 100);
        rng = critRoll.rngState;
        isCrit = critRoll.value;
        if (isCrit) events.push({ type: 'CRIT', unitId: casterId });
        const element = skill.element === 'none' ? undefined : skill.element;
        const split = computeSplitDamage({
          atk: casterStats.atk,
          power: skill.power,
          skillMultiplier: casterStats.skillMultiplier,
          resistance: element ? targetStats.resistances[element] : 0,
          penetration: casterStats.penetration ?? 0,
          crit: isCrit,
        }, currentTarget.shield);
        const result = applyDamage({
          targetId: currentTarget.unitId,
          damage: split.totalDamage,
          preResolvedShield: split,
          rngState: rng,
          events,
          units,
          stats: state.stats,
          treasureByDisciple: state.treasureByDisciple,
          droppedTreasureIds,
          critByEnemy: true,
          round: state.round,
        });
        units = result.units;
        rng = result.rngState;
        const after = find(units, currentTarget.unitId);
        if (isCrit && after?.faction === 'player') {
          const change = applyDaoHeartChange(after, CRIT_DAO_HEART_LOSS, livingPlayerAllies(units, after), rng, { takenMultiplier: victimStatsMultiplier(state, after) });
          rng = change.rngState;
          units = syncDaoHeart(units, change.updatedUnit, change.updatedAllies, events);
          events.push(...change.events);
        }
      }
      for (const effect of skill.effects) {
        const victim = find(units, currentTarget.unitId);
        if (!victim) continue;
        if (effect === 'slow') {
          units = replace(units, addStatus(victim, { id: `slow:${currentTarget.unitId}:${casterId}`, kind: 'slow', remainingTurns: 2, potency: 20 }));
          events.push({ type: 'STATUS_APPLIED', unitId: currentTarget.unitId, label: 'slow' });
        }
        if (effect === 'burn') {
          const fireResist = effectiveResistance(effectiveUnitStats(state, victim).resistances.fire, casterStats.penetration ?? 0);
          const burnPotency = Math.max(1, Math.round(casterStats.atk * 0.25 * (1 - fireResist)));
          units = replace(units, addStatus(victim, { id: `burn:${currentTarget.unitId}:${casterId}`, kind: 'burn', remainingTurns: 2, potency: burnPotency }));
          events.push({ type: 'STATUS_APPLIED', unitId: currentTarget.unitId, label: 'burn' });
        }
        if (effect === 'dao_heart' && skill.daoHeart) {
          const change = applyDaoHeartChange(victim, skill.daoHeart, livingPlayerAllies(units, victim), rng, { takenMultiplier: victimStatsMultiplier(state, victim) });
          rng = change.rngState;
          units = syncDaoHeart(units, change.updatedUnit, change.updatedAllies, events);
          events.push(...change.events);
        }
        if (effect === 'push') {
          const move = forceMove(units, currentTarget.unitId, 2, {
            immuneToForcedMove: isTauntImmuneForcedMove(state, currentTarget),
          });
          units = move.units;
          events.push(...move.events);
        }
        if (effect === 'crit_dao_heart' && isCrit && skill.daoHeart) {
          const change = applyDaoHeartChange(victim, skill.daoHeart, livingPlayerAllies(units, victim), rng, { takenMultiplier: victimStatsMultiplier(state, victim) });
          rng = change.rngState;
          units = syncDaoHeart(units, change.updatedUnit, change.updatedAllies, events);
          events.push(...change.events);
        }
      }
    }
    return { units, events, rngState: rng, droppedTreasureIds };
  }
  const target = find(units, targetId);
  if (!target) return { units, events, rngState, droppedTreasureIds };
  const targetStats = effectiveUnitStats(state, target);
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
    const split = computeSplitDamage({
      atk: casterStats.atk,
      power: skill.power,
      skillMultiplier: casterStats.skillMultiplier,
      resistance: element ? targetStats.resistances[element] : 0,
      penetration: casterStats.penetration ?? 0,
      crit: isCrit,
    }, target.shield);
    const result = applyDamage({ targetId, damage: split.totalDamage, preResolvedShield: split, rngState, events, units, stats: state.stats, treasureByDisciple: state.treasureByDisciple, droppedTreasureIds, critByEnemy: true, round: state.round });
    units = result.units;
    rngState = result.rngState;
    if (isCrit && find(units, targetId)?.faction === 'player') {
      let victim = find(units, targetId)!;
      const change = applyDaoHeartChange(victim, CRIT_DAO_HEART_LOSS, livingPlayerAllies(units, victim), rngState, { takenMultiplier: victimStatsMultiplier(state, victim) });
      rngState = change.rngState;
      victim = change.updatedUnit;
      units = syncDaoHeart(units, victim, change.updatedAllies, events);
      events.push(...change.events);
    }
  }

  for (const effect of skill.effects) {
    if (effect === 'shield') units = shieldUnit(units, casterId, Math.round(caster.maxHp * 0.25), events);
    if (effect === 'resist_up') {
      let self = find(units, casterId)!;
      self = addStatus(self, { id: `resist_up:${casterId}`, kind: 'resist_up', remainingTurns: 2, potency: 15 });
      units = replace(units, self);
      events.push({ type: 'STATUS_APPLIED', unitId: casterId, label: 'resist_up' });
    }
    if (effect === 'slow') {
      let victim = find(units, targetId);
      if (victim) {
        victim = addStatus(victim, { id: `slow:${targetId}:${casterId}`, kind: 'slow', remainingTurns: 2, potency: 20 });
        units = replace(units, victim);
        events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'slow' });
      }
    }
    if (effect === 'burn') {
      let victim = find(units, targetId);
      if (victim) {
        const fireResist = effectiveResistance(effectiveUnitStats(state, victim).resistances.fire, casterStats.penetration ?? 0);
        const burnPotency = Math.max(1, Math.round(casterStats.atk * 0.25 * (1 - fireResist)));
        victim = addStatus(victim, { id: `burn:${targetId}:${casterId}`, kind: 'burn', remainingTurns: 2, potency: burnPotency });
        units = replace(units, victim);
        events.push({ type: 'STATUS_APPLIED', unitId: targetId, label: 'burn' });
      }
    }
    if (effect === 'dao_heart' && skill.daoHeart) {
      let victim = find(units, targetId);
      if (victim) {
        const change = applyDaoHeartChange(victim, skill.daoHeart, livingPlayerAllies(units, victim), rngState, { takenMultiplier: victimStatsMultiplier(state, victim) });
        rngState = change.rngState;
        units = syncDaoHeart(units, change.updatedUnit, change.updatedAllies, events);
        events.push(...change.events);
      }
    }
    if (effect === 'retreat_self' || effect === 'advance_self') {
      const move = forceMove(units, casterId, effect === 'retreat_self' ? 1 : -1, {
        immuneToForcedMove: isTauntImmuneForcedMove(state, caster),
      });
      units = move.units;
      events.push(...move.events);
    }
    if (effect === 'push') {
      const move = forceMove(units, targetId, 2, {
        immuneToForcedMove: isTauntImmuneForcedMove(state, target),
      });
      units = move.units;
      events.push(...move.events);
    }
    if (effect === 'crit_dao_heart' && isCrit && skill.daoHeart) {
      let victim = find(units, targetId);
      if (victim) {
        const change = applyDaoHeartChange(victim, skill.daoHeart, livingPlayerAllies(units, victim), rngState, { takenMultiplier: victimStatsMultiplier(state, victim) });
        rngState = change.rngState;
        units = syncDaoHeart(units, change.updatedUnit, change.updatedAllies, events);
        events.push(...change.events);
      }
    }
  }

  return { units, events, rngState, droppedTreasureIds };
}

function victimStatsMultiplier(state: CombatState, victim: CombatUnit): number {
  const stats = effectiveUnitStats(state, victim);
  const clearReduction = state.miasma <= 20 ? CLEAR_MIASMA_DAO_HEART_REDUCTION : 0;
  return Math.max(0, stats.daoHeartTakenMultiplier - clearReduction);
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
    round: state.round,
  });
  return { units: result.units, events, rngState: result.rngState, droppedTreasureIds, killed: result.killed };
}

/**
 * 求道心魔化身「绝尘道躯」偶数回合蓄力群攻「绝尘道威」：
 * 对全部存活我方弟子（按站位升序）逐个判定命中 / 暴击 / 五行抗性 / 护盾并结算伤害；
 * 暴击且目标存活时按 CRIT_DAO_HEART_LOSS 扣道心损耗；不消耗灵气与冷却。
 */
export function executeDaoSeekingChargedAoe(
  state: CombatState,
  casterId: string,
  rngState: number,
): ExecuteResult {
  const events: GameEvent[] = [];
  const droppedTreasureIds = state.droppedTreasureIds.slice();
  let units = cloneUnits(state.units);
  let rng = rngState;
  const caster = find(units, casterId);
  if (!caster) return { units, events, rngState: rng, droppedTreasureIds };
  events.push({ type: 'SKILL_CAST', unitId: casterId, label: DAO_SEEKING_AOE_SKILL_NAME });
  const casterStats = effectiveUnitStats(state, caster);
  const attackElement = caster.element === 'metal' || caster.element === 'wood' || caster.element === 'water'
    || caster.element === 'fire' || caster.element === 'earth'
    ? caster.element
    : undefined;
  const targets = units
    .filter((unit) => unit.faction === 'player' && (unit.hp > 0 || unit.isAtDeathsDoor))
    .sort((a, b) => a.position - b.position || a.unitId.localeCompare(b.unitId));
  for (const targetUnit of targets) {
    const currentTarget = find(units, targetUnit.unitId);
    if (!currentTarget || (currentTarget.hp <= 0 && !currentTarget.isAtDeathsDoor)) continue;
    const targetStats = effectiveUnitStats(state, currentTarget);
    const hitRoll = randomChance(rng, hitChance(casterStats.hitRate, targetStats.evasion) / 100);
    rng = hitRoll.rngState;
    if (!hitRoll.value) {
      events.push({ type: 'MISS', unitId: casterId, targetId: currentTarget.unitId });
      continue;
    }
    const critRoll = randomChance(rng, casterStats.critRate / 100);
    rng = critRoll.rngState;
    const isCrit = critRoll.value;
    if (isCrit) events.push({ type: 'CRIT', unitId: casterId });
    const resistance = attackElement ? targetStats.resistances[attackElement] : 0;
    const damageTakenUp = currentTarget.statuses.find((status) => status.kind === 'damage_taken_up')?.potency ?? 0;
    const split = computeSplitDamage({
      atk: casterStats.atk,
      power: DAO_SEEKING_AOE_POWER,
      skillMultiplier: casterStats.skillMultiplier,
      resistance,
      penetration: casterStats.penetration ?? 0,
      crit: isCrit,
      damageTakenUp,
    }, currentTarget.shield);
    const result = applyDamage({
      targetId: currentTarget.unitId,
      damage: split.totalDamage,
      preResolvedShield: split,
      rngState: rng,
      events,
      units,
      stats: state.stats,
      treasureByDisciple: state.treasureByDisciple,
      droppedTreasureIds,
      critByEnemy: true,
      round: state.round,
    });
    units = result.units;
    rng = result.rngState;
    const after = find(units, currentTarget.unitId);
    if (isCrit && after && after.faction === 'player' && (after.hp > 0 || after.isAtDeathsDoor)) {
      const change = applyDaoHeartChange(after, CRIT_DAO_HEART_LOSS, livingPlayerAllies(units, after), rng, {
        takenMultiplier: victimStatsMultiplier(state, after),
      });
      rng = change.rngState;
      units = syncDaoHeart(units, change.updatedUnit, change.updatedAllies, events);
      events.push(...change.events);
    }
  }
  return { units, events, rngState: rng, droppedTreasureIds };
}
