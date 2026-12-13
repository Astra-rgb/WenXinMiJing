import { describe, expect, it } from 'vitest';
import { ASSET_KEYS, ASSET_REGISTRY, IMPLEMENTED_ASSET_KEYS, resolveAsset } from '../../src/data/manifests/assetRegistry';
import type { AssetFallbackKind } from '../../src/core/types/asset.types';

declare const process: { cwd(): string };

const VALID_FALLBACK_KINDS: AssetFallbackKind[] = [
  'disciple_pose', 'monster_pose', 'scene_bg', 'ui_frame', 'icon_skill', 'icon_item', 'icon_treasure',
];

async function loadFs(): Promise<{ existsSync(path: string): boolean; readFileSync(path: string): Uint8Array }> {
  const moduleName = 'node:fs';
  return (await import(/* @vite-ignore */ moduleName)) as {
    existsSync(path: string): boolean;
    readFileSync(path: string): Uint8Array;
  };
}

describe('资产注册表与程序化兜底', () => {
  it('全部已实装参考图与拆切 UI PNG 文件均真实存在且魔数头合规', async () => {
    const fs = await loadFs();
    expect(IMPLEMENTED_ASSET_KEYS).toHaveLength(37);
    for (const key of IMPLEMENTED_ASSET_KEYS) {
      const entry = resolveAsset(key);
      expect(entry.src).not.toBeNull();
      const target = `${process.cwd().replace(/\\/g, '/')}/public${entry.src}`;
      expect(fs.existsSync(target)).toBe(true);
      if (entry.src!.endsWith('.png')) {
        const bytes = fs.readFileSync(target);
        expect(bytes[0]).toBe(0x89);
        expect(bytes[1]).toBe(0x50);
        expect(bytes[2]).toBe(0x4e);
        expect(bytes[3]).toBe(0x47);
      }
    }
  });

  it('每个 AssetKey 都有有效 src 或完整兜底元信息', () => {
    for (const key of ASSET_KEYS) {
      const entry = ASSET_REGISTRY[key];
      expect(entry.key).toBe(key);
      if (entry.src !== null) expect(entry.src.startsWith('/assets/images/')).toBe(true);
      expect(entry.fallbackLabel.trim().length).toBeGreaterThan(0);
      expect(VALID_FALLBACK_KINDS).toContain(entry.fallbackKind);
      expect(['1:1', '2:3', '16:9']).toContain(entry.aspectRatio);
      expect(['right', 'left', 'none']).toContain(entry.facing);
    }
  });

  it('未出图 Key 均为 src=null 且弟子/怪物兜底含五行与朝向', () => {
    const placeholders = ASSET_KEYS.filter((key) => ASSET_REGISTRY[key].src === null);
    expect(placeholders.length).toBeGreaterThanOrEqual(19);
    for (const key of placeholders.filter((candidate) => candidate.startsWith('disciple.'))) {
      expect(ASSET_REGISTRY[key].fallbackElement).toBeDefined();
      expect(ASSET_REGISTRY[key].facing).toBe('right');
    }
    for (const key of placeholders.filter((candidate) => candidate.startsWith('monster.'))) {
      expect(ASSET_REGISTRY[key].facing).toBe('left');
    }
    expect(resolveAsset('scene.title').src).toBeNull();
    expect(resolveAsset('scene.expedition_map').src).toBeNull();
    expect(resolveAsset('scene.camp').src).toBeNull();
    expect(resolveAsset('scene.shop').src).toBeNull();
  });
});
