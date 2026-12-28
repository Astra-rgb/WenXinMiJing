import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearAssetLoaderCache,
  isAssetLoaded,
  preloadAssets,
  preloadAssetsInBackground,
  type PreloadProgress,
} from '../../src/services/AssetLoader';
import {
  buildCombatEssentialKeys,
  buildExpeditionPreloadPlan,
} from '../../src/data/manifests/outer.manifest';
import { IMPLEMENTED_ASSET_KEYS } from '../../src/data/manifests/assetRegistry';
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

describe('SPEC-053：三级分级预加载', () => {
  it('isAssetLoaded 在预加载前后准确反映缓存状态', async () => {
    class FastImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        this.onload?.();
      }
    }

    (globalThis as unknown as { Image: unknown }).Image = FastImage;
    expect(isAssetLoaded('scene.title')).toBe(false);
    expect(isAssetLoaded('ui.title_logo')).toBe(false);
    await preloadAssets(['scene.title']);
    expect(isAssetLoaded('scene.title')).toBe(true);
    expect(isAssetLoaded('ui.title_logo')).toBe(false);
  });

  it('preloadAssetsInBackground 跳过已缓存资源、去重并按低并发预热', async () => {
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
    await preloadAssets(['scene.title', 'ui.title_logo']);
    createdSrcs.length = 0;
    maxActive = 0;

    const handle = preloadAssetsInBackground(
      [...TEST_KEYS, 'scene.title', 'scene.title'],
      { concurrency: 2, timeoutMs: 500 },
    );
    await handle.done;

    expect(createdSrcs).toHaveLength(TEST_KEYS.length - 2);
    expect(new Set(createdSrcs).size).toBe(createdSrcs.length);
    expect(maxActive).toBeLessThanOrEqual(2);
    for (const key of TEST_KEYS) expect(isAssetLoaded(key)).toBe(true);
  });

  it('preloadAssetsInBackground cancel() 中断未发起加载且 done 正常 resolve', async () => {
    const createdSrcs: string[] = [];
    const pending: Array<() => void> = [];

    class ManualImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        createdSrcs.push(value);
        pending.push(() => this.onload?.());
      }
    }

    (globalThis as unknown as { Image: unknown }).Image = ManualImage;
    const handle = preloadAssetsInBackground(TEST_KEYS, { concurrency: 2, timeoutMs: 5000 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(createdSrcs).toHaveLength(2);

    handle.cancel();
    for (const finish of pending) finish();
    await expect(handle.done).resolves.toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(createdSrcs).toHaveLength(2);
    expect(isAssetLoaded('scene.title')).toBe(true);
  });

  it('preloadAssetsInBackground 在 idleDelayMs 等待期间 cancel() 立即结束且不发起请求', async () => {
    let createdCount = 0;
    class CountingImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        createdCount += 1;
      }
    }
    vi.useFakeTimers();
    (globalThis as unknown as { Image: unknown }).Image = CountingImage;
    const handle = preloadAssetsInBackground(TEST_KEYS, { concurrency: 2, timeoutMs: 5000, idleDelayMs: 10000 });
    handle.cancel();
    await expect(handle.done).resolves.toBeUndefined();
    expect(createdCount).toBe(0);
  });

  it('buildExpeditionPreloadPlan 按上阵灵根裁剪三级清单，buildCombatEssentialKeys 仅补首屏与 idle', () => {
    const plan = buildExpeditionPreloadPlan(['fire', 'fire']);
    expect(plan.essential).toEqual([
      'scene.expedition_map',
      'ui.panel_frame_9slice',
      'ui.slot_frame_square',
      'ui.mist_cloud_badge',
      'ui.combat_target_ring',
      'disciple.fire.portrait',
    ]);
    for (const key of plan.essential) {
      expect(key.startsWith('monster.')).toBe(false);
      expect(key).not.toMatch(/^disciple\.(metal|wood|water|earth)\./);
      expect(key).not.toMatch(/\.(idle|attack|hit|deaths_door|dead)$/);
    }

    expect(plan.warmCombat).toContain('scene.combat_outer');
    for (const pose of ['idle', 'attack', 'hit'] as const) {
      expect(plan.warmCombat).toContain(`disciple.fire.${pose}`);
      for (const monster of ['rotten_wood_puppet', 'heart_corrupt_crow', 'crimson_tail_fox']) {
        expect(plan.warmCombat).toContain(`monster.${monster}.${pose}`);
      }
    }
    expect(plan.warmCombat).not.toContain('disciple.fire.portrait');
    expect(plan.warmCombat).not.toContain('disciple.fire.deaths_door');
    expect(plan.warmCombat).not.toContain('monster.stone_smash_ape.idle');
    expect(plan.warmCombat.some((key) => key.startsWith('disciple.metal.'))).toBe(false);

    for (const key of [
      'scene.camp',
      'scene.shop',
      'ui.chest_closed',
      'ui.chest_open',
      'scene.cutin_bg.enlightened',
      'scene.cutin_bg.dusty',
      'scene.cutin_bg.broken',
      'ui.banner.victory',
      'ui.banner.flee',
      'ui.banner.retreat',
      'ui.banner.wipe',
      'disciple.fire.deaths_door',
      'disciple.fire.dead',
      'monster.stone_smash_ape.idle',
      'monster.stone_smash_ape.attack',
      'monster.stone_smash_ape.hit',
    ] as const) {
      expect(plan.idleExtras).toContain(key);
    }
    expect(plan.idleExtras.some((key) => key.startsWith('disciple.metal.'))).toBe(false);

    const tutorialPlan = buildExpeditionPreloadPlan(['fire'], { isTutorial: true });
    expect(tutorialPlan.essential).toContain('disciple.fire.portrait');
    expect(tutorialPlan.idleExtras).not.toContain('monster.stone_smash_ape.idle');
    expect(tutorialPlan.idleExtras).toContain('scene.camp');

    const fallbackPlan = buildExpeditionPreloadPlan([]);
    for (const element of ['metal', 'wood', 'water', 'fire', 'earth'] as const) {
      expect(fallbackPlan.essential).toContain(`disciple.${element}.portrait`);
      expect(fallbackPlan.warmCombat).toContain(`disciple.${element}.idle`);
      expect(fallbackPlan.warmCombat).toContain(`disciple.${element}.attack`);
      expect(fallbackPlan.warmCombat).toContain(`disciple.${element}.hit`);
      expect(fallbackPlan.idleExtras).toContain(`disciple.${element}.deaths_door`);
      expect(fallbackPlan.idleExtras).toContain(`disciple.${element}.dead`);
    }
    for (const key of [...plan.essential, ...plan.warmCombat, ...plan.idleExtras, ...fallbackPlan.essential]) {
      expect(IMPLEMENTED_ASSET_KEYS).toContain(key);
    }

    const combatKeys = buildCombatEssentialKeys(['water'], ['rotten_wood_puppet']);
    expect(combatKeys).toEqual([
      'scene.combat_outer',
      'ui.panel_frame_9slice',
      'ui.slot_frame_square',
      'ui.combat_target_ring',
      'disciple.water.idle',
      'monster.rotten_wood_puppet.idle',
    ]);
    expect(combatKeys).not.toContain('disciple.water.portrait');
    expect(combatKeys).not.toContain('monster.rotten_wood_puppet.attack');

    const fallbackCombatKeys = buildCombatEssentialKeys([]);
    expect(fallbackCombatKeys).toEqual(expect.arrayContaining(['disciple.metal.idle', 'disciple.earth.idle']));
  });
});
