import type { GameSave } from '../../core/types/save.types';
import type { StoreSlice } from '../useGameStore';
import type { BuildingId } from '../../data/tables/buildings.table';
import type { TraitPolarity } from '../../data/tables/traits.table';
import { gameBus } from '../../core/events/EventBus';
import { clearSave, hasSave, loadSave, writeSave } from '../../services/SaveService';
import {
  createInitialSave,
  dismissDisciple as dismissDiscipleFn,
  recruitDisciple as recruitDiscipleFn,
} from '../../modules/sect/SectManager';
import {
  assignDiscipline as assignDisciplineFn,
  assignMeditation as assignMeditationFn,
  forgeDisciple as forgeDiscipleFn,
  learnSkill as learnSkillFn,
  setEquippedSkills as setEquippedSkillsFn,
  upgradeBuilding as upgradeBuildingFn,
  upgradeSkill as upgradeSkillFn,
} from '../../modules/sect/BuildingService';
import { settleExpedition } from '../../modules/sect/SettlementService';
import { equipTreasure as equipTreasureFn } from '../../modules/items/EquipmentService';

export interface SectSlice {
  save: GameSave | null;
  selectedDiscipleId: string | null;
  selectedBuilding: BuildingId | null;
  vaultOpen: boolean;

  startNewGame: () => void;
  continueGame: () => boolean;
  persist: () => void;
  adoptSave: (next: GameSave) => void;
  openDisciplePanel: (discipleId: string | null) => void;
  openBuildingPanel: (buildingId: BuildingId | null) => void;
  setVaultOpen: (open: boolean) => void;

  recruit: (candidateId: string) => void;
  upgradeBuilding: (buildingId: BuildingId) => void;
  forgeDisciple: (discipleId: string) => void;
  learnSkill: (discipleId: string, skillId: string) => void;
  upgradeSkill: (discipleId: string, skillId: string) => void;
  assignMeditation: (discipleId: string) => void;
  assignDiscipline: (discipleId: string, action: 'remove' | 'lock', kind: TraitPolarity, traitId: string) => void;
  changeEquippedSkills: (discipleId: string, skillIds: string[]) => void;
  equipTreasure: (discipleId: string, slotIndex: 0 | 1 | 2, treasureId: string | null) => void;
  dismissDisciple: (discipleId: string) => void;
  settleRun: (outcome: 'victory' | 'retreat' | 'wipe') => void;
  canResume: () => boolean;
  wipeSaveForNewGame: () => void;
}

export const createSectSlice: StoreSlice<SectSlice> = (set, get) => ({
  save: null,
  selectedDiscipleId: null,
  selectedBuilding: null,
  vaultOpen: false,

  adoptSave: (next) => {
    writeSave(next);
    set({ save: next });
  },

  startNewGame: () => {
    const save = createInitialSave();
    writeSave(save);
    set({ save, selectedDiscipleId: null, selectedBuilding: null, vaultOpen: false });
    gameBus.emit({ type: 'SAVE_CREATED', value: Object.keys(save.disciples).length });
    get().pushToast('宗门新立，问心始于此卷');
  },

  continueGame: () => {
    const loaded = loadSave();
    if (!loaded) return false;
    set({ save: loaded });
    if (loaded.activeExpedition) {
      get().pushToast('续行秘境：行囊与迷障已复原');
    }
    return true;
  },

  persist: () => {
    const save = get().save;
    if (save) writeSave(save);
  },

  openDisciplePanel: (discipleId) => set({ selectedDiscipleId: discipleId }),
  openBuildingPanel: (buildingId) => set({ selectedBuilding: buildingId }),
  setVaultOpen: (open) => set({ vaultOpen: open }),

  recruit: (candidateId) => {
    const save = get().save;
    if (!save) return;
    const result = recruitDiscipleFn(save, candidateId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '收入内门失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'RECRUIT', unitId: candidateId });
    get().pushToast('已收入内门');
  },

  upgradeBuilding: (buildingId) => {
    const save = get().save;
    if (!save) return;
    const result = upgradeBuildingFn(save, buildingId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '升级失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'BUILDING_UPGRADED', label: buildingId, value: result.cost });
    get().pushToast('营造落成，殿宇气象一新');
  },

  forgeDisciple: (discipleId) => {
    const save = get().save;
    if (!save) return;
    const result = forgeDiscipleFn(save, discipleId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '强化失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    get().pushToast('淬体已成');
  },

  learnSkill: (discipleId, skillId) => {
    const save = get().save;
    if (!save) return;
    const result = learnSkillFn(save, discipleId, skillId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '学习失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    get().pushToast('已参悟新技');
  },

  upgradeSkill: (discipleId, skillId) => {
    const save = get().save;
    if (!save) return;
    const result = upgradeSkillFn(save, discipleId, skillId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '升级失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'SKILL_UPGRADED', unitId: discipleId, label: skillId, value: result.nextSave.disciples[discipleId].skillLevels[skillId] });
  },

  assignMeditation: (discipleId) => {
    const save = get().save;
    if (!save) return;
    const result = assignMeditationFn(save, discipleId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '静心失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    get().pushToast('已入蒲团，返程后道心回稳');
  },

  assignDiscipline: (discipleId, action, kind, traitId) => {
    const save = get().save;
    if (!save) return;
    const result = assignDisciplineFn(save, discipleId, action, kind, traitId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '戒律院办理失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    get().pushToast(action === 'remove' ? '性格已消除' : '性格已固化金印');
  },

  changeEquippedSkills: (discipleId, skillIds) => {
    const save = get().save;
    if (!save) return;
    const result = setEquippedSkillsFn(save, discipleId, skillIds);
    if (!result.ok) {
      get().pushToast(result.reason ?? '技能配置失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
  },

  equipTreasure: (discipleId, slotIndex, treasureId) => {
    const save = get().save;
    if (!save) return;
    const result = equipTreasureFn(save, discipleId, slotIndex, treasureId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '装备失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: treasureId ? 'EQUIP' : 'UNEQUIP', unitId: discipleId, label: treasureId ?? undefined });
  },

  dismissDisciple: (discipleId) => {
    const save = get().save;
    if (!save) return;
    const result = dismissDiscipleFn(save, discipleId);
    get().adoptSave(result.nextSave);
    set({ selectedDiscipleId: null });
    gameBus.emit({ type: 'DISMISS', unitId: discipleId, data: { returned: result.returnedTreasures } });
    get().pushToast(`已外门置业，归还法宝 ${result.returnedTreasures.length} 件`);
  },

  settleRun: (outcome) => {
    const save = get().save;
    if (!save) return;
    const result = settleExpedition(save, outcome);
    get().adoptSave(result.nextState);
    gameBus.emitAll(result.events);
  },

  canResume: () => hasSave(),

  wipeSaveForNewGame: () => {
    clearSave();
    set({ save: null });
  },
});
