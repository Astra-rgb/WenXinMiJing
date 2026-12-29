import type {
  CourtyardUpgradeTrackId,
  DisciplineUpgradeTrackId,
  Disciple,
  ExpeditionState,
  ExpeditionTier,
  ForgeUpgradeTrackId,
  LibraryUpgradeTrackId,
  MeditationActivityId,
  MemorialRecord,
} from './common.types';
import type { BuildingId } from '../../data/tables/buildings.table';
import type { QuestProgressState } from '../../data/tables/quests.table';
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
  /** 宗门英灵碑先贤录（旧存档缺省视为空） */
  memorials?: MemorialRecord[];
  /** 全宗门唯一生效的遗志印记 ID（缺省/空视为未挂载） */
  activeLegacyWillId?: string | null;
  /** 五卷问心卷宗进度（旧存档缺省视为未领赏、未阅卷） */
  questProgress?: QuestProgressState;
  /** 痛点分步开殿已解锁殿堂（旧存档缺省视为 5 殿全开） */
  unlockedBuildings?: BuildingId[];
  /** 是否已看过终局合笔落款演出 */
  endingSeen?: boolean;
  /** 累计已结算的秘境奇遇次数 */
  eventsResolvedCount?: number;
}

export interface SaveMigration {
  from: number;
  to: number;
  migrate: (raw: unknown) => GameSave;
}
