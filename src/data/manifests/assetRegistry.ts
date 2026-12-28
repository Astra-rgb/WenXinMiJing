import type {
  AssetAspectRatio,
  AssetEntry,
  AssetFacing,
  AssetFallbackKind,
  AssetKey,
  BannerKey,
  DisciplePoseKey,
  ItemIconKey,
  MonsterIdKey,
  SkillIconKey,
  TreasureIconKey,
  WorldLandmarkKey,
} from '../../core/types/asset.types';
import type { ElementType, QualityTier } from '../../core/types/common.types';
import { ELEMENT_LABELS } from '../../core/constants/taxonomy.constants';
import { TREASURES } from '../tables/treasures.table';

function makeEntry(
  key: AssetKey,
  src: string | null,
  aspectRatio: AssetAspectRatio,
  facing: AssetFacing,
  fallbackKind: AssetFallbackKind,
  fallbackLabel: string,
  fallbackElement?: ElementType,
  fallbackTier?: QualityTier,
): AssetEntry {
  return { key, src, aspectRatio, facing, fallbackKind, fallbackLabel, fallbackElement, fallbackTier };
}

const mutableRegistry: Partial<Record<AssetKey, AssetEntry>> = {
  'scene.sect_main': makeEntry('scene.sect_main', '/assets/images/scenes/sect_main.jpeg', '16:9', 'none', 'scene_bg', '宗门山水长卷'),
  'scene.combat_outer': makeEntry('scene.combat_outer', '/assets/images/scenes/combat_outer.jpeg', '16:9', 'none', 'scene_bg', '荒林古道战场'),
  'scene.sect_building.meditation': makeEntry('scene.sect_building.meditation', '/assets/images/scenes/sect_building_meditation.png', '16:9', 'none', 'scene_bg', '静心观独立透明建筑'),
  'scene.sect_building.discipline': makeEntry('scene.sect_building.discipline', '/assets/images/scenes/sect_building_discipline.png', '16:9', 'none', 'scene_bg', '戒律院独立透明建筑'),
  'scene.sect_building.library': makeEntry('scene.sect_building.library', '/assets/images/scenes/sect_building_library.png', '16:9', 'none', 'scene_bg', '藏经阁独立透明建筑'),
  'scene.sect_building.forge': makeEntry('scene.sect_building.forge', '/assets/images/scenes/sect_building_forge.png', '16:9', 'none', 'scene_bg', '炼器坊独立透明建筑'),
  'scene.sect_building.courtyard': makeEntry('scene.sect_building.courtyard', '/assets/images/scenes/sect_building_courtyard.png', '16:9', 'none', 'scene_bg', '弟子前院独立透明建筑'),
  'scene.sect_meditation_interior': makeEntry('scene.sect_meditation_interior', '/assets/images/scenes/sect_meditation_interior.jpeg', '16:9', 'none', 'scene_bg', '静心观禅室内景'),
  'scene.sect_discipline_interior': makeEntry('scene.sect_discipline_interior', '/assets/images/scenes/sect_discipline_interior.jpeg', '16:9', 'none', 'scene_bg', '戒律院殿堂内景'),
  'scene.sect_forge_interior': makeEntry('scene.sect_forge_interior', '/assets/images/scenes/sect_forge_interior.jpeg', '16:9', 'none', 'scene_bg', '炼器坊殿堂内景'),
  'scene.sect_library_interior': makeEntry('scene.sect_library_interior', '/assets/images/scenes/sect_library_interior.jpeg', '16:9', 'none', 'scene_bg', '藏经阁殿堂内景'),
  'scene.sect_courtyard_interior': makeEntry('scene.sect_courtyard_interior', '/assets/images/scenes/sect_courtyard_interior.jpeg', '16:9', 'none', 'scene_bg', '弟子前院内景'),
  'scene.cutin_bg.enlightened': makeEntry('scene.cutin_bg.enlightened', '/assets/images/scenes/cutin_bg_enlightened.jpeg', '16:9', 'none', 'scene_bg', '道心通明觉醒背景'),
  'scene.cutin_bg.dusty': makeEntry('scene.cutin_bg.dusty', '/assets/images/scenes/cutin_bg_dusty.jpeg', '16:9', 'none', 'scene_bg', '道心蒙尘入魔背景'),
  'scene.cutin_bg.broken': makeEntry('scene.cutin_bg.broken', '/assets/images/scenes/cutin_bg_broken.jpeg', '16:9', 'none', 'scene_bg', '道心破碎魔化背景'),
  'icon.meditation.sit': makeEntry('icon.meditation.sit', '/assets/images/icons/meditation_sit.jpeg', '1:1', 'none', 'icon_item', '静心观·打坐'),
  'icon.meditation.tea': makeEntry('icon.meditation.tea', '/assets/images/icons/meditation_tea.jpeg', '1:1', 'none', 'icon_item', '静心观·喝茶'),
  'icon.meditation.inquire': makeEntry('icon.meditation.inquire', '/assets/images/icons/meditation_inquire.jpeg', '1:1', 'none', 'icon_item', '静心观·问心'),
  'icon.discipline.self': makeEntry('icon.discipline.self', '/assets/images/icons/discipline_self.jpeg', '1:1', 'none', 'icon_item', '戒律院·自律'),
  'icon.discipline.abstain': makeEntry('icon.discipline.abstain', '/assets/images/icons/discipline_abstain.jpeg', '1:1', 'none', 'icon_item', '戒律院·戒断'),
  'icon.forge.spirit': makeEntry('icon.forge.spirit', '/assets/images/icons/forge_spirit.jpeg', '1:1', 'none', 'icon_item', '炼器坊·灵力强化'),
  'icon.forge.hp': makeEntry('icon.forge.hp', '/assets/images/icons/forge_hp.jpeg', '1:1', 'none', 'icon_item', '炼器坊·生命强化'),
  'ui.meditation_cushion': makeEntry('ui.meditation_cushion', '/assets/images/ui/meditation_cushion.jpeg', '1:1', 'none', 'ui_frame', '静心观蒲团底座'),
  'ui.panel_frame_9slice': makeEntry('ui.panel_frame_9slice', '/assets/images/ui/panel_frame_9slice.png', '1:1', 'none', 'ui_frame', '九宫格素绢墨框'),
  'ui.slot_frame_square': makeEntry('ui.slot_frame_square', '/assets/images/ui/slot_frame_square.png', '1:1', 'none', 'ui_frame', '方形墨槽位框'),
  'ui.combat_target_ring': makeEntry('ui.combat_target_ring', '/assets/images/ui/combat_target_ring.png', '16:9', 'none', 'ui_frame', '朱砂水墨选择光圈'),
  'ui.bar_frame': makeEntry('ui.bar_frame', '/assets/images/ui/bar_frame.png', '16:9', 'none', 'ui_frame', '毛笔进度条空槽框'),
  'ui.bar_hp_brush': makeEntry('ui.bar_hp_brush', '/assets/images/ui/bar_hp_brush.png', '16:9', 'none', 'ui_frame', '暗绛红血气毛笔条'),
  'ui.bar_daoheart_brush': makeEntry('ui.bar_daoheart_brush', '/assets/images/ui/bar_daoheart_brush.png', '16:9', 'none', 'ui_frame', '青墨渐变道心/经验条'),
  'ui.ap_bead_filled': makeEntry('ui.ap_bead_filled', '/assets/images/ui/ap_bead_filled.png', '1:1', 'none', 'ui_frame', '充盈灵气玉珠'),
  'ui.ap_bead_empty': makeEntry('ui.ap_bead_empty', '/assets/images/ui/ap_bead_empty.png', '1:1', 'none', 'ui_frame', '空心待充墨环珠'),
  'ui.btn_seal_vermilion': makeEntry('ui.btn_seal_vermilion', '/assets/images/ui/btn_seal_vermilion.png', '1:1', 'none', 'ui_frame', '朱砂红方形篆刻按钮底图'),
  'ui.btn_silk_secondary': makeEntry('ui.btn_silk_secondary', '/assets/images/ui/btn_silk_secondary.png', '16:9', 'none', 'ui_frame', '素绢古风次级横条按钮底板'),
  'ui.tier.yellow': makeEntry('ui.tier.yellow', '/assets/images/ui/tier_yellow.png', '1:1', 'none', 'ui_frame', '黄级古风菱形底徽'),
  'ui.tier.mystic': makeEntry('ui.tier.mystic', '/assets/images/ui/tier_mystic.png', '1:1', 'none', 'ui_frame', '玄级古风菱形底徽'),
  'ui.tier.earth': makeEntry('ui.tier.earth', '/assets/images/ui/tier_earth.png', '1:1', 'none', 'ui_frame', '地级古风菱形底徽'),
  'ui.tier.heaven': makeEntry('ui.tier.heaven', '/assets/images/ui/tier_heaven.png', '1:1', 'none', 'ui_frame', '天级古风菱形底徽'),
  'ui.trait_lock_seal': makeEntry('ui.trait_lock_seal', '/assets/images/ui/trait_lock_seal.png', '1:1', 'none', 'ui_frame', '性格固化金印角标'),
  'ui.mist_cloud_badge': makeEntry('ui.mist_cloud_badge', '/assets/images/ui/mist_cloud_badge.png', '1:1', 'none', 'ui_frame', '顶栏迷障云纹圆底徽'),
  'ui.upgrade_done': makeEntry('ui.upgrade_done', '/assets/images/ui/upgrade_done.png', '1:1', 'none', 'ui_frame', '升阶已升级玉莲徽'),
  'ui.upgrade_next': makeEntry('ui.upgrade_next', '/assets/images/ui/upgrade_next.png', '1:1', 'none', 'ui_frame', '升阶待升级朱砂印'),
  'ui.upgrade_locked': makeEntry('ui.upgrade_locked', '/assets/images/ui/upgrade_locked.png', '1:1', 'none', 'ui_frame', '升阶未解锁玄墨锁'),
};

const DISCIPLE_PREFIX: Record<ElementType, string> = {
  metal: 'metal_f',
  wood: 'wood_f',
  water: 'water_m',
  fire: 'fire_f',
  earth: 'earth_m',
};

const DISCIPLE_ROLE: Record<ElementType, string> = {
  metal: '金系女修',
  wood: '木系女修',
  water: '水系男修',
  fire: '火系女修',
  earth: '土系男修',
};

const DISCIPLE_POSES: { pose: DisciplePoseKey; label: string; ratio: AssetAspectRatio; facing: AssetFacing }[] = [
  { pose: 'stand', label: '站立', ratio: '2:3', facing: 'right' },
  { pose: 'portrait', label: '头像', ratio: '1:1', facing: 'right' },
  { pose: 'idle', label: '备战', ratio: '2:3', facing: 'right' },
  { pose: 'attack', label: '攻击', ratio: '16:9', facing: 'right' },
  { pose: 'hit', label: '受击', ratio: '16:9', facing: 'right' },
  { pose: 'deaths_door', label: '濒死', ratio: '2:3', facing: 'right' },
  { pose: 'dead', label: '阵亡', ratio: '1:1', facing: 'none' },
  { pose: 'cutin_enlightened', label: '通明特写', ratio: '16:9', facing: 'right' },
  { pose: 'cutin_dusty', label: '入魔特写', ratio: '16:9', facing: 'right' },
  { pose: 'cutin_broken', label: '魔化特写', ratio: '16:9', facing: 'right' },
];

for (const element of Object.keys(DISCIPLE_PREFIX) as ElementType[]) {
  const prefix = DISCIPLE_PREFIX[element];
  const roleLabel = DISCIPLE_ROLE[element] ?? `${ELEMENT_LABELS[element]}系弟子`;
  for (const { pose, label, ratio, facing } of DISCIPLE_POSES) {
    const key = `disciple.${element}.${pose}` as AssetKey;
    const ext = pose === 'portrait' ? 'jpeg' : 'png';
    const src = `/assets/images/disciples/${prefix}_${pose}.${ext}`;
    mutableRegistry[key] = makeEntry(key, src, ratio, facing, 'disciple_pose', `${roleLabel}·${label}`, element);
  }
}

const OUTER_MONSTERS: { id: MonsterIdKey; label: string }[] = [
  { id: 'rotten_wood_puppet', label: '腐木傀儡' },
  { id: 'heart_corrupt_crow', label: '蚀心妖鸦' },
  { id: 'crimson_tail_fox', label: '赤尾炎狐' },
  { id: 'stone_smash_ape', label: '碎石魔猿' },
];

const MONSTER_POSES: { pose: 'idle' | 'attack' | 'hit'; label: string; ratio: AssetAspectRatio }[] = [
  { pose: 'idle', label: '待机', ratio: '2:3' },
  { pose: 'attack', label: '攻击', ratio: '16:9' },
  { pose: 'hit', label: '受击', ratio: '16:9' },
];

for (const monster of OUTER_MONSTERS) {
  for (const { pose, label, ratio } of MONSTER_POSES) {
    const key = `monster.${monster.id}.${pose}` as AssetKey;
    mutableRegistry[key] = makeEntry(
      key,
      `/assets/images/monsters/${monster.id}_${pose}.png`,
      ratio,
      'left',
      'monster_pose',
      `${monster.label}·${label}`,
    );
  }
}

/** 业务法宝 ID（treasure_001 等）→ 英文语义 slug；业务 ID 严禁修改，仅资产层做语义化 */
export const TREASURE_ASSET_MAP: Record<string, TreasureIconKey> = {
  treasure_001: 'rough_iron_bracer',
  treasure_002: 'honed_short_blade',
  treasure_004: 'lightstep_boots',
  treasure_006: 'army_breaker_orb',
  treasure_007: 'five_element_stone',
  treasure_013: 'clear_heart_jade',
  treasure_015: 'spirit_gourd',
  treasure_020: 'armor_piercing_needle',
  treasure_021: 'spirit_binding_vine',
  treasure_022: 'pure_water_vase',
  treasure_023: 'kindling_talisman',
  treasure_024: 'mountain_stabilizer_seal',
  treasure_025: 'substitute_straw_doll',
  treasure_028: 'qiankun_pouch',
  treasure_031: 'gengjin_sword_case',
  treasure_033: 'jade_vitality_branch',
  treasure_037: 'lihuo_glazed_lamp',
  treasure_039: 'xuanwu_heavy_shield',
  treasure_041: 'taixu_bagua_mirror',
};

/** 4 件样本法宝：资产名本身即语义 slug；有业务 ID 者从数据表补全 element/tier/label */
const SPLIT_TREASURES: { id: TreasureIconKey; businessId?: string; label: string; tier: QualityTier }[] = [
  { id: 'refined_gold_ring', label: '精金指环', tier: 'huang' },
  { id: 'clear_heart_jade', businessId: 'treasure_013', label: '清心玉佩', tier: 'xuan' },
  { id: 'gengjin_sword_case', businessId: 'treasure_031', label: '庚金剑匣', tier: 'di' },
  { id: 'taixu_bagua_mirror', businessId: 'treasure_041', label: '太虚八卦镜', tier: 'tian' },
];

for (const t of SPLIT_TREASURES) {
  const key = `icon.treasure.${t.id}` as AssetKey;
  const def = t.businessId ? TREASURES[t.businessId] : undefined;
  mutableRegistry[key] = makeEntry(
    key,
    `/assets/images/icons/treasure_${t.id}.jpeg`,
    '1:1',
    'none',
    'icon_treasure',
    def?.name ?? t.label,
    def?.element,
    def?.tier ?? t.tier,
  );
}

const sceneAssets: { key: Extract<AssetKey, 'scene.title' | 'scene.expedition_map' | 'scene.camp' | 'scene.shop'>; src: string; label: string }[] = [
  { key: 'scene.title', src: '/assets/images/scenes/title_main.jpeg', label: '水墨主封绘' },
  { key: 'scene.expedition_map', src: '/assets/images/scenes/expedition_map.jpeg', label: '秘境舆图' },
  { key: 'scene.camp', src: '/assets/images/scenes/camp_scene.jpeg', label: '营地插画' },
  { key: 'scene.shop', src: '/assets/images/scenes/shop_scene.jpeg', label: '秘境宝肆插画' },
];
for (const scene of sceneAssets) {
  mutableRegistry[scene.key] = makeEntry(scene.key, scene.src, '16:9', 'none', 'scene_bg', scene.label);
}

// ---------- v5.0 批①：门面核心 12 项 ----------
const BANNER_LABELS: Record<BannerKey, string> = {
  victory: '凯旋横幅',
  flee: '撤离横幅',
  retreat: '撤退横幅',
  wipe: '覆没横幅',
};
const LANDMARK_LABELS: Record<WorldLandmarkKey, string> = {
  outer: '外围·荒林地标',
  deep: '深处·幽谷地标',
  abyss: '深渊·墨渊地标',
  ancient: '远古·遗迹地标',
  lock: '墨雾锁印',
};

mutableRegistry['scene.expedition_shop'] = makeEntry('scene.expedition_shop', '/assets/images/scenes/expedition_shop.jpeg', '16:9', 'none', 'scene_bg', '战前准备商店背景');
mutableRegistry['scene.world_map'] = makeEntry('scene.world_map', '/assets/images/scenes/world_map.jpeg', '16:9', 'none', 'scene_bg', '九州秘境大地图');
mutableRegistry['ui.title_logo'] = makeEntry('ui.title_logo', '/assets/images/ui/title_logo.png', '16:9', 'none', 'ui_frame', '问心秘境行草主标题');
mutableRegistry['ui.chest_closed'] = makeEntry('ui.chest_closed', '/assets/images/ui/chest_closed.png', '1:1', 'none', 'ui_frame', '古木灵匣·未启');
mutableRegistry['ui.chest_open'] = makeEntry('ui.chest_open', '/assets/images/ui/chest_open.png', '1:1', 'none', 'ui_frame', '古木灵匣·已开');
for (const key of ['outer', 'deep', 'abyss', 'ancient', 'lock'] as const satisfies readonly WorldLandmarkKey[]) {
  const assetKey = `ui.world_landmark.${key}` as AssetKey;
  mutableRegistry[assetKey] = makeEntry(assetKey, `/assets/images/ui/world_landmark_${key}.png`, '1:1', 'none', 'ui_frame', LANDMARK_LABELS[key]);
}
for (const key of ['victory', 'flee', 'retreat', 'wipe'] as const satisfies readonly BannerKey[]) {
  const assetKey = `ui.banner.${key}` as AssetKey;
  mutableRegistry[assetKey] = makeEntry(assetKey, `/assets/images/ui/banner_${key}.jpeg`, '16:9', 'none', 'ui_frame', BANNER_LABELS[key]);
}

// ---------- v5.0 批②：16 件 MVP 法宝 + 11 件行囊道具/货币 ----------
const MVP_TREASURE_IDS: readonly string[] = [
  'treasure_001', 'treasure_002', 'treasure_004', 'treasure_006', 'treasure_007', 'treasure_015', 'treasure_020', 'treasure_021',
  'treasure_022', 'treasure_023', 'treasure_024', 'treasure_025', 'treasure_028', 'treasure_033', 'treasure_037', 'treasure_039',
];
for (const id of MVP_TREASURE_IDS) {
  const slug = TREASURE_ASSET_MAP[id];
  if (!slug) throw new Error(`法宝业务 ID 缺少语义资产映射: ${id}`);
  const key = `icon.treasure.${slug}` as AssetKey;
  const treasure = TREASURES[id];
  mutableRegistry[key] = makeEntry(key, `/assets/images/icons/treasure_${slug}.jpeg`, '1:1', 'none', 'icon_treasure', treasure?.name ?? id, treasure?.element, treasure?.tier);
}

const ITEM_ICON_LABELS: Record<ItemIconKey, string> = {
  food: '干粮',
  ward_orb: '破障珠',
  potion_heal: '回春丹',
  potion_clarity: '清心丹',
  potion_purge: '净厄丹',
  relic_jade_fragment: '灵玉碎屑',
  relic_ancient_scroll: '古宗玉简',
  relic_bronze_tripod: '青铜灵鼎',
  relic_millennium_lingzhi: '千年灵芝',
  relic_primeval_jade: '太古玄璧',
  spirit_stone: '灵石',
};
for (const key of Object.keys(ITEM_ICON_LABELS) as ItemIconKey[]) {
  const assetKey = `icon.item.${key}` as AssetKey;
  mutableRegistry[assetKey] = makeEntry(assetKey, `/assets/images/icons/item_${key}.jpeg`, '1:1', 'none', 'icon_item', ITEM_ICON_LABELS[key]);
}

// ---------- v5.0 批③：30 枚五行技能图标 ----------
const SKILL_ICON_ELEMENTS: readonly ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];
for (const element of SKILL_ICON_ELEMENTS) {
  for (let index = 1; index <= 6; index += 1) {
    const suffix = `${element}_${index}` as SkillIconKey;
    const key = `icon.skill.${suffix}` as AssetKey;
    mutableRegistry[key] = makeEntry(key, `/assets/images/icons/skill_${suffix}.jpeg`, '1:1', 'none', 'icon_skill', `${ELEMENT_LABELS[element]}系技能 ${index}`, element);
  }
}

// ---------- v5.1：WebGemini 手绘宋明水墨动态特效贴图 ----------
const VFX_PLATES: readonly { key: Extract<AssetKey, `vfx.${string}`>; file: string; ratio: '16:9' | '1:1'; label: string }[] = [
  { key: 'vfx.metal_slash', file: 'vfx_metal_slash.png', ratio: '16:9', label: '金行月牙剑芒' },
  { key: 'vfx.fire_burst', file: 'vfx_fire_burst.png', ratio: '1:1', label: '火行爆燃火球' },
  { key: 'vfx.fire_pillar', file: 'vfx_fire_pillar.png', ratio: '1:1', label: '火行升腾火舌' },
  { key: 'vfx.wood_vine', file: 'vfx_wood_vine.png', ratio: '16:9', label: '木行刺藤竹叶' },
  { key: 'vfx.water_wave', file: 'vfx_water_wave.png', ratio: '16:9', label: '水行惊涛浪涌' },
  { key: 'vfx.earth_quake', file: 'vfx_earth_quake.png', ratio: '1:1', label: '土行裂地岩柱' },
  { key: 'vfx.dark_claw', file: 'vfx_dark_claw.png', ratio: '1:1', label: '浊墨三重裂爪' },
  { key: 'vfx.bagua_seal', file: 'vfx_bagua_seal.png', ratio: '1:1', label: '道家八卦阵印' },
  { key: 'vfx.buff_heal', file: 'vfx_buff_heal.png', ratio: '1:1', label: '青莲回春灵韵' },
  { key: 'vfx.buff_shield', file: 'vfx_buff_shield.png', ratio: '1:1', label: '金钟玄岩护盾' },
  { key: 'vfx.buff_surge', file: 'vfx_buff_surge.png', ratio: '1:1', label: '蓄势聚锋气旋' },
  { key: 'vfx.buff_dao', file: 'vfx_buff_dao.png', ratio: '1:1', label: '灵台清辉祥云' },
];
for (const vfx of VFX_PLATES) {
  mutableRegistry[vfx.key] = makeEntry(vfx.key, `/assets/images/vfx/${vfx.file}`, vfx.ratio, 'none', 'ui_frame', vfx.label);
}

export const ASSET_REGISTRY = mutableRegistry as Readonly<Record<AssetKey, AssetEntry>>;

export const ASSET_KEYS: readonly AssetKey[] = Object.keys(ASSET_REGISTRY) as AssetKey[];

export const IMPLEMENTED_ASSET_KEYS: readonly AssetKey[] = ASSET_KEYS.filter((key) => ASSET_REGISTRY[key].src !== null);

export function resolveAssetUrl(rawPath: string, baseUrl?: string): string {
  if (!rawPath.startsWith('/')) return rawPath;
  const env = (import.meta as unknown as { env?: { BASE_URL?: string; MODE?: string } }).env;
  const effectiveBase = baseUrl ?? (env?.MODE === 'test' ? '/' : (env?.BASE_URL ?? '/'));
  if (!effectiveBase || effectiveBase === '/') return rawPath;
  const normalizedBase = effectiveBase.endsWith('/') ? effectiveBase : `${effectiveBase}/`;
  return `${normalizedBase}${rawPath.slice(1)}`;
}

export function resolveAsset(key: AssetKey): AssetEntry {
  const entry = ASSET_REGISTRY[key];
  if (!entry) throw new Error(`未注册的资产 Key: ${key}`);
  if (!entry.src) return entry;
  const resolvedSrc = resolveAssetUrl(entry.src);
  return resolvedSrc === entry.src ? entry : { ...entry, src: resolvedSrc };
}

export function isAssetKey(key: string): key is AssetKey {
  return Object.prototype.hasOwnProperty.call(ASSET_REGISTRY, key);
}

/** 法宝 ID → 资产 Key；业务 ID 经语义映射归一，直接传语义 slug 亦可命中，未命中返回 null */
export function getTreasureAssetKey(treasureId: string): AssetKey | null {
  const slug = TREASURE_ASSET_MAP[treasureId] ?? (treasureId as TreasureIconKey);
  const key = `icon.treasure.${slug}`;
  return isAssetKey(key) ? key : null;
}

/** 道具/货币 ID → 资产 Key，未命中返回 null */
export function getItemAssetKey(itemId: string): AssetKey | null {
  const key = `icon.item.${itemId}`;
  return isAssetKey(key) ? key : null;
}

/** 技能 ID（skill_metal_1 等）→ 资产 Key，未命中返回 null */
export function getSkillAssetKey(skillId: string): AssetKey | null {
  if (!skillId.startsWith('skill_')) return null;
  const key = `icon.skill.${skillId.slice(6)}`;
  return isAssetKey(key) ? key : null;
}
