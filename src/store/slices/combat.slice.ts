import type { CombatState, Disciple, EncounterKind, PositionSlot, CombatUnit, GameEvent } from '../../core/types/common.types';
import type { StoreSlice } from '../useGameStore';
import { gameBus } from '../../core/events/EventBus';
import { SKILLS, isAoeSkill } from '../../data/tables/skills.table';
import { BROKEN_THRESHOLD, DAO_HEART_MAX, DAO_HEART_MIN } from '../../core/constants/combat.constants';
import { clamp } from '../../core/utils/math';
import { getObjectiveBonusStones } from '../../core/constants/economy.constants';
import { applyDaoHeartChange } from '../../modules/disciples/DaoHeartSystem';
import { syncHeartDemonProjections } from '../../modules/combat/HeartDemonSystem';
import { computeDiscipleStats } from '../../modules/stats/AttributeAggregator';
import { vfxDirector } from '../../vfx/VfxDirector';
import { POTION_IDS } from '../../modules/disciples/DiscipleEntity';
import { createCombatState, dispatchCombatAction, stepEnemyTurn, stepSingleEnemyTurn, type CombatAction } from '../../modules/combat/CombatEngine';
import { getLegalSkillTargets } from '../../modules/combat/SkillAvailability';
import { syncCombatOutcomeWithLoot } from '../../modules/expedition/NodeEventResolver';
import { addItemToBackpack, resolveMaxSlots } from '../../modules/items/BackpackManager';
import { OUTER_BOSS_NODE_ID } from '../../data/levels/outer.level';
import { PROLOGUE_NODE_CHAIN } from '../../modules/expedition/MapGenerator';
import type { SettlementFallenSummary, SettlementTraitGain } from '../../modules/sect/SettlementService';
import { getActiveLegacyWill } from '../../modules/sect/MemorialService';
import { setTutorialStateStep } from '../../modules/tutorial/TutorialSystem';

export interface SettlementSummary {
  outcome: 'victory' | 'retreat' | 'wipe';
  spiritStones: number;
  gained: number;
  turnCount: number;
  loot: string[];
  traitGains: SettlementTraitGain[];
  objectiveCompleted?: boolean;
  objectiveBonusStones?: number;
  /** 凯旋时兑现的当轮固定通关灵石（不随悬赏/回收混算） */
  clearRewardStones?: number;
  /** 凯旋时兑现的指定通关法宝 ID */
  clearRewardTreasureId?: string;
  /** battle_hardened 达标时的悬赏经验加成百分比 */
  objectiveExpBonusPct?: number;
  /** slay_miniboss 达标时发放的悬赏法宝 */
  objectiveRewardTreasureId?: string;
  /** 达标无损返宗 / 撤回标记 */
  penaltyFreeRetreat?: boolean;
  /** 本趟阵亡先贤摘要（含传功玉简/遗志/高阶传承资格） */
  fallenMemorials?: SettlementFallenSummary[];
  /** 首次通关太古禁地并关闭结算后播放终局合笔落款 */
  triggerEndingTheater?: boolean;
}

let nextPendingLootId = 1;

export interface PendingLootItem {
  key: string;
  itemId: string;
  kind: 'relic' | 'treasure';
  quantity: number;
  status: 'pending' | 'claimed' | 'discarded';
}

export interface PendingLootModalState {
  /** 稳定批次标识：同一批战利品内领取/丢弃不改变，用于避免重复播放开箱动画 */
  openId?: number;
  source: 'battle' | 'chest';
  title: string;
  spiritStones: number;
  daoHeartChange?: number;
  stepDaoHeartChange?: number;
  ambush?: boolean;
  items: PendingLootItem[];
}

export interface DebugSyncCombatDiscipleOptions {
  syncHp?: boolean;
  syncDaoHeart?: boolean;
  recomputeDerived?: boolean;
}

export interface CombatSlice {
  combat: CombatState | null;
  combatRng: number;
  selectedSkillId: string | null;
  hoveredSkillId: string | null;
  swapMode: boolean;
  logOpen: boolean;
  resolving: boolean;
  settlement: SettlementSummary | null;
  pendingLoot: PendingLootModalState | null;

  startCombat: (kind: EncounterKind) => void;
  selectSkill: (skillId: string | null) => void;
  setHoveredSkill: (skillId: string | null) => void;
  toggleSwapMode: () => void;
  setLogOpen: (open: boolean) => void;
  castSkill: (skillId: string, targetUnitId?: string) => void;
  usePotion: (itemId: string, targetUnitId: string) => void;
  useWardOrbInCombat: () => void;
  swapWith: (targetUnitId: string) => void;
  endTurn: () => void;
  fleeBattle: () => void;
  finishCombat: () => void;
  settleRunWithOverlay: (outcome: 'victory' | 'retreat' | 'wipe') => void;
  closeSettlement: () => void;
  legalTargetsFor: (skillId: string) => CombatUnit[];
  openPendingLoot: (state: PendingLootModalState) => void;
  claimPendingLoot: (key: string) => boolean;
  discardPendingLoot: (key: string) => void;
  claimAllPendingLoot: () => void;
  closePendingLoot: () => void;
  debugApplyCombatDaoHeart: (unitId: string, targetDaoHeart: number) => void;
  debugSyncCombatDisciple: (discipleId: string, options?: DebugSyncCombatDiscipleOptions) => void;
  debugPatchCombatUnit: (
    unitId: string,
    patch: Partial<Pick<CombatUnit, 'hp' | 'shield' | 'ap' | 'maxAp' | 'daoHeart'>>,
  ) => void;
}

function autoTarget(state: CombatState, caster: CombatUnit, skillId: string): string | undefined {
  const skill = SKILLS[skillId];
  if (!skill) return undefined;
  if (isAoeSkill(skill)) return undefined;
  if (skill.targetKind === 'self') return caster.unitId;
  const wantedFaction = skill.targetKind === 'ally' ? caster.faction : caster.faction === 'player' ? 'enemy' : 'player';
  const pool = state.units.filter(
    (unit) => unit.faction === wantedFaction && (unit.hp > 0 || unit.isAtDeathsDoor) && skill.targetSlots.includes(unit.position as PositionSlot),
  );
  return pool[0]?.unitId;
}

function activeUnitOf(state: CombatState): CombatUnit | undefined {
  return state.units.find((unit) => unit.unitId === state.activeUnitId);
}

const isTestEnv = import.meta.env.MODE === 'test';
const activeTimers = new Set<ReturnType<typeof setTimeout>>();
const ENEMY_FIRST_STEP_DELAY_MS = 1850;
const ENEMY_CONSECUTIVE_STEP_DELAY_MS = 2750;
const ENEMY_TO_PLAYER_SETTLE_MS = 1450;
/** Boss 满包溢出直入宝库、未进背包的法宝，供结算展示补充进 settlement.loot */
let pendingOverflowLoot: string[] = [];
/** 非终局战斗悬赏刚达标时，等待战利品拾取弹窗关闭后再弹出 BountyCompleteModal */
let pendingBountyPrompt = false;
/** 序章封魔战：我方已行动次数（满 2 次触发合笔落印） */
let prologueBossPlayerActions = 0;

function isPrologueEncounter(kind: EncounterKind | undefined): boolean {
  return kind === 'prologue_1' || kind === 'prologue_3' || kind === 'prologue_boss';
}

/**
 * 序章战斗护道：我方绝不绝命/团灭。触发致命伤时自动护盾并回血至 30%，
 * 道心不跌破破碎底线；若引擎已判负则拉回 ongoing 并清除 DEFEAT 事件。
 */
function guardPrologueState(state: CombatState, events: GameEvent[]): CombatState {
  if (!isPrologueEncounter(state.encounterKind)) return state;
  let changed = false;
  const units = state.units.map((unit) => {
    if (unit.faction !== 'player') return unit;
    const needsHeal = unit.hp <= 0;
    const nextDaoHeart = Math.max(unit.daoHeart, BROKEN_THRESHOLD + 1);
    if (!needsHeal && nextDaoHeart === unit.daoHeart) return unit;
    changed = true;
    const healHp = Math.max(1, Math.round(unit.maxHp * 0.3));
    const nextShield = needsHeal ? Math.max(unit.shield, Math.round(unit.maxHp * 0.3)) : unit.shield;
    if (needsHeal) {
      events.push({
        type: 'SHIELD_GAINED',
        unitId: unit.unitId,
        value: Math.max(0, nextShield - unit.shield),
        label: '序章护道',
      });
    }
    return {
      ...unit,
      hp: needsHeal ? Math.max(unit.hp, healHp) : unit.hp,
      shield: nextShield,
      isAtDeathsDoor: needsHeal ? false : unit.isAtDeathsDoor,
      daoHeart: nextDaoHeart,
    };
  });
  let outcome = state.outcome;
  if (outcome === 'defeat') {
    outcome = 'ongoing';
    changed = true;
    for (let index = events.length - 1; index >= 0; index -= 1) {
      if (events[index].type === 'DEFEAT') events.splice(index, 1);
    }
  }
  return changed ? { ...state, units, outcome } : state;
}

function countInBackpack(backpack: { itemId: string; quantity: number }[], itemId: string): number {
  return backpack.filter((slot) => slot.itemId === itemId).reduce((sum, slot) => sum + slot.quantity, 0);
}

function clearCombatTimers(): void {
  for (const timer of activeTimers) clearTimeout(timer);
  activeTimers.clear();
}

function scheduleCombatTimer(ms: number, action: () => void): void {
  const timer = setTimeout(() => {
    activeTimers.delete(timer);
    action();
  }, ms);
  activeTimers.add(timer);
}

/** 测试环境同步连续推进敌方（含失控）回合，直到轮到玩家或战斗结束 */
function resolveEnemyTurns(
  state: CombatState,
  rngState: number,
  events: GameEvent[],
  prologueGuard = false,
): { state: CombatState; rngState: number } {
  let next = state;
  let rng = rngState;
  let guard = 0;
  while (next.outcome === 'ongoing' && guard < 16) {
    const active = activeUnitOf(next);
    if (!active || active.faction === 'player') break;
    guard += 1;
    const stepped = stepEnemyTurn(next, rng);
    next = stepped.nextState;
    rng = stepped.rngState;
    events.push(...stepped.events);
    if (prologueGuard) next = guardPrologueState(next, events);
  }
  if (prologueGuard) next = guardPrologueState(next, events);
  return { state: next, rngState: rng };
}

export const createCombatSlice: StoreSlice<CombatSlice> = (set, get) => {
  /** 序章封魔战合笔落印：我方行动满 2 次，或无相天魔·画影血量 ≤ 50%，或敌方尽溃 */
  const maybeConcludePrologueBoss = (state: CombatState): CombatState => {
    if (state.encounterKind !== 'prologue_boss' || state.outcome !== 'ongoing') return state;
    const enemies = state.units.filter((unit) => unit.faction === 'enemy');
    const boss = enemies.find((unit) => unit.isPrologueShadow) ?? enemies[0];
    const allDown = enemies.length > 0 && enemies.every((unit) => unit.hp <= 0 && !unit.isAtDeathsDoor);
    const bossLow = Boolean(boss && boss.hp <= Math.floor(boss.maxHp * 0.5));
    if (prologueBossPlayerActions >= 2 || bossLow || allDown) {
      return { ...state, outcome: 'victory' };
    }
    return state;
  };

  const scheduleCombatPlayback = (delayOverrideMs?: number): void => {
    if (isTestEnv) return;
    const combat = get().combat;
    if (!combat) {
      set({ resolving: false });
      return;
    }
    const speed = Math.max(0.5, get().settings.battleSpeed);
    if (combat.outcome !== 'ongoing') {
      set({ resolving: true });
      scheduleCombatTimer(Math.round(1750 / speed), () => {
        set({ resolving: false });
        get().finishCombat();
      });
      return;
    }
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') {
      set({ resolving: true });
      const waitMs = delayOverrideMs ?? ENEMY_FIRST_STEP_DELAY_MS;
      scheduleCombatTimer(Math.round(waitMs / speed), () => {
        if (vfxDirector.hasActiveCutIn()) {
          scheduleCombatTimer(Math.round(260 / speed), () => { scheduleCombatPlayback(600); });
          return;
        }
        const current = get().combat;
        let enemyActed = false;
        if (current && current.outcome === 'ongoing') {
          const prevActive = current.activeUnitId;
          const prevRound = current.round;
          const stepped = stepSingleEnemyTurn(current, get().combatRng);
          const isPrologue = isPrologueEncounter(current.encounterKind);
          const nextState = isPrologue
            ? maybeConcludePrologueBoss(guardPrologueState(stepped.nextState, stepped.events))
            : stepped.nextState;
          enemyActed = stepped.events.some((event) => event.type === 'SKILL_CAST');
          set({ combat: nextState, combatRng: stepped.rngState });
          gameBus.emitAll(stepped.events);
          if (nextState.outcome !== 'ongoing') {
            scheduleCombatPlayback();
            return;
          }
          if (nextState.outcome === 'ongoing' && nextState.activeUnitId === prevActive && nextState.round === prevRound) {
            set({ resolving: false });
            return;
          }
        }
        const after = get().combat;
        const nextActive = after ? activeUnitOf(after) : undefined;
        if (enemyActed && after && after.outcome === 'ongoing' && nextActive?.faction === 'enemy') {
          scheduleCombatPlayback(ENEMY_CONSECUTIVE_STEP_DELAY_MS);
          return;
        }
        if (enemyActed && after && after.outcome === 'ongoing' && nextActive?.faction === 'player') {
          scheduleCombatTimer(Math.round(ENEMY_TO_PLAYER_SETTLE_MS / speed), () => {
            scheduleCombatPlayback();
          });
          return;
        }
        scheduleCombatPlayback();
      });
      return;
    }
    set({ resolving: false });
  };

  /** 玩家出招/服药后短暂锁定操作，保护双人特写与战后掉血动画完整播完 */
  const lockPlayerClash = (state: CombatState): void => {
    if (isTestEnv) return;
    const active = activeUnitOf(state);
    if (state.outcome !== 'ongoing' || !active || active.faction !== 'player') return;
    const speed = Math.max(0.5, get().settings.battleSpeed);
    set({ resolving: true });
    const tryUnlock = (): void => {
      if (vfxDirector.hasActiveCutIn()) {
        scheduleCombatTimer(Math.round(260 / speed), tryUnlock);
        return;
      }
      const current = get().combat;
      if (current && current.outcome === 'ongoing' && current.activeUnitId === state.activeUnitId) {
        set({ resolving: false });
      }
    };
    scheduleCombatTimer(Math.round(1650 / speed), tryUnlock);
  };

  return {
  combat: null,
  combatRng: 1,
  selectedSkillId: null,
  hoveredSkillId: null,
  swapMode: false,
  logOpen: false,
  resolving: false,
  settlement: null,
  pendingLoot: null,

  startCombat: (kind) => {
    clearCombatTimers();
    prologueBossPlayerActions = 0;
    set({ resolving: false, pendingLoot: null });
    const currentSave = get().save;
    if (!currentSave?.activeExpedition) return;
    const save = currentSave;
    const expedition = currentSave.activeExpedition;
    const alivePartyOrder = expedition.partyOrder.filter((id) => {
      const member = save.disciples[id];
      return Boolean(member) && member.status !== 'dead';
    });
    const party: Disciple[] = alivePartyOrder
      .map((id) => save.disciples[id])
      .filter((disciple): disciple is Disciple => Boolean(disciple) && disciple.status !== 'dead');
    if (party.length === 0) {
      get().pushToast('编队为空，无法接战', 'warn');
      return;
    }
    const created = createCombatState(
      party,
      alivePartyOrder,
      kind,
      expedition.miasma,
      save.rngSeed,
      expedition.backpack,
      expedition.tier,
      getActiveLegacyWill(save),
    );
    const isPrologue = isPrologueEncounter(kind);
    const resolvedRaw = isTestEnv
      ? resolveEnemyTurns(created.nextState, created.rngState, created.events, isPrologue)
      : { state: created.nextState, rngState: created.rngState };
    const resolved = {
      state: isPrologue
        ? maybeConcludePrologueBoss(guardPrologueState(resolvedRaw.state, created.events))
        : resolvedRaw.state,
      rngState: resolvedRaw.rngState,
    };
    set({
      combat: resolved.state,
      combatRng: resolved.rngState,
      selectedSkillId: null,
      hoveredSkillId: null,
      swapMode: false,
      scene: 'combat',
      resolving: false,
    });
    gameBus.emitAll(created.events);
    if (isTestEnv) {
      if (resolved.state.outcome !== created.nextState.outcome || resolved.state.outcome !== 'ongoing') get().finishCombat();
    } else {
      scheduleCombatPlayback();
    }
  },

  selectSkill: (skillId) => {
    if (get().resolving) return;
    set({ selectedSkillId: skillId, hoveredSkillId: null, swapMode: false });
  },

  setHoveredSkill: (skillId) => {
    if (get().hoveredSkillId === skillId) return;
    set({ hoveredSkillId: skillId });
  },

  toggleSwapMode: () => {
    if (get().resolving) return;
    set({ swapMode: !get().swapMode, selectedSkillId: null, hoveredSkillId: null });
  },

  setLogOpen: (open) => set({ logOpen: open }),

  legalTargetsFor: (skillId) => {
    const combat = get().combat;
    if (!combat) return [];
    const active = activeUnitOf(combat);
    if (!active) return [];
    return getLegalSkillTargets(combat, active, skillId);
  },

  castSkill: (skillId, targetUnitId) => {
    if (get().resolving) return;
    const combat = get().combat;
    if (!combat || combat.outcome !== 'ongoing') return;
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') return;
    const target = targetUnitId ?? autoTarget(combat, active, skillId);
    const action: CombatAction = { type: 'USE_SKILL', unitId: active.unitId, skillId, targetUnitId: target };
    const result = dispatchCombatAction(combat, action, get().combatRng);
    const events = result.events;
    const isPrologue = isPrologueEncounter(combat.encounterKind);
    if (result.events.length > 0 && combat.encounterKind === 'prologue_boss') prologueBossPlayerActions += 1;
    if (isTestEnv) {
      const afterEnemy = resolveEnemyTurns(result.nextState, result.rngState, events, isPrologue);
      const finalState = isPrologue
        ? maybeConcludePrologueBoss(guardPrologueState(afterEnemy.state, events))
        : afterEnemy.state;
      set({ combat: finalState, combatRng: afterEnemy.rngState, selectedSkillId: null, hoveredSkillId: null });
      gameBus.emitAll(events);
      if (finalState.outcome !== 'ongoing') {
        set({ scene: finalState.outcome === 'defeat' ? 'combat' : get().scene });
        get().finishCombat();
      }
      return;
    }
    const nextState = isPrologue ? maybeConcludePrologueBoss(guardPrologueState(result.nextState, events)) : result.nextState;
    set({ combat: nextState, combatRng: result.rngState, selectedSkillId: null, hoveredSkillId: null, resolving: false });
    gameBus.emitAll(events);
    scheduleCombatPlayback();
    lockPlayerClash(nextState);
  },

  usePotion: (itemId, targetUnitId) => {
    if (get().resolving) return;
    const combat = get().combat;
    if (!combat || combat.outcome !== 'ongoing') return;
    if (!POTION_IDS.includes(itemId as (typeof POTION_IDS)[number])) return;
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') return;
    const result = dispatchCombatAction(combat, { type: 'USE_POTION', unitId: active.unitId, itemId, targetUnitId }, get().combatRng);
    const events = result.events;
    const isPrologue = isPrologueEncounter(combat.encounterKind);
    if (result.events.length > 0 && combat.encounterKind === 'prologue_boss') prologueBossPlayerActions += 1;
    if (isTestEnv) {
      const afterEnemy = resolveEnemyTurns(result.nextState, result.rngState, events, isPrologue);
      const finalState = isPrologue
        ? maybeConcludePrologueBoss(guardPrologueState(afterEnemy.state, events))
        : afterEnemy.state;
      set({ combat: finalState, combatRng: afterEnemy.rngState });
      gameBus.emitAll(events);
      if (finalState.outcome !== 'ongoing') get().finishCombat();
      return;
    }
    const nextState = isPrologue ? maybeConcludePrologueBoss(guardPrologueState(result.nextState, events)) : result.nextState;
    set({ combat: nextState, combatRng: result.rngState, resolving: false });
    gameBus.emitAll(events);
    scheduleCombatPlayback();
    lockPlayerClash(nextState);
  },

  swapWith: (targetUnitId) => {
    if (get().resolving) return;
    const combat = get().combat;
    if (!combat) return;
    const active = activeUnitOf(combat);
    if (!active) return;
    const result = dispatchCombatAction(combat, { type: 'SWAP_POSITION', unitId: active.unitId, targetUnitId }, get().combatRng);
    set({ combat: result.nextState, combatRng: result.rngState, swapMode: false });
    gameBus.emitAll(result.events);
    if (!isTestEnv) scheduleCombatPlayback();
  },

  useWardOrbInCombat: () => {
    if (get().resolving) return;
    const combat = get().combat;
    if (!combat || combat.outcome !== 'ongoing') return;
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') return;
    const backpack = combat.backpack ?? [];
    if (countInBackpack(backpack, 'ward_orb') <= 0) {
      get().pushToast('行囊中已无破障珠', 'warn');
      return;
    }
    if (combat.miasma <= 0) {
      get().pushToast('当前迷障已清朗，无需使用破障珠', 'warn');
      return;
    }
    const result = dispatchCombatAction(combat, { type: 'USE_WARD_ORB', unitId: active.unitId }, get().combatRng);
    set({ combat: result.nextState, combatRng: result.rngState });
    const save = get().save;
    if (save?.activeExpedition) {
      get().adoptSave({
        ...save,
        activeExpedition: {
          ...save.activeExpedition,
          miasma: result.nextState.miasma,
          backpack: (result.nextState.backpack ?? []).map((slot) => ({ ...slot })),
        },
      });
    }
    gameBus.emitAll(result.events);
    get().pushToast(`已使用破障珠，迷障降至 ${result.nextState.miasma}/100`);
  },

  endTurn: () => {
    if (get().resolving) return;
    const combat = get().combat;
    if (!combat || combat.outcome !== 'ongoing') return;
    const active = activeUnitOf(combat);
    if (!active || active.faction !== 'player') return;
    const result = dispatchCombatAction(combat, { type: 'END_TURN', unitId: active.unitId }, get().combatRng);
    const events = result.events;
    const isPrologue = isPrologueEncounter(combat.encounterKind);
    if (result.events.some((event) => event.type === 'TURN_END') && combat.encounterKind === 'prologue_boss') prologueBossPlayerActions += 1;
    if (isTestEnv) {
      const afterEnemy = resolveEnemyTurns(result.nextState, result.rngState, events, isPrologue);
      const finalState = isPrologue
        ? maybeConcludePrologueBoss(guardPrologueState(afterEnemy.state, events))
        : afterEnemy.state;
      set({ combat: finalState, combatRng: afterEnemy.rngState, selectedSkillId: null, hoveredSkillId: null, swapMode: false });
      gameBus.emitAll(events);
      if (finalState.outcome !== 'ongoing') get().finishCombat();
      return;
    }
    const nextState = isPrologue ? maybeConcludePrologueBoss(guardPrologueState(result.nextState, events)) : result.nextState;
    set({ combat: nextState, combatRng: result.rngState, selectedSkillId: null, hoveredSkillId: null, swapMode: false, resolving: false });
    gameBus.emitAll(events);
    scheduleCombatPlayback();
  },

  fleeBattle: () => {
    clearCombatTimers();
    set({ resolving: false });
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
    clearCombatTimers();
    set({ resolving: false });
    pendingOverflowLoot = [];
    pendingBountyPrompt = false;
    const combat = get().combat;
    const save = get().save;
    if (!combat || !save) return;
    // SPEC-061 序章闪回战斗：不走掉落/经验/结算/阵亡，胜则解锁下一幕；封魔战合笔后置 prologue_seal_outro
    if (isPrologueEncounter(combat.encounterKind) && save.activeExpedition) {
      const expedition = save.activeExpedition;
      const nodes = Object.fromEntries(
        Object.entries(expedition.nodes).map(([id, node]) => [id, { ...node, nextIds: node.nextIds.slice() }]),
      );
      const currentNodeId = expedition.currentNodeId;
      const isBoss = combat.encounterKind === 'prologue_boss';
      if (combat.outcome === 'victory' && nodes[currentNodeId]) {
        nodes[currentNodeId] = { ...nodes[currentNodeId], cleared: true };
        const chainIndex = PROLOGUE_NODE_CHAIN.indexOf(currentNodeId);
        const nextNodeId = chainIndex >= 0 ? PROLOGUE_NODE_CHAIN[chainIndex + 1] : undefined;
        if (nextNodeId && nodes[nextNodeId]) {
          nodes[nextNodeId] = { ...nodes[nextNodeId], unlocked: true, revealed: true };
        }
      }
      const disciples = { ...save.disciples };
      for (const unit of combat.units) {
        if (unit.faction !== 'player' && unit.originalFaction !== 'player') continue;
        const disciple = disciples[unit.sourceId];
        if (!disciple) continue;
        disciples[unit.sourceId] = {
          ...disciple,
          daoHeart: Math.round(clamp(unit.daoHeart, DAO_HEART_MIN, DAO_HEART_MAX)),
          hp: clamp(Math.max(1, unit.hp), 1, disciple.maxHp),
        };
      }
      let tutorial = save.tutorial;
      if (isBoss) tutorial = setTutorialStateStep(tutorial, 'prologue_seal_outro');
      else if (combat.outcome === 'victory' && combat.encounterKind === 'prologue_1') {
        tutorial = setTutorialStateStep(tutorial, 'prologue_miasma');
      } else if (combat.outcome === 'victory' && combat.encounterKind === 'prologue_3') {
        tutorial = setTutorialStateStep(tutorial, 'prologue_seal_boss');
      }
      get().adoptSave({
        ...save,
        disciples,
        activeExpedition: {
          ...expedition,
          nodes,
          backpack: (combat.backpack ?? expedition.backpack).map((slot) => ({ ...slot })),
          miasma: clamp(combat.miasma, 0, 100),
        },
        ...(tutorial ? { tutorial } : {}),
      });
      prologueBossPlayerActions = 0;
      set({
        combat: null,
        pendingLoot: null,
        selectedSkillId: null,
        hoveredSkillId: null,
        swapMode: false,
        resolving: false,
        scene: 'expedition_map',
      });
      if (!isBoss && combat.outcome === 'victory') {
        get().pushToast(combat.encounterKind === 'prologue_1' ? '初阵已破，墨路渐深' : '问心已定，封魔台在前');
      }
      return;
    }
    const backpackBefore = combat.backpack ?? save.activeExpedition?.backpack ?? [];
    const willBeBossVictory = combat.outcome === 'victory'
      && (combat.encounterKind === 'elite'
        || combat.encounterKind === 'tutorial_boss'
        || save.activeExpedition?.nodes[save.activeExpedition.currentNodeId]?.type === 'elite'
        || save.activeExpedition?.currentNodeId === OUTER_BOSS_NODE_ID);
    // 普通战掉落交由全局拾取弹窗决定收入或丢弃；Boss 战仍直接自动入库
    const synced = syncCombatOutcomeWithLoot(save, combat, get().combatRng, { autoStoreItems: willBeBossVictory });
    get().adoptSave(synced.nextSave);
    set({ combatRng: synced.rngState });
    if (synced.objectiveJustCompleted && combat.outcome === 'victory') {
      gameBus.emit({ type: 'OBJECTIVE_COMPLETED', label: synced.nextSave.activeExpedition?.objectiveType });
    }
    const selectedId = get().selectedDiscipleId;
    if (selectedId && synced.nextSave.disciples[selectedId]?.status === 'dead') set({ selectedDiscipleId: null });

    if (combat.outcome === 'defeat') {
      get().settleRunWithOverlay('wipe');
      return;
    }
    // 击败最终 Boss 后直接进入返程结算并回宗门
    if (combat.outcome === 'victory' && synced.isFinalBossVictory) {
      const loot = synced.loot;
      const nextBackpack = synced.nextSave.activeExpedition?.backpack ?? [];
      if (loot?.treasureId
        && countInBackpack(nextBackpack, loot.treasureId) === countInBackpack(backpackBefore, loot.treasureId)
        && synced.nextSave.inventoryTreasureIds.includes(loot.treasureId)) {
        pendingOverflowLoot = [loot.treasureId];
      }
      get().settleRunWithOverlay('victory');
      return;
    }
    const expeditionAfter = synced.nextSave.activeExpedition;
    const shouldPromptBounty = combat.outcome === 'victory'
      && synced.objectiveJustCompleted
      && Boolean(expeditionAfter)
      && !expeditionAfter?.bountyPromptShown;
    if (shouldPromptBounty && expeditionAfter) {
      get().adoptSave({
        ...synced.nextSave,
        activeExpedition: { ...expeditionAfter, bountyPromptShown: true },
      });
    }
    set({ combat: null, scene: combat.outcome === 'fled' ? 'expedition_map' : 'expedition_map' });
    if (combat.outcome === 'victory') {
      const loot = synced.loot;
      if (loot) {
        const items: PendingLootItem[] = [];
        loot.relicIds.forEach((relicId, index) => {
          items.push({ key: `relic:${index}:${relicId}`, itemId: relicId, kind: 'relic', quantity: 1, status: 'pending' });
        });
        if (loot.treasureId) {
          items.push({ key: `treasure:${loot.treasureId}`, itemId: loot.treasureId, kind: 'treasure', quantity: 1, status: 'pending' });
        }
        if (items.length > 0) {
          if (shouldPromptBounty) pendingBountyPrompt = true;
          set({
            pendingLoot: {
              openId: nextPendingLootId++,
              source: 'battle',
              title: '击溃敌人 · 战利品',
              spiritStones: loot.spiritStones,
              items,
            },
          });
        } else {
          if (shouldPromptBounty) set({ bountyPromptOpen: true });
          get().pushToast(`击溃敌人！获得 灵石 +${loot.spiritStones}`);
        }
      } else {
        if (shouldPromptBounty) set({ bountyPromptOpen: true });
        get().pushToast('敌人已溃，继续探路');
      }
    }
    if (combat.outcome === 'fled') get().pushToast('已撤离战场，道心受损', 'warn');
  },

  settleRunWithOverlay: (outcome) => {
    clearCombatTimers();
    set({ resolving: false });
    pendingBountyPrompt = false;
    const extraLoot = pendingOverflowLoot;
    pendingOverflowLoot = [];
    const before = get().save;
    if (!before) return;
    const beforeStones = before.spiritStones;
    const beforeInventory = new Set(before.inventoryTreasureIds);
    const expBefore = before.activeExpedition;
    const backpackLoot = outcome === 'wipe'
      ? []
      : (expBefore?.backpack ?? [])
        .filter((slot) => slot.kind === 'relic' || slot.kind === 'treasure')
        .map((slot) => slot.itemId);
    const loot = backpackLoot.slice();
    if (outcome !== 'wipe') {
      for (const id of extraLoot) {
        if (!loot.includes(id)) loot.push(id);
      }
    }
    const traitGains = get().settleRun(outcome);
    const after = get().save;
    const fallenIdSet = new Set(expBefore?.fallenDiscipleIds ?? []);
    const fallenMemorials: SettlementFallenSummary[] = (after?.memorials ?? [])
      .filter((record) => fallenIdSet.has(record.discipleId))
      .map((record) => ({
        discipleId: record.discipleId,
        name: record.name,
        element: record.element,
        levelAtDeath: record.levelAtDeath,
        hasLegacyScroll: Boolean(record.legacyScroll),
        ...(record.legacyWill ? { legacyWillName: record.legacyWill.name } : {}),
        highTierEligible: record.highTierEligible,
      }));
    // 结算时将行囊法宝转入宝库等新增入库法宝也一并体现在结算战利品展示中（团灭没收不展示）
    const newInventoryIds: string[] = [];
    if (outcome !== 'wipe') {
      for (const id of after?.inventoryTreasureIds ?? []) {
        if (!beforeInventory.has(id)) {
          newInventoryIds.push(id);
          if (!loot.includes(id)) loot.push(id);
        }
      }
    }
    const objectiveCompleted = Boolean(expBefore?.objectiveCompleted) && outcome !== 'wipe';
    const objectiveBonusStones = objectiveCompleted && expBefore
      ? getObjectiveBonusStones(expBefore.tier, expBefore.objectiveType)
      : 0;
    const penaltyFreeRetreat = outcome === 'retreat' && Boolean(expBefore?.objectiveCompleted);
    const objectiveExpBonusPct = objectiveCompleted && expBefore?.objectiveType === 'battle_hardened' ? 35 : undefined;
    let objectiveRewardTreasureId: string | undefined;
    if (objectiveCompleted && expBefore?.objectiveType === 'slay_miniboss') {
      objectiveRewardTreasureId = expBefore.objectiveRewardTreasureId
        ?? newInventoryIds[newInventoryIds.length - 1];
    }
    const clearRewardStones = outcome === 'victory' ? expBefore?.clearRewardStones : undefined;
    const clearRewardTreasureId = outcome === 'victory' ? expBefore?.clearRewardTreasureId : undefined;
    const triggerEndingTheater = outcome === 'victory' && expBefore?.tier === 'ancient' && !before.endingSeen;
    set({
      settlement: {
        outcome,
        spiritStones: after?.spiritStones ?? beforeStones,
        gained: (after?.spiritStones ?? beforeStones) - beforeStones,
        turnCount: after?.turnCount ?? before.turnCount + 1,
        loot,
        traitGains,
        objectiveCompleted,
        objectiveBonusStones,
        clearRewardStones,
        clearRewardTreasureId,
        objectiveExpBonusPct,
        objectiveRewardTreasureId,
        penaltyFreeRetreat,
        ...(fallenMemorials.length > 0 ? { fallenMemorials } : {}),
        ...(triggerEndingTheater ? { triggerEndingTheater: true } : {}),
      },
      combat: null,
      pendingLoot: null,
      bountyPromptOpen: false,
      scene: 'sect',
      resolving: false,
    });
  },

  closeSettlement: () => {
    const current = get();
    if (current.settlement?.triggerEndingTheater) {
      const save = current.save;
      if (save) current.adoptSave({ ...save, endingSeen: true });
      current.setEndingTheaterOpen(true);
    }
    set({ settlement: null });
  },

  openPendingLoot: (state) => set({
    pendingLoot: { ...state, openId: state.openId ?? nextPendingLootId++ },
  }),

  claimPendingLoot: (key) => {
    const pending = get().pendingLoot;
    const save = get().save;
    const item = pending?.items.find((candidate) => candidate.key === key);
    if (!pending || !save?.activeExpedition || !item || item.status !== 'pending') return false;
    const maxSlots = resolveMaxSlots(save.activeExpedition.partyOrder.map((id) => save.disciples[id]?.treasureIds ?? []));
    const added = addItemToBackpack(save.activeExpedition.backpack, maxSlots, item.itemId, item.quantity);
    if (added.overflow > 0) {
      get().pushToast('行囊已满，可先丢弃旧物腾格', 'warn');
      return false;
    }
    get().adoptSave({
      ...save,
      activeExpedition: { ...save.activeExpedition, backpack: added.backpack },
    });
    set({
      pendingLoot: {
        ...pending,
        items: pending.items.map((candidate) => (
          candidate.key === key ? { ...candidate, status: 'claimed' as const } : candidate
        )),
      },
    });
    gameBus.emit({ type: 'ITEM_ADDED', label: item.itemId, value: item.quantity });
    return true;
  },

  discardPendingLoot: (key) => {
    const pending = get().pendingLoot;
    if (!pending) return;
    const item = pending.items.find((candidate) => candidate.key === key);
    if (!item || item.status !== 'pending') return;
    set({
      pendingLoot: {
        ...pending,
        items: pending.items.map((candidate) => (
          candidate.key === key ? { ...candidate, status: 'discarded' as const } : candidate
        )),
      },
    });
  },

  claimAllPendingLoot: () => {
    const pending = get().pendingLoot;
    if (!pending) return;
    for (const item of pending.items) {
      if (item.status !== 'pending') continue;
      if (!get().claimPendingLoot(item.key)) break;
    }
  },

  closePendingLoot: () => {
    const pending = get().pendingLoot;
    set({ pendingLoot: null });
    if (pendingBountyPrompt) {
      pendingBountyPrompt = false;
      set({ bountyPromptOpen: true });
    }
    if (pending?.ambush) get().startCombat('normal');
  },

  debugApplyCombatDaoHeart: (unitId, targetDaoHeart) => {
    const combat = get().combat;
    if (!combat) return;
    const unit = combat.units.find((candidate) => candidate.unitId === unitId);
    if (!unit) return;
    const otherPlayers = combat.units.filter(
      (candidate) => candidate.unitId !== unitId && candidate.faction === 'player'
        && (candidate.hp > 0 || candidate.isAtDeathsDoor),
    );
    const result = applyDaoHeartChange(unit, targetDaoHeart - unit.daoHeart, otherPlayers, get().combatRng);
    const events = [...result.events];
    const updatedById = new Map<string, CombatUnit>();
    for (const ally of result.updatedAllies) updatedById.set(ally.unitId, ally);
    const updatedUnit = result.updatedUnit;
    const units = combat.units.map((candidate) => {
      if (candidate.unitId === unitId) return updatedUnit;
      return updatedById.get(candidate.unitId) ?? candidate;
    });
    // M3：破碎不再转阵营，统一走心魔化身同步（敌方 4 人上限 / 每人每场 1 次）
    const synced = syncHeartDemonProjections({ ...combat, units }, result.rngState);
    events.push(...synced.events);
    set({ combat: { ...synced.state, units: synced.state.units }, combatRng: synced.rngState });
    gameBus.emitAll(events);
    scheduleCombatPlayback();
  },

  debugSyncCombatDisciple: (discipleId, options) => {
    const save = get().save;
    const combat = get().combat;
    const disciple = save?.disciples[discipleId];
    const unit = combat?.units.find((candidate) => candidate.originalFaction === 'player' && candidate.sourceId === discipleId);
    if (!save || !combat || !disciple || !unit) return;

    const computed = computeDiscipleStats(disciple);
    let nextStats = computed;
    if (options?.recomputeDerived) {
      const derivedMaxHp = Math.max(1, Math.round(computed.maxHp));
      const syncedDisciple: Disciple = {
        ...disciple,
        maxHp: derivedMaxHp,
        hp: clamp(Math.round(disciple.hp), 0, derivedMaxHp),
        atk: Math.round(computed.atk),
        critRate: Math.round(computed.critRate),
        hitRate: Math.round(computed.hitRate),
        evasion: Math.round(computed.evasion),
        speed: Math.round(computed.speed),
        deathDoorResist: Math.round(computed.deathDoorResist),
        resistances: { ...computed.resistances },
      };
      get().adoptSave({
        ...save,
        disciples: { ...save.disciples, [discipleId]: syncedDisciple },
      });
    } else {
      nextStats = {
        ...computed,
        maxHp: Math.max(1, disciple.maxHp),
        atk: disciple.atk,
        critRate: disciple.critRate,
        hitRate: disciple.hitRate,
        evasion: disciple.evasion,
        speed: disciple.speed,
        deathDoorResist: disciple.deathDoorResist,
        resistances: { ...disciple.resistances },
      };
    }

    const nextMaxHp = Math.max(1, Math.round(nextStats.maxHp));
    const nextHp = options?.syncHp
      ? clamp(Math.round(disciple.hp), 0, nextMaxHp)
      : clamp(unit.hp, 0, nextMaxHp);
    const nextIsAtDeathsDoor = options?.syncHp
      ? (nextHp <= 0 ? (unit.isAtDeathsDoor || disciple.hp <= 0) : false)
      : (nextHp > 0 ? false : unit.isAtDeathsDoor);
    const nextDaoHeart = options?.syncDaoHeart
      ? clamp(Math.round(disciple.daoHeart), DAO_HEART_MIN, DAO_HEART_MAX)
      : unit.daoHeart;
    const nextMaxAp = Math.max(1, Math.round(nextStats.apMax));
    const nextAp = Math.min(unit.ap, nextMaxAp);
    const skillKeys = disciple.equippedSkillIds.length > 0
      ? disciple.equippedSkillIds
      : Object.keys(unit.skillCooldowns);
    const nextSkillCooldowns = Object.fromEntries(
      skillKeys.map((id) => [id, unit.skillCooldowns[id] ?? 0]),
    );

    const nextUnits = combat.units.map((candidate) => (
      candidate.unitId === unit.unitId
        ? {
            ...candidate,
            element: disciple.element,
            spiritRootValue: disciple.spiritRootValue,
            maxHp: nextMaxHp,
            hp: nextHp,
            isAtDeathsDoor: nextIsAtDeathsDoor,
            deathDoorResist: Math.round(nextStats.deathDoorResist),
            maxAp: nextMaxAp,
            ap: nextAp,
            daoHeart: nextDaoHeart,
            skillCooldowns: nextSkillCooldowns,
          }
        : candidate
    ));

    set({
      combat: {
        ...combat,
        units: nextUnits,
        stats: { ...combat.stats, [unit.unitId]: nextStats },
        treasureByDisciple: {
          ...combat.treasureByDisciple,
          [disciple.id]: disciple.treasureIds.filter((id): id is string => id !== null),
        },
        skillLevelsByUnit: {
          ...combat.skillLevelsByUnit,
          [unit.unitId]: { ...disciple.skillLevels },
        },
      },
    });
  },

  debugPatchCombatUnit: (unitId, patch) => {
    const combat = get().combat;
    if (!combat) return;
    const units = combat.units.map((candidate) => {
      if (candidate.unitId !== unitId) return candidate;
      const maxAp = patch.maxAp !== undefined ? Math.max(1, Math.round(patch.maxAp)) : candidate.maxAp;
      const hp = patch.hp !== undefined ? clamp(Math.round(patch.hp), 0, candidate.maxHp) : candidate.hp;
      const shield = patch.shield !== undefined ? Math.max(0, Math.round(patch.shield)) : candidate.shield;
      const ap = patch.ap !== undefined ? clamp(Math.round(patch.ap), 0, maxAp) : Math.min(candidate.ap, maxAp);
      const daoHeart = patch.daoHeart !== undefined
        ? clamp(Math.round(patch.daoHeart), DAO_HEART_MIN, DAO_HEART_MAX)
        : candidate.daoHeart;
      return {
        ...candidate,
        hp,
        isAtDeathsDoor: hp <= 0 ? candidate.isAtDeathsDoor : false,
        shield,
        ap,
        maxAp,
        daoHeart,
      };
    });
    set({ combat: { ...combat, units } });
  },
  };
};
