import { create } from 'zustand';
import type { StateCreator } from 'zustand';
import { createAppSlice, type AppSlice } from './slices/app.slice';
import { createSectSlice, type SectSlice } from './slices/sect.slice';
import { createExpeditionSlice, type ExpeditionSlice } from './slices/expedition.slice';
import { createCombatSlice, type CombatSlice } from './slices/combat.slice';

export type GameStore = AppSlice & SectSlice & ExpeditionSlice & CombatSlice;

export type StoreSlice<T> = StateCreator<GameStore, [], [], T>;

export const useGameStore = create<GameStore>()((...args) => ({
  ...createAppSlice(...args),
  ...createSectSlice(...args),
  ...createExpeditionSlice(...args),
  ...createCombatSlice(...args),
}));

/** 测试与非 React 代码可直接读写同一份状态 */
export const gameStore = useGameStore;
