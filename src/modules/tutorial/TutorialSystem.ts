import type { BuildingId } from '../../data/tables/buildings.table';
import type { GameSave } from '../../core/types/save.types';

export { PROLOGUE_NODE_IDS } from '../expedition/MapGenerator';

/**
 * SPEC-061 线性序章 + 残宗前院两步引导：
 * 卷首引子 → 初阵 → 墨障 → 问心 → 封魔 → 合笔封卷转场 → 残宗前院开殿 → 招新 → 完成
 */
export type TutorialStep =
  | 'prologue_intro'
  | 'prologue_battle_1'
  | 'prologue_miasma'
  | 'prologue_daoheart'
  | 'prologue_seal_boss'
  | 'prologue_seal_outro'
  | 'sect_open_courtyard'
  | 'sect_recruit_disciple'
  | 'completed';

export interface TutorialState {
  active: boolean;
  skipped: boolean;
  step: TutorialStep;
  unlockTourIndex?: number;
  /** 待引导的殿堂队列（随痛点解锁自动入队，逐一完成） */
  pendingBuildingGuides?: BuildingId[];
  /** 已完成使用引导的殿堂（去重） */
  guidedBuildings?: BuildingId[];
}

export const TUTORIAL_STEP_ORDER: readonly TutorialStep[] = [
  'prologue_intro',
  'prologue_battle_1',
  'prologue_miasma',
  'prologue_daoheart',
  'prologue_seal_boss',
  'prologue_seal_outro',
  'sect_open_courtyard',
  'sect_recruit_disciple',
  'completed',
];

/** 旧版（SPEC-048/049）已废弃的引导步名：读档时静默归一化为 completed */
export const LEGACY_TUTORIAL_STEPS: readonly string[] = [
  'sect_inspect_disciple',
  'sect_go_expedition',
  'prep_bounty_and_slots',
  'shop_supplies',
  'map_overview',
  'map_visit_chest',
  'map_visit_shop',
  'map_visit_camp',
  'map_visit_boss',
  'combat_ap_and_skills',
  'combat_cast_skill',
  'sect_unlock_tour',
];

export function createInitialTutorialState(): TutorialState {
  return { active: true, skipped: false, step: 'prologue_intro', unlockTourIndex: 0 };
}

export function isTutorialActive(save: Pick<GameSave, 'tutorial'> | null | undefined): boolean {
  return Boolean(save?.tutorial?.active && save.tutorial.step !== 'completed');
}

export function isPrologueStep(step: TutorialStep | undefined): boolean {
  return Boolean(step && step.startsWith('prologue_'));
}

/** 当前是否处于三百年前「封魔残章」序章闪回（含落款转场） */
export function isInPrologueFlashback(
  save: (Pick<GameSave, 'tutorial'> & Partial<Pick<GameSave, 'activeExpedition'>>) | null | undefined,
): boolean {
  if (!save) return false;
  if (isPrologueStep(save.tutorial?.step)) return true;
  return save.activeExpedition?.isPrologueFlashback === true;
}

/** 序章闪回期间只开放前院；正式远征不受教学锁定 */
export function isTutorialPreUnlock(save: Pick<GameSave, 'tutorial'> | null | undefined): boolean {
  return isTutorialActive(save) && isPrologueStep(save?.tutorial?.step);
}

const ALL_BUILDING_IDS: readonly BuildingId[] = ['meditation', 'discipline', 'library', 'forge', 'courtyard'];

/**
 * 当前已开放殿堂：优先返回存档内合法非空 unlockedBuildings（痛点分步开殿），
 * 缺省/空时保持旧逻辑（教学序章只开前院；其余全开）。
 */
export function getUnlockedBuildings(
  save: (Pick<GameSave, 'tutorial'> & Partial<Pick<GameSave, 'unlockedBuildings'>>) | null | undefined,
): BuildingId[] {
  const stored = save?.unlockedBuildings;
  if (Array.isArray(stored)) {
    const legal = stored.filter((id): id is BuildingId => typeof id === 'string' && ALL_BUILDING_IDS.includes(id));
    if (legal.length > 0) return ALL_BUILDING_IDS.filter((id) => legal.includes(id));
  }
  if (isTutorialPreUnlock(save)) return ['courtyard'];
  return [...ALL_BUILDING_IDS];
}

export function nextTutorialStep(step: TutorialStep): TutorialStep {
  const index = TUTORIAL_STEP_ORDER.indexOf(step);
  if (index < 0 || index >= TUTORIAL_STEP_ORDER.length - 1) return 'completed';
  return TUTORIAL_STEP_ORDER[index + 1];
}

export function advanceTutorialState(
  state: TutorialState | undefined,
  expectedStep?: TutorialStep,
): TutorialState | undefined {
  if (!state) return undefined;
  if (expectedStep !== undefined && state.step !== expectedStep) return state;
  const nextStep = nextTutorialStep(state.step);
  if (nextStep === state.step) return state;
  if (nextStep === 'completed') {
    return { ...state, active: false, skipped: state.skipped, step: 'completed', unlockTourIndex: 4 };
  }
  return { ...state, step: nextStep };
}

export function setTutorialStateStep(
  state: TutorialState | undefined,
  step: TutorialStep,
  unlockTourIndex?: number,
): TutorialState | undefined {
  if (!state) return undefined;
  return {
    ...state,
    step,
    ...(unlockTourIndex !== undefined ? { unlockTourIndex } : {}),
  };
}

export function advanceUnlockTourState(state: TutorialState | undefined): TutorialState | undefined {
  if (!state) return undefined;
  const current = state.unlockTourIndex ?? 0;
  if (current >= 3) {
    return { active: false, skipped: false, step: 'completed', unlockTourIndex: 4 };
  }
  return { ...state, unlockTourIndex: current + 1 };
}

export function skipTutorialState(): TutorialState {
  return { active: false, skipped: true, step: 'completed', unlockTourIndex: 4 };
}

/**
 * 五殿「随殿开、随殿教」：将新解锁殿堂按序加入待引导队列。
 * skipped 或已引导/已在队列中的殿堂不重复入队；无变化时原样返回。
 */
export function enqueueBuildingGuides(
  state: TutorialState | undefined,
  newlyUnlocked: readonly BuildingId[],
): TutorialState | undefined {
  if (!state || state.skipped) return state;
  const guided = state.guidedBuildings ?? [];
  const pending = state.pendingBuildingGuides ?? [];
  const nextPending = pending.slice();
  let added = false;
  for (const id of newlyUnlocked) {
    if (!guided.includes(id) && !nextPending.includes(id)) {
      nextPending.push(id);
      added = true;
    }
  }
  if (!added) return state;
  return { ...state, pendingBuildingGuides: nextPending, guidedBuildings: guided.slice() };
}

/** 完成某殿引导：从待引导队列移除并记入已完成（去重） */
export function completeBuildingGuide(
  state: TutorialState | undefined,
  buildingId: BuildingId,
): TutorialState | undefined {
  if (!state) return state;
  const pending = state.pendingBuildingGuides ?? [];
  const guided = state.guidedBuildings ?? [];
  const wasPending = pending.includes(buildingId);
  const wasGuided = guided.includes(buildingId);
  if (!wasPending && wasGuided) return state;
  return {
    ...state,
    pendingBuildingGuides: wasPending ? pending.filter((id) => id !== buildingId) : pending.slice(),
    guidedBuildings: wasGuided ? guided.slice() : [...guided, buildingId],
  };
}

/** 当前激活的殿宇引导：仅残宗前院两步完成（step=completed）且未跳过时返回；若当前正打开另一座殿宇弹窗，则隐藏牌匾引导以免穿模 */
export function getActiveBuildingGuide(
  save: Pick<GameSave, 'tutorial'> | null | undefined,
  selectedBuilding?: BuildingId | null,
): BuildingId | null {
  const tutorial = save?.tutorial;
  if (!tutorial || tutorial.skipped) return null;
  if (tutorial.step !== 'completed') return null;
  const pending = tutorial.pendingBuildingGuides ?? [];
  if (pending.length === 0) return null;
  if (selectedBuilding) {
    return pending.includes(selectedBuilding) ? selectedBuilding : null;
  }
  return pending[0] ?? null;
}
