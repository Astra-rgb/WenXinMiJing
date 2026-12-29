import type { GameSave } from '../../core/types/save.types';
import type {
  BreakthroughMode,
  CourtyardUpgradeTrackId,
  DisciplineUpgradeTrackId,
  ForgeAttrId,
  ForgeUpgradeTrackId,
  LibraryUpgradeTrackId,
  MeditationActivityId,
} from '../../core/types/common.types';
import type { StoreSlice } from '../useGameStore';
import type { BuildingId } from '../../data/tables/buildings.table';
import type { QuestId, QuestVolumeId } from '../../data/tables/quests.table';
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
  upgradeCourtyardTrack as upgradeCourtyardTrackFn,
  upgradeDisciplineTrack as upgradeDisciplineTrackFn,
  upgradeForgeTrack as upgradeForgeTrackFn,
  upgradeLibraryTrack as upgradeLibraryTrackFn,
  upgradeMeditationActivity as upgradeMeditationActivityFn,
  upgradeSkill as upgradeSkillFn,
} from '../../modules/sect/BuildingService';
import { settleExpedition, type SettlementTraitGain } from '../../modules/sect/SettlementService';
import { attemptBreakthrough as attemptBreakthroughFn } from '../../modules/disciples/RealmSystem';
import { equipTreasure as equipTreasureFn } from '../../modules/items/EquipmentService';
import {
  claimHighTierHeir as claimHighTierHeirFn,
  claimHighTierRelic as claimHighTierRelicFn,
  claimLegacyScroll as claimLegacyScrollFn,
  setActiveLegacyWill as setActiveLegacyWillFn,
} from '../../modules/sect/MemorialService';
import {
  BUILDING_UNLOCK_TOASTS,
  claimQuestReward as claimQuestRewardFn,
  markVolumeSeen as markVolumeSeenFn,
  syncUnlockedBuildings,
} from '../../modules/quest/QuestSystem';
import {
  advanceTutorialState,
  advanceUnlockTourState,
  completeBuildingGuide as completeBuildingGuideFn,
  enqueueBuildingGuides,
  getUnlockedBuildings,
  isInPrologueFlashback,
  setTutorialStateStep,
  skipTutorialState,
  type TutorialStep,
} from '../../modules/tutorial/TutorialSystem';
import { buildPostPrologueSectSave } from '../../modules/tutorial/PrologueBuilder';

export interface SectSlice {
  save: GameSave | null;
  selectedDiscipleId: string | null;
  selectedBuilding: BuildingId | null;
  vaultOpen: boolean;
  memorialOpen: boolean;
  questOpen: boolean;

  startNewGame: (options?: { tutorial?: boolean }) => void;
  advanceTutorial: (expectedStep?: TutorialStep) => void;
  setTutorialStep: (step: TutorialStep, unlockTourIndex?: number) => void;
  advanceUnlockTour: () => void;
  skipTutorial: () => void;
  /** 卷首水墨引子读完：序章进入第 1 幕初阵 */
  completePrologueIntro: () => void;
  /** 序章收束（或跳过）：统一回归三百年后孤崖残宗初始状态并切回宗门 */
  finishPrologueToSect: (skipped?: boolean) => void;
  continueGame: () => boolean;
  persist: () => void;
  adoptSave: (next: GameSave) => void;
  openDisciplePanel: (discipleId: string | null) => void;
  openBuildingPanel: (buildingId: BuildingId | null) => void;
  setVaultOpen: (open: boolean) => void;
  setMemorialOpen: (open: boolean) => void;
  setQuestOpen: (open: boolean) => void;
  claimQuestReward: (questId: QuestId) => void;
  markQuestVolumeSeen: (volumeId: QuestVolumeId) => void;
  /** 完成当前殿堂的使用引导（「明白了」按钮或面板内实操成功后自动调用） */
  completeBuildingGuide: (buildingId: BuildingId) => void;

  recruit: (candidateId: string) => void;
  upgradeBuilding: (buildingId: BuildingId) => void;
  forgeDisciple: (discipleId: string, attr?: ForgeAttrId) => void;
  upgradeForgeTrack: (track: ForgeUpgradeTrackId) => void;
  learnSkill: (discipleId: string, skillId: string) => void;
  upgradeSkill: (discipleId: string, skillId: string) => void;
  upgradeLibraryTrack: (track: LibraryUpgradeTrackId) => void;
  upgradeCourtyardTrack: (track: CourtyardUpgradeTrackId) => void;
  assignMeditation: (discipleId: string, activity?: MeditationActivityId, slotIndex?: 0 | 1 | 2) => void;
  upgradeMeditationActivity: (activity: MeditationActivityId) => void;
  assignDiscipline: (discipleId: string, action: 'remove' | 'lock', kind: TraitPolarity, traitId: string, slotIndex?: 0 | 1 | 2) => void;
  upgradeDisciplineTrack: (track: DisciplineUpgradeTrackId) => void;
  changeEquippedSkills: (discipleId: string, skillIds: string[]) => void;
  equipTreasure: (discipleId: string, slotIndex: 0 | 1 | 2, treasureId: string | null) => void;
  attemptBreakthrough: (discipleId: string, mode: BreakthroughMode, treasureId?: string) => boolean;
  dismissDisciple: (discipleId: string) => void;
  settleRun: (outcome: 'victory' | 'retreat' | 'wipe') => SettlementTraitGain[];
  equipLegacyWill: (willId: string | null) => void;
  claimLegacyScroll: (memorialId: string, discipleId: string, skillId: string) => void;
  claimHighTierRelic: (memorialId: string, sourceTreasureId: string) => void;
  claimHighTierHeir: (memorialId: string, heirDiscipleId: string) => void;
  canResume: () => boolean;
  wipeSaveForNewGame: () => void;
}

function markBuildingGuideDone(save: GameSave, buildingId: BuildingId): GameSave {
  if (!save.tutorial) return save;
  const nextTutorial = completeBuildingGuideFn(save.tutorial, buildingId);
  if (!nextTutorial || nextTutorial === save.tutorial) return save;
  return { ...save, tutorial: nextTutorial };
}

export const createSectSlice: StoreSlice<SectSlice> = (set, get) => ({
  save: null,
  selectedDiscipleId: null,
  selectedBuilding: null,
  vaultOpen: false,
  memorialOpen: false,
  questOpen: false,

  adoptSave: (next) => {
    writeSave(next);
    set({ save: next });
  },

  startNewGame: (options) => {
    // 非教学新档启用痛点分步开殿（初始仅开前院）；序章教学局由引导状态机接管开殿节奏
    const save = createInitialSave(undefined, {
      ...(options ?? {}),
      painPointUnlock: options?.tutorial !== true,
    });
    writeSave(save);
    set({ save, selectedDiscipleId: null, selectedBuilding: null, vaultOpen: false, memorialOpen: false, questOpen: false });
    gameBus.emit({ type: 'SAVE_CREATED', value: Object.keys(save.disciples).length });
    // 序章教学局由卷首过场接管，不弹「宗门新立」Toast
    if (options?.tutorial !== true) get().pushToast('宗门新立，问心始于此卷');
  },

  advanceTutorial: (expectedStep) => {
    const save = get().save;
    if (!save) return;
    const nextTutorial = advanceTutorialState(save.tutorial, expectedStep);
    if (!nextTutorial || nextTutorial === save.tutorial) return;
    get().adoptSave({ ...save, tutorial: nextTutorial });
  },

  setTutorialStep: (step, unlockTourIndex) => {
    const save = get().save;
    if (!save) return;
    const nextTutorial = setTutorialStateStep(save.tutorial, step, unlockTourIndex);
    if (!nextTutorial) return;
    get().adoptSave({ ...save, tutorial: nextTutorial });
  },

  advanceUnlockTour: () => {
    const save = get().save;
    if (!save) return;
    const nextTutorial = advanceUnlockTourState(save.tutorial);
    if (!nextTutorial || nextTutorial === save.tutorial) return;
    get().adoptSave({ ...save, tutorial: nextTutorial });
  },

  skipTutorial: () => {
    const save = get().save;
    if (!save) return;
    // SPEC-061：序章闪回中跳过统一经 buildPostPrologueSectSave 回归残宗初始状态
    if (isInPrologueFlashback(save)) {
      get().finishPrologueToSect(true);
      return;
    }
    const fullOrder: BuildingId[] = ['meditation', 'discipline', 'library', 'forge', 'courtyard'];
    const before = new Set<BuildingId>(getUnlockedBuildings(save));
    get().adoptSave({ ...save, tutorial: skipTutorialState(), unlockedBuildings: fullOrder });
    for (const id of fullOrder) {
      if (!before.has(id)) get().pushToast(BUILDING_UNLOCK_TOASTS[id]);
    }
  },

  completePrologueIntro: () => {
    const save = get().save;
    if (!save || save.tutorial?.step !== 'prologue_intro') return;
    const nextTutorial = advanceTutorialState(save.tutorial, 'prologue_intro');
    if (!nextTutorial || nextTutorial === save.tutorial) return;
    get().adoptSave({ ...save, tutorial: nextTutorial });
  },

  finishPrologueToSect: (skipped = false) => {
    const save = get().save;
    if (!save) return;
    const before = new Set<BuildingId>(getUnlockedBuildings(save));
    const nextSave = buildPostPrologueSectSave(save.rngSeed, { skipped: skipped || save.tutorial?.skipped === true });
    get().adoptSave(nextSave);
    set({
      scene: 'sect',
      combat: null,
      settlement: null,
      pendingLoot: null,
      bountyPromptOpen: false,
      selectedDiscipleId: null,
      selectedBuilding: null,
      vaultOpen: false,
      memorialOpen: false,
      questOpen: false,
    });
    let unlockedAny = false;
    for (const id of nextSave.unlockedBuildings ?? []) {
      if (!before.has(id)) {
        unlockedAny = true;
        get().pushToast(BUILDING_UNLOCK_TOASTS[id]);
      }
    }
    if (!skipped) get().pushToast('残宗重燃香火，画卷归位孤崖');
    else if (!unlockedAny) get().pushToast('已跳过引导，五殿皆可自由出入');
  },

  continueGame: () => {
    const loaded = loadSave();
    if (!loaded) return false;
    let nextLoaded = loaded;
    const exp = loaded.activeExpedition;
    if (
      exp?.isPrologueFlashback
      && exp.currentNodeId === 'pro_miasma'
      && !exp.nodes['pro_miasma']?.cleared
      && !exp.backpack.some((slot) => slot.itemId === 'ward_orb' && slot.quantity > 0)
    ) {
      nextLoaded = {
        ...loaded,
        activeExpedition: {
          ...exp,
          backpack: [...exp.backpack, { itemId: 'ward_orb', kind: 'ward_orb', quantity: 1 }],
        },
      };
      writeSave(nextLoaded);
    }
    set({ save: nextLoaded });
    if (nextLoaded.activeExpedition) {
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
  setMemorialOpen: (open) => set({ memorialOpen: open, ...(open ? { questOpen: false } : {}) }),
  setQuestOpen: (open) => set({ questOpen: open, ...(open ? { memorialOpen: false } : {}) }),

  claimQuestReward: (questId) => {
    const save = get().save;
    if (!save) return;
    const result = claimQuestRewardFn(save, questId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '领取赏格失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    const parts: string[] = [];
    if (result.grantedStones > 0) parts.push(`灵石 +${result.grantedStones}`);
    if (result.grantedTreasureId) parts.push('法宝 1 件已入宝库');
    if (result.sealTitle) parts.push(`掌印「${result.sealTitle}」`);
    get().pushToast(`卷宗赏格已领：${parts.join(' · ') || '已领取'}`);
  },

  markQuestVolumeSeen: (volumeId) => {
    const save = get().save;
    if (!save) return;
    const nextSave = markVolumeSeenFn(save, volumeId);
    if (nextSave !== save) get().adoptSave(nextSave);
  },

  completeBuildingGuide: (buildingId) => {
    const save = get().save;
    if (!save?.tutorial) return;
    const nextTutorial = completeBuildingGuideFn(save.tutorial, buildingId);
    if (!nextTutorial || nextTutorial === save.tutorial) return;
    get().adoptSave({ ...save, tutorial: nextTutorial });
  },

  recruit: (candidateId) => {
    const save = get().save;
    if (!save) return;
    const result = recruitDiscipleFn(save, candidateId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '收入内门失败', 'warn');
      return;
    }
    let nextSave = result.nextSave;
    let finishedGuide = false;
    if (nextSave.tutorial?.step === 'sect_recruit_disciple') {
      const advanced = advanceTutorialState(nextSave.tutorial, 'sect_recruit_disciple');
      if (advanced) {
        nextSave = { ...nextSave, tutorial: advanced };
        finishedGuide = advanced.step === 'completed';
      }
    }
    const unlockSync = syncUnlockedBuildings(nextSave);
    if (unlockSync.newlyUnlocked.length > 0) nextSave = unlockSync.nextSave;
    // 五殿随殿开随殿教：前院招新结束后先提示查看弟子与佩戴古宗信物，再排入新解锁殿堂
    const guideTargets: BuildingId[] = [];
    if (finishedGuide) guideTargets.push('courtyard');
    guideTargets.push(...unlockSync.newlyUnlocked);
    if (guideTargets.length > 0 && nextSave.tutorial) {
      const queuedTutorial = enqueueBuildingGuides(nextSave.tutorial, guideTargets);
      if (queuedTutorial && queuedTutorial !== nextSave.tutorial) nextSave = { ...nextSave, tutorial: queuedTutorial };
    }
    get().adoptSave(nextSave);
    gameBus.emit({ type: 'RECRUIT', unitId: candidateId });
    get().pushToast('已收入内门');
    for (const id of unlockSync.newlyUnlocked) get().pushToast(BUILDING_UNLOCK_TOASTS[id]);
    if (finishedGuide) get().pushToast('前院招新已毕，开启画境之旅');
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

  forgeDisciple: (discipleId, attr = 'spirit') => {
    const save = get().save;
    if (!save) return;
    const result = forgeDiscipleFn(save, discipleId, attr);
    if (!result.ok) {
      get().pushToast(result.reason ?? '强化失败', 'warn');
      return;
    }
    get().adoptSave(markBuildingGuideDone(result.nextSave, 'forge'));
    gameBus.emit({ type: 'BUILDING_UPGRADED', label: `forge:${attr}`, unitId: discipleId });
    get().pushToast(attr === 'spirit' ? '灵力淬体已成' : '气血淬体已成');
  },

  upgradeForgeTrack: (track) => {
    const save = get().save;
    if (!save) return;
    const result = upgradeForgeTrackFn(save, track);
    if (!result.ok) {
      get().pushToast(result.reason ?? '升级失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'BUILDING_UPGRADED', label: `forge:${track}`, value: result.cost });
    get().pushToast('炼器炉火更旺');
  },

  learnSkill: (discipleId, skillId) => {
    const save = get().save;
    if (!save) return;
    const result = learnSkillFn(save, discipleId, skillId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '学习失败', 'warn');
      return;
    }
    get().adoptSave(markBuildingGuideDone(result.nextSave, 'library'));
    gameBus.emit({ type: 'SKILL_UPGRADED', unitId: discipleId, label: skillId, value: 1 });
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
    const nextSave = markBuildingGuideDone(result.nextSave, 'library');
    get().adoptSave(nextSave);
    gameBus.emit({ type: 'SKILL_UPGRADED', unitId: discipleId, label: skillId, value: nextSave.disciples[discipleId].skillLevels[skillId] });
  },

  upgradeLibraryTrack: (track) => {
    const save = get().save;
    if (!save) return;
    const result = upgradeLibraryTrackFn(save, track);
    if (!result.ok) {
      get().pushToast(result.reason ?? '升级失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'BUILDING_UPGRADED', label: `library:${track}`, value: result.cost });
    get().pushToast('藏经典籍愈丰');
  },

  upgradeCourtyardTrack: (track) => {
    const save = get().save;
    if (!save) return;
    const result = upgradeCourtyardTrackFn(save, track);
    if (!result.ok) {
      get().pushToast(result.reason ?? '升级失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'BUILDING_UPGRADED', label: `courtyard:${track}`, value: result.cost });
    get().pushToast('前院气象一新');
  },

  assignMeditation: (discipleId, activity = 'sit', slotIndex) => {
    const save = get().save;
    if (!save) return;
    const result = assignMeditationFn(save, discipleId, activity, slotIndex);
    if (!result.ok) {
      get().pushToast(result.reason ?? '静心失败', 'warn');
      return;
    }
    get().adoptSave(markBuildingGuideDone(result.nextSave, 'meditation'));
    get().pushToast('已入蒲团，返程结算时恢复道心');
  },

  upgradeMeditationActivity: (activity) => {
    const save = get().save;
    if (!save) return;
    const result = upgradeMeditationActivityFn(save, activity);
    if (!result.ok) {
      get().pushToast(result.reason ?? '升级失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'BUILDING_UPGRADED', label: `meditation:${activity}`, value: result.cost });
    get().pushToast('静心之法定有新境');
  },

  assignDiscipline: (discipleId, action, kind, traitId, slotIndex) => {
    const save = get().save;
    if (!save) return;
    const result = assignDisciplineFn(save, discipleId, action, kind, traitId, slotIndex);
    if (!result.ok) {
      get().pushToast(result.reason ?? '戒律院办理失败', 'warn');
      return;
    }
    get().adoptSave(markBuildingGuideDone(result.nextSave, 'discipline'));
    get().pushToast(action === 'remove' ? '已入戒断室，性格已消除' : '已入自律室，性格已固化金印');
  },

  upgradeDisciplineTrack: (track) => {
    const save = get().save;
    if (!save) return;
    const result = upgradeDisciplineTrackFn(save, track);
    if (!result.ok) {
      get().pushToast(result.reason ?? '升级失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'BUILDING_UPGRADED', label: `discipline:${track}`, value: result.cost });
    get().pushToast('戒律规制已成');
  },

  changeEquippedSkills: (discipleId, skillIds) => {
    const save = get().save;
    if (!save) return;
    const result = setEquippedSkillsFn(save, discipleId, skillIds);
    if (!result.ok) {
      get().pushToast(result.reason ?? '出战灵技调整失败', 'warn');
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

  attemptBreakthrough: (discipleId, mode, treasureId) => {
    const save = get().save;
    if (!save) return false;
    const result = attemptBreakthroughFn(save, discipleId, mode, save.rngSeed, treasureId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '无法破境', 'warn');
      return false;
    }
    get().adoptSave(result.nextSave);
    gameBus.emitAll(result.events);
    get().pushToast(result.summaryText, result.succeeded ? undefined : 'warn');
    const unlockSync = syncUnlockedBuildings(result.nextSave);
    if (unlockSync.newlyUnlocked.length > 0) {
      let unlockedSave = unlockSync.nextSave;
      if (unlockedSave.tutorial) {
        const queued = enqueueBuildingGuides(unlockedSave.tutorial, unlockSync.newlyUnlocked);
        if (queued && queued !== unlockedSave.tutorial) unlockedSave = { ...unlockedSave, tutorial: queued };
      }
      get().adoptSave(unlockedSave);
      for (const id of unlockSync.newlyUnlocked) get().pushToast(BUILDING_UNLOCK_TOASTS[id]);
    }
    return result.succeeded;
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
    if (!save) return [];
    const result = settleExpedition(save, outcome);
    let nextSave = result.nextState;
    gameBus.emitAll(result.events);
    const settlementEvent = result.events.find((event) => event.type === 'SETTLEMENT');
    const newlyUnlocked = settlementEvent?.data?.newlyUnlockedBuildings as BuildingId[] | undefined;
    if (newlyUnlocked?.length) {
      if (nextSave.tutorial) {
        const queued = enqueueBuildingGuides(nextSave.tutorial, newlyUnlocked);
        if (queued && queued !== nextSave.tutorial) nextSave = { ...nextSave, tutorial: queued };
      }
      for (const id of newlyUnlocked) get().pushToast(BUILDING_UNLOCK_TOASTS[id]);
    }
    get().adoptSave(nextSave);
    return (settlementEvent?.data?.traitGains as SettlementTraitGain[] | undefined) ?? [];
  },

  equipLegacyWill: (willId) => {
    const save = get().save;
    if (!save) return;
    const result = setActiveLegacyWillFn(save, willId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '更换遗志失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    get().pushToast(result.summary ?? '已更换宗门遗志');
  },

  claimLegacyScroll: (memorialId, discipleId, skillId) => {
    const save = get().save;
    if (!save) return;
    const result = claimLegacyScrollFn(save, memorialId, discipleId, skillId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '承传功玉简失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    gameBus.emit({ type: 'SKILL_UPGRADED', unitId: discipleId, label: skillId, value: result.nextSave.disciples[discipleId]?.skillLevels[skillId] ?? 1 });
    get().pushToast(result.summary ?? '已承先贤传功');
  },

  claimHighTierRelic: (memorialId, sourceTreasureId) => {
    const save = get().save;
    if (!save) return;
    const result = claimHighTierRelicFn(save, memorialId, sourceTreasureId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '铭刻本命遗物失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    get().pushToast(result.summary ?? '已铭刻本命遗物');
  },

  claimHighTierHeir: (memorialId, heirDiscipleId) => {
    const save = get().save;
    if (!save) return;
    const result = claimHighTierHeirFn(save, memorialId, heirDiscipleId);
    if (!result.ok) {
      get().pushToast(result.reason ?? '传承师徒薪火失败', 'warn');
      return;
    }
    get().adoptSave(result.nextSave);
    get().pushToast(result.summary ?? '已传承师徒薪火');
  },

  canResume: () => hasSave(),

  wipeSaveForNewGame: () => {
    clearSave();
    set({ save: null, memorialOpen: false, questOpen: false });
  },
});
