import type { ElementType, PositionSlot } from '../../core/types/common.types';
import { MIN_COOLDOWN, SKILL_LEVEL_CONTROL_BONUS, SKILL_LEVEL_MULTIPLIERS, SKILL_MAX_LEVEL } from '../../core/constants/combat.constants';
import { clamp } from '../../core/utils/math';

export type SkillTargetKind = 'enemy' | 'ally' | 'self' | 'all_enemies' | 'all_allies' | 'enemies_in_slots';

export type SkillEffectTag =
  | 'damage'
  | 'burn'
  | 'ignite'
  | 'slow'
  | 'regen'
  | 'root'
  | 'stun'
  | 'shield'
  | 'taunt'
  | 'guard'
  | 'self_advance'
  | 'self_retreat'
  | 'target_pull'
  | 'target_push'
  | 'resist_down'
  | 'atk_down'
  | 'crit_up'
  | 'ap_gain'
  | 'cleanse'
  | 'heal'
  | 'pierce'
  | 'kill_ap'
  | 'crit_bonus'
  | 'damage_taken_up'
  | 'dao_heart'
  | 'resist_up';

export interface SkillLevelMod {
  apDelta?: number;
  cdDelta?: number;
}

export interface SkillDef {
  id: string;
  name: string;
  element: ElementType;
  ap: number;
  cd: number;
  castSlots: PositionSlot[];
  targetKind: SkillTargetKind;
  targetSlots: PositionSlot[];
  power: number;
  chunks?: number;
  healRatio?: number;
  shieldRatio?: number;
  regenRatio?: number;
  burnRatio?: number;
  controlChance?: number;
  effects: SkillEffectTag[];
  levelMods?: Partial<Record<2 | 3 | 4 | 5, SkillLevelMod>>;
}

const allSlots: PositionSlot[] = [1, 2, 3, 4];

export const SKILL_LIST: readonly SkillDef[] = [
  { id: 'skill_metal_1', name: '庚金剑气', element: 'metal', ap: 1, cd: 1, castSlots: [1, 2, 3], targetKind: 'enemy', targetSlots: [1, 2], power: 0.85, effects: ['damage'] },
  { id: 'skill_metal_2', name: '破甲锥', element: 'metal', ap: 2, cd: 1, castSlots: [1, 2], targetKind: 'enemy', targetSlots: [1, 2], power: 1.3, effects: ['damage', 'resist_down'] },
  { id: 'skill_metal_3', name: '飞剑穿云', element: 'metal', ap: 2, cd: 1, castSlots: [2, 3, 4], targetKind: 'enemy', targetSlots: [3, 4], power: 1.75, effects: ['damage', 'crit_bonus'] },
  { id: 'skill_metal_4', name: '锋芒毕露', element: 'metal', ap: 2, cd: 2, castSlots: allSlots, targetKind: 'self', targetSlots: [1], power: 0, effects: ['crit_up', 'pierce'] },
  { id: 'skill_metal_5', name: '突进斩', element: 'metal', ap: 3, cd: 2, castSlots: [2, 3], targetKind: 'enemy', targetSlots: [1, 2], power: 2.75, effects: ['damage', 'self_advance'] },
  { id: 'skill_metal_6', name: '太白诛仙剑', element: 'metal', ap: 5, cd: 3, castSlots: [1, 2], targetKind: 'enemy', targetSlots: [1, 2, 3], power: 5.2, effects: ['damage', 'pierce', 'kill_ap'], levelMods: { 5: { cdDelta: -1 } } },

  { id: 'skill_wood_1', name: '青藤鞭', element: 'wood', ap: 1, cd: 1, castSlots: [1, 2, 3], targetKind: 'enemy', targetSlots: [1, 2], power: 0.75, controlChance: 0.85, effects: ['damage', 'slow'] },
  { id: 'skill_wood_2', name: '回春术', element: 'wood', ap: 2, cd: 1, castSlots: [2, 3, 4], targetKind: 'ally', targetSlots: allSlots, power: 0, regenRatio: 0.95, effects: ['regen'] },
  { id: 'skill_wood_3', name: '荆棘缠绕', element: 'wood', ap: 3, cd: 2, castSlots: [2, 3, 4], targetKind: 'enemy', targetSlots: [2, 3, 4], power: 2.1, controlChance: 1, effects: ['damage', 'target_pull', 'root'] },
  { id: 'skill_wood_4', name: '迷魂花粉', element: 'wood', ap: 3, cd: 2, castSlots: [2, 3], targetKind: 'enemy', targetSlots: [1, 2], power: 1.8, controlChance: 0.85, effects: ['damage', 'stun'] },
  { id: 'skill_wood_5', name: '枯木逢春', element: 'wood', ap: 4, cd: 3, castSlots: [3, 4], targetKind: 'all_allies', targetSlots: allSlots, power: 0, regenRatio: 0.8, effects: ['regen', 'cleanse'] },
  { id: 'skill_wood_6', name: '万木囚笼', element: 'wood', ap: 5, cd: 3, castSlots: [2, 3, 4], targetKind: 'enemies_in_slots', targetSlots: [1, 2, 3], power: 1.95, controlChance: 0.85, effects: ['damage', 'slow', 'stun'] },

  { id: 'skill_water_1', name: '玄冰箭', element: 'water', ap: 1, cd: 1, castSlots: [2, 3, 4], targetKind: 'enemy', targetSlots: [1, 2, 3], power: 0.75, effects: ['damage', 'damage_taken_up'] },
  { id: 'skill_water_2', name: '甘霖咒', element: 'water', ap: 2, cd: 1, castSlots: [2, 3, 4], targetKind: 'ally', targetSlots: allSlots, power: 0, healRatio: 1.55, effects: ['heal'] },
  { id: 'skill_water_3', name: '激流涌动', element: 'water', ap: 2, cd: 2, castSlots: [2, 3, 4], targetKind: 'ally', targetSlots: allSlots, power: 0, effects: ['crit_up'] },
  { id: 'skill_water_4', name: '潮汐退避', element: 'water', ap: 2, cd: 2, castSlots: [1, 2], targetKind: 'enemy', targetSlots: [1, 2], power: 1.45, healRatio: 1.05, effects: ['damage', 'self_retreat', 'heal'] },
  { id: 'skill_water_5', name: '沧澜神谕', element: 'water', ap: 4, cd: 3, castSlots: [3, 4], targetKind: 'all_allies', targetSlots: allSlots, power: 0, effects: ['crit_up', 'ap_gain'] },
  { id: 'skill_water_6', name: '天河倒灌', element: 'water', ap: 5, cd: 3, castSlots: [3, 4], targetKind: 'all_allies', targetSlots: allSlots, power: 0, healRatio: 2.0, effects: ['heal', 'dao_heart'] },

  { id: 'skill_fire_1', name: '火弹术', element: 'fire', ap: 1, cd: 1, castSlots: [2, 3, 4], targetKind: 'enemy', targetSlots: [1, 2, 3], power: 0.75, burnRatio: 0.45, effects: ['damage', 'burn'] },
  { id: 'skill_fire_2', name: '烈焰横扫', element: 'fire', ap: 3, cd: 1, castSlots: [1, 2], targetKind: 'enemies_in_slots', targetSlots: [1, 2], power: 1.65, burnRatio: 0.45, effects: ['damage', 'burn'] },
  { id: 'skill_fire_3', name: '火雨流星', element: 'fire', ap: 3, cd: 2, castSlots: [2, 3, 4], targetKind: 'enemies_in_slots', targetSlots: [2, 3, 4], power: 1.15, burnRatio: 0.45, effects: ['damage', 'burn'] },
  { id: 'skill_fire_4', name: '引火焚身', element: 'fire', ap: 2, cd: 2, castSlots: [2, 3, 4], targetKind: 'enemy', targetSlots: allSlots, power: 1.3, effects: ['damage', 'ignite'] },
  { id: 'skill_fire_5', name: '火海蔓延', element: 'fire', ap: 4, cd: 2, castSlots: [2, 3, 4], targetKind: 'all_enemies', targetSlots: allSlots, power: 1.15, burnRatio: 0.45, effects: ['damage', 'burn', 'resist_down'] },
  { id: 'skill_fire_6', name: '焚天煮海', element: 'fire', ap: 6, cd: 3, castSlots: [3, 4], targetKind: 'all_enemies', targetSlots: allSlots, power: 2.35, burnRatio: 0.45, effects: ['damage', 'burn'] },

  { id: 'skill_earth_1', name: '崩山拳', element: 'earth', ap: 1, cd: 1, castSlots: [1, 2], targetKind: 'enemy', targetSlots: [1, 2], power: 0.85, shieldRatio: 0.35, effects: ['damage', 'shield'] },
  { id: 'skill_earth_2', name: '不动如山', element: 'earth', ap: 3, cd: 3, castSlots: [1, 2], targetKind: 'self', targetSlots: [1], power: 0, effects: ['taunt', 'resist_up'] },
  { id: 'skill_earth_3', name: '厚土护体', element: 'earth', ap: 2, cd: 2, castSlots: [1, 2, 3], targetKind: 'ally', targetSlots: allSlots, power: 0, shieldRatio: 1.35, effects: ['shield'] },
  { id: 'skill_earth_4', name: '地裂冲击', element: 'earth', ap: 3, cd: 2, castSlots: [1, 2], targetKind: 'enemy', targetSlots: [1, 2], power: 2.3, effects: ['damage', 'target_push', 'atk_down'] },
  { id: 'skill_earth_5', name: '铜墙铁壁', element: 'earth', ap: 3, cd: 3, castSlots: [1, 2], targetKind: 'self', targetSlots: [1], power: 0, shieldRatio: 1.4, effects: ['self_advance', 'guard', 'shield'] },
  { id: 'skill_earth_6', name: '大地镇岳', element: 'earth', ap: 5, cd: 3, castSlots: [1], targetKind: 'all_allies', targetSlots: allSlots, power: 0, shieldRatio: 1.45, effects: ['shield'] },
];

export const SKILLS: Record<string, SkillDef> = Object.fromEntries(SKILL_LIST.map((skill) => [skill.id, skill]));

/** AOE 群攻：全体与排位多目标，结算时必须命中全部存活目标，不接受单目标截断 */
export function isAoeSkill(skill: SkillDef): boolean {
  return skill.targetKind === 'all_enemies' || skill.targetKind === 'all_allies' || skill.targetKind === 'enemies_in_slots';
}

export function getSkill(id: string): SkillDef {
  const skill = SKILLS[id];
  if (!skill) throw new Error(`未知技能: ${id}`);
  return skill;
}

export function getBasicSkillId(element: ElementType): string {
  return `skill_${element}_1`;
}

export interface EffectiveSkill {
  ap: number;
  cd: number;
  power: number;
  healRatio: number;
  shieldRatio: number;
  regenRatio: number;
  burnRatio: number;
  controlChance: number;
}

export function getSkillAtLevel(skill: SkillDef, level: number): EffectiveSkill {
  const safeLevel = clamp(Math.round(level), 1, SKILL_MAX_LEVEL);
  const multiplier = SKILL_LEVEL_MULTIPLIERS[safeLevel] ?? 1;
  const mod = skill.levelMods?.[safeLevel as 2 | 3 | 4 | 5];
  return {
    ap: Math.max(1, skill.ap + (mod?.apDelta ?? 0)),
    cd: Math.max(MIN_COOLDOWN, skill.cd + (mod?.cdDelta ?? 0)),
    power: skill.power * multiplier,
    healRatio: (skill.healRatio ?? 0) * multiplier,
    shieldRatio: (skill.shieldRatio ?? 0) * multiplier,
    regenRatio: (skill.regenRatio ?? 0) * multiplier,
    burnRatio: (skill.burnRatio ?? 0) * multiplier,
    controlChance: clamp((skill.controlChance ?? 0) + (skill.controlChance ? (safeLevel - 1) * SKILL_LEVEL_CONTROL_BONUS : 0), 0, 1),
  };
}

/** 技能按实际灵气消耗升序（左低右高）；同耗费按技能表定义顺序稳定兜底，未知技能 ID 排末尾 */
export function sortSkillIdsByApCost(
  skillIds: readonly string[],
  skillLevels?: Record<string, number>,
): string[] {
  const orderIndex = new Map<string, number>();
  SKILL_LIST.forEach((skill, index) => orderIndex.set(skill.id, index));
  return skillIds
    .map((id, index) => {
      const skill = SKILLS[id];
      const ap = skill ? getSkillAtLevel(skill, skillLevels?.[id] ?? 1).ap : Number.MAX_SAFE_INTEGER;
      return { id, index, ap, order: orderIndex.get(id) ?? Number.MAX_SAFE_INTEGER };
    })
    .sort((a, b) => {
      if (a.ap !== b.ap) return a.ap - b.ap;
      if (a.order !== b.order) return a.order - b.order;
      return a.index - b.index;
    })
    .map((entry) => entry.id);
}
