import type {
  Disciple,
  ElementType,
  ExpeditionTier,
  LegacyScrollRecord,
  LegacyWillBonus,
  LegacyWillRef,
  MemorialRecord,
  RealmPerkId,
} from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { getLibraryLearnCost } from '../../data/tables/buildings.table';
import { resolveDiscipleObsession } from '../../data/tables/obsessions.table';
import { SKILLS } from '../../data/tables/skills.table';
import { getBaseTreasureId, getTreasure, makeLegacyRelicId } from '../../data/tables/treasures.table';
import { applyDiscipleExperience, REALM_PERKS } from '../disciples/RealmSystem';
import { syncDisciplePanel } from '../stats/AttributeAggregator';
import { EXP_THRESHOLDS } from './SettlementService';

export interface MemorialOpResult {
  nextSave: GameSave;
  ok: boolean;
  reason?: string;
  cost?: number;
  summary?: string;
}

export const LEGACY_WILL_NAMES: Record<ElementType, string> = {
  metal: '剑魄遗志',
  wood: '青木遗志',
  water: '寒渊遗志',
  fire: '焚心遗志',
  earth: '磐石遗志',
};

/** 遗志印记五行 × 生前等级（3..6）梯度表 */
export const LEGACY_WILL_GRADES: Record<ElementType, Record<3 | 4 | 5 | 6, LegacyWillBonus>> = {
  metal: {
    3: { atkPct: 0.04, critRate: 2 },
    4: { atkPct: 0.06, critRate: 3 },
    5: { atkPct: 0.08, critRate: 4 },
    6: { atkPct: 0.1, critRate: 5 },
  },
  wood: {
    3: { hpPct: 0.05, healPct: 0.05 },
    4: { hpPct: 0.07, healPct: 0.07 },
    5: { hpPct: 0.1, healPct: 0.1 },
    6: { hpPct: 0.12, healPct: 0.12 },
  },
  water: {
    3: { speed: 1, evasion: 3 },
    4: { speed: 2, evasion: 4 },
    5: { speed: 2, evasion: 6 },
    6: { speed: 3, evasion: 7 },
  },
  fire: {
    3: { skillDamagePct: 0.04, hitRate: 3 },
    4: { skillDamagePct: 0.06, hitRate: 4 },
    5: { skillDamagePct: 0.08, hitRate: 6 },
    6: { skillDamagePct: 0.1, hitRate: 7 },
  },
  earth: {
    3: { resistPct: 0.04, deathDoorResist: 4 },
    4: { resistPct: 0.06, deathDoorResist: 6 },
    5: { resistPct: 0.08, deathDoorResist: 8 },
    6: { resistPct: 0.1, deathDoorResist: 10 },
  },
};

const DEATH_TIER_LABELS: Record<ExpeditionTier, string> = {
  outer: '外围秘境',
  deep: '深处秘境',
  abyss: '渊隙秘境',
  ancient: '太古禁地',
};

function clampWillLevel(level: number): 3 | 4 | 5 | 6 {
  const safe = Math.round(Number.isFinite(level) ? level : 3);
  return Math.min(6, Math.max(3, safe)) as 3 | 4 | 5 | 6;
}

export function getLegacyWillBonus(will: LegacyWillRef | null | undefined): LegacyWillBonus {
  if (!will) return {};
  const grades = LEGACY_WILL_GRADES[will.element];
  if (!grades) return {};
  const bonus = grades[clampWillLevel(will.levelAtDeath)];
  return { ...bonus };
}

function cloneMemorialRecord(record: MemorialRecord): MemorialRecord {
  return {
    ...record,
    equippedTreasureIds: record.equippedTreasureIds.slice(),
    realmPerksAtDeath: record.realmPerksAtDeath.slice(),
    ...(record.legacyScroll
      ? {
          legacyScroll: {
            ...record.legacyScroll,
            skillIds: record.legacyScroll.skillIds.slice(),
            skillLevels: { ...record.legacyScroll.skillLevels },
          },
        }
      : {}),
    ...(record.legacyWill ? { legacyWill: { ...record.legacyWill } } : {}),
  };
}

function cloneSaveDeep(save: GameSave): GameSave {
  return {
    ...save,
    ...(save.memorials ? { memorials: save.memorials.map(cloneMemorialRecord) } : {}),
    disciples: Object.fromEntries(
      Object.entries(save.disciples).map(([id, disciple]) => [
        id,
        {
          ...disciple,
          positiveTraits: disciple.positiveTraits.map((slot) => ({ ...slot })),
          negativeTraits: disciple.negativeTraits.map((slot) => ({ ...slot })),
          treasureIds: disciple.treasureIds.slice(),
          learnedSkillIds: disciple.learnedSkillIds.slice(),
          equippedSkillIds: disciple.equippedSkillIds.slice(),
          skillLevels: { ...disciple.skillLevels },
          ...(disciple.realmPerks ? { realmPerks: disciple.realmPerks.slice() } : {}),
        },
      ]),
    ),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
  };
}

export function createMemorialRecord(
  disciple: Disciple,
  context: { deathTier: ExpeditionTier; deathTurn: number; deathCause?: string },
): MemorialRecord {
  const memorialId = `mem:${disciple.id}`;
  const expeditionsCompleted = disciple.expeditionsCompleted ?? 0;
  const levelAtDeath = disciple.level;
  const baseEligible = levelAtDeath >= 3 && expeditionsCompleted >= 2;
  const highTierEligible = levelAtDeath >= 5 && expeditionsCompleted >= 4;
  const equippedTreasureIds = disciple.treasureIds.filter((id): id is string => typeof id === 'string' && id.length > 0);
  const realmPerksAtDeath = (disciple.realmPerks ?? []).slice();

  let legacyScroll: LegacyScrollRecord | undefined;
  let legacyWill: LegacyWillRef | undefined;
  if (baseEligible) {
    const skillIds = Array.from(
      new Set(
        disciple.learnedSkillIds.filter((skillId) => {
          const skill = SKILLS[skillId];
          return Boolean(skill) && skill.element === disciple.element;
        }),
      ),
    );
    if (skillIds.length > 0) {
      legacyScroll = {
        skillIds,
        skillLevels: Object.fromEntries(skillIds.map((skillId) => [skillId, disciple.skillLevels?.[skillId] ?? 1])),
        claimed: false,
      };
    }
    legacyWill = {
      id: `will:${memorialId}`,
      name: LEGACY_WILL_NAMES[disciple.element],
      element: disciple.element,
      levelAtDeath,
      discipleName: disciple.name,
    };
  }

  return {
    id: memorialId,
    discipleId: disciple.id,
    name: disciple.name,
    element: disciple.element,
    spiritRootValue: disciple.spiritRootValue,
    levelAtDeath,
    expeditionsCompleted,
    obsessionId: resolveDiscipleObsession(disciple),
    deathCause: context.deathCause ?? `陨落于${DEATH_TIER_LABELS[context.deathTier] ?? '秘境'}`,
    deathTier: context.deathTier,
    deathTurn: context.deathTurn,
    equippedTreasureIds,
    realmPerksAtDeath,
    ...(legacyScroll ? { legacyScroll } : {}),
    ...(legacyWill ? { legacyWill } : {}),
    highTierEligible,
    ...(highTierEligible ? { highTierLegacyChoice: null } : {}),
  };
}

export function recordFallenDisciples(
  save: GameSave,
  fallenIds: readonly string[],
  context: { deathTier: ExpeditionTier; deathTurn: number; deathCause?: string; isTutorial?: boolean },
): GameSave {
  if (context.isTutorial || save.activeExpedition?.isTutorial === true) return save;
  const existing = save.memorials ?? [];
  const seen = new Set(existing.map((record) => record.discipleId));
  const additions: MemorialRecord[] = [];
  for (const discipleId of fallenIds) {
    if (seen.has(discipleId)) continue;
    const disciple = save.disciples[discipleId];
    if (!disciple) continue;
    seen.add(discipleId);
    additions.push(
      createMemorialRecord(disciple, {
        deathTier: context.deathTier,
        deathTurn: context.deathTurn,
        ...(context.deathCause !== undefined ? { deathCause: context.deathCause } : {}),
      }),
    );
  }
  if (additions.length === 0) return save;
  return {
    ...save,
    memorials: [...existing.map(cloneMemorialRecord), ...additions],
  };
}

export function getActiveLegacyWill(
  save: Pick<GameSave, 'memorials' | 'activeLegacyWillId'> | null | undefined,
): LegacyWillRef | null {
  if (!save?.activeLegacyWillId || !save.memorials) return null;
  const found = save.memorials.find((record) => record.legacyWill?.id === save.activeLegacyWillId);
  return found?.legacyWill ?? null;
}

export function setActiveLegacyWill(save: GameSave, willId: string | null): MemorialOpResult {
  if (willId !== null) {
    const found = (save.memorials ?? []).find((record) => record.legacyWill?.id === willId);
    if (!found?.legacyWill) return { nextSave: save, ok: false, reason: '遗志印记不存在' };
    const nextSave = cloneSaveDeep(save);
    nextSave.activeLegacyWillId = willId;
    return { nextSave, ok: true, summary: `已挂接「${found.legacyWill.name}」` };
  }
  const nextSave = cloneSaveDeep(save);
  nextSave.activeLegacyWillId = null;
  return { nextSave, ok: true, summary: '已卸下宗门遗志印记' };
}

export function getLegacyScrollLearnCost(save: Pick<GameSave, 'libraryUpgrades'>): number {
  const learnDiscount = save.libraryUpgrades?.learnDiscount ?? 0;
  return Math.round(getLibraryLearnCost(learnDiscount) * 0.5);
}

export function getLegacyScrollInheritedLevel(originalLevel: number | undefined): number {
  return Math.max(1, Math.floor((originalLevel ?? 1) / 2));
}

export function claimLegacyScroll(
  save: GameSave,
  memorialId: string,
  discipleId: string,
  skillId: string,
): MemorialOpResult {
  const memorial = save.memorials?.find((record) => record.id === memorialId);
  if (!memorial) return { nextSave: save, ok: false, reason: '英灵记录不存在' };
  const scroll = memorial.legacyScroll;
  if (!scroll) return { nextSave: save, ok: false, reason: '先贤未曾留下传功玉简' };
  if (scroll.claimed) return { nextSave: save, ok: false, reason: '该传功玉简已由他人承传' };
  if (!scroll.skillIds.includes(skillId)) return { nextSave: save, ok: false, reason: '玉简中并无此门功法' };
  const skill = SKILLS[skillId];
  if (!skill) return { nextSave: save, ok: false, reason: '技能不存在' };
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (disciple.status !== 'idle') return { nextSave: save, ok: false, reason: '仅空闲弟子可承传功玉简' };
  if (disciple.element !== memorial.element || skill.element !== disciple.element) {
    return { nextSave: save, ok: false, reason: '仅同五行弟子可承此传承' };
  }
  if (disciple.learnedSkillIds.includes(skillId)) return { nextSave: save, ok: false, reason: '该弟子已学会此技能' };
  if (disciple.learnedSkillIds.length >= 6) return { nextSave: save, ok: false, reason: '技能栏已满' };
  const cost = getLegacyScrollLearnCost(save);
  if (save.spiritStones < cost) return { nextSave: save, ok: false, reason: '灵石不足', cost };

  const nextSave = cloneSaveDeep(save);
  const nextDisciple = nextSave.disciples[discipleId];
  const inheritedLevel = getLegacyScrollInheritedLevel(scroll.skillLevels[skillId]);
  nextDisciple.learnedSkillIds = [...nextDisciple.learnedSkillIds, skillId];
  nextDisciple.skillLevels = { ...nextDisciple.skillLevels, [skillId]: inheritedLevel };
  nextSave.spiritStones -= cost;
  const nextMemorial = nextSave.memorials?.find((record) => record.id === memorialId);
  if (nextMemorial?.legacyScroll) {
    nextMemorial.legacyScroll.claimed = true;
    nextMemorial.legacyScroll.claimedByDiscipleId = discipleId;
    nextMemorial.legacyScroll.claimedSkillId = skillId;
  }
  return {
    nextSave,
    ok: true,
    cost,
    summary: `${disciple.name} 得先贤传功，参悟「${skill.name}」Lv.${inheritedLevel}`,
  };
}

export function claimHighTierRelic(
  save: GameSave,
  memorialId: string,
  sourceTreasureId: string,
): MemorialOpResult {
  const memorial = save.memorials?.find((record) => record.id === memorialId);
  if (!memorial) return { nextSave: save, ok: false, reason: '英灵记录不存在' };
  if (!memorial.highTierEligible) return { nextSave: save, ok: false, reason: '仅金丹/元婴且历战满四次可择高阶传承' };
  if (memorial.highTierLegacyChoice) return { nextSave: save, ok: false, reason: '高阶传承已选定，不可更改' };
  if (memorial.equippedTreasureIds.length === 0) {
    return { nextSave: save, ok: false, reason: '先贤生前未佩戴法宝，无法铭刻本命遗物' };
  }
  if (!memorial.equippedTreasureIds.includes(sourceTreasureId)) {
    return { nextSave: save, ok: false, reason: '所选法宝不在先贤遗物之中' };
  }
  const baseId = getBaseTreasureId(sourceTreasureId);
  const baseTreasure = getTreasure(baseId);
  if (!baseTreasure) return { nextSave: save, ok: false, reason: '法宝不存在' };
  const relicId = makeLegacyRelicId(baseId, memorial.element);
  const relicName = getTreasure(relicId)?.name ?? `先贤遗泽·${baseTreasure.name}`;

  const nextSave = cloneSaveDeep(save);
  nextSave.inventoryTreasureIds.push(relicId);
  const nextMemorial = nextSave.memorials?.find((record) => record.id === memorialId);
  if (nextMemorial) {
    nextMemorial.highTierLegacyChoice = 'relic';
    nextMemorial.highTierRewardSummary = `铭刻「${relicName}」入宗门宝库`;
  }
  return {
    nextSave,
    ok: true,
    summary: nextMemorial?.highTierRewardSummary,
  };
}

export function claimHighTierHeir(
  save: GameSave,
  memorialId: string,
  heirDiscipleId: string,
): MemorialOpResult {
  const memorial = save.memorials?.find((record) => record.id === memorialId);
  if (!memorial) return { nextSave: save, ok: false, reason: '英灵记录不存在' };
  if (!memorial.highTierEligible) return { nextSave: save, ok: false, reason: '仅金丹/元婴且历战满四次可择高阶传承' };
  if (memorial.highTierLegacyChoice) return { nextSave: save, ok: false, reason: '高阶传承已选定，不可更改' };
  const heir = save.disciples[heirDiscipleId];
  if (!heir) return { nextSave: save, ok: false, reason: '承薪弟子不存在' };
  if (heir.status === 'dead') return { nextSave: save, ok: false, reason: '承薪弟子须在世' };
  if (heir.status !== 'idle') return { nextSave: save, ok: false, reason: '承薪弟子须空闲' };
  if (heir.element !== memorial.element) return { nextSave: save, ok: false, reason: '承薪弟子须与先贤同五行' };

  const nextSave = cloneSaveDeep(save);
  const nextHeir = nextSave.disciples[heirDiscipleId];
  const ownedPerks = new Set<string>(nextHeir.realmPerks ?? []);
  const inheritedPerk = memorial.realmPerksAtDeath.find((perkId) => !ownedPerks.has(perkId));
  let summary: string;
  if (inheritedPerk) {
    nextHeir.realmPerks = [...(nextHeir.realmPerks ?? []), inheritedPerk as RealmPerkId];
    Object.assign(nextHeir, syncDisciplePanel(nextHeir));
    const perkName = REALM_PERKS[inheritedPerk as RealmPerkId]?.name ?? inheritedPerk;
    summary = `${nextHeir.name} 承先贤衣钵，继承破境命格「${perkName}」`;
  } else {
    const nextLevelExp = EXP_THRESHOLDS[Math.min(nextHeir.level, 6) - 1] ?? EXP_THRESHOLDS[EXP_THRESHOLDS.length - 1];
    const expGain = Math.max(60, Math.round(nextLevelExp * 0.25));
    applyDiscipleExperience(nextHeir, expGain);
    Object.assign(nextHeir, syncDisciplePanel(nextHeir));
    summary = `${nextHeir.name} 承先贤衣钵，得经验传承 +${expGain}`;
  }
  nextHeir.mentorRecordId = memorialId;
  const nextMemorial = nextSave.memorials?.find((record) => record.id === memorialId);
  if (nextMemorial) {
    nextMemorial.highTierLegacyChoice = 'heir';
    nextMemorial.highTierRewardSummary = summary;
  }
  return { nextSave, ok: true, summary };
}

export function hasPendingMemorialAction(save: GameSave | null | undefined): boolean {
  if (!save?.memorials || save.memorials.length === 0) return false;
  for (const record of save.memorials) {
    if (record.legacyScroll && !record.legacyScroll.claimed) return true;
    if (record.highTierEligible && !record.highTierLegacyChoice) return true;
  }
  const hasWill = save.memorials.some((record) => Boolean(record.legacyWill));
  if (hasWill && getActiveLegacyWill(save) === null) return true;
  return false;
}
