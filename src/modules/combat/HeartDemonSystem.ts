import {
  AP_INITIAL,
  DAO_HEART_MAX,
  DAO_HEART_MIN,
  SHIELD_RATIO_CAP,
} from '../../core/constants/combat.constants';
import type {
  CombatState,
  CombatUnit,
  ComputedStats,
  GameEvent,
  PositionSlot,
} from '../../core/types/common.types';
import { clamp } from '../../core/utils/math';
import { randomInt } from '../../core/utils/rng';
import { resolveDiscipleObsession } from '../../data/tables/obsessions.table';
import { applyDaoHeartChange } from '../disciples/DaoHeartSystem';

/** 敌方存活单位上限：心魔投影同样占用敌方 4 人上限 */
export const MAX_HEART_DEMON_ENEMIES = 4;

const SLOT_POOL: readonly PositionSlot[] = [1, 2, 3, 4];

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

function pickInheritedSkills(
  owner: CombatUnit,
  ownerSkillLevels: Record<string, number>,
  rngState: number,
): { skillIds: string[]; rngState: number } {
  const equipped = Object.keys(owner.skillCooldowns ?? {});
  const pool = equipped.length > 0 ? equipped.slice() : Object.keys(ownerSkillLevels).slice();
  let rng = rngState;
  const picked: string[] = [];
  const limit = Math.min(2, pool.length);
  for (let index = 0; index < limit; index += 1) {
    const roll = randomInt(rng, 0, pool.length - 1);
    rng = roll.rngState;
    const chosen = pool.splice(roll.value, 1)[0];
    if (chosen) picked.push(chosen);
  }
  return { skillIds: picked, rngState: rng };
}

/** 具象单名弟子的心魔投影：继承本体 55% 生命、70% 灵力、全额速度与 2 个已装配技能 */
export function buildHeartDemonProjection(
  owner: CombatUnit,
  ownerStats: ComputedStats,
  position: PositionSlot,
  ownerSkillLevels: Record<string, number>,
  rngState: number,
): { unit: CombatUnit; stats: ComputedStats; skillLevels: Record<string, number>; rngState: number } {
  const picked = pickInheritedSkills(owner, ownerSkillLevels, rngState);
  const inherited = picked.skillIds;
  const maxHp = Math.max(40, Math.round(owner.maxHp * 0.55));
  const atk = Math.round(ownerStats.atk * 0.7 * 100) / 100;
  const maxAp = Math.max(owner.maxAp, 7);
  const apBonus = ownerStats.apBonus ?? 0;
  const skillLevels: Record<string, number> = {};
  for (const skillId of inherited) skillLevels[skillId] = ownerSkillLevels[skillId] ?? 1;
  const obsessionId = owner.obsessionId ?? resolveDiscipleObsession({ id: owner.sourceId, obsessionId: owner.obsessionId });
  const unit: CombatUnit = {
    unitId: `enemy:heart_demon:${owner.unitId}`,
    sourceId: owner.sourceId,
    faction: 'enemy',
    originalFaction: 'enemy',
    position,
    element: owner.element,
    spiritRootValue: owner.spiritRootValue,
    hp: maxHp,
    maxHp,
    deathDoorResist: owner.deathDoorResist,
    shield: 0,
    isAtDeathsDoor: false,
    ap: AP_INITIAL + apBonus,
    maxAp,
    skillCooldowns: Object.fromEntries(inherited.map((skillId) => [skillId, 0])),
    potionCooldowns: {},
    daoHeart: owner.daoHeart,
    lockedEnlightenmentId: null,
    hasTriggeredDustyChain: true,
    hasTriggeredBrokenChain: true,
    scarecrowUsedInRun: false,
    statuses: [],
    obsessionId,
    isHeartDemonProjection: true,
    projectionOwnerUnitId: owner.unitId,
    hasSpawnedHeartDemon: false,
    autonomousTriggersLeft: 0,
  };
  const stats: ComputedStats = {
    maxHp,
    atk,
    critRate: ownerStats.critRate,
    hitRate: ownerStats.hitRate,
    evasion: ownerStats.evasion,
    speed: ownerStats.speed,
    resistances: { ...ownerStats.resistances },
    deathDoorResist: ownerStats.deathDoorResist,
    skillMultiplier: ownerStats.skillMultiplier,
    daoHeartTakenMultiplier: 1,
    apBonus: 0,
    apMax: Math.max(owner.maxAp, 7),
  };
  return { unit, stats, skillLevels, rngState: picked.rngState };
}

function isAlive(unit: CombatUnit): boolean {
  return unit.hp > 0 || unit.isAtDeathsDoor;
}

/**
 * 战斗中同步心魔投影：本场尚未具象且道心 <= -200 的存活弟子，在敌方空位剥离具象投影。
 * 敌方存活单位达到 4 人时不再新增；每名弟子每场至多具象 1 次（hasSpawnedHeartDemon）。
 */
export function syncHeartDemonProjections(
  state: CombatState,
  rngState: number,
): { state: CombatState; events: GameEvent[]; rngState: number } {
  const events: GameEvent[] = [];
  let rng = rngState;
  let units = state.units.map((unit) => ({ ...unit }));
  const stats: Record<string, ComputedStats> = { ...state.stats };
  const skillLevelsByUnit: Record<string, Record<string, number>> = { ...state.skillLevelsByUnit };
  let changed = false;

  const ownerIds = state.units
    .filter((unit) => unit.originalFaction === 'player' && !unit.isHeartDemonProjection && unit.faction === 'player')
    .map((unit) => unit.unitId);

  for (const ownerId of ownerIds) {
    const owner = units.find((candidate) => candidate.unitId === ownerId);
    if (!owner || !isAlive(owner)) continue;
    if (owner.daoHeart > -200) continue;
    if (owner.hasSpawnedHeartDemon) continue;
    const livingEnemies = units.filter((unit) => unit.faction === 'enemy' && isAlive(unit));
    if (livingEnemies.length >= MAX_HEART_DEMON_ENEMIES) continue;
    const occupied = new Set(livingEnemies.map((unit) => unit.position));
    const freeSlot = SLOT_POOL.find((slot) => !occupied.has(slot));
    if (!freeSlot) continue;

    const ownerStats = stats[owner.unitId] ?? fallbackStats(owner);
    const ownerLevels = skillLevelsByUnit[owner.unitId] ?? {};
    const built = buildHeartDemonProjection(owner, ownerStats, freeSlot, ownerLevels, rng);
    rng = built.rngState;
    units = units.map((unit) => (
      unit.unitId === owner.unitId ? { ...unit, hasSpawnedHeartDemon: true } : unit
    ));
    units.push(built.unit);
    stats[built.unit.unitId] = built.stats;
    skillLevelsByUnit[built.unit.unitId] = built.skillLevels;
    changed = true;
    events.push({
      type: 'BERSERK_CONVERTED',
      unitId: built.unit.unitId,
      label: '心魔投影',
      data: { unitIds: [built.unit.unitId], ownerUnitId: owner.unitId },
    });
  }

  if (!changed) return { state, events, rngState: rng };
  return {
    state: { ...state, units, stats, skillLevelsByUnit },
    events,
    rngState: rng,
  };
}

/** 心魔幻境全员心魔战：为当前存活全员（1–4 人）逐一具象执念心魔投影作为敌方阵容 */
export function buildAllPartyHeartDemons(
  playerUnits: readonly CombatUnit[],
  stats: Record<string, ComputedStats>,
  skillLevelsByUnit: Record<string, Record<string, number>>,
  rngState: number,
): {
  units: CombatUnit[];
  stats: Record<string, ComputedStats>;
  skillLevelsByUnit: Record<string, Record<string, number>>;
  rngState: number;
} {
  let rng = rngState;
  const units: CombatUnit[] = [];
  const outStats: Record<string, ComputedStats> = {};
  const outSkillLevels: Record<string, Record<string, number>> = {};
  const living = playerUnits
    .filter((unit) => unit.originalFaction === 'player' && unit.faction === 'player' && isAlive(unit))
    .slice(0, MAX_HEART_DEMON_ENEMIES);
  living.forEach((owner, index) => {
    const position = SLOT_POOL[index] ?? ((index + 1) as PositionSlot);
    const ownerStats = stats[owner.unitId] ?? fallbackStats(owner);
    const ownerLevels = skillLevelsByUnit[owner.unitId] ?? {};
    const built = buildHeartDemonProjection(owner, ownerStats, position, ownerLevels, rng);
    rng = built.rngState;
    units.push(built.unit);
    outStats[built.unit.unitId] = built.stats;
    outSkillLevels[built.unit.unitId] = built.skillLevels;
  });
  return { units, stats: outStats, skillLevelsByUnit: outSkillLevels, rngState: rng };
}

/**
 * 击杀心魔投影的正反馈：本体回复 +50 道心、+2 灵气，派发 DAOHART_SHIFT / AP_GAINED / BERSERK_CLEARED。
 * 严禁改写任何负面性格。
 */
export function resolveHeartDemonKill(
  units: CombatUnit[],
  projection: CombatUnit,
  rngState: number,
  events: GameEvent[],
): { units: CombatUnit[]; rngState: number } {
  const ownerId = projection.projectionOwnerUnitId;
  if (!ownerId) return { units, rngState };
  let next = units;
  let rng = rngState;
  const owner = next.find((unit) => unit.unitId === ownerId);
  if (owner && owner.faction === 'player' && isAlive(owner)) {
    const change = applyDaoHeartChange(owner, 50, [], rng);
    rng = change.rngState;
    next = next.map((unit) => (unit.unitId === ownerId ? change.updatedUnit : unit));
    events.push(...change.events.map((event) => (
      event.type === 'DAOHART_SHIFT' && event.unitId === ownerId
        ? { ...event, value: 50, label: '心魔破灭' }
        : event
    )));
    const after = next.find((unit) => unit.unitId === ownerId);
    if (after) {
      const gained = Math.min(after.maxAp, after.ap + 2) - after.ap;
      next = next.map((unit) => (unit.unitId === ownerId ? { ...unit, ap: Math.min(unit.maxAp, unit.ap + 2) } : unit));
      if (gained > 0) {
        events.push({ type: 'AP_GAINED', unitId: ownerId, value: gained, label: '心魔破灭' });
      }
    }
  }
  events.push({ type: 'BERSERK_CLEARED', unitId: projection.unitId, label: '心魔破灭' });
  return { units: next, rngState: rng };
}

/** 投影所属本体 id 解析（供 UI/日志显示 【心魔·执念名】） */
export function isHeartDemonProjectionUnit(unit: CombatUnit): boolean {
  return unit.isHeartDemonProjection === true;
}

/** 供调试/测试：将心魔投影血量与道心钳制导出（避免魔法数散落） */
export function clampHeartDemonDaoHeart(value: number): number {
  return Math.round(clamp(value, DAO_HEART_MIN, DAO_HEART_MAX));
}

/** 供心魔投影侧计算最大护盾上限 */
export function heartDemonShieldCap(maxHp: number): number {
  return Math.floor(maxHp * SHIELD_RATIO_CAP);
}
