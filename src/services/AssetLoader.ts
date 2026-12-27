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

const DEFAULT_CONCURRENCY = 6;
const DEFAULT_TIMEOUT_MS = 4000;

const loadedSrcCache = new Set<string>();
const inFlightLoads = new Map<string, Promise<void>>();

export function clearAssetLoaderCache(): void {
  loadedSrcCache.clear();
  inFlightLoads.clear();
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
