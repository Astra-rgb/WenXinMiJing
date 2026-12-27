import type { GameSave } from '../core/types/save.types';
import type { TutorialState } from '../modules/tutorial/TutorialSystem';
import { TUTORIAL_STEP_ORDER } from '../modules/tutorial/TutorialSystem';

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
      const candidate = rawTutorial as { active?: unknown; skipped?: unknown; step?: unknown; unlockTourIndex?: unknown };
      const step = typeof candidate.step === 'string' && (TUTORIAL_STEP_ORDER as readonly string[]).includes(candidate.step)
        ? (candidate.step as TutorialState['step'])
        : null;
      if (step && typeof candidate.active === 'boolean' && typeof candidate.skipped === 'boolean') {
        parsed.tutorial = {
          active: candidate.active,
          skipped: candidate.skipped,
          step,
          ...(typeof candidate.unlockTourIndex === 'number' && Number.isFinite(candidate.unlockTourIndex)
            ? { unlockTourIndex: candidate.unlockTourIndex }
            : {}),
        };
      } else {
        delete parsed.tutorial;
      }
    } else {
      delete parsed.tutorial;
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
