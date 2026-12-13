import type {
  AssetAspectRatio,
  AssetEntry,
  AssetFacing,
  AssetFallbackKind,
  AssetKey,
} from '../../core/types/asset.types';
import type { ElementType } from '../../core/types/common.types';
import { ELEMENT_LABELS } from '../../core/constants/taxonomy.constants';

function makeEntry(
  key: AssetKey,
  src: string | null,
  aspectRatio: AssetAspectRatio,
  facing: AssetFacing,
  fallbackKind: AssetFallbackKind,
  fallbackLabel: string,
  fallbackElement?: ElementType,
): AssetEntry {
  return { key, src, aspectRatio, facing, fallbackKind, fallbackLabel, fallbackElement };
}

const mutableRegistry: Partial<Record<AssetKey, AssetEntry>> = {
  'scene.sect_main': makeEntry('scene.sect_main', '/assets/images/scenes/sect_main.jpeg', '16:9', 'none', 'scene_bg', '宗门山水长卷'),
  'scene.combat_outer': makeEntry('scene.combat_outer', '/assets/images/scenes/combat_outer.jpeg', '16:9', 'none', 'scene_bg', '荒林古道战场'),
  'monster.rotten_wood_puppet.idle': makeEntry('monster.rotten_wood_puppet.idle', '/assets/images/monsters/rotten_wood_puppet_idle.jpeg', '2:3', 'left', 'monster_pose', '腐木傀儡·待机'),
  'ui.panel_frame_9slice': makeEntry('ui.panel_frame_9slice', '/assets/images/ui/panel_frame_9slice.png', '1:1', 'none', 'ui_frame', '九宫格素绢墨框'),
  'ui.slot_frame_square': makeEntry('ui.slot_frame_square', '/assets/images/ui/slot_frame_square.png', '1:1', 'none', 'ui_frame', '方形墨槽位框'),
  'ui.tier_badges_4': makeEntry('ui.tier_badges_4', '/assets/images/ui/tier_badges_4.jpeg', '1:1', 'none', 'ui_frame', '四阶古风品阶底徽'),
  'ui.seal_and_miasma_badges': makeEntry('ui.seal_and_miasma_badges', '/assets/images/ui/seal_and_miasma_badges.jpeg', '1:1', 'none', 'ui_frame', '固化金印与迷障云纹徽'),
  'ui.combat_target_ring': makeEntry('ui.combat_target_ring', '/assets/images/ui/combat_target_ring.png', '16:9', 'none', 'ui_frame', '朱砂水墨选择光圈'),
  'ui.vermilion_seal_btn': makeEntry('ui.vermilion_seal_btn', '/assets/images/ui/vermilion_seal_btn.jpeg', '1:1', 'none', 'ui_frame', '朱砂篆刻主印章'),
  'ui.brush_bars_kit': makeEntry('ui.brush_bars_kit', '/assets/images/ui/brush_bars_kit.jpeg', '16:9', 'none', 'ui_frame', '毛笔笔刷进度条套件'),
  'ui.ap_orbs_kit': makeEntry('ui.ap_orbs_kit', '/assets/images/ui/ap_orbs_kit.jpeg', '16:9', 'none', 'ui_frame', '水墨 AP 灵气圆珠'),
  'ui.secondary_btn_bar': makeEntry('ui.secondary_btn_bar', '/assets/images/ui/secondary_btn_bar.jpeg', '16:9', 'none', 'ui_frame', '素绢次级横条按钮底板'),
  'ui.bar_frame': makeEntry('ui.bar_frame', '/assets/images/ui/bar_frame.png', '16:9', 'none', 'ui_frame', '毛笔进度条空槽框'),
  'ui.bar_hp_brush': makeEntry('ui.bar_hp_brush', '/assets/images/ui/bar_hp_brush.png', '16:9', 'none', 'ui_frame', '暗绛红血气毛笔条'),
  'ui.bar_daoheart_brush': makeEntry('ui.bar_daoheart_brush', '/assets/images/ui/bar_daoheart_brush.png', '16:9', 'none', 'ui_frame', '青墨渐变道心/经验条'),
  'ui.ap_bead_filled': makeEntry('ui.ap_bead_filled', '/assets/images/ui/ap_bead_filled.png', '1:1', 'none', 'ui_frame', '充盈灵气玉珠'),
  'ui.ap_bead_empty': makeEntry('ui.ap_bead_empty', '/assets/images/ui/ap_bead_empty.png', '1:1', 'none', 'ui_frame', '空心待充墨环珠'),
  'ui.btn_seal_vermilion': makeEntry('ui.btn_seal_vermilion', '/assets/images/ui/btn_seal_vermilion.png', '1:1', 'none', 'ui_frame', '朱砂红方形篆刻按钮底图'),
  'ui.btn_silk_secondary': makeEntry('ui.btn_silk_secondary', '/assets/images/ui/btn_silk_secondary.png', '16:9', 'none', 'ui_frame', '素绢古风次级横条按钮底板'),
  'ui.tier_yellow': makeEntry('ui.tier_yellow', '/assets/images/ui/tier_yellow.png', '1:1', 'none', 'ui_frame', '黄级古风菱形底徽'),
  'ui.tier_xuan': makeEntry('ui.tier_xuan', '/assets/images/ui/tier_xuan.png', '1:1', 'none', 'ui_frame', '玄级古风菱形底徽'),
  'ui.tier_di': makeEntry('ui.tier_di', '/assets/images/ui/tier_di.png', '1:1', 'none', 'ui_frame', '地级古风菱形底徽'),
  'ui.tier_tian': makeEntry('ui.tier_tian', '/assets/images/ui/tier_tian.png', '1:1', 'none', 'ui_frame', '天级古风菱形底徽'),
  'ui.trait_lock_seal': makeEntry('ui.trait_lock_seal', '/assets/images/ui/trait_lock_seal.png', '1:1', 'none', 'ui_frame', '性格固化金印角标'),
  'ui.mist_cloud_badge': makeEntry('ui.mist_cloud_badge', '/assets/images/ui/mist_cloud_badge.png', '1:1', 'none', 'ui_frame', '顶栏迷障云纹圆底徽'),
  'anchor.treasure_4tier_sample': makeEntry('anchor.treasure_4tier_sample', '/assets/images/anchors/treasure_4tier_sample.jpeg', '1:1', 'none', 'icon_treasure', '四品阶法宝样本'),
  'disciple.metal.stand': makeEntry('disciple.metal.stand', '/assets/images/disciples/metal_f_stand.jpeg', '2:3', 'right', 'disciple_pose', '金系女修·站立', 'metal'),
  'disciple.metal.portrait': makeEntry('disciple.metal.portrait', '/assets/images/disciples/metal_f_portrait.jpeg', '1:1', 'right', 'disciple_pose', '金系女修·头像', 'metal'),
  'disciple.metal.idle': makeEntry('disciple.metal.idle', '/assets/images/disciples/metal_f_idle.jpeg', '2:3', 'right', 'disciple_pose', '金系女修·备战', 'metal'),
  'disciple.metal.attack': makeEntry('disciple.metal.attack', '/assets/images/disciples/metal_f_attack.jpeg', '16:9', 'right', 'disciple_pose', '金系女修·攻击', 'metal'),
  'disciple.metal.hit': makeEntry('disciple.metal.hit', '/assets/images/disciples/metal_f_hit.jpeg', '16:9', 'right', 'disciple_pose', '金系女修·受击', 'metal'),
  'disciple.metal.potion': makeEntry('disciple.metal.potion', '/assets/images/disciples/metal_f_potion.jpeg', '2:3', 'right', 'disciple_pose', '金系女修·服丹', 'metal'),
  'disciple.metal.deaths_door': makeEntry('disciple.metal.deaths_door', '/assets/images/disciples/metal_f_deaths_door.jpeg', '2:3', 'right', 'disciple_pose', '金系女修·濒死', 'metal'),
  'disciple.metal.dead': makeEntry('disciple.metal.dead', '/assets/images/disciples/metal_f_dead.jpeg', '1:1', 'none', 'disciple_pose', '金系女修·阵亡', 'metal'),
  'disciple.metal.cutin_enlightened': makeEntry('disciple.metal.cutin_enlightened', '/assets/images/disciples/metal_f_cutin_enlightened.jpeg', '16:9', 'none', 'disciple_pose', '金系女修·通明特写', 'metal'),
  'disciple.metal.cutin_dusty': makeEntry('disciple.metal.cutin_dusty', '/assets/images/disciples/metal_f_cutin_dusty.jpeg', '16:9', 'none', 'disciple_pose', '金系女修·入魔特写', 'metal'),
  'disciple.metal.cutin_broken': makeEntry('disciple.metal.cutin_broken', '/assets/images/disciples/metal_f_cutin_broken.jpeg', '16:9', 'none', 'disciple_pose', '金系女修·魔化特写', 'metal'),
};

const placeholderElements: ElementType[] = ['wood', 'water', 'fire', 'earth'];
const placeholderPoses: { pose: 'stand' | 'idle' | 'portrait'; label: string; ratio: AssetAspectRatio }[] = [
  { pose: 'stand', label: '站立', ratio: '2:3' },
  { pose: 'idle', label: '备战', ratio: '2:3' },
  { pose: 'portrait', label: '头像', ratio: '1:1' },
];

for (const element of placeholderElements) {
  for (const { pose, label, ratio } of placeholderPoses) {
    const key = `disciple.${element}.${pose}` as AssetKey;
    mutableRegistry[key] = makeEntry(key, null, ratio, 'right', 'disciple_pose', `${ELEMENT_LABELS[element]}系弟子·${label}`, element);
  }
}

const placeholderMonsters: { id: 'heart_corrupt_crow' | 'crimson_tail_fox' | 'stone_smash_ape'; label: string }[] = [
  { id: 'heart_corrupt_crow', label: '蚀心妖鸦' },
  { id: 'crimson_tail_fox', label: '赤尾炎狐' },
  { id: 'stone_smash_ape', label: '碎石魔猿' },
];
for (const monster of placeholderMonsters) {
  const key = `monster.${monster.id}.idle` as AssetKey;
  mutableRegistry[key] = makeEntry(key, null, '2:3', 'left', 'monster_pose', `${monster.label}·待机`);
}

const placeholderScenes: { key: Extract<AssetKey, 'scene.title' | 'scene.expedition_map' | 'scene.camp' | 'scene.shop'>; label: string }[] = [
  { key: 'scene.title', label: '水墨主封绘' },
  { key: 'scene.expedition_map', label: '秘境舆图' },
  { key: 'scene.camp', label: '营地插画' },
  { key: 'scene.shop', label: '秘境商店插画' },
];
for (const scene of placeholderScenes) {
  mutableRegistry[scene.key] = makeEntry(scene.key, null, '16:9', 'none', 'scene_bg', scene.label);
}

export const ASSET_REGISTRY = mutableRegistry as Readonly<Record<AssetKey, AssetEntry>>;

export const ASSET_KEYS: readonly AssetKey[] = Object.keys(ASSET_REGISTRY) as AssetKey[];

export const IMPLEMENTED_ASSET_KEYS: readonly AssetKey[] = ASSET_KEYS.filter((key) => ASSET_REGISTRY[key].src !== null);

export function resolveAsset(key: AssetKey): AssetEntry {
  const entry = ASSET_REGISTRY[key];
  if (!entry) throw new Error(`未注册的资产 Key: ${key}`);
  return entry;
}

export function isAssetKey(key: string): key is AssetKey {
  return Object.prototype.hasOwnProperty.call(ASSET_REGISTRY, key);
}
