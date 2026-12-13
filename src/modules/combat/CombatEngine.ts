import {
  FLEE_DAO_HEART,
  MIN_COOLDOWN,
  SWAP_AP_COST,
} from '../../core/constants/combat.constants';
import type {
  BackpackSlot,
  CombatState,
  CombatUnit,
  Disciple,
  EngineResult,
  GameEvent,
} from '../../core/types/common.types';
import { removeItemFromBackpack } from '../items/BackpackManager';
import { POTION_IDS, DiscipleEntity } from '../disciples/DiscipleEntity';
import { applyDaoHeartChange } from '../disciples/DaoHeartSystem';
import { buildEncounter } from '../enemies/EncounterBuilder';
import { chooseEnemyAction } from '../enemies/EnemyAI';
import { getMonster, MONSTERS } from '../../data/tables/monsters.table';
import { getSkillAtLevel, getSkill, SKILLS } from '../../data/tables/skills.table';
import { getSkillAtLevel as levelSkill } from '../../data/tables/skills.table';
import { executeMonsterSkill, executePotion, executeSkill, monsterSkillById } from './SkillExecutor';
import { findUnit, refillPositions, swapPositions } from './PositionSystem';
import { beginTurn, buildTurnOrder } from './TurnTimeline';

export type CombatAction =
  | { type: 'USE_SKILL'; unitId: string; skillId: string; targetUnitId?: string }
  | { type: 'USE_POTION'; unitId: string; itemId: string; targetUnitId: string }
  | { type: 'SWAP_POSITION'; unitId: string; targetUnitId: string }
  | { type: 'END_TURN'; unitId: string }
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

function finalize(state: CombatState, events: GameEvent[]): CombatState {
  if (state.outcome !== 'ongoing') return state;
  const enemies = state.units.filter((unit) => unit.faction === 'enemy' && (unit.hp > 0 || unit.isAtDeathsDoor));
  const players = state.units.filter((unit) => unit.faction === 'player' && (unit.hp > 0 || unit.isAtDeathsDoor));
  const allBerserk = players.length > 0 && players.every((unit) => unit.daoHeart <= -200);
  if (allBerserk || players.length === 0) {
    events.push({ type: 'DEFEAT' });
    return { ...state, outcome: 'defeat' };
  }
  if (enemies.length === 0) {
    const berserk = players.filter((unit) => unit.daoHeart <= -200);
    if (berserk.length > 0 && berserk.length < players.length) {
      events.push({ type: 'BERSERK_CONVERTED', data: { unitIds: berserk.map((unit) => unit.unitId) } });
      return {
        ...state,
        units: state.units.map((unit) => berserk.some((candidate) => candidate.unitId === unit.unitId) ? { ...unit, faction: 'enemy' } : unit),
      };
    }
    const recovered = state.droppedTreasureIds.slice();
    if (recovered.length > 0) events.push({ type: 'TREASURE_RECOVERED', data: { treasureIds: recovered } });
    events.push({ type: 'VICTORY' });
    return { ...state, outcome: 'victory', droppedTreasureIds: [] };
  }
  return state;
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
  while (activeId && guard < 32) {
    guard += 1;
    const shouldBeginTurn = nextRound > 1 || nextIndex > 0;
    if (shouldBeginTurn) {
      const started = beginTurn(next.units, activeId, rng);
      rng = started.rngState;
      next.units = started.units;
      events.push(...started.events);
      if (!started.canAct) {
        events.push({ type: 'TURN_END', unitId: activeId, label: 'stunned' });
        nextIndex += 1;
        if (nextIndex >= next.turnOrder.length) {
          nextIndex = 0;
          nextRound += 1;
          next.turnOrder = buildTurnOrder(next.units, next.stats);
          events.push({ type: 'ROUND_START', value: nextRound });
        }
        activeId = next.turnOrder[nextIndex] ?? null;
        continue;
      }
    }
    break;
  }
  return { state: { ...next, round: nextRound, turnIndex: nextIndex, activeUnitId: activeId }, rngState: rng };
}

export function createCombatState(
  party: Disciple[],
  partyOrder: string[],
  encounterKind: 'normal' | 'elite',
  miasma: number,
  rngState: number,
  initialBackpack?: BackpackSlot[],
): EngineResult<CombatState> {
  const events: GameEvent[] = [];
  const byId = new Map(party.map((disciple) => [disciple.id, disciple]));
  const playerUnits: CombatUnit[] = [];
  const stats: CombatState['stats'] = {};
  const treasureByDisciple: CombatState['treasureByDisciple'] = {};
  const skillLevelsByUnit: CombatState['skillLevelsByUnit'] = {};

  partyOrder.slice(0, 4).forEach((discipleId, index) => {
    const disciple = byId.get(discipleId);
    if (!disciple) return;
    const entity = new DiscipleEntity(disciple, (index + 1) as CombatUnit['position']);
    const unit = entity.toCombatUnit((index + 1) as CombatUnit['position']);
    playerUnits.push(unit);
    stats[unit.unitId] = entity.getStats();
    treasureByDisciple[disciple.id] = disciple.treasureIds.filter((id): id is string => id !== null);
    skillLevelsByUnit[unit.unitId] = { ...disciple.skillLevels };
  });

  const encounter = buildEncounter(encounterKind, rngState);
  const rng = encounter.rngState;
  for (const enemy of encounter.nextState) {
    stats[enemy.unitId] = {
      maxHp: enemy.maxHp,
      atk: getMonster(enemy.sourceId).atk,
      critRate: getMonster(enemy.sourceId).critRate,
      hitRate: getMonster(enemy.sourceId).hitRate,
      evasion: getMonster(enemy.sourceId).evasion,
      speed: getMonster(enemy.sourceId).speed,
      resistances: { ...getMonster(enemy.sourceId).resistances },
      deathDoorResist: enemy.deathDoorResist,
      skillMultiplier: 1,
      daoHeartTakenMultiplier: 1,
      apBonus: 0,
      apMax: 0,
    };
  }

  const units = [...playerUnits, ...encounter.nextState];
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
  return { nextState: finalize(state, events), events, rngState: rng };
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
  const actor = findUnit(next.units, action.unitId);
  if (!actor || actor.unitId !== next.activeUnitId || actor.hp <= 0) {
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
      const result = executeSkill(next, actor.unitId, skill.id, action.targetUnitId ? [action.targetUnitId] : [], rng);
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
      if (!target || actor.ap < SWAP_AP_COST || actor.statuses.some((status) => status.kind === 'root')) {
        return { nextState: next, events, rngState: rng };
      }
      const swapped = swapPositions(next.units, actor.unitId, target.unitId);
      if (!swapped.ok) return { nextState: next, events, rngState: rng };
      next = {
        ...next,
        units: swapped.units.map((unit) => (unit.unitId === actor.unitId ? { ...unit, ap: unit.ap - SWAP_AP_COST } : unit)),
      };
      events.push(...swapped.events, { type: 'AP_SPENT', unitId: actor.unitId, value: SWAP_AP_COST });
      break;
    }
    case 'END_TURN': {
      events.push({ type: 'TURN_END', unitId: actor.unitId });
      break;
    }
    case 'FLEE': {
      let updated = next;
      for (const unit of next.units.filter((candidate) => candidate.faction === 'player' && candidate.hp > 0)) {
        const change = applyDaoHeartChange(unit, FLEE_DAO_HEART, [], rng);
        rng = change.rngState;
        updated = { ...updated, units: updated.units.map((candidate) => (candidate.unitId === unit.unitId ? change.updatedUnit : candidate)) };
        events.push(...change.events);
      }
      events.push({ type: 'FLEE', unitId: actor.unitId });
      return { nextState: { ...updated, outcome: 'fled' }, events, rngState: rng };
    }
  }

  next = finalize(next, events);
  if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };
  if (action.type !== 'END_TURN') return { nextState: next, events, rngState: rng };
  const advanced = nextActor(next, rng, events);
  return { nextState: finalize(advanced.state, events), events, rngState: advanced.rngState };
}

export function stepEnemyTurn(state: CombatState, rngState: number): EngineResult<CombatState> {
  const events: GameEvent[] = [];
  let next = cloneState(state);
  let rng = rngState;
  if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };

  const enemies = next.units
    .filter((unit) => unit.faction === 'enemy' && unit.hp > 0)
    .sort((a, b) => (next.stats[b.unitId]?.speed ?? 0) - (next.stats[a.unitId]?.speed ?? 0));

  for (const enemy of enemies) {
    const current = findUnit(next.units, enemy.unitId);
    if (!current || current.hp <= 0) continue;
    const decision = chooseEnemyAction(current, [], next.units.filter((unit) => unit.faction === 'player'), rng);
    rng = decision.rngState;
    if (!decision.action) continue;
    const monster = MONSTERS[current.sourceId];
    const skill = monsterSkillById(current.sourceId, decision.action.skillId);
    if (!skill) continue;
    const result = executeMonsterSkill(next, current.unitId, skill, decision.action.targetUnitId, rng);
    rng = result.rngState;
    next = { ...next, units: result.units, droppedTreasureIds: result.droppedTreasureIds };
    events.push(...result.events);
    next = finalize(next, events);
    if (next.outcome !== 'ongoing') return { nextState: next, events, rngState: rng };
  }

  const advanced = nextActor(next, rng, events);
  return { nextState: finalize(advanced.state, events), events, rngState: advanced.rngState };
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
