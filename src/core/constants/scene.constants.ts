export const SCENE_IDS = {
  boot: 'boot',
  loading: 'loading',
  title: 'title',
  sect: 'sect',
  expeditionPrep: 'expedition_prep',
  expeditionShop: 'expedition_shop',
  expeditionMap: 'expedition_map',
  combat: 'combat',
  settlement: 'settlement',
} as const;

export type SceneId = (typeof SCENE_IDS)[keyof typeof SCENE_IDS];

export const OVERLAY_Z_INDEX = {
  hud: 10,
  modal: 100,
  pause: 200,
  cutin: 300,
} as const;

export const HOTKEYS = {
  skill1: '1',
  skill2: '2',
  skill3: '3',
  skill4: '4',
  swap: 'w',
  endTurn: ' ',
  escape: 'Escape',
} as const;
