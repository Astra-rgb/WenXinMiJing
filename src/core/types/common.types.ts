import type { GameEvent } from '../events/GameEvents';
export type { GameEvent } from '../events/GameEvents';

export type ElementType = 'metal' | 'wood' | 'water' | 'fire' | 'earth';
export type QualityTier = 'huang' | 'xuan' | 'di' | 'tian';
export type DaoHeartPhase = 'broken' | 'dusty' | 'clear' | 'enlightened';
export type PositionSlot = 1 | 2 | 3 | 4;
export type Faction = 'player' | 'enemy';
/** 弟子主执念（6 大执念之一，决定蒙尘偏执与心魔化身被动） */
export type ObsessionId = 'greed' | 'fear_death' | 'envy' | 'bloodlust' | 'dao_seeking' | 'love_trial';

/** 修仙境界标识（Lv.1–2 炼气 / Lv.3–4 筑基 / Lv.5 金丹 / Lv.6 元婴） */
export type RealmId = 'qi_refining' | 'foundation' | 'golden_core' | 'nascent_soul';
/** 三大破境瓶颈阶段 */
export type BreakthroughStage = 'foundation' | 'golden_core' | 'nascent_soul';
/** 闭关破境三选一方式：守正破境 / 洗髓灵根 / 问心雷劫 */
export type BreakthroughMode = 'stable' | 'wash_root' | 'tribulation';
/** 破境命格（问心雷劫成功觉醒，全局唯一） */
export type RealmPerkId =
  | 'perk_foundation_ap_max'
  | 'perk_golden_core_dao_guard'
  | 'perk_nascent_soul_body';

/** 静心观三动作：打坐 / 喝茶 / 问心，各自拥有独立 6 级升级路线 */
export type MeditationActivityId = 'sit' | 'tea' | 'inquire';

/** 戒律院二动作：自律（固化性格） / 戒断（消除性格） */
export type DisciplineActivityId = 'self' | 'abstain';

/** 戒律院三条独立 4 级升级路线 */
export type DisciplineUpgradeTrackId = 'selfDiscount' | 'abstainDiscount' | 'expand';

/** 炼器坊双属性强化：灵力 / 生命 */
export type ForgeAttrId = 'spirit' | 'hp';

/** 炼器坊两条独立 4 级升级路线 */
export type ForgeUpgradeTrackId = 'spiritDiscount' | 'hpDiscount';

/** 藏经阁两条独立 4 级升级路线 */
export type LibraryUpgradeTrackId = 'learnDiscount' | 'upgradeDiscount';

/** 弟子前院三条独立 4 级升级路线 */
export type CourtyardUpgradeTrackId = 'refreshCount' | 'rosterCap' | 'highTierRate';

export interface StatusInstance {
  id: string;
  kind:
    | 'burn'
    | 'regen'
    | 'slow'
    | 'stun'
    | 'root'
    | 'taunt'
    | 'guard'
    | 'resist_up'
    | 'resist_down'
    | 'atk_up'
    | 'atk_down'
    | 'hit_up'
    | 'crit_up'
    | 'evasion_up'
    | 'evasion_down'
    | 'shield_thorns'
    | 'next_damage_up'
    | 'pierce'
    | 'damage_taken_up'
    | 'stun_resist';
  remainingTurns: number;
  potency: number;
  sourceId?: string;
  element?: ElementType;
}

export interface Disciple {
  id: string;
  name: string;
  avatarVariant: number;
  element: ElementType;
  spiritRootValue: number;
  level: number;
  exp: number;
  maxHp: number;
  hp: number;
  atk: number;
  critRate: number;
  hitRate: number;
  evasion: number;
  speed: number;
  resistances: Record<ElementType, number>;
  deathDoorResist: number;
  forgeTier: number;
  /** 炼器坊灵力强化阶数 0..5；缺省回退 forgeTier */
  spiritForgeTier?: number;
  /** 炼器坊生命强化阶数 0..5；缺省回退 forgeTier */
  hpForgeTier?: number;
  learnedSkillIds: string[];
  equippedSkillIds: string[];
  skillLevels: Record<string, number>;
  positiveTraits: { id: string; locked: boolean }[];
  negativeTraits: { id: string; locked: boolean }[];
  treasureIds: (string | null)[];
  status: 'idle' | 'meditating' | 'disciplining' | 'dead';
  recoveryTurnsLeft: number;
  daoHeart: number;
  /** 疗养中所处的静心观动作；缺省视为打坐 */
  meditationActivity?: MeditationActivityId;
  /** 疗养中所占蒲团槽位 0..2；缺省按顺序顺延占位 */
  meditationSlotIndex?: 0 | 1 | 2;
  /** 受戒中所处的戒律院动作；缺省视为戒断 */
  disciplineActivity?: DisciplineActivityId;
  /** 受戒中所占蒲团槽位 0..2；缺省按顺序顺延占位 */
  disciplineSlotIndex?: 0 | 1 | 2;
  /** 「天劫异象」奇遇赋予的渡劫机缘标记（供后续破境雷劫使用） */
  tribulationLuck?: boolean;
  /** 瓶颈级经验已满、可前往宗门闭关破境 */
  breakthroughReady?: boolean;
  /** 已觉醒的破境命格（问心雷劫成功获得） */
  realmPerks?: RealmPerkId[];
  /** 主执念（旧存档缺省时按 id 确定性哈希补齐） */
  obsessionId?: ObsessionId;
  /** 历战出征次数（防刷死传承校验；旧存档缺省视为 0） */
  expeditionsCompleted?: number;
  /** 师徒薪火来源的英灵碑记录 ID */
  mentorRecordId?: string | null;
}

export interface LegacyScrollRecord {
  skillIds: string[];
  skillLevels: Record<string, number>;
  claimed: boolean;
  claimedByDiscipleId?: string;
  claimedSkillId?: string;
}

export interface LegacyWillRef {
  id: string;
  name: string;
  element: ElementType;
  levelAtDeath: number;
  discipleName: string;
}

export interface MemorialRecord {
  id: string;
  discipleId: string;
  name: string;
  element: ElementType;
  spiritRootValue: number;
  levelAtDeath: number;
  expeditionsCompleted: number;
  obsessionId: ObsessionId;
  deathCause: string;
  deathTier: ExpeditionTier;
  deathTurn: number;
  equippedTreasureIds: string[];
  realmPerksAtDeath: string[];
  legacyScroll?: LegacyScrollRecord;
  legacyWill?: LegacyWillRef;
  highTierEligible: boolean;
  highTierLegacyChoice?: 'relic' | 'heir' | null;
  highTierRewardSummary?: string;
}

export interface LegacyWillBonus {
  hpPct?: number;
  atkPct?: number;
  critRate?: number;
  hitRate?: number;
  evasion?: number;
  speed?: number;
  resistPct?: number;
  deathDoorResist?: number;
  healPct?: number;
  skillDamagePct?: number;
}

/** 奇遇事件触发战斗后的胜利专属奖励（仅胜利兑现一次，战败/遁走清零不发） */
export interface EventBattleReward {
  eventId: string;
  spiritStones?: number;
  daoHeartDelta?: number;
  miasmaDelta?: number;
  grantEliteRelic?: boolean;
}

export interface CombatUnit {
  unitId: string;
  sourceId: string;
  faction: Faction;
  originalFaction: Faction;
  position: PositionSlot;
  element: ElementType;
  spiritRootValue: number;
  hp: number;
  maxHp: number;
  deathDoorResist: number;
  shield: number;
  isAtDeathsDoor: boolean;
  ap: number;
  maxAp: number;
  skillCooldowns: Record<string, number>;
  potionCooldowns: Record<string, number>;
  daoHeart: number;
  lockedEnlightenmentId: string | null;
  hasTriggeredDustyChain: boolean;
  hasTriggeredBrokenChain: boolean;
  scarecrowUsedInRun: boolean;
  statuses: StatusInstance[];
  /** 主执念（心魔化身与蒙尘偏执依据） */
  obsessionId?: ObsessionId;
  /** 是否为心魔化身敌方单位 */
  isHeartDemonProjection?: boolean;
  /** 心魔化身对应的我方本体 unitId */
  projectionOwnerUnitId?: string;
  /** 本场战斗是否已具象过心魔化身（每名弟子每场限 1 次） */
  hasSpawnedHeartDemon?: boolean;
  /** 通明自主高光剩余触发次数（每场至多 2 次） */
  autonomousTriggersLeft?: number;
  /** 情劫偏执本回合是否已触发回灵 */
  loveTrialTriggeredRound?: number;
  /** 专属显示名（如序章「无相天魔·画影」），缺省按怪物表/弟子名显示 */
  displayNameOverride?: string;
  /** 序章水墨剪影敌人（暗墨紫滤镜标记） */
  isPrologueShadow?: boolean;
}

export interface BackpackSlot {
  itemId: string;
  kind: 'food' | 'ward_orb' | 'potion' | 'relic' | 'treasure';
  quantity: number;
}

export interface MapNode {
  id: string;
  layer: number;
  lane?: number;
  type: 'start' | 'battle' | 'miniboss' | 'elite' | 'chest' | 'camp' | 'shop' | 'event';
  nextIds: string[];
  visited: boolean;
  unlocked: boolean;
  cleared: boolean;
  revealed?: boolean;
}

export type ExpeditionTier = 'outer' | 'deep' | 'abyss' | 'ancient';

export type SelectableObjectiveType = 'battle_hardened' | 'slay_miniboss' | 'slay_elite';
export type ExpeditionObjectiveType = SelectableObjectiveType | 'explore' | 'collect_relics';
export type EncounterKind = 'normal' | 'miniboss' | 'elite' | 'tutorial_boss' | 'heart_demon_trial' | 'prologue_1' | 'prologue_3' | 'prologue_boss';

export interface ExpeditionState {
  tier: ExpeditionTier;
  objectiveType: ExpeditionObjectiveType;
  objectiveCompleted: boolean;
  nodes: Record<string, MapNode>;
  currentNodeId: string;
  unlockedNewNodeCount: number;
  miasma: number;
  partyOrder: string[];
  backpack: BackpackSlot[];
  earnedSpiritStones: number;
  droppedTreasureIds: string[];
  /** 各秘境宝肆节点已购法宝 id 列表（旧存档缺省视为空） */
  purchasedShopItems?: Record<string, string[]>;
  /** 出征时锁定的通关灵石与通关法宝（旧存档/单测缺省时回退原逻辑） */
  clearRewardStones?: number;
  clearRewardTreasureId?: string;
  /** 非终局战斗胜利累计场次（battle_hardened 悬赏判定） */
  clearedCombatCount?: number;
  /** slay_miniboss 悬赏预锁定的奖励法宝 */
  objectiveRewardTreasureId?: string;
  /** 达标二选一弹窗是否已展示过 */
  bountyPromptShown?: boolean;
  /** 新手引导单线序章秘境标记 */
  isTutorial?: boolean;
  /** 三百年前「封魔残章」线性序章闪回标记 */
  isPrologueFlashback?: boolean;
  /** 本趟已触发奇遇去重表 */
  seenEventIds?: string[];
  /** 当前待结算奇遇事件 ID（刷新不丢状态） */
  activeEventId?: string | null;
  /** 奇遇触发战斗的待兑现胜利奖励 */
  pendingEventReward?: EventBattleReward | null;
  /** 「散修求救」救下、待返宗结算后置顶加入前院的散修（团灭没收） */
  rescuedDisciples?: Disciple[];
  /** 本趟秘境中阵亡的弟子 id（用于结算「本趟陨落先贤」摘要，避免误报历史先贤） */
  fallenDiscipleIds?: string[];
}

export interface CombatState {
  units: CombatUnit[];
  round: number;
  activeUnitId: string | null;
  turnOrder: string[];
  turnIndex: number;
  outcome: 'ongoing' | 'victory' | 'defeat' | 'fled';
  encounterKind: EncounterKind;
  miasma: number;
  droppedTreasureIds: string[];
  stats: Record<string, ComputedStats>;
  treasureByDisciple: Record<string, string[]>;
  backpack?: BackpackSlot[];
  skillLevelsByUnit: Record<string, Record<string, number>>;
}

export interface EngineResult<T> {
  nextState: T;
  events: GameEvent[];
  rngState: number;
}

export interface ComputedStats {
  maxHp: number;
  atk: number;
  critRate: number;
  hitRate: number;
  evasion: number;
  speed: number;
  resistances: Record<ElementType, number>;
  deathDoorResist: number;
  skillMultiplier: number;
  daoHeartTakenMultiplier: number;
  apBonus: number;
  apMax: number;
  /** 治疗效果倍率（木系遗志等叠加，缺省按 1） */
  healMultiplier?: number;
  penetration?: number;
  controlResist?: number;
  hasScarecrow?: boolean;
  backpackBonus?: number;
  treasureIds?: readonly (string | null)[];
  traitFlags?: readonly string[];
  treasureFlags?: readonly string[];
}
