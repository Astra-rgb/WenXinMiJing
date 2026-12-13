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

export type AssetKey =
  | 'scene.sect_main'
  | 'scene.combat_outer'
  | 'monster.rotten_wood_puppet.idle'
  | 'ui.panel_frame_9slice'
  | 'ui.slot_frame_square'
  | 'ui.tier_badges_4'
  | 'ui.seal_and_miasma_badges'
  | 'ui.combat_target_ring'
  | 'ui.vermilion_seal_btn'
  | 'ui.brush_bars_kit'
  | 'ui.ap_orbs_kit'
  | 'ui.secondary_btn_bar'
  | 'ui.bar_frame'
  | 'ui.bar_hp_brush'
  | 'ui.bar_daoheart_brush'
  | 'ui.ap_bead_filled'
  | 'ui.ap_bead_empty'
  | 'ui.btn_seal_vermilion'
  | 'ui.btn_silk_secondary'
  | 'ui.tier_yellow'
  | 'ui.tier_xuan'
  | 'ui.tier_di'
  | 'ui.tier_tian'
  | 'ui.trait_lock_seal'
  | 'ui.mist_cloud_badge'
  | 'anchor.treasure_4tier_sample'
  | 'disciple.metal.stand'
  | 'disciple.metal.portrait'
  | 'disciple.metal.idle'
  | 'disciple.metal.attack'
  | 'disciple.metal.hit'
  | 'disciple.metal.potion'
  | 'disciple.metal.deaths_door'
  | 'disciple.metal.dead'
  | 'disciple.metal.cutin_enlightened'
  | 'disciple.metal.cutin_dusty'
  | 'disciple.metal.cutin_broken'
  | `disciple.${'wood' | 'water' | 'fire' | 'earth'}.${'stand' | 'idle' | 'portrait'}`
  | `monster.${'heart_corrupt_crow' | 'crimson_tail_fox' | 'stone_smash_ape'}.idle`
  | 'scene.title'
  | 'scene.expedition_map'
  | 'scene.camp'
  | 'scene.shop';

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
