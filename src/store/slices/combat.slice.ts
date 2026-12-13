import type { CombatState, Disciple, PositionSlot, CombatUnit } from '../../core/types/common.types';
import type { StoreSlice } from '../useGameStore';
import { gameBus } from '../../core/events/EventBus';
import { SKILLS } from '../../data/tables/skills.table';
import { POTION_IDS } from '../../modules/disciples/DiscipleEntity';
import { createCombatState, dispatchCombatAction, stepEnemyTurn, type CombatAction } from '../../modules/combat/CombatEngine';
import { syncCombatOutcomeToExpedition } from '../../modules/expedition/NodeEventResolver';

export interface SettlementSummary {
  outcome: 'victory' | 'retreat' | 'wipe';
  spiritStones: number;
  gained: number;
  turnCount: number;
  loot: string[];
}

export interface CombatSlice {
  combat: CombatState | null;
  combatRng: number;
  selectedSkillId: string | null;
  swapMode: boolean;
  logOpen: boolean;
  resolving: boolean;
  settlement: SettlementSummary | null;

  startCombat: (kind: 'normal' | 'elite') => void;
  selectSkill: (skillId: string | null) => void;
  toggleSwapMode: () => void;
  setLogOpen: (open: boolean) => void;
  castSkill: (skillId: string, targetUnitId?: string) => void;
  usePotion: (itemId: string, targetUnitId: string) => void;
  swapWith: (targetUnitId: string) => void;
  endTurn: () => void;
  fleeBattle: () => void;
  finishCombat: () => void;
  settleRunWithOverlay: (outcome: 'victory' | 'retreat' | 'wipe') => void;
  closeSettlement: () => void;
  legalTargetsFor: (skillId: string) => CombatUnit[];
}

function autoTarget(state: CombatState, caster: CombatUnit, skillId: string): string | undefined {
  const skill = SKILLS[skillId];
  if (!skill) return undefined;
  if (skill.targetKind === 'self' || skill.targetKind === 'all_allies' || skill.targetKind === 'all_enemies') return undefined;
  const wantedFaction = skill.targetKind === 'ally' ? caster.faction : caster.faction === 'player' ? 'enemy' : 'player';
  const pool = state.units.filter(
    (unit) => unit.faction === wantedFaction && (unit.hp > 0 || unit.isAtDeathsDoor) && skill.targetSlots.includes(unit.position as PositionSlot),
  );
  return pool[0]?.unitId;
}

function legalTargets(state: CombatState, caster: CombatUnit, skillId: string): CombatUnit[] {
  const skill = SKILLS[skillId];
  if (!skill) return [];
  if (skill.targetKind === 'self') return [caster];
  if (skill.targetKind === 'all_allies' || skill.targetKind === 'all_enemies') {
    const faction = skill.targetKind === 'all_allies' ? caster.faction : caster.faction === 'player' ? 'enemy' : 'player';
    return state.units.filter((unit) => unit.faction === faction && (unit.hp > 0 || unit.isAtDeathsDoor));
  }
  const faction = skill.targetKind === 'ally' ? caster.faction : caster.faction === 'player' ? 'enemy' : 'player';
  return state.units.filter(
    (unit) => unit.faction === faction && (unit.hp > 0 || unit.isAtDeathsDoor) && skill.targetSlots.includes(unit.position as PositionSlot),
  );
}

function activeUnitOf(state: CombatState): CombatUnit | undefined {
  return state.units.find((unit) => unit.unitId === state.activeUnitId);
}

/** 连续推进敌方（含失控）回合，直到轮到玩家或战斗结束 */
function resolveEnemyTurns(state: CombatState, rngState: number, events: import('../../core/types/common.types').GameEvent[]): { state: CombatState; rngState: number } {
  let next = state;
  let rng = rngState;
  let guard = 0;
  while (next.outcome === 'ongoing' && guard < 8) {
    const active = activeUnitOf(next);
    if (!active || active.faction === 'player') break;
    guard += 1;
    const stepped = stepEnemyTurn(next, rng);
    next = stepped.nextState;
    rng = stepped.rngState;
    events.push(...stepped.events);
  }
  return { state: next, rngState: rng };
}

export const createCombatSlice: StoreSlice<CombatSlice> = (set, get) => ({
  combat: null,
  combatRng: 1,
  selectedSkillId: null,
  swapMode: false,
  logOpen: false,
  resolving: false,
  settlement: null,

  startCombat: (kind) => {
    const save = get().save;
    if (!save?.activeExpedition) return;
    const expedition = save.activeExpedition;
    const party: Disciple[] = expedition.partyOrder
      .map((id) => save.disciples[id])
      .filter((disciple): disciple is Disciple => Boolean(disciple));
    if (party.length === 0) {
      get().pushToast('编队为空，无法接战', 'warn');
      return;
    }
    const created = createCombatState(party, expedition.partyOrder, kind, expedition.miasma, save.rngSeed, expedition.backpack);
    const resolved = resolveEnemyTurns(created.nextState, created.rngState, created.events);
    set({
      combat: resolved.state,
      combatRng: resolved.rngState,
      selectedSkillId: null,
      swapMode: false,
      scene: 'combat',
    });
    gameBus.emitAll(created.events);
    if (resolved.state.outcome !== created.nextState.outcome) get().finishCombat();
  },

  selectSkill: (skillId) => set({ selectedSkillId: skillId, swapMode: false }),

  toggleSwapMode: () => set({ swapMode: !get().swapMode, selectedSkillId: null }),

  setLogOpen: (open) => set({ logOpen: open }),

  legalTargetsFor: (skillId) => {
    const combat = get().combat;
    if (!combat) return [];
    const active = activeUnitOf(combat);
    if (!active) return [];
    return legalTargets(combat, active, skillId);
  },

  castSkill: (skillId, targetUnitId) => {
    const combat = get().combat;
    if (!combat || combat.outcome !== 'ongoing') return;
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') return;
    const target = targetUnitId ?? autoTarget(combat, active, skillId);
    const action: CombatAction = { type: 'USE_SKILL', unitId: active.unitId, skillId, targetUnitId: target };
    const result = dispatchCombatAction(combat, action, get().combatRng);
    const events = result.events;
    const afterEnemy = resolveEnemyTurns(result.nextState, result.rngState, events);
    set({ combat: afterEnemy.state, combatRng: afterEnemy.rngState, selectedSkillId: null });
    gameBus.emitAll(events);
    if (afterEnemy.state.outcome !== 'ongoing') {
      set({ scene: afterEnemy.state.outcome === 'defeat' ? 'combat' : get().scene });
      get().finishCombat();
    }
  },

  usePotion: (itemId, targetUnitId) => {
    const combat = get().combat;
    if (!combat || combat.outcome !== 'ongoing') return;
    if (!POTION_IDS.includes(itemId as (typeof POTION_IDS)[number])) return;
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') return;
    const result = dispatchCombatAction(combat, { type: 'USE_POTION', unitId: active.unitId, itemId, targetUnitId }, get().combatRng);
    const events = result.events;
    const afterEnemy = resolveEnemyTurns(result.nextState, result.rngState, events);
    set({ combat: afterEnemy.state, combatRng: afterEnemy.rngState });
    gameBus.emitAll(events);
    if (afterEnemy.state.outcome !== 'ongoing') get().finishCombat();
  },

  swapWith: (targetUnitId) => {
    const combat = get().combat;
    if (!combat) return;
    const active = activeUnitOf(combat);
    if (!active) return;
    const result = dispatchCombatAction(combat, { type: 'SWAP_POSITION', unitId: active.unitId, targetUnitId }, get().combatRng);
    set({ combat: result.nextState, combatRng: result.rngState, swapMode: false });
    gameBus.emitAll(result.events);
  },

  endTurn: () => {
    const combat = get().combat;
    if (!combat || combat.outcome !== 'ongoing') return;
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') return;
    const result = dispatchCombatAction(combat, { type: 'END_TURN', unitId: active.unitId }, get().combatRng);
    const events = result.events;
    const afterEnemy = resolveEnemyTurns(result.nextState, result.rngState, events);
    set({ combat: afterEnemy.state, combatRng: afterEnemy.rngState, selectedSkillId: null, swapMode: false });
    gameBus.emitAll(events);
    if (afterEnemy.state.outcome !== 'ongoing') get().finishCombat();
  },

  fleeBattle: () => {
    const combat = get().combat;
    if (!combat) return;
    const active = activeUnitOf(combat);
    if (!active) return;
    const result = dispatchCombatAction(combat, { type: 'FLEE', unitId: active.unitId }, get().combatRng);
    set({ combat: result.nextState, combatRng: result.rngState });
    gameBus.emitAll(result.events);
    get().finishCombat();
  },

  finishCombat: () => {
    const combat = get().combat;
    const save = get().save;
    if (!combat || !save) return;
    const synced = syncCombatOutcomeToExpedition(save, combat);
    get().adoptSave(synced);

    if (combat.outcome === 'defeat') {
      get().settleRunWithOverlay('wipe');
      return;
    }
    set({ combat: null, scene: combat.outcome === 'fled' ? 'expedition_map' : 'expedition_map' });
    if (combat.outcome === 'victory') get().pushToast('敌人已溃，继续探路');
    if (combat.outcome === 'fled') get().pushToast('已撤离战场，道心受损', 'warn');
  },

  settleRunWithOverlay: (outcome) => {
    const before = get().save;
    if (!before) return;
    const beforeStones = before.spiritStones;
    const loot = (before.activeExpedition?.backpack ?? [])
      .filter((slot) => slot.kind === 'relic' || slot.kind === 'treasure')
      .map((slot) => slot.itemId);
    get().settleRun(outcome);
    const after = get().save;
    set({
      settlement: {
        outcome,
        spiritStones: after?.spiritStones ?? beforeStones,
        gained: (after?.spiritStones ?? beforeStones) - beforeStones,
        turnCount: after?.turnCount ?? before.turnCount + 1,
        loot,
      },
      combat: null,
      scene: 'sect',
    });
  },

  closeSettlement: () => set({ settlement: null }),
});
