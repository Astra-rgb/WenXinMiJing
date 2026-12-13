import type { GameSave } from '../core/types/save.types';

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
