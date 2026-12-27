import type {
  CourtyardUpgradeTrackId,
  DisciplineUpgradeTrackId,
  Disciple,
  ExpeditionState,
  ExpeditionTier,
  ForgeUpgradeTrackId,
  LibraryUpgradeTrackId,
  MeditationActivityId,
} from './common.types';
import type { TutorialState } from '../../modules/tutorial/TutorialSystem';

/** 当轮各档秘境确定性通关奖励：固定通关灵石与指定法宝 */
export interface TierClearReward {
  clearStones: number;
  treasureId: string;
  /** 斩首强敌悬赏当轮指定的普通池法宝 ID；旧存档缺失时由 getTierRewardOffer 确定性兜底 */
  minibossTreasureId?: string;
}

export interface GameSave {
  schemaVersion: 1;
  turnCount: number;
  spiritStones: number;
  completedRunsByTier: Record<ExpeditionTier, number>;
  /** 当轮四档通关奖励；旧存档缺失时由 getTierRewardOffer 确定性兜底 */
  tierRewards?: Record<ExpeditionTier, TierClearReward>;
  buildings: Record<'meditation' | 'discipline' | 'forge' | 'library' | 'courtyard', number>;
  /** 静心观三动作独立等级，各 0..6；旧存档缺失时按全 0 兜底 */
  meditationUpgrades: Record<MeditationActivityId, number>;
  /** 戒律院三条路线独立等级，各 0..4；旧存档缺失时按全 0 兜底 */
  disciplineUpgrades: Record<DisciplineUpgradeTrackId, number>;
  /** 炼器坊两条减费路线等级，各 0..4；旧存档缺失时按全 0 兜底 */
  forgeUpgrades: Record<ForgeUpgradeTrackId, number>;
  /** 藏经阁两条减费路线等级，各 0..4；旧存档缺失时按全 0 兜底 */
  libraryUpgrades: Record<LibraryUpgradeTrackId, number>;
  /** 弟子前院三条路线等级，各 0..4；旧存档缺失时按全 0 兜底 */
  courtyardUpgrades: Record<CourtyardUpgradeTrackId, number>;
  disciples: Record<string, Disciple>;
  recruitPool: Disciple[];
  inventoryTreasureIds: string[];
  activeExpedition: ExpeditionState | null;
  rngSeed: number;
  /** 新手引导状态；旧存档无此字段 */
  tutorial?: TutorialState;
}

export interface SaveMigration {
  from: number;
  to: number;
  migrate: (raw: unknown) => GameSave;
}
