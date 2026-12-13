import type { AssetKey } from '../core/types/asset.types';
import { resolveAsset } from '../data/manifests/assetRegistry';

export interface PreloadProgress {
  loaded: number;
  total: number;
  key: AssetKey | null;
  label: string;
}

function loadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const scope = globalThis as unknown as { Image?: new () => HTMLImageElement };
    if (!scope.Image) {
      resolve();
      return;
    }
    const image = new scope.Image();
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = src;
  });
}

/**
 * 按场景 manifest 预加载实装图片；src=null 的程序化水墨兜底不进网络请求。
 * 返回是否全部成功（失败不抛出，避免阻塞进入场景）。
 */
export async function preloadAssets(
  keys: readonly AssetKey[],
  onProgress?: (progress: PreloadProgress) => void,
): Promise<boolean> {
  const targets = keys
    .map((key) => ({ key, entry: resolveAsset(key) }))
    .filter((item) => item.entry.src !== null);

  const total = targets.length;
  let loaded = 0;
  onProgress?.({ loaded: 0, total, key: null, label: '展卷' });

  for (const target of targets) {
    await loadImage(target.entry.src as string);
    loaded += 1;
    onProgress?.({ loaded, total, key: target.key, label: target.entry.fallbackLabel });
  }
  return true;
}
