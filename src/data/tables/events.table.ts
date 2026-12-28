import type { ExpeditionTier, QualityTier } from '../../core/types/common.types';

export type ExpeditionEventId =
  | 'evt_wandering_rescue'
  | 'evt_heart_demon_illusion'
  | 'evt_spirit_beast'
  | 'evt_sect_betrayal'
  | 'evt_shadow_auction'
  | 'evt_forbidden_art'
  | 'evt_tribulation_omen'
  | 'evt_sacrifice_altar';

/** 事件灵石收支档位倍率：外围 1.0x，随秘境档位递增 */
export const TIER_EVENT_STONE_MUL: Record<ExpeditionTier, number> = {
  outer: 1.0,
  deep: 1.6,
  abyss: 2.4,
  ancient: 3.5,
};

/** 鬼市黑拍盲盒定价（按档位） */
export const AUCTION_BLINDBOX_PRICES: Record<ExpeditionTier, number> = {
  outer: 350,
  deep: 650,
  abyss: 1100,
  ancient: 1800,
};

/** 鬼市黑拍盲盒品阶权重（按档位） */
export const AUCTION_BLINDBOX_WEIGHTS: Record<ExpeditionTier, Record<QualityTier, number>> = {
  outer: { huang: 48, xuan: 36, di: 14, tian: 2 },
  deep: { huang: 20, xuan: 44, di: 28, tian: 8 },
  abyss: { huang: 6, xuan: 28, di: 46, tian: 20 },
  ancient: { huang: 0, xuan: 14, di: 46, tian: 40 },
};

/** 献祭祭坛各档位可献祭法宝的最低品阶 */
export const SACRIFICE_MIN_TREASURE_TIER: Record<ExpeditionTier, QualityTier> = {
  outer: 'huang',
  deep: 'xuan',
  abyss: 'di',
  ancient: 'tian',
};

/** 鬼市典当法宝/宝物的折价率 */
export const PAWN_RELIC_RATE = 0.7;

export interface EventOptionDef {
  id: string;
  label: string;
  /** 必须非空，明示明确代价（零纯奖励、零空过） */
  costSummary: string;
  rewardSummary: string;
}

export interface ExpeditionEventDef {
  id: ExpeditionEventId;
  title: string;
  description: string;
  options: readonly EventOptionDef[];
}

export const EVENT_LIST: readonly ExpeditionEventDef[] = [
  {
    id: 'evt_wandering_rescue',
    title: '散修求救',
    description: '一名散修被妖兽围困，气息奄奄，向你投来求救的目光。救与不救，皆系因果。',
    options: [
      {
        id: 'rescue',
        label: '分粮相救',
        costSummary: '耗干粮 ×2（不足改耗回春丹 ×1）',
        rewardSummary: '获 1 件普通宝物 + 前院追加 1 名玄阶起散修',
      },
      {
        id: 'plunder',
        label: '趁危劫掠',
        costSummary: '全队道心 -25 · 迷障 +8',
        rewardSummary: '立即获得灵石（120 × 档位倍率）',
      },
      {
        id: 'leave',
        label: '袖手疾走',
        costSummary: '全队道心 -10',
        rewardSummary: '直接离开',
      },
    ],
  },
  {
    id: 'evt_heart_demon_illusion',
    title: '心魔幻境',
    description: '雾障忽然翻涌，眼前映出你心底最不愿面对的念头。幻境不破，执念难消。',
    options: [
      {
        id: 'confront',
        label: '直面本心',
        costSummary: '触发心魔幻境·全员心魔战',
        rewardSummary: '胜利：全队道心 +40、迷障 -15',
      },
      {
        id: 'suppress',
        label: '强压心念',
        costSummary: '道心最低者道心 -20 且扣 10% 现血',
        rewardSummary: '全队迷障 -20',
      },
      {
        id: 'break_out',
        label: '破阵硬闯',
        costSummary: '全队迷障 +12',
        rewardSummary: '直接离开',
      },
    ],
  },
  {
    id: 'evt_spirit_beast',
    title: '灵兽认主',
    description: '一头通灵异兽伏于道旁，既未遁走也未扑击，只是警惕地打量着你。',
    options: [
      {
        id: 'feed',
        label: '以食通灵',
        costSummary: '耗干粮 ×3（有通明弟子则改为该弟子道心 -15）',
        rewardSummary: '获 1 件本档法宝（偏防具护主）+ 全队回血 25%',
      },
      {
        id: 'subdue',
        label: '强行降服',
        costSummary: '全队迷障 +10 并触发普通战斗',
        rewardSummary: '胜利：灵石（140 × 档位倍率）+ 1 件精英宝物',
      },
      {
        id: 'detour',
        label: '绕行避兽',
        costSummary: '干粮 -1（无干粮则迷障 +8）',
        rewardSummary: '直接离开',
      },
    ],
  },
  {
    id: 'evt_sect_betrayal',
    title: '门派争锋 / 堕魔同门',
    description: '林间立着几名昔年同门，气息已染魔气。是渡化、清理门户，还是破财买路？',
    options: [
      {
        id: 'purify',
        label: '清心渡化',
        costSummary: '耗清心丹 ×1 且全队道心 -15',
        rewardSummary: '随机 1 名参战弟子获 1 条正面性格 + 1 件普通宝物',
      },
      {
        id: 'purge',
        label: '清理门户',
        costSummary: '触发强敌级战斗',
        rewardSummary: '胜利：灵石（180 × 档位倍率）+ 1 件精英宝物 + 全队道心 +15',
      },
      {
        id: 'bribe',
        label: '破财买路',
        costSummary: '支付灵石（120 × 档位倍率），不足则迷障 +18 强行突围',
        rewardSummary: '免战通行',
      },
    ],
  },
  {
    id: 'evt_shadow_auction',
    title: '鬼市黑拍',
    description: '雾中现出一处不见天日的鬼市，摊主兜帽遮面，只推销盲盒古匣与七折典当。',
    options: [
      {
        id: 'blindbox',
        label: '盲拍蒙尘古匣',
        costSummary: '支付盲盒费（350 / 650 / 1100 / 1800）且迷障 +10',
        rewardSummary: '按本档概率开启 1 件随机品阶法宝',
      },
      {
        id: 'pawn',
        label: '低价典当',
        costSummary: '交出 1 件行囊宝物（估值七折变现）',
        rewardSummary: '立即获得灵石（估值 × 0.7）并腾出 1 格',
      },
      {
        id: 'leave',
        label: '速离鬼市',
        costSummary: '全队迷障 +8',
        rewardSummary: '直接离开',
      },
    ],
  },
  {
    id: 'evt_forbidden_art',
    title: '禁术传承',
    description: '半截残碑埋于荒草，碑上禁纹犹自流转。悟之可增神通，亦恐污及道心。',
    options: [
      {
        id: 'comprehend',
        label: '强悟禁碑',
        costSummary: '随机弟子道心 -40 且必得 1 条二/三阶负面性格',
        rewardSummary: '其 1 个出战技能 +1 级（满级则改得 180 × 档位倍率经验）',
      },
      {
        id: 'rubbing',
        label: '拓印残篇',
        costSummary: '全队扣 15% 现血 · 迷障 +10',
        rewardSummary: '全队平分经验（120 × 档位倍率）',
      },
      {
        id: 'seal',
        label: '封碑撤离',
        costSummary: '全队迷障 +8',
        rewardSummary: '直接离开',
      },
    ],
  },
  {
    id: 'evt_tribulation_omen',
    title: '天劫异象',
    description: '铅云低垂，雷蛇乱窜，天地灵机紊乱如沸。这是天劫前兆，亦是难得的洗髓之机。',
    options: [
      {
        id: 'temper',
        label: '借雷洗髓',
        costSummary: '全队扣 25% 现血 · 全队道心 -10',
        rewardSummary: '存活者获渡劫机缘 + 全队平分经验（80 × 档位倍率）',
      },
      {
        id: 'channel',
        label: '破障引雷',
        costSummary: '耗破障珠 ×1',
        rewardSummary: '迷障 -30 + 灵石（110 × 档位倍率）',
      },
      {
        id: 'shelter',
        label: '贴壁避雷',
        costSummary: '全队扣 10% 现血 · 迷障 +6',
        rewardSummary: '直接离开',
      },
    ],
  },
  {
    id: 'evt_sacrifice_altar',
    title: '献祭祭坛',
    description: '一座无名古坛静立前方，坛心凹槽隐隐渴求法宝灵光，血纹在石缝间缓缓呼吸。',
    options: [
      {
        id: 'offer_treasure',
        label: '献宝镇魂',
        costSummary: '献祭 1 件达到本档最低品阶的法宝',
        rewardSummary: '迷障 -40 + 全队道心 +35',
      },
      {
        id: 'blood_pact',
        label: '重血换器',
        costSummary: '全队扣 35% 最大生命 · 全队道心 -20 · 迷障 +15',
        rewardSummary: '必得 1 件本档法宝',
      },
      {
        id: 'smash',
        label: '踏碎石坛',
        costSummary: '全队迷障 +12',
        rewardSummary: '30% 概率触发普通伏击战（常规掉落）',
      },
    ],
  },
];

export const EVENT_DEFS: Record<ExpeditionEventId, ExpeditionEventDef> = Object.fromEntries(
  EVENT_LIST.map((event) => [event.id, event]),
) as Record<ExpeditionEventId, ExpeditionEventDef>;

export function getEventDef(eventId: string): ExpeditionEventDef | undefined {
  return EVENT_DEFS[eventId as ExpeditionEventId];
}
