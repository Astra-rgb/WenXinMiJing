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
export const DISCIPLINE_LOCK_COSTS: readonly number[] = [300, 650, 1200, 2500];

