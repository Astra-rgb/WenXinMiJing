import type { SceneId } from '../../core/constants/scene.constants';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import type { StoreSlice } from '../useGameStore';

export type ToastTone = 'ink' | 'seal' | 'warn';

export interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}

export interface AppSettings {
  bgmVolume: number;
  sfxVolume: number;
  battleSpeed: 1 | 1.5 | 2;
  cutInSimple: boolean;
}

export interface LoadingState {
  active: boolean;
  progress: number;
  loaded: number;
  total: number;
  label: string;
  targetScene: SceneId | null;
}

export interface ConfirmRequest {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
}

export interface AppSlice {
  scene: SceneId;
  loading: LoadingState;
  paused: boolean;
  settings: AppSettings;
  toasts: ToastItem[];
  confirm: ConfirmRequest | null;
  bootReady: boolean;

  setScene: (scene: SceneId) => void;
  setBootReady: (ready: boolean) => void;
  startLoading: (target: SceneId) => void;
  reportLoading: (progress: { loaded: number; total: number; label?: string }) => void;
  finishLoading: () => void;
  setPaused: (paused: boolean) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  pushToast: (text: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
  requestConfirm: (request: ConfirmRequest) => void;
  resolveConfirm: (approved: boolean) => void;
}

const DEFAULT_LOADING: LoadingState = {
  active: false,
  progress: 0,
  loaded: 0,
  total: 0,
  label: '',
  targetScene: null,
};

let toastSequence = 0;

export const createAppSlice: StoreSlice<AppSlice> = (set, get) => ({
  scene: SCENE_IDS.boot,
  loading: { ...DEFAULT_LOADING },
  paused: false,
  settings: { bgmVolume: 0.4, sfxVolume: 0.7, battleSpeed: 1, cutInSimple: false },
  toasts: [],
  confirm: null,
  bootReady: false,

  setScene: (scene) => set({ scene }),
  setBootReady: (ready) => set({ bootReady: ready }),

  startLoading: (target) =>
    set({
      loading: { active: true, progress: 0, loaded: 0, total: 0, label: '展卷', targetScene: target },
      scene: SCENE_IDS.loading,
    }),

  reportLoading: ({ loaded, total, label }) =>
    set({
      loading: {
        ...get().loading,
        loaded,
        total,
        progress: total > 0 ? Math.min(1, loaded / total) : 1,
        label: label ?? get().loading.label,
      },
    }),

  finishLoading: () => {
    const target = get().loading.targetScene ?? SCENE_IDS.title;
    set({ scene: target, loading: { ...DEFAULT_LOADING } });
  },

  setPaused: (paused) => set({ paused }),

  updateSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

  pushToast: (text, tone = 'ink') => {
    toastSequence += 1;
    const toast: ToastItem = { id: toastSequence, text, tone };
    set({ toasts: [...get().toasts.slice(-3), toast] });
    setTimeout(() => {
      set({ toasts: get().toasts.filter((item) => item.id !== toast.id) });
    }, 2600);
  },

  dismissToast: (id) => set({ toasts: get().toasts.filter((item) => item.id !== id) }),

  requestConfirm: (request) => set({ confirm: request }),

  resolveConfirm: (approved) => {
    const request = get().confirm;
    set({ confirm: null });
    if (approved && request) request.onConfirm();
  },
});
