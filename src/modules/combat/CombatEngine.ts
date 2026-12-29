import {
  BROKEN_THRESHOLD,
  DAO_HEART_MAX,
  DAO_HEART_MIN,
  ELEMENTS,
  ENLIGHTENMENT_THRESHOLD,
  FLEE_DAO_HEART,
  MIN_COOLDOWN,
  RESISTANCE_MAX,
  RESISTANCE_MIN,
  SHIELD_RATIO_CAP,
  SWAP_AP_COST,
} from '../../core/constants/combat.constants';
import { clamp } from '../../core/utils/math';
import { MIASMA_MAX, MIASMA_MIN, WARD_ORB_MIASMA_REDUCTION } from '../../core/constants/economy.constants';
import { randomPick } from '../../core/utils/rng';
import { hasTreasureFlag } from '../../data/tables/treasures.table';
import type {
  BackpackSlot,
  CombatState,
  CombatUnit,
  Disciple,
  EncounterKind,
  EngineResult,
  ExpeditionTier,
  GameEvent,
  LegacyWillRef,
} from '../../core/types/common.types';
import { removeItemFromBackpack, countItem } from '../items/BackpackManager';
import { POTION_IDS, DiscipleEntity } from '../disciples/DiscipleEntity';
import { applyDaoHeartChange, isEnlightenmentActive } from '../disciples/DaoHeartSystem';
import { applyDustyTurnEndObsession, applyDustyTurnStartObsession } from './AutonomousBehavior';
import { buildAllPartyHeartDemons, syncHeartDemonProjections } from './HeartDemonSystem';
import { ENLIGHTENMENT_LIST, ENLIGHTENMENTS } from '../../data/tables/enlightenment.table';
import { buildEncounter, getEncounterScaling, MINIBOSS_LEADER_ATK_MUL } from '../enemies/EncounterBuilder';
import { chooseEnemyAction, DAO_SEEKING_AOE_SKILL_ID } from '../enemies/EnemyAI';
import { getMonster, MONSTERS } from '../../data/tables/monsters.table';
import { getSkillAtLevel, getSkill, isAoeSkill, SKILLS } from '../../data/tables/skills.table';
import { getSkillAtLevel as levelSkill } from '../../data/tables/skills.table';
import { executeDaoSeekingChargedAoe, executeMonsterSkill, executePotion, executeSkill, monsterSkillById } from './SkillExecutor';
import { findUnit, refillPositions, swapPositions } from './PositionSystem';
import { beginTurn, buildTurnOrder } from './TurnTimeline';

export type CombatAction =
  | { type: 'USE_SKILL'; unitId: string; skillId: string; targetUnitId?: string }
  | { type: 'USE_POTION'; unitId: string; itemId: string; targetUnitId: string }
  | { type: 'SWAP_POSITION'; unitId: string; targetUnitId: string }
  | { type: 'END_TURN'; unitId: string }
  | { type: 'USE_WARD_ORB'; unitId: string }
  | { type: 'FLEE'; unitId: string };

function cloneState(state: CombatState): CombatState {
  return {
    ...state,
    units: state.units.map((unit) => ({ ...unit, statuses: unit.statuses.map((status) => ({ ...status })), skillCooldowns: { ...unit.skillCooldowns }, potionCooldowns: { ...unit.potionCooldowns } })),
    turnOrder: state.turnOrder.slice(),
    droppedTreasureIds: state.droppedTreasureIds.slice(),
    stats: { ...state.stats },
    treasureByDisciple: Object.fromEntries(Object.entries(state.treasureByDisciple).map(([key, value]) => [key, value.slice()])),
    backpack: state.backpack?.map((slot) => ({ ...slot })),
    skillLevelsByUnit: Object.fromEntries(Object.entries(state.skillLevelsByUnit).map(([key, value]) => [key, { ...value }])),
  };
}

function living(units: CombatUnit[]): CombatUnit[] {
  return units.filter((unit) => unit.hp > 0 || unit.isAtDeathsDoor);
}

function finalize(state: CombatState, events: GameEvent[], rngState: number): { state: CombatState; rngState: number } {
  if (state.outcome !== 'ongoing') return { state, rngState };
  const alive = (unit: CombatUnit): boolean => unit.hp > 0 || unit.isAtDeathsDoor;
  const players = state.units.filter((unit) => unit.faction === 'player' && alive(unit));
  const berserk = players.filter((unit) => unit.daoHeart <= BROKEN_THRESHOLD);
  const allBerserk = players.length > 0 && berserk.length === players.length;
  if (allBerserk || players.length === 0) {
    events.push({ type: 'DEFEAT' });
    return { state: { ...state, outcome: 'defeat' }, rngState };
  }
  // M3：破碎不再转阵营，改为在敌方空位具象心魔化身（敌方 4 人上限 / 每弟子每场 1 次）
  let next = state;
  let rng = rngState;
  if (berserk.length > 0) {
    const synced = syncHeartDemonProjections(next, rng);
    next = synced.state;
    rng = synced.rngState;
    events.push(...synced.events);
  }
  const enemies = next.units.filter((unit) => unit.faction === 'enemy' && alive(unit));
  if (enemies.length === 0) {
    const recovered = next.droppedTreasureIds.slice();
    if (recovered.length > 0) events.push({ type: 'TREASURE_RECOVERED', data: { treasureIds: recovered } });
    events.push({ type: 'VICTORY' });
    return { state: { ...next, outcome: 'victory', droppedTreasureIds: [] }, rngState: rng };
  }
  return { state: next, rngState: rng };
}

function nextActor(state: CombatState, rngState: number, events: GameEvent[]): { state: CombatState; rngState: number } {
  let next = cloneState(state);
  let nextIndex = next.turnIndex + 1;
  let nextRound = next.round;
  if (nextIndex >= next.turnOrder.length) {
    nextIndex = 0;
    nextRound = next.round + 1;
    next.turnOrder = buildTurnOrder(next.units, next.stats);
    events.push({ type: 'ROUND_START', value: nextRound });
  }
  let rng = rngState;
  let guard = 0;
  let activeId = next.turnOrder[nextIndex] ?? null;
  const advanceSlot = (): void => {
    nextIndex += 1;
    if (nextIndex >= next.turnOrder.length) {
      nextIndex = 0;
      nextRound += 1;
      next.turnOrder = buildTurnOrder(next.units, next.stats);
      events.push({ type: 'ROUND_START', value: nextRound });
    }
    activeId = next.turnOrder[nextIndex] ?? null;
  };
  while (activeId && guard < 32) {
    guard += 1;
    const actor = findUnit(next.units, activeId);
    if (!actor || (actor.hp <= 0 && !actor.isAtDeathsDoor)) {
      advanceSlot();
      continue;
    }
    const started = beginTurn(next.units, activeId, rng, { isFirstRound: nextRound === 1 });
    rng = started.rngState;
    next.units = started.units;
    events.push(...started.events);
    const afterStart = findUnit(next.units, activeId);
    if (!afterStart || (afterStart.hp <= 0 && !afterStart.isAtDeathsDoor)) {
      advanceSlot();
      continue;
    }
    // M3：蒙尘回合开始执念偏执（嫉妒：令道心最高的存活队友道心 -8）
    if (afterStart.faction === 'player' && !afterStart.isHeartDemonProjection) {
      const turnStart = applyDustyTurnStartObsession(next, activeId, rng);
      next.units = turnStart.units;
      rng = turnStart.rngState;
      events.push(...turnStart.events);
    }
    // M3：畏死心魔化身回合开始获得 15% 最大生命护盾
    if (afterStart.isHeartDemonProjection && afterStart.obsessionId === 'fear_death') {
      const gainAmount = Math.round(afterStart.maxHp * 0.15);
      const cap = Math.round(afterStart.maxHp * SHIELD_RATIO_CAP);
      const newShield = Math.min(cap, afterStart.shield + gainAmount);
      if (newShield > afterStart.shield) {
        next.units = next.units.map((unit) => (unit.unitId === activeId ? { ...unit, shield: newShield } : unit));
        events.push({ type: 'SHIELD_GAINED', unitId: activeId, value: newShield - afterStart.shield, label: '惊魂护身' });
      }
    }
    if (!started.canAct) {
      events.push({ type: 'TURN_END', unitId: activeId, label: 'stunned' });
      advanceSlot();
      continue;
    }
    break;
  }
  return { state: { ...next, round: nextRound, turnIndex: nextIndex, activeUnitId: activeId }, rngState: rng };
}

export function createCombatState(
  party: Disciple[],
  partyOrder: string[],
  encounterKind: EncounterKind,
  miasma: number,
  rngState: number,
  initialBackpack?: BackpackSlot[],
  tier: ExpeditionTier = 'outer',
  activeLegacyWill: LegacyWillRef | null = null,
): EngineResult<CombatState> {
  const events: GameEvent[] = [];
  let rng = rngState;
  const byId = new Map(party.map((disciple) => [disciple.id, disciple]));
  const playerUnits: CombatUnit[] = [];
  const stats: CombatState['stats'] = {};
  const treasureByDisciple: CombatState['treasureByDisciple'] = {};
  const skillLevelsByUnit: CombatState['skillLevelsByUnit'] = {};

  partyOrder.slice(0, 4).forEach((discipleId, index) => {
    const disciple = byId.get(discipleId);
    if (!disciple) return;
    const entity = new DiscipleEntity(disciple, (index + 1) as CombatUnit['position'], activeLegacyWill);
    const entityStats = entity.getStats();
    let unit = entity.toCombatUnit((index + 1) as CombatUnit['position']);
    if ((entityStats.traitFlags ?? []).includes('entry_dao_heart_minus_30')) {
      unit = { ...unit, daoHeart: clamp(unit.daoHeart - 30, DAO_HEART_MIN, DAO_HEART_MAX) };
    }
    // P0-3：带着满道心进战但尚未锁定通明词条时，按确定性 RNG 抽取并锁定 1 个
    if (unit.daoHeart >= ENLIGHTENMENT_THRESHOLD && !unit.lockedEnlightenmentId) {
      const picked = randomPick(rng, ENLIGHTENMENT_LIST);
      rng = picked.rngState;
      if (picked.value) {
        unit = { ...unit, lockedEnlightenmentId: picked.value.id };
        events.push({ type: 'ENLIGHTENMENT_LOCKED', unitId: unit.unitId, label: picked.value.name, data: { id: picked.value.id } });
        events.push({ type: 'DAOHART_PHASE_SHIFT', unitId: unit.unitId, label: 'enlightened' });
      }
    }
    // 开局已通明且锁定玄门护体（start_shield_25 / forced_move_immune_2）时赋护盾与免疫标记
    if (isEnlightenmentActive(unit)) {
      const flags = ENLIGHTENMENTS[unit.lockedEnlightenmentId ?? '']?.flags ?? [];
      if (flags.includes('start_shield_25')) {
        unit = {
          ...unit,
          shield: Math.round(unit.maxHp * 0.25),
          statuses: [
            ...unit.statuses,
            { id: `guard:forced_move_immune:${unit.unitId}`, kind: 'guard', remainingTurns: 2, potency: 1 },
          ],
        };
      }
    }
    if (hasTreasureFlag(disciple.treasureIds, 'battle_start_shield_20')) {
      unit = {
        ...unit,
        shield: Math.min(Math.round(unit.maxHp * SHIELD_RATIO_CAP), unit.shield + Math.round(unit.maxHp * 0.2)),
      };
    }
    // 破境命格「元婴道体」：开局叠加 20% 最大生命护盾，受 SHIELD_RATIO_CAP 约束
    if ((disciple.realmPerks ?? []).includes('perk_nascent_soul_body')) {
      unit = {
        ...unit,
        shield: Math.min(Math.round(unit.maxHp * SHIELD_RATIO_CAP), unit.shield + Math.round(unit.maxHp * 0.2)),
      };
    }
    playerUnits.push(unit);
    stats[unit.unitId] = entityStats;
    treasureByDisciple[disciple.id] = disciple.treasureIds.filter((id): id is string => id !== null);
    skillLevelsByUnit[unit.unitId] = { ...disciple.skillLevels };
  });

  const encounter = buildEncounter(encounterKind, rng, tier);
  const encounterRng = encounter.rngState;
  const scaling = getEncounterScaling(tier);
  for (let index = 0; index < encounter.nextState.length; index += 1) {
    const enemy = encounter.nextState[index];
    const monster = getMonster(enemy.sourceId);
    const resistances = { ...monster.resistances };
    for (const element of ELEMENTS) {
      resistances[element] = clamp(monster.resistances[element] + scaling.resistBonus, RESISTANCE_MIN, RESISTANCE_MAX);
    }
    const isMinibossLeader = encounterKind === 'miniboss' && index === 0;
    const isTutorialBoss = encounterKind === 'tutorial_boss';
    stats[enemy.unitId] = {
      maxHp: enemy.maxHp,
      atk: Math.round(monster.atk * scaling.atkMul * (isTutorialBoss ? 0.85 : 1) * (isMinibossLeader ? MINIBOSS_LEADER_ATK_MUL : 1) * 100) / 100,
      critRate: monster.critRate + scaling.critBonus,
      hitRate: monster.hitRate + scaling.hitBonus,
      evasion: monster.evasion + scaling.evasionBonus,
      speed: monster.speed + scaling.speedBonus,
      resistances,
      penetration: scaling.penetration,
      controlResist: isMinibossLeader
        ? Math.round(scaling.bossControlResist * 50) / 100
        : (monster.elite ? scaling.bossControlResist : 0),
      deathDoorResist: enemy.deathDoorResist,
      skillMultiplier: 1,
      daoHeartTakenMultiplier: 1,
      apBonus: 0,
      apMax: 0,
    };
  }

  let units = [...playerUnits, ...encounter.nextState];
  let rngAfterEncounter = encounterRng;
  if (encounterKind === 'heart_demon_trial') {
    const livingPlayers = playerUnits.filter((unit) => unit.hp > 0 || unit.isAtDeathsDoor);
    const built = buildAllPartyHeartDemons(livingPlayers, stats, skillLevelsByUnit, rngAfterEncounter);
    rngAfterEncounter = built.rngState;
    Object.assign(stats, built.stats);
    Object.assign(skillLevelsByUnit, built.skillLevelsByUnit);
    const spawnedOwnerIds = new Set(livingPlayers.map((unit) => unit.unitId));
    units = [
      ...playerUnits.map((unit) => (spawnedOwnerIds.has(unit.unitId) ? { ...unit, hasSpawnedHeartDemon: true } : unit)),
      ...encounter.nextState,
      ...built.units,
    ];
  }
  const turnOrder = buildTurnOrder(units, stats);
  const state: CombatState = {
    units,
    round: 1,
    activeUnitId: turnOrder[0] ?? null,
    turnOrder,
    turnIndex: turnOrder.length > 0 ? 0 : -1,
    outcome: 'ongoing',
    encounterKind,
    miasma,
    droppedTreasureIds: [],
    stats,
    treasureByDisciple,
    skillLevelsByUnit,
    backpack: initialBackpack ? initialBackpack.map((slot) => ({ ...slot })) : [],
  };
  events.push({ type: 'ENCOUNTER', label: encounterKind, data: { miasma } });
  const settled = finalize(state, events, rngAfterEncounter);
  return { nextState: settled.state, events, rngState: settled.rngState };
}

export function dispatchCombatAction(
  state: CombatState,
  action: CombatAction,
  rngState: number,
): EngineResult<CombatState> {
  const events: GameEvent[] = [];
  let next = cloneState(state);
  let rng = rngState;

  if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };

  // 遁走不受当前行动者眩晕 / 阵亡 / 非玩家回合拦截，保证必扣全队 -40 道心并置 fled
  if (action.type === 'FLEE') {
    let updated = next;
    for (const unit of next.units.filter((candidate) => candidate.faction === 'player' && (candidate.hp > 0 || candidate.isAtDeathsDoor))) {
      const change = applyDaoHeartChange(unit, FLEE_DAO_HEART, [], rng);
      rng = change.rngState;
      updated = { ...updated, units: updated.units.map((candidate) => (candidate.unitId === unit.unitId ? change.updatedUnit : candidate)) };
      events.push(...change.events);
    }
    events.push({ type: 'FLEE', unitId: action.unitId });
    return { nextState: { ...updated, outcome: 'fled' }, events, rngState: rng };
  }

  const actor = findUnit(next.units, action.unitId);
  if (!actor || actor.unitId !== next.activeUnitId || (actor.hp <= 0 && !actor.isAtDeathsDoor)) {
    return { nextState: next, events, rngState: rng };
  }
  if (actor.statuses.some((status) => status.kind === 'stun')) {
    return { nextState: next, events, rngState: rng };
  }

  switch (action.type) {
    case 'USE_SKILL': {
      const skill = SKILLS[action.skillId];
      if (!skill || !(action.skillId in actor.skillCooldowns)) return { nextState: next, events, rngState: rng };
      const effective = getSkillAtLevel(skill, next.skillLevelsByUnit[actor.unitId]?.[skill.id] ?? 1);
      const cooldown = actor.skillCooldowns[action.skillId] ?? 0;
      if (cooldown > 0 || actor.ap < effective.ap || !skill.castSlots.includes(actor.position)) {
        return { nextState: next, events, rngState: rng };
      }
      const result = executeSkill(
        next,
        actor.unitId,
        skill.id,
        isAoeSkill(skill) ? [] : action.targetUnitId ? [action.targetUnitId] : [],
        rng,
      );
      next = { ...next, units: result.units, droppedTreasureIds: result.droppedTreasureIds };
      events.push(...result.events);
      rng = result.rngState;
      break;
    }
    case 'USE_POTION': {
      const itemId = action.itemId as (typeof POTION_IDS)[number];
      if (!POTION_IDS.includes(itemId)) return { nextState: next, events, rngState: rng };
      if ((actor.potionCooldowns[itemId] ?? 0) > 0 || actor.ap < 1) return { nextState: next, events, rngState: rng };
      if (next.backpack && next.backpack.filter((slot) => slot.itemId === itemId).reduce((sum, slot) => sum + slot.quantity, 0) <= 0) {
        return { nextState: next, events, rngState: rng };
      }
      const result = executePotion(next, actor.unitId, itemId, action.targetUnitId, rng);
      next = { ...next, units: result.units };
      if (next.backpack) next.backpack = removeItemFromBackpack(next.backpack, itemId, 1).backpack;
      events.push(...result.events);
      rng = result.rngState;
      break;
    }
    case 'SWAP_POSITION': {
      const target = findUnit(next.units, action.targetUnitId);
      const flags = isEnlightenmentActive(actor) ? (ENLIGHTENMENTS[actor.lockedEnlightenmentId ?? '']?.flags ?? []) : [];
      const traitFlags = next.stats[actor.unitId]?.traitFlags ?? [];
      const swapCost = flags.includes('free_swap')
        ? 0
        : SWAP_AP_COST + (traitFlags.includes('swap_extra_ap') ? 1 : 0);
      if (!target || actor.ap < swapCost || actor.statuses.some((status) => status.kind === 'root')) {
        return { nextState: next, events, rngState: rng };
      }
      const swapped = swapPositions(next.units, actor.unitId, target.unitId);
      if (!swapped.ok) return { nextState: next, events, rngState: rng };
      next = {
        ...next,
        units: swapped.units.map((unit) => (unit.unitId === actor.unitId ? { ...unit, ap: unit.ap - swapCost } : unit)),
      };
      if (swapCost > 0) events.push({ type: 'AP_SPENT', unitId: actor.unitId, value: swapCost });
      events.push(...swapped.events);
      break;
    }
    case 'END_TURN': {
      events.push({ type: 'TURN_END', unitId: actor.unitId });
      // M3：蒙尘回合末执念偏执（杀念追加重击 / 畏死后撤护盾）
      const endObsession = applyDustyTurnEndObsession(next, actor.unitId, rng);
      next = { ...next, units: endObsession.units };
      events.push(...endObsession.events);
      rng = endObsession.rngState;
      break;
    }
    case 'USE_WARD_ORB': {
      if (actor.faction !== 'player') return { nextState: next, events, rngState: rng };
      if (next.miasma <= MIASMA_MIN) return { nextState: next, events, rngState: rng };
      if (countItem(next.backpack ?? [], 'ward_orb') <= 0) return { nextState: next, events, rngState: rng };
      const removed = removeItemFromBackpack(next.backpack ?? [], 'ward_orb', 1);
      next = {
        ...next,
        backpack: removed.backpack,
        miasma: clamp(next.miasma - WARD_ORB_MIASMA_REDUCTION, MIASMA_MIN, MIASMA_MAX),
      };
      events.push({ type: 'MIASMA_CHANGED', unitId: actor.unitId, value: next.miasma, label: 'ward_orb' });
      break;
    }
  }

  const settled = finalize(next, events, rng);
  next = settled.state;
  rng = settled.rngState;
  if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };
  if (action.type !== 'END_TURN') return { nextState: next, events, rngState: rng };
  const advanced = nextActor(next, rng, events);
  const afterAdvance = finalize(advanced.state, events, advanced.rngState);
  return { nextState: afterAdvance.state, events, rngState: afterAdvance.rngState };
}

export function stepEnemyTurn(state: CombatState, rngState: number): EngineResult<CombatState> {
  const events: GameEvent[] = [];
  let next = cloneState(state);
  let rng = rngState;
  if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };

  const alive = (unit: CombatUnit): boolean => unit.hp > 0 || unit.isAtDeathsDoor;
  const enemies = next.units
    .filter((unit) => unit.faction === 'enemy' && alive(unit))
    .sort((a, b) => (next.stats[b.unitId]?.speed ?? 0) - (next.stats[a.unitId]?.speed ?? 0));

  for (const enemy of enemies) {
    const current = findUnit(next.units, enemy.unitId);
    if (!current || !alive(current)) continue;
    const allies = next.units.filter((unit) => unit.faction === 'enemy' && unit.unitId !== current.unitId && alive(unit));
    const opponents = next.units.filter((unit) => unit.faction === 'player' && alive(unit));
    const decision = chooseEnemyAction(current, allies, opponents, rng, next.skillLevelsByUnit?.[current.unitId], next.round);
    rng = decision.rngState;
    if (!decision.action) continue;
    const executed = executeEnemyDecision(next, current, decision.action, rng);
    if (!executed) continue;
    rng = executed.rngState;
    next = { ...next, units: executed.units, droppedTreasureIds: executed.droppedTreasureIds };
    events.push(...executed.events);
    const settled = finalize(next, events, rng);
    next = settled.state;
    rng = settled.rngState;
    if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };
  }

  const advanced = nextActor(next, rng, events);
  const afterAdvance = finalize(advanced.state, events, advanced.rngState);
  return { nextState: afterAdvance.state, events, rngState: afterAdvance.rngState };
}

/** 敌方行动执行分流：怪物走怪物技能表，魔化弟子走自身装备技能与 AOE/单目标规则 */
function executeEnemyDecision(
  state: CombatState,
  current: CombatUnit,
  action: { unitId: string; skillId: string; targetUnitId: string },
  rngState: number,
): { units: CombatUnit[]; droppedTreasureIds: string[]; events: GameEvent[]; rngState: number } | null {
  if (MONSTERS[current.sourceId]) {
    const skill = monsterSkillById(current.sourceId, action.skillId);
    if (!skill) return null;
    const result = executeMonsterSkill(state, current.unitId, skill, action.targetUnitId, rngState);
    return { units: result.units, droppedTreasureIds: result.droppedTreasureIds, events: result.events, rngState: result.rngState };
  }
  if (action.skillId === DAO_SEEKING_AOE_SKILL_ID) {
    const result = executeDaoSeekingChargedAoe(state, current.unitId, rngState);
    return { units: result.units, droppedTreasureIds: result.droppedTreasureIds, events: result.events, rngState: result.rngState };
  }
  const discipleSkill = SKILLS[action.skillId];
  if (!discipleSkill) return null;
  const targetIds = isAoeSkill(discipleSkill) ? [] : [action.targetUnitId];
  const result = executeSkill(state, current.unitId, action.skillId, targetIds, rngState);
  return { units: result.units, droppedTreasureIds: result.droppedTreasureIds, events: result.events, rngState: result.rngState };
}

/** 单敌步进：仅令当前 activeUnitId 对应的单个敌方单位行动一次并推进至下一行动者 */
export function stepSingleEnemyTurn(state: CombatState, rngState: number): EngineResult<CombatState> {
  const events: GameEvent[] = [];
  let next = cloneState(state);
  let rng = rngState;
  if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };

  const current = findUnit(next.units, next.activeUnitId ?? '');
  if (!current || (current.hp <= 0 && !current.isAtDeathsDoor)) {
    const advanced = nextActor(next, rng, events);
    const afterAdvance = finalize(advanced.state, events, advanced.rngState);
    return { nextState: afterAdvance.state, events, rngState: afterAdvance.rngState };
  }
  if (current.faction !== 'enemy') {
    return { nextState: next, events, rngState: rng };
  }

  const alive = (unit: CombatUnit): boolean => unit.hp > 0 || unit.isAtDeathsDoor;
  const allies = next.units.filter((unit) => unit.faction === 'enemy' && unit.unitId !== current.unitId && alive(unit));
  const opponents = next.units.filter((unit) => unit.faction === 'player' && alive(unit));
  const decision = chooseEnemyAction(current, allies, opponents, rng, next.skillLevelsByUnit?.[current.unitId], next.round);
  rng = decision.rngState;
  if (decision.action) {
    const executed = executeEnemyDecision(next, current, decision.action, rng);
    if (executed) {
      rng = executed.rngState;
      next = { ...next, units: executed.units, droppedTreasureIds: executed.droppedTreasureIds };
      events.push(...executed.events);
      const settled = finalize(next, events, rng);
      next = settled.state;
      rng = settled.rngState;
    }
  }
  if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };
  events.push({ type: 'TURN_END', unitId: current.unitId });
  const advanced = nextActor(next, rng, events);
  const afterAdvance = finalize(advanced.state, events, advanced.rngState);
  return { nextState: afterAdvance.state, events, rngState: afterAdvance.rngState };
}

export function getActiveUnit(state: CombatState): CombatUnit | undefined {
  return state.activeUnitId ? findUnit(state.units, state.activeUnitId) : undefined;
}

export function refillPlayerPositions(state: CombatState): CombatState {
  return { ...state, units: refillPositions(state.units, 'player') };
}

export function minimumCooldown(): number {
  return MIN_COOLDOWN;
}

export function getSkillEffectiveAp(skillId: string): number {
  return levelSkill(getSkill(skillId), 1).ap;
}
