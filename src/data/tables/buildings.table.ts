import type { AssetKey } from '../../core/types/asset.types';
import type {
  CourtyardUpgradeTrackId,
  DisciplineActivityId,
  DisciplineUpgradeTrackId,
  ForgeAttrId,
  ForgeUpgradeTrackId,
  LibraryUpgradeTrackId,
  MeditationActivityId,
  QualityTier,
} from '../../core/types/common.types';

export type BuildingId = 'meditation' | 'discipline' | 'forge' | 'library' | 'courtyard';

export interface BuildingDef {
  id: BuildingId;
  name: string;
  upgradeCosts: readonly number[];
  discountByLevel: readonly number[];
  effectDescription: string;
}

export const BUILDING_LIST: readonly BuildingDef[] = [
  { id: 'meditation', name: '静心观', upgradeCosts: [800, 2000, 4500, 9000], discountByLevel: [0, 0.1, 0.2, 0.3, 0.4], effectDescription: '蒲团 3→8，恢复值 +50→+160，花费 0%→-40%' },
  { id: 'discipline', name: '戒律院', upgradeCosts: [1000, 2500, 5500, 11000], discountByLevel: [0, 0.1, 0.2, 0.3, 0.4], effectDescription: '院落 2→6，消除/固化花费最高 -40%' },
  { id: 'forge', name: '炼器坊', upgradeCosts: [1200, 2800, 6000, 12000], discountByLevel: [0, 0.1, 0.2, 0.3, 0.4], effectDescription: '强化费用 250/550/1100/2000/3500，最高 -40%' },
  { id: 'library', name: '藏经阁', upgradeCosts: [1000, 2400, 5000, 10000], discountByLevel: [0, 0.1, 0.2, 0.3, 0.4], effectDescription: '技能升级 300/650/1300/2400，最高 -40%' },
  { id: 'courtyard', name: '弟子前院', upgradeCosts: [600, 1600, 3600, 7500], discountByLevel: [0, 0, 0, 0, 0], effectDescription: '待选人数 3→8，内门上限 8→28' },
];

export const BUILDINGS: Record<BuildingId, BuildingDef> = Object.fromEntries(
  BUILDING_LIST.map((building) => [building.id, building]),
) as Record<BuildingId, BuildingDef>;

export const FORGE_COSTS: readonly number[] = [250, 550, 1100, 2000, 3500];
export const SKILL_UPGRADE_COSTS: readonly number[] = [300, 650, 1300, 2400];
export const SKILL_LEARN_COST = 400;
export const COURTYARD_CANDIDATE_COUNTS: readonly number[] = [3, 4, 5, 6, 8];
export const COURTYARD_DISCIPLE_CAPS: readonly number[] = [8, 12, 16, 20, 28];

/** 静心观蒲团数（Lv.1→Lv.5）与恢复值，见 GDD 9.2 */
export const MEDITATION_CUSHIONS: readonly number[] = [3, 4, 5, 6, 8];
export const MEDITATION_RECOVERY: readonly number[] = [50, 70, 95, 125, 160];
export const MEDITATION_BASE_COST = 300;

/** 戒律院院落数（Lv.1→Lv.5） */
export const DISCIPLINE_COURTYARDS: readonly number[] = [2, 3, 4, 5, 6];

/** 戒律院一~四阶性格的消除 / 固化基础费用，见 GDD 7.1 */
export const DISCIPLINE_REMOVE_COSTS: readonly number[] = [200, 450, 900, 1800];
export const DISCIPLINE_LOCK_COSTS: readonly number[] = [200, 450, 900, 1800];

/** 静心观三动作：打坐 / 喝茶 / 问心，各自独立 6 级升级 */
export const MEDITATION_ACTIVITY_ORDER: readonly MeditationActivityId[] = ['sit', 'tea', 'inquire'];

/** 6 级阶梯固定顺序：加道心恢复 → 减花费 → 增设蒲团 → 加恢复 → 减花费 → 增设蒲团 */
export type MeditationUpgradeStepKind = 'recovery' | 'discount' | 'cushion';
export const MEDITATION_UPGRADE_STEPS: readonly MeditationUpgradeStepKind[] = [
  'recovery',
  'discount',
  'cushion',
  'recovery',
  'discount',
  'cushion',
];

export interface MeditationActivityDef {
  id: MeditationActivityId;
  name: string;
  iconKey: AssetKey;
  baseCost: number;
  baseRecovery: number;
  recoveryStep: number;
  discountStep: number;
  upgradeCosts: readonly [number, number, number, number, number, number];
}

export const MEDITATION_ACTIVITIES: Record<MeditationActivityId, MeditationActivityDef> = {
  sit: {
    id: 'sit',
    name: '打坐',
    iconKey: 'icon.meditation.sit',
    baseCost: 150,
    baseRecovery: 40,
    recoveryStep: 20,
    discountStep: 0.15,
    upgradeCosts: [400, 700, 1200, 1800, 2600, 3800],
  },
  tea: {
    id: 'tea',
    name: '喝茶',
    iconKey: 'icon.meditation.tea',
    baseCost: 300,
    baseRecovery: 75,
    recoveryStep: 25,
    discountStep: 0.15,
    upgradeCosts: [600, 1000, 1800, 2800, 4200, 6000],
  },
  inquire: {
    id: 'inquire',
    name: '问心',
    iconKey: 'icon.meditation.inquire',
    baseCost: 500,
    baseRecovery: 120,
    recoveryStep: 35,
    discountStep: 0.15,
    upgradeCosts: [1000, 1600, 2600, 4000, 6000, 8500],
  },
};

function clampMeditationLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(6, Math.max(0, Math.floor(level)));
}

/** 已解锁蒲团数：0–2 级 1 个，3–5 级 2 个，6 级 3 个 */
export function getMeditationUnlockedCushions(level: number): number {
  const safe = clampMeditationLevel(level);
  return safe >= 6 ? 3 : safe >= 3 ? 2 : 1;
}

/** 单次恢复道心：第 1 级 +1 档，第 4 级 +2 档 */
export function getMeditationRecovery(activity: MeditationActivityId, level: number): number {
  const def = MEDITATION_ACTIVITIES[activity];
  const safe = clampMeditationLevel(level);
  const stacks = safe >= 4 ? 2 : safe >= 1 ? 1 : 0;
  return def.baseRecovery + stacks * def.recoveryStep;
}

/** 单次花费：第 2 级降 15%，第 5 级再降 15% */
export function getMeditationCost(activity: MeditationActivityId, level: number): number {
  const def = MEDITATION_ACTIVITIES[activity];
  const safe = clampMeditationLevel(level);
  const stacks = safe >= 5 ? 2 : safe >= 2 ? 1 : 0;
  return Math.round(def.baseCost * (1 - stacks * def.discountStep));
}

/** 下一级升级费用；已满 6 级返回 null */
export function getMeditationNextUpgradeCost(activity: MeditationActivityId, level: number): number | null {
  const def = MEDITATION_ACTIVITIES[activity];
  const safe = clampMeditationLevel(level);
  if (safe >= 6) return null;
  return def.upgradeCosts[safe];
}

/** 戒律院二动作：自律（固化） / 戒断（消除） */
export const DISCIPLINE_ACTIVITY_ORDER: readonly DisciplineActivityId[] = ['self', 'abstain'];

/** 戒律院三条独立 4 级升级路线 */
export const DISCIPLINE_UPGRADE_TRACK_ORDER: readonly DisciplineUpgradeTrackId[] = [
  'selfDiscount',
  'abstainDiscount',
  'expand',
];

export interface DisciplineActivityDef {
  id: DisciplineActivityId;
  name: string;
  actionLabel: string;
  action: 'lock' | 'remove';
  iconKey: AssetKey;
  baseCostsByTier: readonly [number, number, number, number];
}

export const DISCIPLINE_ACTIVITIES: Record<DisciplineActivityId, DisciplineActivityDef> = {
  self: {
    id: 'self',
    name: '自律',
    actionLabel: '固化性格',
    action: 'lock',
    iconKey: 'icon.discipline.self',
    baseCostsByTier: [200, 450, 900, 1800],
  },
  abstain: {
    id: 'abstain',
    name: '戒断',
    actionLabel: '消除性格',
    action: 'remove',
    iconKey: 'icon.discipline.abstain',
    baseCostsByTier: [200, 450, 900, 1800],
  },
};

export interface DisciplineUpgradeTrackDef {
  id: DisciplineUpgradeTrackId;
  name: string;
  stepLabels: readonly [string, string, string, string];
  upgradeCosts: readonly [number, number, number, number];
}

export const DISCIPLINE_UPGRADE_TRACKS: Record<DisciplineUpgradeTrackId, DisciplineUpgradeTrackDef> = {
  selfDiscount: {
    id: 'selfDiscount',
    name: '自律减费',
    stepLabels: ['-10%', '-20%', '-30%', '-40%'],
    upgradeCosts: [500, 1100, 2200, 4200],
  },
  abstainDiscount: {
    id: 'abstainDiscount',
    name: '戒断减费',
    stepLabels: ['-10%', '-20%', '-30%', '-40%'],
    upgradeCosts: [500, 1100, 2200, 4200],
  },
  expand: {
    id: 'expand',
    name: '扩建',
    stepLabels: ['自律 +1', '戒断 +1', '自律 +1', '戒断 +1'],
    upgradeCosts: [600, 1400, 2800, 5200],
  },
};

function clampDisciplineLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(4, Math.max(0, Math.floor(level)));
}

/** 戒律院单动作减费比例：0..4 级对应 0%..-40% */
export function getDisciplineDiscount(level: number): number {
  return clampDisciplineLevel(level) * 0.1;
}

/** 戒律院已解锁蒲团数：自律 1/3 级解锁 2/3 席，戒断 2/4 级解锁 2/3 席 */
export function getDisciplineUnlockedCushions(activity: DisciplineActivityId, expandLevel: number): number {
  const safe = clampDisciplineLevel(expandLevel);
  if (activity === 'self') return safe >= 3 ? 3 : safe >= 1 ? 2 : 1;
  return safe >= 4 ? 3 : safe >= 2 ? 2 : 1;
}

/** 指定蒲团槽位所需扩建等级：0 号位 0 级，1/2 号位按动作依次对应 1/3 或 2/4 级 */
export function getDisciplineUnlockExpandLevel(activity: DisciplineActivityId, slotIndex: 0 | 1 | 2): number {
  if (slotIndex === 0) return 0;
  if (activity === 'self') return slotIndex === 1 ? 1 : 3;
  return slotIndex === 1 ? 2 : 4;
}

/** 计算指定动作、品阶与减费等级下的灵石费用 */
export function getDisciplineCost(activity: DisciplineActivityId, tier: number, discountLevel: number): number {
  const idx = Math.min(3, Math.max(0, Math.floor(tier) - 1));
  const base = DISCIPLINE_ACTIVITIES[activity].baseCostsByTier[idx];
  return Math.round(base * (1 - getDisciplineDiscount(discountLevel)));
}

/** 戒律院指定路线的下一级升级费用；已满 4 级返回 null */
export function getDisciplineNextUpgradeCost(track: DisciplineUpgradeTrackId, level: number): number | null {
  const safe = clampDisciplineLevel(level);
  if (safe >= 4) return null;
  return DISCIPLINE_UPGRADE_TRACKS[track].upgradeCosts[safe];
}

/** 将消除/固化操作映射为戒律院动作标识 */
export function disciplineActionToActivity(action: 'remove' | 'lock'): DisciplineActivityId {
  return action === 'lock' ? 'self' : 'abstain';
}

/* ==================== 炼器坊：灵力 / 生命双属性独立强化（0→5） ==================== */

export const FORGE_ATTR_ORDER: readonly ForgeAttrId[] = ['spirit', 'hp'];
export const FORGE_UPGRADE_TRACK_ORDER: readonly ForgeUpgradeTrackId[] = ['spiritDiscount', 'hpDiscount'];
export const FORGE_ATTR_BONUS_PER_TIER = 0.1;

export interface ForgeAttrDef {
  id: ForgeAttrId;
  name: string;
  unitLabel: string;
  iconKey: AssetKey;
}

export const FORGE_ATTRS: Record<ForgeAttrId, ForgeAttrDef> = {
  spirit: { id: 'spirit', name: '灵力强化', unitLabel: '灵力', iconKey: 'icon.forge.spirit' },
  hp: { id: 'hp', name: '生命强化', unitLabel: '生命', iconKey: 'icon.forge.hp' },
};

export interface ForgeUpgradeTrackDef {
  id: ForgeUpgradeTrackId;
  name: string;
  stepLabels: readonly [string, string, string, string];
  upgradeCosts: readonly [number, number, number, number];
}

export const FORGE_UPGRADE_TRACKS: Record<ForgeUpgradeTrackId, ForgeUpgradeTrackDef> = {
  spiritDiscount: {
    id: 'spiritDiscount',
    name: '减灵力花费',
    stepLabels: ['-10%', '-20%', '-30%', '-40%'],
    upgradeCosts: [500, 1100, 2200, 4200],
  },
  hpDiscount: {
    id: 'hpDiscount',
    name: '减生命花费',
    stepLabels: ['-10%', '-20%', '-30%', '-40%'],
    upgradeCosts: [500, 1100, 2200, 4200],
  },
};

function clampTrack4(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(4, Math.max(0, Math.floor(level)));
}

export function getForgeDiscount(level: number): number {
  return clampTrack4(level) * 0.1;
}

export function getForgeCost(currentTier: number, discountLevel: number): number {
  const idx = Math.min(FORGE_COSTS.length - 1, Math.max(0, Math.floor(currentTier)));
  return Math.round(FORGE_COSTS[idx] * (1 - getForgeDiscount(discountLevel)));
}

export function getForgeNextUpgradeCost(track: ForgeUpgradeTrackId, level: number): number | null {
  const safe = clampTrack4(level);
  if (safe >= 4) return null;
  return FORGE_UPGRADE_TRACKS[track].upgradeCosts[safe];
}

/* ==================== 藏经阁：减学习花费 / 减升级花费（0→4） ==================== */

export const LIBRARY_UPGRADE_TRACK_ORDER: readonly LibraryUpgradeTrackId[] = ['learnDiscount', 'upgradeDiscount'];

export interface LibraryUpgradeTrackDef {
  id: LibraryUpgradeTrackId;
  name: string;
  stepLabels: readonly [string, string, string, string];
  upgradeCosts: readonly [number, number, number, number];
}

export const LIBRARY_UPGRADE_TRACKS: Record<LibraryUpgradeTrackId, LibraryUpgradeTrackDef> = {
  learnDiscount: {
    id: 'learnDiscount',
    name: '减学习花费',
    stepLabels: ['-15%', '-30%', '-45%', '-60%'],
    upgradeCosts: [400, 900, 1800, 3500],
  },
  upgradeDiscount: {
    id: 'upgradeDiscount',
    name: '减升级花费',
    stepLabels: ['-10%', '-20%', '-30%', '-40%'],
    upgradeCosts: [500, 1100, 2200, 4200],
  },
};

export function getLibraryLearnDiscount(level: number): number {
  return clampTrack4(level) * 0.15;
}

export function getLibraryUpgradeDiscount(level: number): number {
  return clampTrack4(level) * 0.1;
}

export function getLibraryLearnCost(level: number): number {
  return Math.round(SKILL_LEARN_COST * (1 - getLibraryLearnDiscount(level)));
}

export function getLibraryUpgradeCost(currentSkillLevel: number, discountLevel: number): number {
  const idx = Math.min(SKILL_UPGRADE_COSTS.length - 1, Math.max(0, Math.floor(currentSkillLevel) - 1));
  return Math.round(SKILL_UPGRADE_COSTS[idx] * (1 - getLibraryUpgradeDiscount(discountLevel)));
}

export function getLibraryNextUpgradeCost(track: LibraryUpgradeTrackId, level: number): number | null {
  const safe = clampTrack4(level);
  if (safe >= 4) return null;
  return LIBRARY_UPGRADE_TRACKS[track].upgradeCosts[safe];
}

/* ==================== 弟子前院：刷新数量 / 名册上限 / 高阶概率（0→4） ==================== */

export const COURTYARD_UPGRADE_TRACK_ORDER: readonly CourtyardUpgradeTrackId[] = [
  'refreshCount',
  'rosterCap',
  'highTierRate',
];

export const COURTYARD_QUALITY_WEIGHTS: readonly Record<QualityTier, number>[] = [
  { huang: 45, xuan: 33, di: 16, tian: 6 },
  { huang: 37, xuan: 35, di: 20, tian: 8 },
  { huang: 29, xuan: 36, di: 24, tian: 11 },
  { huang: 21, xuan: 36, di: 28, tian: 15 },
  { huang: 14, xuan: 34, di: 32, tian: 20 },
];

export interface CourtyardUpgradeTrackDef {
  id: CourtyardUpgradeTrackId;
  name: string;
  stepLabels: readonly [string, string, string, string];
  upgradeCosts: readonly [number, number, number, number];
}

export const COURTYARD_UPGRADE_TRACKS: Record<CourtyardUpgradeTrackId, CourtyardUpgradeTrackDef> = {
  refreshCount: {
    id: 'refreshCount',
    name: '每次刷新数量',
    stepLabels: ['4 名', '5 名', '6 名', '8 名'],
    upgradeCosts: [400, 900, 1800, 3500],
  },
  rosterCap: {
    id: 'rosterCap',
    name: '弟子列表上限',
    stepLabels: ['12 席', '16 席', '20 席', '28 席'],
    upgradeCosts: [500, 1100, 2200, 4200],
  },
  highTierRate: {
    id: 'highTierRate',
    name: '高阶弟子概率',
    stepLabels: [
      '招募出地/天级弟子概率提至 28%（天级 8%）',
      '招募出地/天级弟子概率提至 35%（天级 11%）',
      '招募出地/天级弟子概率提至 43%（天级 15%）',
      '招募出地/天级弟子概率提至 52%（天级 20%）',
    ],
    upgradeCosts: [600, 1400, 2800, 5200],
  },
};

export function getCourtyardRefreshCount(level: number): number {
  return COURTYARD_CANDIDATE_COUNTS[clampTrack4(level)];
}

export function getCourtyardRosterCap(level: number): number {
  return COURTYARD_DISCIPLE_CAPS[clampTrack4(level)];
}

export function getCourtyardQualityWeights(level: number): Record<QualityTier, number> {
  return COURTYARD_QUALITY_WEIGHTS[clampTrack4(level)];
}

export function getCourtyardNextUpgradeCost(track: CourtyardUpgradeTrackId, level: number): number | null {
  const safe = clampTrack4(level);
  if (safe >= 4) return null;
  return COURTYARD_UPGRADE_TRACKS[track].upgradeCosts[safe];
}

