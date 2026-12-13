import type { GameSave } from '../../core/types/save.types';
import { SKILL_MAX_LEVEL } from '../../core/constants/combat.constants';
import {
  BUILDINGS,
  DISCIPLINE_COURTYARDS,
  DISCIPLINE_LOCK_COSTS,
  DISCIPLINE_REMOVE_COSTS,
  FORGE_COSTS,
  MEDITATION_BASE_COST,
  MEDITATION_CUSHIONS,
  SKILL_LEARN_COST,
  SKILL_UPGRADE_COSTS,
  type BuildingId,
} from '../../data/tables/buildings.table';
import { SKILLS } from '../../data/tables/skills.table';
import { getTrait, type TraitPolarity } from '../../data/tables/traits.table';

export interface BuildingResult {
  nextSave: GameSave;
  ok: boolean;
  reason?: string;
  cost?: number;
}

function cloneSave(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    disciples: Object.fromEntries(Object.entries(save.disciples).map(([id, disciple]) => [id, { ...disciple }])),
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
  };
}

export function upgradeBuilding(save: GameSave, buildingId: BuildingId): BuildingResult {
  const building = BUILDINGS[buildingId];
  const currentLevel = save.buildings[buildingId];
  if (currentLevel >= 5) return { nextSave: save, ok: false, reason: '建筑已满级' };
  const rawCost = building.upgradeCosts[currentLevel - 1];
  const cost = Math.round(rawCost * (1 - building.discountByLevel[currentLevel - 1]));
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.buildings[buildingId] = currentLevel + 1;
  return { nextSave, ok: true, cost };
}

export function forgeDisciple(save: GameSave, discipleId: string): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (disciple.forgeTier >= 5 || disciple.forgeTier >= disciple.level) {
    return { nextSave: save, ok: false, reason: '受弟子等级限制或已满阶' };
  }
  const discount = BUILDINGS.forge.discountByLevel[save.buildings.forge - 1];
  const cost = Math.round(FORGE_COSTS[disciple.forgeTier] * (1 - discount));
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciples[discipleId].forgeTier += 1;
  return { nextSave, ok: true, cost };
}

export function learnSkill(save: GameSave, discipleId: string, skillId: string): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple || !SKILLS[skillId]) return { nextSave: save, ok: false, reason: '弟子或技能不存在' };
  if (disciple.learnedSkillIds.includes(skillId)) return { nextSave: save, ok: false, reason: '已学会该技能' };
  if (disciple.learnedSkillIds.length >= 6) return { nextSave: save, ok: false, reason: '技能栏已满' };
  if (SKILLS[skillId].element !== disciple.element) return { nextSave: save, ok: false, reason: '只能学习本系技能' };
  const cost = Math.round(SKILL_LEARN_COST * (1 - BUILDINGS.library.discountByLevel[save.buildings.library - 1] * 0.5));
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciples[discipleId].learnedSkillIds.push(skillId);
  nextSave.disciples[discipleId].skillLevels[skillId] = 1;
  return { nextSave, ok: true, cost };
}

export function upgradeSkill(save: GameSave, discipleId: string, skillId: string): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple?.learnedSkillIds.includes(skillId)) return { nextSave: save, ok: false, reason: '尚未学会该技能' };
  const level = disciple.skillLevels[skillId] ?? 1;
  if (level >= SKILL_MAX_LEVEL) return { nextSave: save, ok: false, reason: '技能已满级' };
  const cost = Math.round(SKILL_UPGRADE_COSTS[level - 1] * (1 - BUILDINGS.library.discountByLevel[save.buildings.library - 1]));
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciples[discipleId].skillLevels[skillId] = level + 1;
  return { nextSave, ok: true, cost };
}

function levelIndex(buildingLevel: number, table: readonly unknown[]): number {
  return Math.min(Math.max(0, buildingLevel - 1), table.length - 1);
}

function countStatus(save: GameSave, status: 'meditating' | 'disciplining'): number {
  return Object.values(save.disciples).filter((disciple) => disciple.status === status).length;
}

/** 静心观：放入蒲团，标记 meditating，次轮结算完成，回复值见 MEDITATION_RECOVERY */
export function assignMeditation(save: GameSave, discipleId: string): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '该弟子正在疗养或受戒' };
  const cap = MEDITATION_CUSHIONS[levelIndex(save.buildings.meditation, MEDITATION_CUSHIONS)];
  if (countStatus(save, 'meditating') >= cap) return { nextSave: save, ok: false, reason: '蒲团已满' };
  const cost = Math.round(MEDITATION_BASE_COST * (1 - BUILDINGS.meditation.discountByLevel[levelIndex(save.buildings.meditation, BUILDINGS.meditation.discountByLevel)]));
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciples[discipleId] = {
    ...nextSave.disciples[discipleId],
    status: 'meditating',
    recoveryTurnsLeft: 1,
  };
  return { nextSave, ok: true, cost };
}

/** 戒律院：消除（remove）或固化（lock）指定性格，标记 disciplining，次轮结算完成 */
export function assignDiscipline(
  save: GameSave,
  discipleId: string,
  action: 'remove' | 'lock',
  traitKind: TraitPolarity,
  traitId: string,
): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '该弟子正在疗养或受戒' };
  const trait = getTrait(traitId);
  if (!trait) return { nextSave: save, ok: false, reason: '性格不存在' };
  if (trait.polarity !== traitKind) return { nextSave: save, ok: false, reason: '性格正负分类不匹配' };
  const slots = traitKind === 'positive' ? disciple.positiveTraits : disciple.negativeTraits;
  const slot = slots.find((candidate) => candidate.id === traitId);
  if (!slot) return { nextSave: save, ok: false, reason: '该弟子没有此性格' };
  if (action === 'lock' && slot.locked) return { nextSave: save, ok: false, reason: '该性格已固化' };
  if (action === 'remove' && slot.locked) return { nextSave: save, ok: false, reason: '已固化性格不可消除，请先解除固化' };

  const courtyardCap = DISCIPLINE_COURTYARDS[levelIndex(save.buildings.discipline, DISCIPLINE_COURTYARDS)];
  if (countStatus(save, 'disciplining') >= courtyardCap) return { nextSave: save, ok: false, reason: '戒律院院落已满' };

  const discount = BUILDINGS.discipline.discountByLevel[levelIndex(save.buildings.discipline, BUILDINGS.discipline.discountByLevel)];
  const base = (action === 'remove' ? DISCIPLINE_REMOVE_COSTS : DISCIPLINE_LOCK_COSTS)[trait.tier - 1];
  const cost = Math.round(base * (1 - discount));
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };

  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  const nextDisciple = nextSave.disciples[discipleId];
  const nextSlots = traitKind === 'positive' ? nextDisciple.positiveTraits.map((item) => ({ ...item })) : nextDisciple.negativeTraits.map((item) => ({ ...item }));
  const index = nextSlots.findIndex((candidate) => candidate.id === traitId);
  if (action === 'remove') nextSlots.splice(index, 1);
  else nextSlots[index].locked = true;
  if (traitKind === 'positive') nextDisciple.positiveTraits = nextSlots;
  else nextDisciple.negativeTraits = nextSlots;
  nextDisciple.status = 'disciplining';
  nextDisciple.recoveryTurnsLeft = 1;
  return { nextSave, ok: true, cost };
}

/** 6 选 4：出战技能必须 1..4 个且均已学会，不得重复 */
export function setEquippedSkills(
  save: GameSave,
  discipleId: string,
  equippedSkillIds: string[],
): { nextSave: GameSave; ok: boolean; reason?: string } {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (equippedSkillIds.length < 1 || equippedSkillIds.length > 4) {
    return { nextSave: save, ok: false, reason: '出战技能须为 1–4 个' };
  }
  if (new Set(equippedSkillIds).size !== equippedSkillIds.length) {
    return { nextSave: save, ok: false, reason: '出战技能不可重复' };
  }
  const unknown = equippedSkillIds.find((id) => !disciple.learnedSkillIds.includes(id));
  if (unknown) return { nextSave: save, ok: false, reason: `尚未学会技能：${unknown}` };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '疗养/受戒期间不可调整技能' };

  const nextSave = cloneSave(save);
  nextSave.disciples[discipleId] = { ...nextSave.disciples[discipleId], equippedSkillIds: equippedSkillIds.slice() };
  return { nextSave, ok: true };
}
