import type { ElementType, PositionSlot } from '../../core/types/common.types';

export type MonsterSkillEffect =
  | 'damage'
  | 'slow'
  | 'shield'
  | 'resist_up'
  | 'dao_heart'
  | 'retreat_self'
  | 'burn'
  | 'advance_self'
  | 'push'
  | 'crit_dao_heart';

export interface MonsterSkillDef {
  id: string;
  name: string;
  cd: number;
  element: ElementType | 'none';
  power: number;
  castSlots: PositionSlot[];
  targetSlots: PositionSlot[];
  effects: MonsterSkillEffect[];
  daoHeart?: number;
}

export interface MonsterDef {
  id: string;
  name: string;
  element: ElementType;
  elite: boolean;
  preferredSlots: PositionSlot[];
  hp: number;
  atk: number;
  critRate: number;
  hitRate: number;
  evasion: number;
  speed: number;
  resistances: Record<ElementType, number>;
  skills: MonsterSkillDef[];
  exp: number;
}

export const MONSTER_LIST: readonly MonsterDef[] = [
  {
    id: 'monster_rotten_wood_puppet', name: '腐木傀儡', element: 'wood', elite: false, preferredSlots: [1, 2],
    hp: 160, atk: 12, critRate: 5, hitRate: 88, evasion: 4, speed: 7,
    resistances: { metal: 0, wood: 35, water: 20, fire: 0, earth: 20 }, exp: 10,
    skills: [
      { id: 'monster_skill_vine_slam', name: '藤蔓重击', cd: 1, element: 'wood', power: 1, castSlots: [1, 2], targetSlots: [1, 2], effects: ['damage', 'slow'] },
      { id: 'monster_skill_bark_skin', name: '古皮凝甲', cd: 2, element: 'none', power: 0, castSlots: [1, 2], targetSlots: [1], effects: ['shield', 'resist_up'] },
    ],
  },
  {
    id: 'monster_heart_corrupt_crow', name: '蚀心妖鸦', element: 'metal', elite: false, preferredSlots: [3, 4],
    hp: 95, atk: 10, critRate: 8, hitRate: 94, evasion: 16, speed: 14,
    resistances: { metal: 0, wood: 15, water: 0, fire: 15, earth: 15 }, exp: 10,
    skills: [
      { id: 'monster_skill_wail', name: '凄厉魔音', cd: 1, element: 'none', power: 0.6, castSlots: [2, 3, 4], targetSlots: [3, 4], effects: ['damage', 'dao_heart'], daoHeart: -20 },
      { id: 'monster_skill_claw', name: '鸦爪掠袭', cd: 1, element: 'none', power: 0.85, castSlots: [1], targetSlots: [1, 2], effects: ['damage', 'retreat_self'] },
    ],
  },
  {
    id: 'monster_crimson_tail_fox', name: '赤尾炎狐', element: 'fire', elite: false, preferredSlots: [2, 3],
    hp: 115, atk: 13, critRate: 10, hitRate: 92, evasion: 14, speed: 12,
    resistances: { metal: 15, wood: 20, water: -5, fire: 35, earth: 0 }, exp: 10,
    skills: [
      { id: 'monster_skill_fox_fire', name: '狐火弹', cd: 1, element: 'fire', power: 0.9, castSlots: [2, 3, 4], targetSlots: [2, 3, 4], effects: ['damage', 'burn'] },
      { id: 'monster_skill_fox_hide', name: '灵狐隐遁', cd: 2, element: 'none', power: 0, castSlots: allEnemySlots(), targetSlots: [1], effects: ['retreat_self'] },
      { id: 'monster_skill_fox_bite', name: '炎牙撕咬', cd: 1, element: 'fire', power: 0.85, castSlots: [1, 2], targetSlots: [1, 2], effects: ['damage'] },
    ],
  },
  {
    id: 'monster_stone_smash_ape', name: '碎石魔猿', element: 'earth', elite: true, preferredSlots: [1],
    hp: 620, atk: 18, critRate: 14, hitRate: 90, evasion: 6, speed: 11,
    resistances: { metal: 20, wood: 5, water: 10, fire: 20, earth: 40 }, exp: 60,
    skills: [
      { id: 'monster_skill_charge', name: '裂石冲撞', cd: 2, element: 'earth', power: 1.25, castSlots: [1, 2], targetSlots: [1], effects: ['damage', 'push', 'crit_dao_heart'], daoHeart: -20 },
      { id: 'monster_skill_chest_beat', name: '狂猿捶胸', cd: 1, element: 'earth', power: 0.95, castSlots: [1, 2, 3], targetSlots: [1, 2], effects: ['damage', 'advance_self'] },
      { id: 'monster_skill_earth_quake', name: '裂地咆哮', cd: 3, element: 'earth', power: 0.9, castSlots: [1, 2, 3, 4], targetSlots: [1, 2, 3, 4], effects: ['damage', 'dao_heart', 'slow'], daoHeart: -15 },
    ],
  },
];

function allEnemySlots(): PositionSlot[] {
  return [1, 2, 3, 4];
}

export const MONSTERS: Record<string, MonsterDef> = Object.fromEntries(
  MONSTER_LIST.map((monster) => [monster.id, monster]),
);

export function getMonster(id: string): MonsterDef {
  const monster = MONSTERS[id];
  if (!monster) throw new Error(`未知怪物: ${id}`);
  return monster;
}
