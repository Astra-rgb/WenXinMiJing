import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAssetLoaderCache, preloadAssets, type PreloadProgress } from '../../src/services/AssetLoader';
import type { AssetKey } from '../../src/core/types/asset.types';

const TEST_KEYS: readonly AssetKey[] = [
  'scene.title',
  'ui.title_logo',
  'ui.panel_frame_9slice',
  'ui.slot_frame_square',
  'ui.bar_frame',
  'ui.bar_hp_brush',
  'ui.bar_daoheart_brush',
  'ui.ap_bead_filled',
];

const originalImage = (globalThis as unknown as { Image?: unknown }).Image;

afterEach(() => {
  clearAssetLoaderCache();
  if (originalImage === undefined) {
    delete (globalThis as unknown as { Image?: unknown }).Image;
  } else {
    (globalThis as unknown as { Image?: unknown }).Image = originalImage;
  }
  vi.useRealTimers();
});

describe('AssetLoader 并发、超时与缓存', () => {
  it('按并发限制加载并单调汇报 loaded/total 进度', async () => {
    let active = 0;
    let maxActive = 0;
    const createdSrcs: string[] = [];

    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        createdSrcs.push(value);
        active += 1;
        maxActive = Math.max(maxActive, active);
        setTimeout(() => {
          active -= 1;
          this.onload?.();
        }, 5);
      }
    }

    (globalThis as unknown as { Image: unknown }).Image = MockImage;
    const progressEvents: PreloadProgress[] = [];
    const ok = await preloadAssets(TEST_KEYS, (p) => progressEvents.push(p), { concurrency: 3, timeoutMs: 500 });

    expect(ok).toBe(true);
    expect(createdSrcs).toHaveLength(TEST_KEYS.length);
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(progressEvents[0]?.loaded).toBe(0);
    expect(progressEvents[progressEvents.length - 1]?.loaded).toBe(TEST_KEYS.length);
    for (let i = 1; i < progressEvents.length; i += 1) {
      expect(progressEvents[i].loaded).toBeGreaterThanOrEqual(progressEvents[i - 1].loaded);
    }
  });

  it('单图挂起无响应时按 timeoutMs 超时跳过不卡死', async () => {
    vi.useFakeTimers();

    class StalledImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        // 故意永不触发 onload/onerror
      }
    }

    (globalThis as unknown as { Image: unknown }).Image = StalledImage;
    const promise = preloadAssets(['scene.title', 'ui.title_logo'], undefined, { concurrency: 2, timeoutMs: 250 });

    await vi.advanceTimersByTimeAsync(300);
    await expect(promise).resolves.toBe(true);
  });

  it('已成功加载的 URL 命中内存缓存时不重复发起 Image 请求', async () => {
    let createdCount = 0;

    class FastImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        createdCount += 1;
        this.onload?.();
      }
    }

    (globalThis as unknown as { Image: unknown }).Image = FastImage;
    await preloadAssets(['scene.title', 'ui.title_logo']);
    expect(createdCount).toBe(2);

    await preloadAssets(['scene.title', 'ui.title_logo']);
    expect(createdCount).toBe(2);
  });
});
