import { describe, expect, it } from 'vitest';
import {
  ASSET_KEYS,
  ASSET_REGISTRY,
  IMPLEMENTED_ASSET_KEYS,
  getSkillAssetKey,
  getTreasureAssetKey,
  resolveAsset,
  resolveAssetUrl,
} from '../../src/data/manifests/assetRegistry';
import type { AssetFallbackKind } from '../../src/core/types/asset.types';
import { TREASURE_LIST } from '../../src/data/tables/treasures.table';
import { ITEM_LIST } from '../../src/data/tables/items.table';
import { SKILL_LIST } from '../../src/data/tables/skills.table';

declare const process: { cwd(): string };

const VALID_FALLBACK_KINDS: AssetFallbackKind[] = [
  'disciple_pose', 'monster_pose', 'scene_bg', 'ui_frame', 'icon_skill', 'icon_item', 'icon_treasure',
];

async function loadFs(): Promise<{
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
  readdirSync(path: string, options?: { recursive?: boolean }): string[];
}> {
  const moduleName = 'node:fs';
  return (await import(/* @vite-ignore */ moduleName)) as {
    existsSync(path: string): boolean;
    readFileSync(path: string): Uint8Array;
    readdirSync(path: string, options?: { recursive?: boolean }): string[];
  };
}

describe('资产注册表与程序化兜底', () => {
  it('全部已实装参考图与拆切 UI PNG 文件均真实存在且魔数头合规', async () => {
    const fs = await loadFs();
    expect(IMPLEMENTED_ASSET_KEYS).toHaveLength(195);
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
      } else if (entry.src!.endsWith('.jpeg') || entry.src!.endsWith('.jpg')) {
        const bytes = fs.readFileSync(target);
        expect(bytes[0]).toBe(0xff);
        expect(bytes[1]).toBe(0xd8);
        expect(bytes[2]).toBe(0xff);
      }
    }
  });

  it('弟子 Cut-in 朝向为 right 且肖像后缀为 .jpeg', () => {
    const cutins = ASSET_KEYS.filter((key) => key.startsWith('disciple.') && key.includes('.cutin_'));
    expect(cutins).toHaveLength(15);
    for (const key of cutins) {
      expect(ASSET_REGISTRY[key].facing).toBe('right');
    }
    const portraits = ASSET_KEYS.filter((key) => key.startsWith('disciple.') && key.endsWith('.portrait'));
    expect(portraits).toHaveLength(5);
    for (const key of portraits) {
      expect(ASSET_REGISTRY[key].src!.endsWith('.jpeg')).toBe(true);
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

  it('全部 111 项资产均已实装，新增 4 张场景图均以 .jpeg 结尾', () => {
    const placeholders = ASSET_KEYS.filter((key) => ASSET_REGISTRY[key].src === null);
    expect(placeholders).toHaveLength(0);
    for (const key of ['scene.title', 'scene.expedition_map', 'scene.camp', 'scene.shop'] as const) {
      const src = resolveAsset(key).src;
      expect(src).not.toBeNull();
      expect(src!.endsWith('.jpeg')).toBe(true);
    }
  });

  it('v5.0 批① 12 项门面 Key 全部注册且文件存在', async () => {
    const fs = await loadFs();
    const facadeKeys = [
      'scene.expedition_shop', 'scene.world_map', 'ui.title_logo',
      'ui.world_landmark.outer', 'ui.world_landmark.deep', 'ui.world_landmark.abyss',
      'ui.world_landmark.ancient', 'ui.world_landmark.lock',
      'ui.banner.victory', 'ui.banner.flee', 'ui.banner.retreat', 'ui.banner.wipe',
    ] as const;
    expect(facadeKeys).toHaveLength(12);
    for (const key of facadeKeys) {
      const entry = resolveAsset(key);
      expect(entry.src).not.toBeNull();
      expect(fs.existsSync(`${process.cwd().replace(/\\/g, '/')}/public${entry.src}`)).toBe(true);
    }
  });

  it('v5.0 批② 法宝/道具与批③ 技能图标按数据表完整注册', async () => {
    const fs = await loadFs();
    // 18 件法宝统一经 getTreasureAssetKey 精确查表（业务 ID 不变，资产语义化）
    for (const treasure of TREASURE_LIST) {
      const key = getTreasureAssetKey(treasure.id);
      expect(key).not.toBeNull();
      const entry = resolveAsset(key!);
      expect(entry.src!.endsWith('.jpeg')).toBe(true);
      const bytes = fs.readFileSync(`${process.cwd().replace(/\\/g, '/')}/public${entry.src}`);
      expect(bytes[0]).toBe(0xff);
      expect(bytes[1]).toBe(0xd8);
      expect(bytes[2]).toBe(0xff);
      expect(entry.fallbackLabel).toBe(treasure.name);
    }
    // 11 件道具/货币（ITEM_LIST 10 件 + spirit_stone）
    for (const itemId of [...ITEM_LIST.map((item) => item.id), 'spirit_stone']) {
      const key = `icon.item.${itemId}` as Parameters<typeof resolveAsset>[0];
      const entry = resolveAsset(key);
      expect(entry.src!.endsWith('.jpeg')).toBe(true);
      expect(fs.existsSync(`${process.cwd().replace(/\\/g, '/')}/public${entry.src}`)).toBe(true);
    }
    // 30 枚五行技能图标
    expect(SKILL_LIST).toHaveLength(30);
    for (const skill of SKILL_LIST) {
      const key = getSkillAssetKey(skill.id);
      expect(key).not.toBeNull();
      const entry = resolveAsset(key!);
      expect(entry.src!.endsWith('.jpeg')).toBe(true);
      expect(entry.fallbackElement).toBe(skill.element);
      expect(fs.existsSync(`${process.cwd().replace(/\\/g, '/')}/public${entry.src}`)).toBe(true);
    }
  });

  it('v2.0 四阶品阶 Key 全部存在且文件魔数为 PNG', async () => {
    const fs = await loadFs();
    const tierKeys = ['ui.tier.yellow', 'ui.tier.mystic', 'ui.tier.earth', 'ui.tier.heaven'] as const;
    for (const key of tierKeys) {
      const entry = resolveAsset(key);
      expect(entry.src).not.toBeNull();
      expect(entry.src!.endsWith('.png')).toBe(true);
      const bytes = fs.readFileSync(`${process.cwd().replace(/\\/g, '/')}/public${entry.src}`);
      expect(bytes[0]).toBe(0x89);
      expect(bytes[1]).toBe(0x50);
      expect(bytes[2]).toBe(0x4e);
      expect(bytes[3]).toBe(0x47);
    }
  });

  it('public/assets/images 磁盘文件与 IMPLEMENTED_ASSET_KEYS 1:1 零孤儿对齐', async () => {
    const fs = await loadFs();
    const root = `${process.cwd().replace(/\\/g, '/')}/public/assets/images`;
    const disk = fs.readdirSync(root, { recursive: true })
      .filter((entry) => /\.(png|jpe?g)$/i.test(entry))
      .map((entry) => entry.replace(/\\/g, '/'))
      .sort();
    const registered = IMPLEMENTED_ASSET_KEYS
      .map((key) => resolveAsset(key).src!.replace('/assets/images/', ''))
      .sort();
    expect(disk).toHaveLength(195);
    expect(registered).toHaveLength(195);
    expect(disk).toEqual(registered);
  });

  it('resolveAssetUrl 兼容相对与子路径 BASE_URL', () => {
    expect(resolveAssetUrl('/assets/images/scenes/sect_main.jpeg', './')).toBe('./assets/images/scenes/sect_main.jpeg');
    expect(resolveAssetUrl('/assets/images/scenes/sect_main.jpeg', '/WenXinMiJing/')).toBe('/WenXinMiJing/assets/images/scenes/sect_main.jpeg');
    expect(resolveAssetUrl('/assets/images/scenes/sect_main.jpeg', '/')).toBe('/assets/images/scenes/sect_main.jpeg');
  });
});
