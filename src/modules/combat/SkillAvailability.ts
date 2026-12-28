import type { CombatState, CombatUnit, PositionSlot } from '../../core/types/common.types';
import { SKILLS, getSkillAtLevel, type SkillDef } from '../../data/tables/skills.table';

export type SkillBlockReason =
  | 'not_active_turn'
  | 'unknown_skill'
  | 'cooldown'
  | 'slot_mismatch'
  | 'insufficient_ap'
  | 'no_legal_target';

export interface SkillAvailability {
  usable: boolean;
  blockReason: SkillBlockReason | null;
  reasonText: string;
  legalTargets: CombatUnit[];
  apCost: number;
  cooldown: number;
  slotOk: boolean;
  apOk: boolean;
  hasTarget: boolean;
}

/** 给定施法者与技能，返回当前战场合法目标（含濒死可救目标） */
export function getLegalSkillTargets(state: CombatState, caster: CombatUnit, skillId: string): CombatUnit[] {
  const skill = SKILLS[skillId];
  if (!skill) return [];
  if (skill.targetKind === 'self') return [caster];
  if (skill.targetKind === 'all_allies' || skill.targetKind === 'all_enemies') {
    const faction = skill.targetKind === 'all_allies' ? caster.faction : caster.faction === 'player' ? 'enemy' : 'player';
    return state.units.filter((unit) => unit.faction === faction && (unit.hp > 0 || unit.isAtDeathsDoor));
  }
  if (skill.targetKind === 'enemies_in_slots') {
    const faction = caster.faction === 'player' ? 'enemy' : 'player';
    return state.units.filter(
      (unit) => unit.faction === faction && (unit.hp > 0 || unit.isAtDeathsDoor) && skill.targetSlots.includes(unit.position as PositionSlot),
    );
  }
  const faction = skill.targetKind === 'ally' ? caster.faction : caster.faction === 'player' ? 'enemy' : 'player';
  return state.units.filter(
    (unit) => unit.faction === faction && (unit.hp > 0 || unit.isAtDeathsDoor) && skill.targetSlots.includes(unit.position as PositionSlot),
  );
}

/** 无合法目标时的精准灰显原因：仅区分敌方/我方前后排为空与通用无目标 */
export function getNoTargetReason(skill: SkillDef): string {
  const slots = skill.targetSlots ?? [];
  if (skill.targetKind === 'enemy' || skill.targetKind === 'enemies_in_slots') {
    if (slots.length > 0 && slots.every((slot) => slot >= 3)) return '敌方后排为空';
    if (slots.length > 0 && slots.every((slot) => slot <= 2)) return '敌方前排为空';
    return '无可选目标';
  }
  if (skill.targetKind === 'ally') {
    if (slots.length > 0 && slots.every((slot) => slot >= 3)) return '我方后排为空';
    if (slots.length > 0 && slots.every((slot) => slot <= 2)) return '我方前排为空';
    return '无可选目标';
  }
  return '无可选目标';
}

/** 唯一裁决入口：按固定优先级判定技能是否可用、阻塞原因与合法目标 */
export function evaluateSkillAvailability(
  state: CombatState,
  unitId: string,
  skillId: string,
  options?: { skillLevel?: number },
): SkillAvailability {
  const unit = state.units.find((candidate) => candidate.unitId === unitId);
  const skill = SKILLS[skillId];
  if (!skill || !unit) {
    return {
      usable: false,
      blockReason: 'unknown_skill',
      reasonText: '未知技能',
      legalTargets: [],
      apCost: 0,
      cooldown: 0,
      slotOk: false,
      apOk: false,
      hasTarget: false,
    };
  }
  const level = options?.skillLevel ?? 1;
  const apCost = getSkillAtLevel(skill, level).ap;
  const cooldown = unit.skillCooldowns[skillId] ?? 0;
  const slotOk = skill.castSlots.includes(unit.position);
  const apOk = unit.ap >= apCost;
  const legalTargets = getLegalSkillTargets(state, unit, skillId);
  const hasTarget = legalTargets.length > 0;
  const base = { legalTargets, apCost, cooldown, slotOk, apOk, hasTarget };

  if (state.outcome !== 'ongoing' || state.activeUnitId !== unitId || unit.faction !== 'player') {
    return { ...base, usable: false, blockReason: 'not_active_turn', reasonText: '未轮到我方行动' };
  }
  if (cooldown > 0) {
    return { ...base, usable: false, blockReason: 'cooldown', reasonText: `冷却 ${cooldown}` };
  }
  if (!slotOk) {
    return { ...base, usable: false, blockReason: 'slot_mismatch', reasonText: '站位不符' };
  }
  if (!apOk) {
    return { ...base, usable: false, blockReason: 'insufficient_ap', reasonText: `缺 ${apCost - unit.ap} 灵气` };
  }
  if (!hasTarget) {
    return { ...base, usable: false, blockReason: 'no_legal_target', reasonText: getNoTargetReason(skill) };
  }
  return { ...base, usable: true, blockReason: null, reasonText: '' };
}
