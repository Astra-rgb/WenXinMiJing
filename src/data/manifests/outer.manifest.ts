import type { AssetKey, MonsterIdKey } from '../../core/types/asset.types';
import type { ElementType } from '../../core/types/common.types';

export const OUTER_MANIFEST: readonly AssetKey[] = [
  'scene.combat_outer',
  'ui.banner.victory',
  'ui.banner.flee',
  'ui.banner.retreat',
  'ui.banner.wipe',
  'scene.cutin_bg.enlightened',
  'scene.cutin_bg.dusty',
  'scene.cutin_bg.broken',
  'scene.expedition_map',
  'scene.camp',
  'scene.shop',
  'monster.rotten_wood_puppet.idle',
  'monster.rotten_wood_puppet.attack',
  'monster.rotten_wood_puppet.hit',
  'monster.heart_corrupt_crow.idle',
  'monster.heart_corrupt_crow.attack',
  'monster.heart_corrupt_crow.hit',
  'monster.crimson_tail_fox.idle',
  'monster.crimson_tail_fox.attack',
  'monster.crimson_tail_fox.hit',
  'monster.stone_smash_ape.idle',
  'monster.stone_smash_ape.attack',
  'monster.stone_smash_ape.hit',
  'ui.panel_frame_9slice',
  'ui.slot_frame_square',
  'ui.combat_target_ring',
  'disciple.metal.idle',
  'disciple.metal.attack',
  'disciple.metal.hit',
  'disciple.metal.deaths_door',
  'disciple.metal.dead',
  'disciple.wood.idle',
  'disciple.wood.attack',
  'disciple.wood.hit',
  'disciple.wood.deaths_door',
  'disciple.wood.dead',
  'disciple.water.idle',
  'disciple.water.attack',
  'disciple.water.hit',
  'disciple.water.deaths_door',
  'disciple.water.dead',
  'disciple.fire.idle',
  'disciple.fire.attack',
  'disciple.fire.hit',
  'disciple.fire.deaths_door',
  'disciple.fire.dead',
  'disciple.earth.idle',
  'disciple.earth.attack',
  'disciple.earth.hit',
  'disciple.earth.deaths_door',
  'disciple.earth.dead',
];

/** 进入秘境舆图首屏必需资源（< 0.5 MB）：地图底图 + 面板/槽位框 + 迷障徽 + 目标环 */
export const EXPEDITION_MAP_ESSENTIAL_MANIFEST: readonly AssetKey[] = [
  'scene.expedition_map',
  'ui.panel_frame_9slice',
  'ui.slot_frame_square',
  'ui.mist_cloud_badge',
  'ui.combat_target_ring',
];

/** 进入战斗首屏必需资源：战场底图 + 面板/槽位框 + 目标环 */
export const COMBAT_ESSENTIAL_BASE_MANIFEST: readonly AssetKey[] = [
  'scene.combat_outer',
  'ui.panel_frame_9slice',
  'ui.slot_frame_square',
  'ui.combat_target_ring',
];

const ALL_ELEMENTS: readonly ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];
const OUTER_REGULAR_MONSTERS: readonly MonsterIdKey[] = [
  'rotten_wood_puppet',
  'heart_corrupt_crow',
  'crimson_tail_fox',
];

export interface ExpeditionPreloadPlan {
  essential: AssetKey[];
  warmCombat: AssetKey[];
  idleExtras: AssetKey[];
}

function normalizePartyElements(partyElements: readonly ElementType[]): ElementType[] {
  const unique = Array.from(new Set(partyElements));
  return unique.length > 0 ? unique : [...ALL_ELEMENTS];
}

export function buildExpeditionPreloadPlan(
  partyElements: readonly ElementType[],
  options?: { isTutorial?: boolean },
): ExpeditionPreloadPlan {
  const elements = normalizePartyElements(partyElements);
  const essential: AssetKey[] = [
    ...EXPEDITION_MAP_ESSENTIAL_MANIFEST,
    ...elements.map((element) => `disciple.${element}.portrait` as AssetKey),
  ];

  const warmCombat: AssetKey[] = [
    'scene.combat_outer',
    ...elements.flatMap((element) => [
      `disciple.${element}.idle` as AssetKey,
      `disciple.${element}.attack` as AssetKey,
      `disciple.${element}.hit` as AssetKey,
    ]),
    ...OUTER_REGULAR_MONSTERS.flatMap((monsterId) => [
      `monster.${monsterId}.idle` as AssetKey,
      `monster.${monsterId}.attack` as AssetKey,
      `monster.${monsterId}.hit` as AssetKey,
    ]),
  ];

  const idleExtras: AssetKey[] = [
    'scene.camp',
    'scene.shop',
    'ui.chest_closed',
    'ui.chest_open',
    ...(options?.isTutorial
      ? []
      : (['idle', 'attack', 'hit'] as const).map((pose) => `monster.stone_smash_ape.${pose}` as AssetKey)),
    ...elements.flatMap((element) => [
      `disciple.${element}.deaths_door` as AssetKey,
      `disciple.${element}.dead` as AssetKey,
    ]),
    'scene.cutin_bg.enlightened',
    'scene.cutin_bg.dusty',
    'scene.cutin_bg.broken',
    'ui.banner.victory',
    'ui.banner.flee',
    'ui.banner.retreat',
    'ui.banner.wipe',
  ];

  return { essential, warmCombat, idleExtras };
}

export function buildCombatEssentialKeys(
  partyElements: readonly ElementType[],
  monsterIds?: readonly MonsterIdKey[],
): AssetKey[] {
  const elements = normalizePartyElements(partyElements);
  const monsterList = Array.from(new Set(monsterIds ?? []));
  return [
    ...COMBAT_ESSENTIAL_BASE_MANIFEST,
    ...elements.map((element) => `disciple.${element}.idle` as AssetKey),
    ...monsterList.map((monsterId) => `monster.${monsterId}.idle` as AssetKey),
  ];
}
