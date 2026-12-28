import type { AssetKey } from '../core/types/asset.types';
import { resolveAsset } from '../data/manifests/assetRegistry';

export interface PreloadProgress {
  loaded: number;
  total: number;
  key: AssetKey | null;
  label: string;
}

export interface PreloadOptions {
  concurrency?: number;
  timeoutMs?: number;
}

export interface BackgroundPreloadOptions extends PreloadOptions {
  /** 启动前空闲让出延迟（毫秒）；> 0 时优先使用 requestIdleCallback，不支持时回退 setTimeout */
  idleDelayMs?: number;
}

export interface BackgroundPreloadHandle {
  cancel: () => void;
  done: Promise<void>;
}

const DEFAULT_CONCURRENCY = 6;
const DEFAULT_TIMEOUT_MS = 4000;

const loadedSrcCache = new Set<string>();
const inFlightLoads = new Map<string, Promise<void>>();

export function clearAssetLoaderCache(): void {
  loadedSrcCache.clear();
  inFlightLoads.clear();
}

/** 该资产是否已就绪（已缓存，或程序化兜底无需网络加载） */
export function isAssetLoaded(key: AssetKey): boolean {
  const entry = resolveAsset(key);
  if (entry.src === null) return true;
  return loadedSrcCache.has(entry.src);
}

function loadImage(src: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<void> {
  if (loadedSrcCache.has(src)) return Promise.resolve();
  const existing = inFlightLoads.get(src);
  if (existing) return existing;

  const scope = globalThis as unknown as { Image?: new () => HTMLImageElement };
  if (typeof scope.Image !== 'function') return Promise.resolve();

  const promise = new Promise<void>((resolve) => {
    const image = new scope.Image!();
    let settled = false;
    const finish = (cached: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      inFlightLoads.delete(src);
      if (cached) loadedSrcCache.add(src);
      resolve();
    };
    const timer = setTimeout(() => finish(false), Math.max(1, timeoutMs));
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = src;
  });

  inFlightLoads.set(src, promise);
  return promise;
}

/**
 * 按场景 manifest 并发预加载实装图片（默认 6 并发 + 单图 4s 超时跳过 + URL 内存缓存）；
 * src=null 的程序化水墨兜底不进网络请求，慢网或单图失败不阻塞进入场景。
 */
export async function preloadAssets(
  keys: readonly AssetKey[],
  onProgress?: (progress: PreloadProgress) => void,
  options?: PreloadOptions,
): Promise<boolean> {
  const seenSrc = new Set<string>();
  const targets: { key: AssetKey; src: string; label: string }[] = [];
  for (const key of keys) {
    const entry = resolveAsset(key);
    if (entry.src === null || seenSrc.has(entry.src)) continue;
    seenSrc.add(entry.src);
    targets.push({ key, src: entry.src, label: entry.fallbackLabel });
  }

  const total = targets.length;
  let loaded = 0;
  onProgress?.({ loaded: 0, total, key: null, label: '展卷' });
  if (total === 0) return true;

  const concurrency = Math.max(1, options?.concurrency ?? DEFAULT_CONCURRENCY);
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let nextIndex = 0;

  const worker = async (): Promise<void> => {
    while (nextIndex < total) {
      const idx = nextIndex;
      nextIndex += 1;
      const target = targets[idx];
      await loadImage(target.src, timeoutMs);
      loaded += 1;
      onProgress?.({ loaded, total, key: target.key, label: target.label });
    }
  };

  const workerCount = Math.min(concurrency, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return true;
}

/**
 * 后台分级预热：不阻塞主流程，默认 2 并发 + 5s 单图超时；
 * 复用 loadedSrcCache / inFlightLoads，已加载或 src=null 的资源直接跳过；
 * cancel() 后立即停止拉起后续未发起请求，已发起请求自然收尾，done 必定正常 resolve。
 */
export function preloadAssetsInBackground(
  keys: readonly AssetKey[],
  options?: BackgroundPreloadOptions,
): BackgroundPreloadHandle {
  const concurrency = Math.max(1, Math.floor(options?.concurrency ?? 2));
  const timeoutMs = options?.timeoutMs ?? 5000;
  const idleDelayMs = Math.max(0, options?.idleDelayMs ?? 0);
  let cancelled = false;
  let cancelIdle: (() => void) | null = null;

  const targets: { key: AssetKey; src: string }[] = [];
  const seenSrc = new Set<string>();
  for (const key of keys) {
    const entry = resolveAsset(key);
    if (entry.src === null || seenSrc.has(entry.src) || loadedSrcCache.has(entry.src)) continue;
    seenSrc.add(entry.src);
    targets.push({ key, src: entry.src });
  }

  const waitIdle = (): Promise<void> => {
    if (idleDelayMs <= 0 || cancelled) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        cancelIdle = null;
        resolve();
      };
      cancelIdle = finish;
      const scope = globalThis as unknown as {
        requestIdleCallback?: (callback: () => void, opts?: { timeout?: number }) => number;
      };
      if (typeof scope.requestIdleCallback === 'function') {
        scope.requestIdleCallback(finish, { timeout: idleDelayMs });
      } else {
        setTimeout(finish, idleDelayMs);
      }
    });
  };

  const done = (async (): Promise<void> => {
    await waitIdle();
    if (cancelled || targets.length === 0) return;
    let nextIndex = 0;
    const worker = async (): Promise<void> => {
      while (!cancelled && nextIndex < targets.length) {
        const target = targets[nextIndex];
        nextIndex += 1;
        await loadImage(target.src, timeoutMs);
      }
    };
    const workerCount = Math.min(concurrency, targets.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  })();

  return {
    cancel: () => {
      cancelled = true;
      cancelIdle?.();
    },
    done,
  };
}
