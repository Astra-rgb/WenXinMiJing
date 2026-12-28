import type { GameSave } from '../../core/types/save.types';
import type {
  CourtyardUpgradeTrackId,
  DisciplineActivityId,
  DisciplineUpgradeTrackId,
  ForgeAttrId,
  ForgeUpgradeTrackId,
  LibraryUpgradeTrackId,
  MeditationActivityId,
} from '../../core/types/common.types';
import { SKILL_MAX_LEVEL } from '../../core/constants/combat.constants';
import {
  BUILDINGS,
  COURTYARD_UPGRADE_TRACK_ORDER,
  DISCIPLINE_UPGRADE_TRACK_ORDER,
  FORGE_UPGRADE_TRACK_ORDER,
  LIBRARY_UPGRADE_TRACK_ORDER,
  MEDITATION_ACTIVITY_ORDER,
  disciplineActionToActivity,
  getCourtyardNextUpgradeCost,
  getDisciplineCost,
  getDisciplineNextUpgradeCost,
  getDisciplineUnlockExpandLevel,
  getDisciplineUnlockedCushions,
  getForgeCost,
  getForgeNextUpgradeCost,
  getLibraryLearnCost,
  getLibraryNextUpgradeCost,
  getLibraryUpgradeCost,
  getMeditationCost,
  getMeditationNextUpgradeCost,
  getMeditationUnlockedCushions,
  type BuildingId,
} from '../../data/tables/buildings.table';
import { SKILLS } from '../../data/tables/skills.table';
import { getTrait, type TraitPolarity } from '../../data/tables/traits.table';
import { syncDisciplePanel } from '../stats/AttributeAggregator';
import {
  claimLegacyScroll,
  getLegacyScrollInheritedLevel,
  getLegacyScrollLearnCost,
} from './MemorialService';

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
    meditationUpgrades: normalizeMeditationUpgrades(save),
    disciplineUpgrades: normalizeDisciplineUpgrades(save),
    forgeUpgrades: normalizeForgeUpgrades(save),
    libraryUpgrades: normalizeLibraryUpgrades(save),
    courtyardUpgrades: normalizeCourtyardUpgrades(save),
    disciples: Object.fromEntries(Object.entries(save.disciples).map(([id, disciple]) => [id, { ...disciple }])),
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
  };
}

/** 旧存档缺失三动作等级时按 0 兜底，返回新对象避免共享引用 */
export function normalizeMeditationUpgrades(save: GameSave): Record<MeditationActivityId, number> {
  const defaults = { sit: 0, tea: 0, inquire: 0 } as Record<MeditationActivityId, number>;
  for (const activity of MEDITATION_ACTIVITY_ORDER) {
    const raw = save.meditationUpgrades?.[activity];
    if (typeof raw === 'number' && Number.isFinite(raw)) defaults[activity] = Math.min(6, Math.max(0, Math.floor(raw)));
  }
  return defaults;
}

/** 旧存档缺失戒律院路线等级时按 0 兜底，返回新对象避免共享引用 */
export function normalizeDisciplineUpgrades(save: GameSave): Record<DisciplineUpgradeTrackId, number> {
  const defaults = { selfDiscount: 0, abstainDiscount: 0, expand: 0 } as Record<DisciplineUpgradeTrackId, number>;
  for (const track of DISCIPLINE_UPGRADE_TRACK_ORDER) {
    const raw = save.disciplineUpgrades?.[track];
    if (typeof raw === 'number' && Number.isFinite(raw)) defaults[track] = Math.min(4, Math.max(0, Math.floor(raw)));
  }
  return defaults;
}

/** 旧存档缺失炼器坊路线等级时按 0 兜底 */
export function normalizeForgeUpgrades(save: GameSave): Record<ForgeUpgradeTrackId, number> {
  const defaults = { spiritDiscount: 0, hpDiscount: 0 } as Record<ForgeUpgradeTrackId, number>;
  for (const track of FORGE_UPGRADE_TRACK_ORDER) {
    const raw = save.forgeUpgrades?.[track];
    if (typeof raw === 'number' && Number.isFinite(raw)) defaults[track] = Math.min(4, Math.max(0, Math.floor(raw)));
  }
  return defaults;
}

/** 旧存档缺失藏经阁路线等级时按 0 兜底 */
export function normalizeLibraryUpgrades(save: GameSave): Record<LibraryUpgradeTrackId, number> {
  const defaults = { learnDiscount: 0, upgradeDiscount: 0 } as Record<LibraryUpgradeTrackId, number>;
  for (const track of LIBRARY_UPGRADE_TRACK_ORDER) {
    const raw = save.libraryUpgrades?.[track];
    if (typeof raw === 'number' && Number.isFinite(raw)) defaults[track] = Math.min(4, Math.max(0, Math.floor(raw)));
  }
  return defaults;
}

/** 旧存档缺失弟子前院路线等级时按 0 兜底 */
export function normalizeCourtyardUpgrades(save: GameSave): Record<CourtyardUpgradeTrackId, number> {
  const defaults = { refreshCount: 0, rosterCap: 0, highTierRate: 0 } as Record<CourtyardUpgradeTrackId, number>;
  for (const track of COURTYARD_UPGRADE_TRACK_ORDER) {
    const raw = save.courtyardUpgrades?.[track];
    if (typeof raw === 'number' && Number.isFinite(raw)) defaults[track] = Math.min(4, Math.max(0, Math.floor(raw)));
  }
  return defaults;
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

export function upgradeForgeTrack(save: GameSave, track: ForgeUpgradeTrackId): BuildingResult {
  const level = normalizeForgeUpgrades(save)[track];
  if (level >= 4) return { nextSave: save, ok: false, reason: '该路线已满级' };
  const cost = getForgeNextUpgradeCost(track, level);
  if (cost === null) return { nextSave: save, ok: false, reason: '该路线已满级' };
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.forgeUpgrades[track] = level + 1;
  return { nextSave, ok: true, cost };
}

export function upgradeLibraryTrack(save: GameSave, track: LibraryUpgradeTrackId): BuildingResult {
  const level = normalizeLibraryUpgrades(save)[track];
  if (level >= 4) return { nextSave: save, ok: false, reason: '该路线已满级' };
  const cost = getLibraryNextUpgradeCost(track, level);
  if (cost === null) return { nextSave: save, ok: false, reason: '该路线已满级' };
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.libraryUpgrades[track] = level + 1;
  return { nextSave, ok: true, cost };
}

export function upgradeCourtyardTrack(save: GameSave, track: CourtyardUpgradeTrackId): BuildingResult {
  const level = normalizeCourtyardUpgrades(save)[track];
  if (level >= 4) return { nextSave: save, ok: false, reason: '该路线已满级' };
  const cost = getCourtyardNextUpgradeCost(track, level);
  if (cost === null) return { nextSave: save, ok: false, reason: '该路线已满级' };
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.courtyardUpgrades[track] = level + 1;
  return { nextSave, ok: true, cost };
}

export function forgeDisciple(save: GameSave, discipleId: string, attr: ForgeAttrId = 'spirit'): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '该弟子正在疗养或受戒' };
  const spiritTier = disciple.spiritForgeTier ?? disciple.forgeTier;
  const hpTier = disciple.hpForgeTier ?? disciple.forgeTier;
  const currentTier = attr === 'spirit' ? spiritTier : hpTier;
  if (currentTier >= 5 || currentTier >= disciple.level) {
    return { nextSave: save, ok: false, reason: '受弟子等级限制或已满阶' };
  }
  const upgrades = normalizeForgeUpgrades(save);
  const discountLevel = attr === 'spirit' ? upgrades.spiritDiscount : upgrades.hpDiscount;
  const cost = getForgeCost(currentTier, discountLevel);
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };

  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  const nextDisciple = nextSave.disciples[discipleId];
  const nextSpirit = attr === 'spirit' ? spiritTier + 1 : spiritTier;
  const nextHp = attr === 'hp' ? hpTier + 1 : hpTier;
  nextDisciple.spiritForgeTier = nextSpirit;
  nextDisciple.hpForgeTier = nextHp;
  nextDisciple.forgeTier = Math.max(nextSpirit, nextHp);
  nextSave.disciples[discipleId] = syncDisciplePanel(nextDisciple, { healByMaxHpDelta: true });
  return { nextSave, ok: true, cost };
}

export interface LegacyScrollOption {
  memorialId: string;
  cost: number;
  inheritedLevel: number;
}

/** 为指定弟子与技能寻找可用的传功玉简（同五行、未领取、未学会） */
export function findAvailableLegacyScroll(
  save: GameSave,
  discipleId: string,
  skillId: string,
): LegacyScrollOption | null {
  const disciple = save.disciples[discipleId];
  if (!disciple) return null;
  const skill = SKILLS[skillId];
  if (!skill || skill.element !== disciple.element) return null;
  if (disciple.learnedSkillIds.includes(skillId)) return null;
  const cost = getLegacyScrollLearnCost(save);
  for (const record of save.memorials ?? []) {
    const scroll = record.legacyScroll;
    if (!scroll || scroll.claimed) continue;
    if (record.element !== disciple.element) continue;
    if (!scroll.skillIds.includes(skillId)) continue;
    return {
      memorialId: record.id,
      cost,
      inheritedLevel: getLegacyScrollInheritedLevel(scroll.skillLevels[skillId]),
    };
  }
  return null;
}

export function learnSkill(save: GameSave, discipleId: string, skillId: string): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple || !SKILLS[skillId]) return { nextSave: save, ok: false, reason: '弟子或技能不存在' };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '该弟子正在疗养或受戒' };
  if (disciple.learnedSkillIds.includes(skillId)) return { nextSave: save, ok: false, reason: '已学会该技能' };
  if (disciple.learnedSkillIds.length >= 6) return { nextSave: save, ok: false, reason: '技能栏已满' };
  if (SKILLS[skillId].element !== disciple.element) return { nextSave: save, ok: false, reason: '只能学习本系技能' };
  // 有可用传功玉简时统一走 claimLegacyScroll：5 折费用并继承 max(1, floor(原级/2)) 级
  const legacyOption = findAvailableLegacyScroll(save, discipleId, skillId);
  if (legacyOption) {
    const legacyResult = claimLegacyScroll(save, legacyOption.memorialId, discipleId, skillId);
    return {
      nextSave: legacyResult.nextSave,
      ok: legacyResult.ok,
      ...(legacyResult.reason !== undefined ? { reason: legacyResult.reason } : {}),
      ...(legacyResult.cost !== undefined ? { cost: legacyResult.cost } : {}),
    };
  }
  const cost = getLibraryLearnCost(normalizeLibraryUpgrades(save).learnDiscount);
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciples[discipleId] = {
    ...nextSave.disciples[discipleId],
    learnedSkillIds: [...nextSave.disciples[discipleId].learnedSkillIds, skillId],
    skillLevels: { ...nextSave.disciples[discipleId].skillLevels, [skillId]: 1 },
  };
  return { nextSave, ok: true, cost };
}

export function upgradeSkill(save: GameSave, discipleId: string, skillId: string): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple?.learnedSkillIds.includes(skillId)) return { nextSave: save, ok: false, reason: '尚未学会该技能' };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '该弟子正在疗养或受戒' };
  const level = disciple.skillLevels[skillId] ?? 1;
  if (level >= SKILL_MAX_LEVEL) return { nextSave: save, ok: false, reason: '技能已满级' };
  const cost = getLibraryUpgradeCost(level, normalizeLibraryUpgrades(save).upgradeDiscount);
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciples[discipleId] = {
    ...nextSave.disciples[discipleId],
    skillLevels: { ...nextSave.disciples[discipleId].skillLevels, [skillId]: level + 1 },
  };
  return { nextSave, ok: true, cost };
}

/** 戒律院已占用槽位集合：带 disciplineSlotIndex 者按槽位计，旧存档无槽位者按顺序顺延占位 */
function occupiedDisciplineSlots(save: GameSave, activity: DisciplineActivityId): Set<number> {
  const occupied = new Set<number>();
  let legacyCount = 0;
  for (const disciple of Object.values(save.disciples)) {
    if (disciple.status !== 'disciplining') continue;
    if ((disciple.disciplineActivity ?? 'abstain') !== activity) continue;
    if (typeof disciple.disciplineSlotIndex === 'number') occupied.add(disciple.disciplineSlotIndex);
    else legacyCount += 1;
  }
  for (let index = 0; index < legacyCount; index += 1) {
    const free = [0, 1, 2].find((candidate) => !occupied.has(candidate));
    if (free === undefined) break;
    occupied.add(free);
  }
  return occupied;
}

/** 已占用槽位集合：带 meditationSlotIndex 的按槽位计，旧存档无槽位者按顺序顺延占位 */
function occupiedMeditationSlots(save: GameSave, activity: MeditationActivityId): Set<number> {
  const occupied = new Set<number>();
  let legacyCount = 0;
  for (const disciple of Object.values(save.disciples)) {
    if (disciple.status !== 'meditating') continue;
    if ((disciple.meditationActivity ?? 'sit') !== activity) continue;
    if (typeof disciple.meditationSlotIndex === 'number') occupied.add(disciple.meditationSlotIndex);
    else legacyCount += 1;
  }
  for (let index = 0; index < legacyCount; index += 1) {
    const free = [0, 1, 2].find((candidate) => !occupied.has(candidate));
    if (free === undefined) break;
    occupied.add(free);
  }
  return occupied;
}

/** 静心观三动作独立升级：每动作 0→6 级，顺序为 加恢复 → 减花费 → 增蒲团 → 加恢复 → 减花费 → 增蒲团 */
export function upgradeMeditationActivity(save: GameSave, activity: MeditationActivityId): BuildingResult {
  const level = normalizeMeditationUpgrades(save)[activity];
  if (level >= 6) return { nextSave: save, ok: false, reason: '该动作已满级' };
  const cost = getMeditationNextUpgradeCost(activity, level);
  if (cost === null) return { nextSave: save, ok: false, reason: '该动作已满级' };
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.meditationUpgrades[activity] = level + 1;
  return { nextSave, ok: true, cost };
}

/** 静心观：按动作与蒲团槽位入座，标记 meditating，返程结算时按该动作等级恢复道心 */
export function assignMeditation(
  save: GameSave,
  discipleId: string,
  activity: MeditationActivityId = 'sit',
  slotIndex?: 0 | 1 | 2,
): BuildingResult {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '该弟子正在疗养或受戒' };
  const level = normalizeMeditationUpgrades(save)[activity];
  const unlocked = getMeditationUnlockedCushions(level);
  const occupied = occupiedMeditationSlots(save, activity);
  let targetSlot: 0 | 1 | 2;

  if (typeof slotIndex === 'number') {
    if (slotIndex >= unlocked) {
      return { nextSave: save, ok: false, reason: `该蒲团需 ${slotIndex >= 2 ? 6 : 3} 级解锁` };
    }
    if (occupied.has(slotIndex)) return { nextSave: save, ok: false, reason: '该蒲团已有弟子' };
    targetSlot = slotIndex;
  } else {
    const free = ([0, 1, 2] as const).find((candidate) => candidate < unlocked && !occupied.has(candidate));
    if (free === undefined) return { nextSave: save, ok: false, reason: '蒲团已满' };
    targetSlot = free;
  }

  const cost = getMeditationCost(activity, level);
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciples[discipleId] = {
    ...nextSave.disciples[discipleId],
    status: 'meditating',
    recoveryTurnsLeft: 1,
    meditationActivity: activity,
    meditationSlotIndex: targetSlot,
  };
  return { nextSave, ok: true, cost };
}

/** 戒律院三条独立路线升级：自律减费 / 戒断减费 / 扩建，各 0→4 级 */
export function upgradeDisciplineTrack(save: GameSave, track: DisciplineUpgradeTrackId): BuildingResult {
  const level = normalizeDisciplineUpgrades(save)[track];
  if (level >= 4) return { nextSave: save, ok: false, reason: '该路线已满级' };
  const cost = getDisciplineNextUpgradeCost(track, level);
  if (cost === null) return { nextSave: save, ok: false, reason: '该路线已满级' };
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };
  const nextSave = cloneSave(save);
  nextSave.spiritStones -= cost;
  nextSave.disciplineUpgrades[track] = level + 1;
  return { nextSave, ok: true, cost };
}

/** 戒律院：消除（remove→abstain）或固化（lock→self）指定性格并占用对应蒲团，次轮返程结算释放 */
export function assignDiscipline(
  save: GameSave,
  discipleId: string,
  action: 'remove' | 'lock',
  traitKind: TraitPolarity,
  traitId: string,
  slotIndex?: 0 | 1 | 2,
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

  const activity = disciplineActionToActivity(action);
  const upgrades = normalizeDisciplineUpgrades(save);
  const unlocked = getDisciplineUnlockedCushions(activity, upgrades.expand);
  const occupied = occupiedDisciplineSlots(save, activity);
  let targetSlot: 0 | 1 | 2;

  if (typeof slotIndex === 'number') {
    if (slotIndex < 0 || slotIndex > 2) {
      return { nextSave: save, ok: false, reason: '蒲团槽位无效' };
    }
    if (slotIndex >= unlocked) {
      const req = getDisciplineUnlockExpandLevel(activity, slotIndex);
      return { nextSave: save, ok: false, reason: `该蒲团需扩建 ${req} 级解锁` };
    }
    if (occupied.has(slotIndex)) return { nextSave: save, ok: false, reason: '该蒲团已有弟子' };
    targetSlot = slotIndex;
  } else {
    const free = ([0, 1, 2] as const).find((candidate) => candidate < unlocked && !occupied.has(candidate));
    if (free === undefined) {
      return { nextSave: save, ok: false, reason: `${activity === 'self' ? '自律' : '戒断'}室蒲团已满` };
    }
    targetSlot = free;
  }

  const discountLevel = activity === 'self' ? upgrades.selfDiscount : upgrades.abstainDiscount;
  const cost = getDisciplineCost(activity, trait.tier, discountLevel);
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
  nextDisciple.disciplineActivity = activity;
  nextDisciple.disciplineSlotIndex = targetSlot;
  nextSave.disciples[discipleId] = syncDisciplePanel(nextDisciple);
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
