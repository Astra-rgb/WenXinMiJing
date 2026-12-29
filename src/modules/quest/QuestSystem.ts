import type { BuildingId } from '../../data/tables/buildings.table';
import type { GameSave } from '../../core/types/save.types';
import type { Disciple } from '../../core/types/common.types';
import { randomPick } from '../../core/utils/rng';
import {
  BUILDING_UNLOCK_ORDER,
  QUEST_BY_ID,
  QUEST_LIST,
  QUEST_VOLUME_BY_ID,
  QUEST_VOLUMES,
  type QuestDef,
  type QuestId,
  type QuestRewardDef,
  type QuestVolumeId,
} from '../../data/tables/quests.table';
import { TREASURE_LIST } from '../../data/tables/treasures.table';
import { getUnlockedBuildings } from '../tutorial/TutorialSystem';

export interface QuestEvaluation {
  id: QuestId;
  volumeId: QuestVolumeId;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface QuestClaimResult {
  nextSave: GameSave;
  ok: boolean;
  reason?: string;
  grantedStones: number;
  grantedTreasureId?: string;
  sealTitle?: string;
}

export interface BuildingUnlockSyncResult {
  nextSave: GameSave;
  newlyUnlocked: BuildingId[];
}

export const BUILDING_UNLOCK_TOASTS: Record<BuildingId, string> = {
  courtyard: '前院已开：可广纳新苗、调换待选弟子',
  meditation: '静心观已开：可安排弟子调息养心',
  library: '藏经阁已开：可参悟与研习灵技',
  forge: '炼器坊已开：可淬炼灵力气血',
  discipline: '戒律院已开：可调校心性、戒断魔习与自律固化',
};

function livingDisciples(save: GameSave): Disciple[] {
  return Object.values(save.disciples).filter((disciple) => disciple.status !== 'dead');
}

function countLivingAtLeastLevel(save: GameSave, level: number): number {
  return livingDisciples(save).filter((disciple) => disciple.level >= level).length;
}

function questMetrics(save: GameSave, questId: QuestId): { current: number; target: number } {
  const runs = save.completedRunsByTier;
  switch (questId) {
    case 'q_1_1':
      return { current: livingDisciples(save).length, target: 4 };
    case 'q_1_2':
      return { current: save.turnCount, target: 1 };
    case 'q_1_3':
      return { current: runs.outer, target: 1 };
    case 'q_2_1':
      return { current: getUnlockedBuildings(save).length, target: 5 };
    case 'q_2_2':
      return { current: countLivingAtLeastLevel(save, 3), target: 1 };
    case 'q_2_3':
      return { current: runs.outer, target: 2 };
    case 'q_3_1': {
      const events = save.eventsResolvedCount ?? 0;
      return { current: Math.max(events, runs.deep >= 1 ? 1 : 0), target: 1 };
    }
    case 'q_3_2':
      return { current: countLivingAtLeastLevel(save, 5), target: 1 };
    case 'q_3_3':
      return { current: runs.deep, target: 2 };
    case 'q_4_1':
      return { current: runs.abyss, target: 1 };
    case 'q_4_2':
      return { current: countLivingAtLeastLevel(save, 6), target: 1 };
    case 'q_4_3':
      return { current: runs.abyss, target: 2 };
    case 'q_5_1':
      return { current: countLivingAtLeastLevel(save, 6), target: 4 };
    case 'q_5_2':
      return { current: runs.ancient, target: 1 };
    case 'q_5_3':
      return { current: save.endingSeen === true ? 1 : 0, target: 1 };
    default:
      return { current: 0, target: 1 };
  }
}

function questReward(questId: QuestId): QuestRewardDef {
  return QUEST_BY_ID[questId]?.reward ?? {};
}

export function isVolumeUnlocked(save: GameSave, volumeId: QuestVolumeId): boolean {
  const volume = QUEST_VOLUME_BY_ID[volumeId];
  if (!volume) return false;
  if (!volume.unlockByQuestId) return true;
  return evaluateQuest(save, volume.unlockByQuestId).completed;
}

export function evaluateQuest(save: GameSave, questId: QuestId): QuestEvaluation {
  const def: QuestDef | undefined = QUEST_BY_ID[questId];
  const volumeId = def?.volumeId ?? 'vol_1';
  const claimedIds = save.questProgress?.claimedIds ?? [];
  const { current, target } = questMetrics(save, questId);
  const completed = current >= target;
  const claimed = claimedIds.includes(questId);
  const claimable = completed && !claimed && isVolumeUnlocked(save, volumeId);
  return { id: questId, volumeId, current, target, completed, claimed, claimable };
}

export function evaluateAllQuests(save: GameSave): QuestEvaluation[] {
  return QUEST_LIST.map((quest) => evaluateQuest(save, quest.id));
}

export function hasQuestBadge(save: GameSave | null | undefined): boolean {
  if (!save) return false;
  const evaluations = evaluateAllQuests(save);
  if (evaluations.some((evaluation) => evaluation.claimable)) return true;
  const seenVolumes = save.questProgress?.seenVolumes ?? [];
  return QUEST_VOLUMES.some(
    (volume) => isVolumeUnlocked(save, volume.id) && !seenVolumes.includes(volume.id),
  );
}

export function claimQuestReward(save: GameSave, questId: QuestId): QuestClaimResult {
  const def = QUEST_BY_ID[questId];
  if (!def) {
    return { nextSave: save, ok: false, reason: '卷宗条目不存在', grantedStones: 0 };
  }
  if (!isVolumeUnlocked(save, def.volumeId)) {
    return { nextSave: save, ok: false, reason: '此卷尚未展开', grantedStones: 0 };
  }
  const evaluation = evaluateQuest(save, questId);
  if (evaluation.claimed) {
    return { nextSave: save, ok: false, reason: '此条赏格已领', grantedStones: 0 };
  }
  if (!evaluation.completed) {
    return { nextSave: save, ok: false, reason: '此条尚未达成', grantedStones: 0 };
  }
  const reward = questReward(questId);
  const grantedStones = reward.spiritStones ?? 0;
  const prevProgress = save.questProgress;
  const nextProgress = {
    claimedIds: [...(prevProgress?.claimedIds ?? []), questId],
    ...(prevProgress?.seenVolumes ? { seenVolumes: prevProgress.seenVolumes.slice() } : {}),
    ...(prevProgress?.sealTitleEarned || reward.sealTitle ? { sealTitleEarned: true } : {}),
  };
  const nextSave: GameSave = {
    ...save,
    spiritStones: save.spiritStones + grantedStones,
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
    questProgress: nextProgress,
  };
  let grantedTreasureId: string | undefined;
  if (reward.treasureTier) {
    const pool = TREASURE_LIST.filter((treasure) => treasure.tier === reward.treasureTier);
    const picked = randomPick(nextSave.rngSeed, pool);
    nextSave.rngSeed = picked.rngState;
    if (picked.value) {
      grantedTreasureId = picked.value.id;
      nextSave.inventoryTreasureIds.push(picked.value.id);
    }
  }
  return {
    nextSave,
    ok: true,
    grantedStones,
    ...(grantedTreasureId ? { grantedTreasureId } : {}),
    ...(reward.sealTitle ? { sealTitle: reward.sealTitle } : {}),
  };
}

export function markVolumeSeen(save: GameSave, volumeId: QuestVolumeId): GameSave {
  const prevProgress = save.questProgress;
  const seenVolumes = prevProgress?.seenVolumes ?? [];
  if (seenVolumes.includes(volumeId)) return save;
  return {
    ...save,
    questProgress: {
      claimedIds: prevProgress?.claimedIds ? prevProgress.claimedIds.slice() : [],
      seenVolumes: [...seenVolumes, volumeId],
      ...(prevProgress?.sealTitleEarned ? { sealTitleEarned: true } : {}),
    },
  };
}

export function syncUnlockedBuildings(save: GameSave): BuildingUnlockSyncResult {
  if (save.unlockedBuildings === undefined) {
    return { nextSave: save, newlyUnlocked: [] };
  }
  const runs = save.completedRunsByTier;
  const living = livingDisciples(save);
  const shouldUnlock: Record<BuildingId, boolean> = {
    courtyard: true,
    meditation:
      save.turnCount >= 1
      || living.some((disciple) => disciple.daoHeart < 0)
      || runs.outer >= 1,
    library:
      runs.outer >= 1
      || save.turnCount >= 2
      || (save.turnCount >= 1 && save.spiritStones >= 800),
    forge:
      runs.outer >= 1
      || save.turnCount >= 2
      || (save.turnCount >= 1 && save.spiritStones >= 800),
    discipline:
      living.some((disciple) => disciple.negativeTraits.length > 0)
      || living.some((disciple) => disciple.level >= 3)
      || runs.outer >= 2,
  };
  const existing = new Set<BuildingId>(save.unlockedBuildings);
  const newlyUnlocked: BuildingId[] = [];
  for (const id of BUILDING_UNLOCK_ORDER) {
    if (shouldUnlock[id] && !existing.has(id)) {
      existing.add(id);
      newlyUnlocked.push(id);
    }
  }
  if (newlyUnlocked.length === 0) return { nextSave: save, newlyUnlocked: [] };
  const merged = BUILDING_UNLOCK_ORDER.filter((id) => existing.has(id));
  return {
    nextSave: { ...save, unlockedBuildings: merged },
    newlyUnlocked,
  };
}
