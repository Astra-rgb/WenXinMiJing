import type { BuildingId } from '../../data/tables/buildings.table';
import type { GameSave } from '../../core/types/save.types';

export type TutorialStep =
  | 'sect_open_courtyard'
  | 'sect_recruit_disciple'
  | 'sect_inspect_disciple'
  | 'sect_go_expedition'
  | 'prep_bounty_and_slots'
  | 'shop_supplies'
  | 'map_overview'
  | 'map_visit_chest'
  | 'map_visit_shop'
  | 'map_visit_camp'
  | 'map_visit_boss'
  | 'combat_ap_and_skills'
  | 'combat_cast_skill'
  | 'sect_unlock_tour'
  | 'completed';

export interface TutorialState {
  active: boolean;
  skipped: boolean;
  step: TutorialStep;
  unlockTourIndex?: number;
}

export const TUTORIAL_STEP_ORDER: readonly TutorialStep[] = [
  'sect_open_courtyard',
  'sect_recruit_disciple',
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
  'completed',
];

export function createInitialTutorialState(): TutorialState {
  return { active: true, skipped: false, step: 'sect_open_courtyard', unlockTourIndex: 0 };
}

export function isTutorialActive(save: Pick<GameSave, 'tutorial'> | null | undefined): boolean {
  return Boolean(save?.tutorial?.active && save.tutorial.step !== 'completed');
}

export function isTutorialPreUnlock(save: Pick<GameSave, 'tutorial'> | null | undefined): boolean {
  return isTutorialActive(save) && save?.tutorial?.step !== 'sect_unlock_tour';
}

export function getUnlockedBuildings(save: Pick<GameSave, 'tutorial'> | null | undefined): BuildingId[] {
  if (isTutorialPreUnlock(save)) return ['courtyard'];
  return ['meditation', 'discipline', 'library', 'forge', 'courtyard'];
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
