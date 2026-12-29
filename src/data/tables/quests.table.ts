import type { QualityTier } from '../../core/types/common.types';

export type QuestVolumeId = 'vol_1' | 'vol_2' | 'vol_3' | 'vol_4' | 'vol_5';

export type QuestId =
  | 'q_1_1' | 'q_1_2' | 'q_1_3'
  | 'q_2_1' | 'q_2_2' | 'q_2_3'
  | 'q_3_1' | 'q_3_2' | 'q_3_3'
  | 'q_4_1' | 'q_4_2' | 'q_4_3'
  | 'q_5_1' | 'q_5_2' | 'q_5_3';

export interface QuestProgressState {
  claimedIds: QuestId[];
  seenVolumes?: QuestVolumeId[];
  sealTitleEarned?: boolean;
}

export interface QuestRewardDef {
  spiritStones?: number;
  treasureTier?: QualityTier;
  sealTitle?: string;
}

export interface QuestDef {
  id: QuestId;
  volumeId: QuestVolumeId;
  title: string;
  desc: string;
  isGate?: boolean;
  reward: QuestRewardDef;
}

export interface QuestVolumeDef {
  id: QuestVolumeId;
  order: 1 | 2 | 3 | 4 | 5;
  title: string;
  subtitle: string;
  quote: string;
  unlockByQuestId?: QuestId;
  questIds: readonly [QuestId, QuestId, QuestId];
}

export const QUEST_IDS: readonly QuestId[] = [
  'q_1_1', 'q_1_2', 'q_1_3',
  'q_2_1', 'q_2_2', 'q_2_3',
  'q_3_1', 'q_3_2', 'q_3_3',
  'q_4_1', 'q_4_2', 'q_4_3',
  'q_5_1', 'q_5_2', 'q_5_3',
];

export const QUEST_VOLUME_IDS: readonly QuestVolumeId[] = ['vol_1', 'vol_2', 'vol_3', 'vol_4', 'vol_5'];

/** 五殿规范解锁顺序（痛点分步开殿合并与回落均以此序为准） */
export const BUILDING_UNLOCK_ORDER: readonly ['courtyard', 'meditation', 'library', 'forge', 'discipline'] = [
  'courtyard',
  'meditation',
  'library',
  'forge',
  'discipline',
];

/** 终局通关落款四句（来自 WORLDVIEW_STORY.md 第四节） */
export const ENDING_THEATER_LINES: readonly string[] = [
  '焦墨散尽，画心重现一寸清白宣纸。',
  '三百年前问心古宗未竟之封，今日终由这一代代凡尘弟子合笔落印。',
  '孤崖之上，英灵碑静立风中，山门外又有新的散修拾级而来。',
  '心魔未绝于世间，而问心一脉，薪火已续。',
];

export const QUEST_VOLUMES: readonly QuestVolumeDef[] = [
  {
    id: 'vol_1',
    order: 1,
    title: '初开山门 · 墨痕初现',
    subtitle: '卷一 · 立宗',
    quote: '山门初启，一纸素宣待落墨。',
    questIds: ['q_1_1', 'q_1_2', 'q_1_3'],
  },
  {
    id: 'vol_2',
    order: 2,
    title: '五殿重兴 · 筑基破妄',
    subtitle: '卷二 · 兴殿',
    quote: '五殿既立，方知问道之路始于筑基。',
    unlockByQuestId: 'q_1_3',
    questIds: ['q_2_1', 'q_2_2', 'q_2_3'],
  },
  {
    id: 'vol_3',
    order: 3,
    title: '深渊照影 · 直面本心',
    subtitle: '卷三 · 问心',
    quote: '墨入深渊，照见本心方寸。',
    unlockByQuestId: 'q_2_3',
    questIds: ['q_3_1', 'q_3_2', 'q_3_3'],
  },
  {
    id: 'vol_4',
    order: 4,
    title: '裂隙残魂 · 元婴登阶',
    subtitle: '卷四 · 登阶',
    quote: '裂隙藏魂，元婴出窍照彻前尘。',
    unlockByQuestId: 'q_3_3',
    questIds: ['q_4_1', 'q_4_2', 'q_4_3'],
  },
  {
    id: 'vol_5',
    order: 5,
    title: '山河问心 · 合笔破魔',
    subtitle: '卷五 · 合笔',
    quote: '山河为卷，众手合笔以镇心魔。',
    unlockByQuestId: 'q_4_3',
    questIds: ['q_5_1', 'q_5_2', 'q_5_3'],
  },
];

export const QUEST_LIST: readonly QuestDef[] = [
  {
    id: 'q_1_1',
    volumeId: 'vol_1',
    title: '广纳新苗',
    desc: '内门在世弟子达 4 人（不含已陨落者）。',
    reward: { spiritStones: 150 },
  },
  {
    id: 'q_1_2',
    volumeId: 'vol_1',
    title: '初入画境',
    desc: '完成 1 次秘境结算，迈出问心第一步。',
    reward: { spiritStones: 200 },
  },
  {
    id: 'q_1_3',
    volumeId: 'vol_1',
    title: '初破外围',
    desc: '通关外围秘境 1 次，叩响卷二之门。',
    isGate: true,
    reward: { spiritStones: 300, treasureTier: 'huang' },
  },
  {
    id: 'q_2_1',
    volumeId: 'vol_2',
    title: '重兴五殿',
    desc: '前院、静心观、藏经阁、炼器坊、戒律院五殿齐开。',
    reward: { spiritStones: 300 },
  },
  {
    id: 'q_2_2',
    volumeId: 'vol_2',
    title: '问道筑基',
    desc: '任一世弟子破境至筑基。',
    reward: { spiritStones: 450 },
  },
  {
    id: 'q_2_3',
    volumeId: 'vol_2',
    title: '叩开深卷',
    desc: '累计通关外围秘境 2 次。',
    isGate: true,
    reward: { spiritStones: 500, treasureTier: 'xuan' },
  },
  {
    id: 'q_3_1',
    volumeId: 'vol_3',
    title: '画中寻机',
    desc: '结算 1 次秘境奇遇，或通关深处秘境 1 次。',
    reward: { spiritStones: 500 },
  },
  {
    id: 'q_3_2',
    volumeId: 'vol_3',
    title: '凝结金丹',
    desc: '任一世弟子破境至金丹。',
    reward: { spiritStones: 750 },
  },
  {
    id: 'q_3_3',
    volumeId: 'vol_3',
    title: '破雾入渊',
    desc: '累计通关深处秘境 2 次。',
    isGate: true,
    reward: { spiritStones: 850, treasureTier: 'di' },
  },
  {
    id: 'q_4_1',
    volumeId: 'vol_4',
    title: '渊隙试锋',
    desc: '通关渊隙秘境 1 次。',
    reward: { spiritStones: 900 },
  },
  {
    id: 'q_4_2',
    volumeId: 'vol_4',
    title: '元婴大成',
    desc: '任一世弟子破境至元婴。',
    reward: { spiritStones: 1200 },
  },
  {
    id: 'q_4_3',
    volumeId: 'vol_4',
    title: '直抵禁地',
    desc: '累计通关渊隙秘境 2 次。',
    isGate: true,
    reward: { spiritStones: 1400, treasureTier: 'di' },
  },
  {
    id: 'q_5_1',
    volumeId: 'vol_5',
    title: '元婴齐阵',
    desc: '内门在世元婴弟子达 4 人。',
    reward: { spiritStones: 1600 },
  },
  {
    id: 'q_5_2',
    volumeId: 'vol_5',
    title: '再镇画心',
    desc: '通关太古禁地 1 次，重镇画心。',
    reward: { spiritStones: 2500, treasureTier: 'tian' },
  },
  {
    id: 'q_5_3',
    volumeId: 'vol_5',
    title: '薪火长明',
    desc: '观毕终局合笔落款，铭刻「问心掌印」。',
    reward: { sealTitle: '问心掌印' },
  },
];

export const QUEST_BY_ID: Record<QuestId, QuestDef> = Object.fromEntries(
  QUEST_LIST.map((quest) => [quest.id, quest]),
) as Record<QuestId, QuestDef>;

export const QUEST_VOLUME_BY_ID: Record<QuestVolumeId, QuestVolumeDef> = Object.fromEntries(
  QUEST_VOLUMES.map((volume) => [volume.id, volume]),
) as Record<QuestVolumeId, QuestVolumeDef>;
