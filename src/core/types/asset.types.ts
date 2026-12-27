import type { ElementType, QualityTier } from './common.types';

export type AssetFallbackKind =
  | 'disciple_pose'
  | 'monster_pose'
  | 'scene_bg'
  | 'ui_frame'
  | 'icon_skill'
  | 'icon_item'
  | 'icon_treasure';

export type AssetAspectRatio = '1:1' | '2:3' | '16:9';
export type AssetFacing = 'right' | 'left' | 'none';

export type DisciplePoseKey =
  | 'stand'
  | 'portrait'
  | 'idle'
  | 'attack'
  | 'hit'
  | 'deaths_door'
  | 'dead'
  | 'cutin_enlightened'
  | 'cutin_dusty'
  | 'cutin_broken';

export type MonsterIdKey =
  | 'rotten_wood_puppet'
  | 'heart_corrupt_crow'
  | 'crimson_tail_fox'
  | 'stone_smash_ape';

export type TierIconKey = 'yellow' | 'mystic' | 'earth' | 'heaven';

export type VfxAssetKey =
  | 'vfx.metal_slash'
  | 'vfx.fire_burst'
  | 'vfx.fire_pillar'
  | 'vfx.wood_vine'
  | 'vfx.water_wave'
  | 'vfx.earth_quake'
  | 'vfx.dark_claw'
  | 'vfx.bagua_seal'
  | 'vfx.buff_heal'
  | 'vfx.buff_shield'
  | 'vfx.buff_surge'
  | 'vfx.buff_dao';

export type TreasureIconKey =
  | 'refined_gold_ring'
  | 'taixu_bagua_mirror'
  | 'rough_iron_bracer'
  | 'honed_short_blade'
  | 'lightstep_boots'
  | 'army_breaker_orb'
  | 'five_element_stone'
  | 'clear_heart_jade'
  | 'spirit_gourd'
  | 'armor_piercing_needle'
  | 'spirit_binding_vine'
  | 'pure_water_vase'
  | 'kindling_talisman'
  | 'mountain_stabilizer_seal'
  | 'substitute_straw_doll'
  | 'qiankun_pouch'
  | 'gengjin_sword_case'
  | 'jade_vitality_branch'
  | 'lihuo_glazed_lamp'
  | 'xuanwu_heavy_shield';

export type WorldLandmarkKey = 'outer' | 'deep' | 'abyss' | 'ancient' | 'lock';
export type BannerKey = 'victory' | 'flee' | 'retreat' | 'wipe';
export type ItemIconKey =
  | 'food'
  | 'ward_orb'
  | 'potion_heal'
  | 'potion_clarity'
  | 'potion_purge'
  | 'relic_jade_fragment'
  | 'relic_ancient_scroll'
  | 'relic_bronze_tripod'
  | 'relic_millennium_lingzhi'
  | 'relic_primeval_jade'
  | 'spirit_stone';
export type SkillIconKey =
  | 'metal_1' | 'metal_2' | 'metal_3' | 'metal_4' | 'metal_5' | 'metal_6'
  | 'wood_1' | 'wood_2' | 'wood_3' | 'wood_4' | 'wood_5' | 'wood_6'
  | 'water_1' | 'water_2' | 'water_3' | 'water_4' | 'water_5' | 'water_6'
  | 'fire_1' | 'fire_2' | 'fire_3' | 'fire_4' | 'fire_5' | 'fire_6'
  | 'earth_1' | 'earth_2' | 'earth_3' | 'earth_4' | 'earth_5' | 'earth_6';

export type AssetKey =
  | 'scene.sect_main'
  | 'scene.combat_outer'
  | 'scene.sect_building.meditation'
  | 'scene.sect_building.discipline'
  | 'scene.sect_building.library'
  | 'scene.sect_building.forge'
  | 'scene.sect_building.courtyard'
  | 'scene.sect_meditation_interior'
  | 'scene.sect_discipline_interior'
  | 'scene.sect_forge_interior'
  | 'scene.sect_library_interior'
  | 'scene.sect_courtyard_interior'
  | 'scene.cutin_bg.enlightened'
  | 'scene.cutin_bg.dusty'
  | 'scene.cutin_bg.broken'
  | 'icon.meditation.sit'
  | 'icon.meditation.tea'
  | 'icon.meditation.inquire'
  | 'icon.discipline.self'
  | 'icon.discipline.abstain'
  | 'icon.forge.spirit'
  | 'icon.forge.hp'
  | 'ui.meditation_cushion'
  | `monster.${MonsterIdKey}.${'idle' | 'attack' | 'hit'}`
  | 'ui.panel_frame_9slice'
  | 'ui.slot_frame_square'
  | 'ui.combat_target_ring'
  | 'ui.bar_frame'
  | 'ui.bar_hp_brush'
  | 'ui.bar_daoheart_brush'
  | 'ui.ap_bead_filled'
  | 'ui.ap_bead_empty'
  | 'ui.btn_seal_vermilion'
  | 'ui.btn_silk_secondary'
  | `ui.tier.${TierIconKey}`
  | 'ui.trait_lock_seal'
  | 'ui.mist_cloud_badge'
  | 'ui.upgrade_done'
  | 'ui.upgrade_next'
  | 'ui.upgrade_locked'
  | 'ui.chest_closed'
  | 'ui.chest_open'
  | `icon.treasure.${TreasureIconKey}`
  | `disciple.${ElementType}.${DisciplePoseKey}`
  | 'scene.title'
  | 'scene.expedition_map'
  | 'scene.camp'
  | 'scene.shop'
  | 'scene.expedition_shop'
  | 'scene.world_map'
  | `ui.world_landmark.${WorldLandmarkKey}`
  | 'ui.title_logo'
  | `ui.banner.${BannerKey}`
  | `icon.item.${ItemIconKey}`
  | `icon.skill.${SkillIconKey}`
  | VfxAssetKey;

export interface AssetEntry {
  key: AssetKey;
  src: string | null;
  aspectRatio: AssetAspectRatio;
  facing: AssetFacing;
  fallbackKind: AssetFallbackKind;
  fallbackLabel: string;
  fallbackElement?: ElementType;
  fallbackTier?: QualityTier;
}
