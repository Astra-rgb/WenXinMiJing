import type { GameSave } from '../core/types/save.types';
import type { BuildingId } from '../data/tables/buildings.table';
import { BUILDING_UNLOCK_ORDER, QUEST_IDS, QUEST_VOLUME_IDS, type QuestId, type QuestVolumeId } from '../data/tables/quests.table';
import type { TutorialState } from '../modules/tutorial/TutorialSystem';
import { LEGACY_TUTORIAL_STEPS, TUTORIAL_STEP_ORDER } from '../modules/tutorial/TutorialSystem';

/** 唯一持久化键名：全游戏统一本地自动存档 */
export const SAVE_STORAGE_KEY = 'wxmj_save_v1';

function storage(): Storage | null {
  const scope = globalThis as unknown as { localStorage?: Storage };
  try {
    const store = scope.localStorage;
    if (!store) return null;
    return store;
  } catch {
    return null;
  }
}

export function hasSave(): boolean {
  const store = storage();
  if (!store) return false;
  return store.getItem(SAVE_STORAGE_KEY) !== null;
}

export function loadSave(): GameSave | null {
  const store = storage();
  if (!store) return null;
  const raw = store.getItem(SAVE_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as GameSave;
    if (!parsed || parsed.schemaVersion !== 1) return null;
    if (!parsed.disciples || typeof parsed.spiritStones !== 'number') return null;
    // 旧存档（三动作独立升级上线前）缺失该字段，补默认值后再交给上层
    const upgrades = parsed.meditationUpgrades;
    parsed.meditationUpgrades = {
      sit: typeof upgrades?.sit === 'number' ? upgrades.sit : 0,
      tea: typeof upgrades?.tea === 'number' ? upgrades.tea : 0,
      inquire: typeof upgrades?.inquire === 'number' ? upgrades.inquire : 0,
    };
    const disciplineUpgrades = parsed.disciplineUpgrades;
    parsed.disciplineUpgrades = {
      selfDiscount: typeof disciplineUpgrades?.selfDiscount === 'number' ? disciplineUpgrades.selfDiscount : 0,
      abstainDiscount: typeof disciplineUpgrades?.abstainDiscount === 'number' ? disciplineUpgrades.abstainDiscount : 0,
      expand: typeof disciplineUpgrades?.expand === 'number' ? disciplineUpgrades.expand : 0,
    };
    const forgeUpgrades = parsed.forgeUpgrades;
    parsed.forgeUpgrades = {
      spiritDiscount: typeof forgeUpgrades?.spiritDiscount === 'number' ? forgeUpgrades.spiritDiscount : 0,
      hpDiscount: typeof forgeUpgrades?.hpDiscount === 'number' ? forgeUpgrades.hpDiscount : 0,
    };
    const libraryUpgrades = parsed.libraryUpgrades;
    parsed.libraryUpgrades = {
      learnDiscount: typeof libraryUpgrades?.learnDiscount === 'number' ? libraryUpgrades.learnDiscount : 0,
      upgradeDiscount: typeof libraryUpgrades?.upgradeDiscount === 'number' ? libraryUpgrades.upgradeDiscount : 0,
    };
    const courtyardUpgrades = parsed.courtyardUpgrades;
    parsed.courtyardUpgrades = {
      refreshCount: typeof courtyardUpgrades?.refreshCount === 'number' ? courtyardUpgrades.refreshCount : 0,
      rosterCap: typeof courtyardUpgrades?.rosterCap === 'number' ? courtyardUpgrades.rosterCap : 0,
      highTierRate: typeof courtyardUpgrades?.highTierRate === 'number' ? courtyardUpgrades.highTierRate : 0,
    };
    for (const disciple of Object.values(parsed.disciples)) {
      if (typeof disciple.spiritForgeTier !== 'number') disciple.spiritForgeTier = disciple.forgeTier ?? 0;
      if (typeof disciple.hpForgeTier !== 'number') disciple.hpForgeTier = disciple.forgeTier ?? 0;
    }
    // 新手引导状态：旧存档缺省保持 undefined；仅透传结构合法的 tutorial
    const rawTutorial = (parsed as unknown as { tutorial?: unknown }).tutorial;
    if (rawTutorial && typeof rawTutorial === 'object') {
      const candidate = rawTutorial as {
        active?: unknown;
        skipped?: unknown;
        step?: unknown;
        unlockTourIndex?: unknown;
        pendingBuildingGuides?: unknown;
        guidedBuildings?: unknown;
      };
      const isLegacyStep = typeof candidate.step === 'string' && LEGACY_TUTORIAL_STEPS.includes(candidate.step);
      if (isLegacyStep) {
        // SPEC-061：旧版已废弃步名静默归一化，不锁建筑不崩档
        if (candidate.active === true) {
          parsed.tutorial = { active: false, skipped: false, step: 'completed' };
        } else {
          delete parsed.tutorial;
        }
      } else {
      const step = typeof candidate.step === 'string' && (TUTORIAL_STEP_ORDER as readonly string[]).includes(candidate.step)
        ? (candidate.step as TutorialState['step'])
        : null;
      if (step && typeof candidate.active === 'boolean' && typeof candidate.skipped === 'boolean') {
        // SPEC-062：五殿引导队列仅透传合法殿堂 ID（去重）；旧存档缺失字段保持 undefined 不补课
        const sanitizeGuideList = (value: unknown): BuildingId[] | undefined => {
          if (!Array.isArray(value)) return undefined;
          return Array.from(new Set(
            value.filter((id): id is BuildingId => typeof id === 'string' && (BUILDING_UNLOCK_ORDER as readonly string[]).includes(id)),
          ));
        };
        const pendingBuildingGuides = sanitizeGuideList(candidate.pendingBuildingGuides);
        const guidedBuildings = sanitizeGuideList(candidate.guidedBuildings);
        parsed.tutorial = {
          active: candidate.active,
          skipped: candidate.skipped,
          step,
          ...(typeof candidate.unlockTourIndex === 'number' && Number.isFinite(candidate.unlockTourIndex)
            ? { unlockTourIndex: candidate.unlockTourIndex }
            : {}),
          ...(pendingBuildingGuides !== undefined ? { pendingBuildingGuides } : {}),
          ...(guidedBuildings !== undefined ? { guidedBuildings } : {}),
        };
      } else {
        delete parsed.tutorial;
      }
      }
    } else {
      delete parsed.tutorial;
    }
    // 问心卷宗进度：仅透传结构合法字段；旧存档缺省保持 undefined
    const rawQuest = (parsed as unknown as { questProgress?: unknown }).questProgress;
    if (rawQuest && typeof rawQuest === 'object') {
      const candidate = rawQuest as { claimedIds?: unknown; seenVolumes?: unknown; sealTitleEarned?: unknown };
      if (Array.isArray(candidate.claimedIds)) {
        const claimedIds = Array.from(new Set(
          candidate.claimedIds.filter((id): id is QuestId => typeof id === 'string' && (QUEST_IDS as readonly string[]).includes(id)),
        ));
        const seenVolumes = Array.isArray(candidate.seenVolumes)
          ? Array.from(new Set(
              candidate.seenVolumes.filter((id): id is QuestVolumeId => typeof id === 'string' && (QUEST_VOLUME_IDS as readonly string[]).includes(id)),
            ))
          : [];
        parsed.questProgress = {
          claimedIds,
          ...(seenVolumes.length > 0 ? { seenVolumes } : {}),
          ...(candidate.sealTitleEarned === true ? { sealTitleEarned: true } : {}),
        };
      } else {
        delete parsed.questProgress;
      }
    } else {
      delete parsed.questProgress;
    }
    // 分步开殿：仅透传合法殿堂 ID 数组（允许空数组）；非法则保持 undefined
    const rawBuildings = (parsed as unknown as { unlockedBuildings?: unknown }).unlockedBuildings;
    if (Array.isArray(rawBuildings)) {
      const legalIds = Array.from(new Set(
        rawBuildings.filter((id): id is BuildingId => typeof id === 'string' && (BUILDING_UNLOCK_ORDER as readonly string[]).includes(id)),
      ));
      parsed.unlockedBuildings = legalIds;
    } else {
      delete parsed.unlockedBuildings;
    }
    // 终局落款已阅标记：仅布尔透传
    const rawEndingSeen = (parsed as unknown as { endingSeen?: unknown }).endingSeen;
    if (typeof rawEndingSeen === 'boolean') parsed.endingSeen = rawEndingSeen;
    else delete parsed.endingSeen;
    // 奇遇结算次数：仅非负有限数透传并向下取整
    const rawEventCount = (parsed as unknown as { eventsResolvedCount?: unknown }).eventsResolvedCount;
    if (typeof rawEventCount === 'number' && Number.isFinite(rawEventCount) && rawEventCount >= 0) {
      parsed.eventsResolvedCount = Math.floor(rawEventCount);
    } else {
      delete parsed.eventsResolvedCount;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeSave(save: GameSave): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // 隐私模式或容量超限时静默失败，游戏内仍可使用内存存档
  }
}

export function clearSave(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // 同上，清理失败不阻断流程
  }
}
