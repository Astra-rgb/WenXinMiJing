import type { CombatUnit, ComputedStats, PositionSlot } from '../../core/types/common.types';
import { randomPick } from '../../core/utils/rng';
import { MONSTERS, type MonsterDef, type MonsterSkillDef, type MonsterSkillEffect } from '../../data/tables/monsters.table';
import { SKILLS, getSkillAtLevel, type SkillDef } from '../../data/tables/skills.table';

export interface EnemyIntentPreview {
  skillId: string;
  skillName: string;
  kind: 'attack' | 'defend' | 'debuff' | 'retreat' | 'stunned';
  estimatedDamage?: number;
  estimatedDaoDamage?: number;
  daoDamageOnCritOnly?: boolean;
  summary: string;
  targetSlots?: PositionSlot[];
  targetsPlayers?: boolean;
}

/** 求道心魔化身「绝尘道躯」偶数回合蓄力群攻「绝尘道威」 */
export const DAO_SEEKING_AOE_SKILL_ID = '__dao_seeking_charged_aoe__';
export const DAO_SEEKING_AOE_SKILL_NAME = '绝尘道威';
export const DAO_SEEKING_AOE_POWER = 1.15;

/** 非怪物（心魔化身）且执念为求道，偶数回合触发蓄力群攻 */
function isDaoSeekingChargedRound(unit: CombatUnit, round: number | undefined): boolean {
  if (MONSTERS[unit.sourceId]) return false;
  return Boolean(
    unit.isHeartDemonProjection
    && unit.obsessionId === 'dao_seeking'
    && typeof round === 'number'
    && round > 0
    && round % 2 === 0,
  );
}

const EFFECT_LABELS: Record<MonsterSkillEffect, string> = {
  damage: '伤害',
  slow: '减速',
  shield: '护盾',
  resist_up: '抗性提升',
  dao_heart: '道心侵蚀',
  retreat_self: '后撤',
  burn: '灼烧',
  advance_self: '前压',
  push: '击退',
  crit_dao_heart: '暴击道心损伤',
};

function isAttackTargetKind(kind: SkillDef['targetKind']): boolean {
  return kind === 'enemy' || kind === 'all_enemies' || kind === 'enemies_in_slots';
}

function isSupportTargetKind(kind: SkillDef['targetKind']): boolean {
  return kind === 'self' || kind === 'ally' || kind === 'all_allies';
}

function legalTargetsForDisciple(
  unit: CombatUnit,
  skill: SkillDef,
  allies: CombatUnit[],
  opponents: CombatUnit[],
  relaxed: boolean,
): CombatUnit[] {
  const friends = [unit, ...living(allies)]
    .filter((candidate, index, arr) => arr.findIndex((item) => item.unitId === candidate.unitId) === index);
  const foes = living(opponents);
  switch (skill.targetKind) {
    case 'self':
      return [unit];
    case 'all_allies':
      return friends;
    case 'all_enemies':
      return foes;
    case 'ally': {
      const inSlots = friends.filter((target) => skill.targetSlots.includes(target.position));
      return inSlots.length > 0 || !relaxed ? inSlots : friends;
    }
    case 'enemies_in_slots':
      return foes.filter((target) => skill.targetSlots.includes(target.position));
    case 'enemy': {
      const inSlots = foes.filter((target) => skill.targetSlots.includes(target.position));
      return inSlots.length > 0 || !relaxed ? inSlots : foes;
    }
    default:
      return [];
  }
}

interface DisciplePickResult {
  skill: SkillDef;
  targetUnitId: string;
  rngState: number;
}

function pickDiscipleTarget(
  unit: CombatUnit,
  skill: SkillDef,
  targets: CombatUnit[],
  rngState: number,
  deterministic: boolean,
): { unitId: string; rngState: number } {
  if (skill.targetKind === 'self' || skill.targetKind === 'all_allies') {
    return { unitId: unit.unitId, rngState };
  }
  if (skill.targetKind === 'all_enemies' || skill.targetKind === 'enemies_in_slots') {
    return { unitId: targets[0].unitId, rngState };
  }
  if (skill.targetKind === 'ally') {
    const sorted = targets.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    return { unitId: sorted[0].unitId, rngState };
  }
  let pool = targets;
  const taunters = pool.filter((target) => target.statuses.some((status) => status.kind === 'taunt'));
  if (taunters.length > 0) pool = taunters;
  const sorted = pool.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  if (deterministic) return { unitId: sorted[0].unitId, rngState };
  const roll = randomPick(rngState, sorted.slice(0, Math.min(2, sorted.length)));
  return { unitId: roll.value?.unitId ?? sorted[0].unitId, rngState: roll.rngState };
}

/** 魔化弟子按自身技能表、灵气、调息、站位与合法目标选技；先严格站位，空则放宽站位回退 */
function chooseDiscipleAction(
  unit: CombatUnit,
  allies: CombatUnit[],
  opponents: CombatUnit[],
  skillLevels: Record<string, number> | undefined,
  rngState: number,
  deterministic: boolean,
): DisciplePickResult | null {
  const entries = Object.keys(unit.skillCooldowns)
    .map((skillId) => ({ skill: SKILLS[skillId], level: skillLevels?.[skillId] ?? 1 }))
    .filter((entry): entry is { skill: SkillDef; level: number } => Boolean(entry.skill))
    .map((entry) => ({ skill: entry.skill, effective: getSkillAtLevel(entry.skill, entry.level) }))
    .filter((entry) => (unit.skillCooldowns[entry.skill.id] ?? 0) <= 0 && unit.ap >= entry.effective.ap);

  const buildPool = (relaxed: boolean) => entries
    .filter((entry) => relaxed || entry.skill.castSlots.includes(unit.position))
    .map((entry) => ({
      ...entry,
      targets: legalTargetsForDisciple(unit, entry.skill, allies, opponents, relaxed),
    }))
    .filter((entry) => entry.targets.length > 0);

  let pool = buildPool(false);
  if (pool.length === 0) pool = buildPool(true);
  if (pool.length === 0) return null;

  const attacks = pool
    .filter((entry) => isAttackTargetKind(entry.skill.targetKind))
    .sort((a, b) => b.effective.power - a.effective.power);
  const supports = pool.filter((entry) => isSupportTargetKind(entry.skill.targetKind));
  const chosen = attacks[0] ?? supports[0];
  if (!chosen) return null;

  // M3：嫉妒心魔化身优先锁定道心最高的弟子
  if (unit.isHeartDemonProjection && unit.obsessionId === 'envy' && isAttackTargetKind(chosen.skill.targetKind)) {
    const pool = living(chosen.targets).filter((candidate) => candidate.faction !== unit.faction);
    if (pool.length > 0) {
      const highest = pool.slice().sort((a, b) => b.daoHeart - a.daoHeart || a.hp - b.hp || a.unitId.localeCompare(b.unitId))[0];
      if (highest) return { skill: chosen.skill, targetUnitId: highest.unitId, rngState };
    }
  }

  const picked = pickDiscipleTarget(unit, chosen.skill, chosen.targets, rngState, deterministic);
  return { skill: chosen.skill, targetUnitId: picked.unitId, rngState: picked.rngState };
}

/**
 * 怪物选技唯一确定性入口：previewEnemyIntent（forNextTurn=true）与 chooseEnemyAction（forNextTurn=false）共用，
 * 保证意图预告与实际出手 100% 一致且不消耗 RNG。
 */
export function selectMonsterSkill(
  unit: CombatUnit,
  monster: MonsterDef,
  forNextTurn: boolean,
): MonsterSkillDef | null {
  const isBossEnraged = unit.hp <= unit.maxHp * 0.55
    || unit.statuses.some((status) => status.id === `boss_enrage:${unit.unitId}`);
  const usable = monster.skills.filter((skill) => {
    const cd = unit.skillCooldowns[skill.id] ?? 0;
    const available = forNextTurn ? Math.max(0, cd - 1) <= 0 : cd <= 0;
    if (!available) return false;
    if (!skill.castSlots.includes(unit.position)) return false;
    if (skill.id === 'monster_skill_fox_hide') return unit.hp < unit.maxHp * 0.4 && unit.position < 4;
    if (skill.id === 'monster_skill_earth_quake') return isBossEnraged;
    return true;
  });
  if (usable.length === 0) return null;
  const readyNow = usable.filter((skill) => (unit.skillCooldowns[skill.id] ?? 0) <= 0);
  const candidates = readyNow.length > 0 ? readyNow : usable;
  const quake = usable.find((skill) => skill.id === 'monster_skill_earth_quake');
  const hide = usable.find((skill) => skill.id === 'monster_skill_fox_hide');
  const foxFire = usable.find((skill) => skill.id === 'monster_skill_fox_fire');
  const bark = usable.find((skill) => skill.id === 'monster_skill_bark_skin');
  const claw = usable.find((skill) => skill.id === 'monster_skill_claw');
  let selected = candidates[0];
  if (quake && isBossEnraged) selected = quake;
  else if (hide && unit.hp < unit.maxHp * 0.4 && unit.position < 4) selected = hide;
  else if (foxFire) selected = foxFire;
  else if (bark && unit.position === 1 && unit.shield <= 0) selected = bark;
  else if (claw && unit.position === 1) selected = claw;
  return selected ?? null;
}

/** 确定性推导下一次敌方意图：只读技能表与单位状态，绝不消耗或依赖 RNG */
export function previewEnemyIntent(
  unit: CombatUnit,
  _opponents: CombatUnit[],
  stats?: ComputedStats,
  skillLevels?: Record<string, number>,
  round?: number,
): EnemyIntentPreview | null {
  if (unit.statuses.some((status) => status.kind === 'stun')) {
    return {
      skillId: '__stunned__',
      skillName: '眩晕跳过',
      kind: 'stunned',
      summary: '眩晕中 · 本回合无法行动',
    };
  }
  if (isDaoSeekingChargedRound(unit, round)) {
    const estimatedDamage = Math.max(1, Math.round((stats?.atk ?? 0) * DAO_SEEKING_AOE_POWER * (stats?.skillMultiplier ?? 1)));
    return {
      skillId: DAO_SEEKING_AOE_SKILL_ID,
      skillName: DAO_SEEKING_AOE_SKILL_NAME,
      kind: 'attack',
      estimatedDamage,
      summary: `绝尘道威 · 蓄力群攻 约${estimatedDamage}伤`,
      targetSlots: [1, 2, 3, 4],
      targetsPlayers: true,
    };
  }
  const monster = MONSTERS[unit.sourceId];
  if (!monster) {
    const picked = chooseDiscipleAction(unit, [], _opponents, skillLevels, 0, true);
    if (!picked) return null;
    const effective = getSkillAtLevel(picked.skill, skillLevels?.[picked.skill.id] ?? 1);
    const estimatedDamage = effective.power > 0
      ? Math.max(1, Math.round((stats?.atk ?? 0) * effective.power * (stats?.skillMultiplier ?? 1)))
      : undefined;
    const kind: EnemyIntentPreview['kind'] = effective.power > 0
      ? 'attack'
      : picked.skill.effects.some((effect) =>
          effect === 'shield' || effect === 'regen' || effect === 'heal' || effect === 'guard'
          || effect === 'resist_up' || effect === 'crit_up' || effect === 'cleanse' || effect === 'pierce')
        ? 'defend'
        : 'debuff';
    return {
      skillId: picked.skill.id,
      skillName: picked.skill.name,
      kind,
      estimatedDamage,
      summary: `${picked.skill.name}${estimatedDamage !== undefined ? ` · 约${estimatedDamage}伤` : ' · 援护'}`,
      targetSlots: isAttackTargetKind(picked.skill.targetKind) ? picked.skill.targetSlots : undefined,
      targetsPlayers: isAttackTargetKind(picked.skill.targetKind),
    };
  }
  // 预告面向下一回合：回合开始调息 -1，按 effectiveCd 判断下回合可用技能
  const selected = selectMonsterSkill(unit, monster, true);
  if (!selected) return null;

  const kind: EnemyIntentPreview['kind'] = selected.power > 0
    ? 'attack'
    : selected.effects.includes('shield') || selected.effects.includes('resist_up')
      ? 'defend'
      : selected.effects.includes('retreat_self')
        ? 'retreat'
        : 'debuff';
  const estimatedDamage = selected.power > 0
    ? Math.max(1, Math.round((stats?.atk ?? monster.atk) * selected.power))
    : undefined;
  const hasDaoHeartEffect = selected.effects.includes('dao_heart') || selected.effects.includes('crit_dao_heart');
  const estimatedDaoDamage = typeof selected.daoHeart === 'number' && selected.daoHeart < 0 && hasDaoHeartEffect
    ? Math.abs(selected.daoHeart)
    : undefined;
  const daoDamageOnCritOnly = estimatedDaoDamage === undefined
    ? undefined
    : selected.effects.includes('crit_dao_heart') && !selected.effects.includes('dao_heart');
  const parts: string[] = [];
  if (estimatedDamage !== undefined) parts.push(`约${estimatedDamage}伤`);
  for (const effect of selected.effects) {
    if (effect === 'damage') continue;
    if (effect === 'dao_heart' && estimatedDaoDamage !== undefined) {
      parts.push(`道心${selected.daoHeart}`);
    } else if (effect === 'crit_dao_heart' && estimatedDaoDamage !== undefined) {
      parts.push(`暴击道心${selected.daoHeart}`);
    } else {
      parts.push(EFFECT_LABELS[effect]);
    }
  }
  return {
    skillId: selected.id,
    skillName: selected.name,
    kind,
    estimatedDamage,
    estimatedDaoDamage,
    daoDamageOnCritOnly,
    summary: `${selected.name}${parts.length > 0 ? ` · ${parts.join(' + ')}` : ''}`,
    targetSlots: kind === 'attack' || kind === 'debuff' ? selected.targetSlots : undefined,
    targetsPlayers: kind === 'attack' || kind === 'debuff',
  };
}

export interface EnemyAction {
  unitId: string;
  skillId: string;
  targetUnitId: string;
}

export interface EnemyDecision {
  action: EnemyAction | null;
  rngState: number;
}

function living(units: CombatUnit[]): CombatUnit[] {
  return units.filter((unit) => unit.hp > 0 || unit.isAtDeathsDoor);
}

export function chooseEnemyAction(
  unit: CombatUnit,
  allies: CombatUnit[],
  opponents: CombatUnit[],
  rngState: number,
  skillLevels?: Record<string, number>,
  round?: number,
): EnemyDecision {
  let rng = rngState;

  const monster = MONSTERS[unit.sourceId];
  if (!monster) {
    if (isDaoSeekingChargedRound(unit, round)) {
      const targets = living(opponents);
      if (targets.length > 0) {
        return {
          action: { unitId: unit.unitId, skillId: DAO_SEEKING_AOE_SKILL_ID, targetUnitId: targets[0].unitId },
          rngState: rng,
        };
      }
    }
    const picked = chooseDiscipleAction(unit, allies, opponents, skillLevels, rng, false);
    if (!picked) return { action: null, rngState: rng };
    return {
      action: { unitId: unit.unitId, skillId: picked.skill.id, targetUnitId: picked.targetUnitId },
      rngState: picked.rngState,
    };
  }
  // P0-4：与 previewEnemyIntent 共用同一确定性选技函数，彻底移除随机背刺
  const selected = selectMonsterSkill(unit, monster, false);
  if (!selected) return { action: null, rngState: rng };

  const legalOpponents = living(opponents).filter((target) => selected.targetSlots.includes(target.position));
  let targetPool = legalOpponents.length > 0 ? legalOpponents : living(opponents);
  if (targetPool.length === 0) return { action: null, rngState: rng };
  // 嘲讽：候选池内存在嘲讽单位时强制锁定嘲讽者
  const taunters = targetPool.filter((target) => target.statuses.some((status) => status.kind === 'taunt'));
  if (taunters.length > 0) targetPool = taunters;

  const sorted = targetPool.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  const chosen = sorted[0] ?? targetPool[0];
  const targetRoll = randomPick(rng, sorted.slice(0, Math.min(2, sorted.length)));
  rng = targetRoll.rngState;
  const target = targetRoll.value ?? chosen;

  return {
    action: { unitId: unit.unitId, skillId: selected.id, targetUnitId: target.unitId },
    rngState: rng,
  };
}

export function enemyActors(units: CombatUnit[]): CombatUnit[] {
  return living(units).filter((unit) => unit.faction === 'enemy');
}

export function playerActors(units: CombatUnit[]): CombatUnit[] {
  return living(units).filter((unit) => unit.faction === 'player');
}
