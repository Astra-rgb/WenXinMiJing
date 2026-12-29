import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/store/useGameStore';
import { SAVE_STORAGE_KEY, clearSave, loadSave, writeSave } from '../../src/services/SaveService';
import { createInitialSave, startExpedition } from '../../src/modules/sect/SectManager';
import { settleExpedition } from '../../src/modules/sect/SettlementService';
import {
  BUILDING_UNLOCK_TOASTS,
  claimQuestReward,
  evaluateAllQuests,
  evaluateQuest,
  hasQuestBadge,
  isVolumeUnlocked,
  markVolumeSeen,
  syncUnlockedBuildings,
} from '../../src/modules/quest/QuestSystem';
import { getUnlockedBuildings } from '../../src/modules/tutorial/TutorialSystem';
import { QUEST_LIST, QUEST_VOLUME_IDS, QUEST_VOLUMES, type QuestId } from '../../src/data/tables/quests.table';
import { TREASURE_LIST } from '../../src/data/tables/treasures.table';
import type { Disciple, ExpeditionState } from '../../src/core/types/common.types';
import type { GameSave } from '../../src/core/types/save.types';

class MemoryStorage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

const globalScope = globalThis as unknown as { localStorage?: MemoryStorage };

function store() {
  return useGameStore.getState();
}

function makeSave(patch: Partial<GameSave> = {}): GameSave {
  return { ...createInitialSave(2468), ...patch };
}

function setFirstDisciple(body: GameSave, patch: Partial<Disciple>): GameSave {
  const [firstId] = Object.keys(body.disciples);
  return {
    ...body,
    disciples: {
      ...body.disciples,
      [firstId]: { ...body.disciples[firstId], ...patch },
    },
  };
}

/** 清空全部弟子负面性格，隔离初始随机性格对戒律院开殿判定的干扰 */
function stripNegativeTraits(body: GameSave): GameSave {
  return {
    ...body,
    disciples: Object.fromEntries(
      Object.entries(body.disciples).map(([id, disciple]) => [id, { ...disciple, negativeTraits: [] }]),
    ),
  };
}

function makeAncientExpedition(partyIds: string[]): ExpeditionState {
  return {
    tier: 'ancient',
    objectiveType: 'battle_hardened',
    objectiveCompleted: false,
    nodes: {},
    currentNodeId: 'n0',
    unlockedNewNodeCount: 0,
    miasma: 60,
    partyOrder: partyIds,
    backpack: [],
    earnedSpiritStones: 0,
    droppedTreasureIds: [],
    clearRewardStones: 0,
    clearRewardTreasureId: undefined,
  };
}

function freshBeforeEach(): void {
  globalScope.localStorage = new MemoryStorage();
  clearSave();
  useGameStore.setState({
    scene: 'boot',
    paused: false,
    confirm: null,
    settlement: null,
    combat: null,
    pendingLoot: null,
    bountyPromptOpen: false,
    prep: { tier: 'outer', partyIds: [], partySlots: [null, null, null, null], supplies: {}, objectiveType: 'battle_hardened' },
    selectedDiscipleId: null,
    selectedBuilding: null,
    vaultOpen: false,
    memorialOpen: false,
    questOpen: false,
    endingTheaterOpen: false,
    save: null,
  });
}

describe('SPEC-060：五卷 15 条问心卷宗配置与判定口径', () => {
  it('配置表完整：5 卷 × 3 条共 15 条，数值与奖励表一致', () => {
    expect(QUEST_VOLUME_IDS).toHaveLength(5);
    expect(QUEST_LIST).toHaveLength(15);
    const expectedRewards: Record<string, { stones?: number; tier?: string; seal?: string }> = {
      q_1_1: { stones: 150 },
      q_1_2: { stones: 200 },
      q_1_3: { stones: 300, tier: 'huang' },
      q_2_1: { stones: 300 },
      q_2_2: { stones: 450 },
      q_2_3: { stones: 500, tier: 'xuan' },
      q_3_1: { stones: 500 },
      q_3_2: { stones: 750 },
      q_3_3: { stones: 850, tier: 'di' },
      q_4_1: { stones: 900 },
      q_4_2: { stones: 1200 },
      q_4_3: { stones: 1400, tier: 'di' },
      q_5_1: { stones: 1600 },
      q_5_2: { stones: 2500, tier: 'tian' },
      q_5_3: { seal: '问心掌印' },
    };
    for (const quest of QUEST_LIST) {
      const expected = expectedRewards[quest.id];
      expect(quest.reward.spiritStones).toBe(expected.stones);
      expect(quest.reward.treasureTier).toBe(expected.tier);
      expect(quest.reward.sealTitle).toBe(expected.seal);
    }
    const gates = QUEST_LIST.filter((quest) => quest.isGate).map((quest) => quest.id);
    expect(gates).toEqual(['q_1_3', 'q_2_3', 'q_3_3', 'q_4_3']);
    expect(QUEST_VOLUMES.map((volume) => volume.unlockByQuestId)).toEqual([
      undefined, 'q_1_3', 'q_2_3', 'q_3_3', 'q_4_3',
    ]);
  });

  it('卷一次 3 条：在世 4 人 / 轮次 1 / 外围通关 1', () => {
    const base = makeSave();
    expect(evaluateQuest(base, 'q_1_1')).toMatchObject({ current: 4, target: 4, completed: true, claimable: true });
    expect(evaluateQuest(base, 'q_1_2')).toMatchObject({ current: 0, target: 1, completed: false, claimable: false });
    expect(evaluateQuest(base, 'q_1_3')).toMatchObject({ current: 0, target: 1, completed: false });

    const trimmed: GameSave = {
      ...base,
      disciples: Object.fromEntries(Object.entries(base.disciples).slice(1)),
    };
    expect(evaluateQuest(trimmed, 'q_1_1')).toMatchObject({ current: 3, completed: false });
    // 阵亡弟子不计入在世人数
    const withDead = setFirstDisciple(base, { status: 'dead' });
    expect(evaluateQuest(withDead, 'q_1_1').completed).toBe(false);

    const turn1 = makeSave({ turnCount: 1 });
    expect(evaluateQuest(turn1, 'q_1_2')).toMatchObject({ current: 1, completed: true, claimable: true });

    const outer1 = makeSave({ completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 } });
    expect(evaluateQuest(outer1, 'q_1_3')).toMatchObject({ current: 1, target: 1, completed: true, claimable: true });
  });

  it('卷次展开：q_1_3 达成即展开卷二（无需先领奖）；后续卷逐卷链式展开', () => {
    const base = makeSave();
    expect(isVolumeUnlocked(base, 'vol_1')).toBe(true);
    expect(isVolumeUnlocked(base, 'vol_2')).toBe(false);
    expect(isVolumeUnlocked(base, 'vol_5')).toBe(false);

    const outer1 = makeSave({ completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 } });
    expect(isVolumeUnlocked(outer1, 'vol_2')).toBe(true);
    expect(evaluateQuest(outer1, 'q_2_1').claimable).toBe(true);
    expect(isVolumeUnlocked(outer1, 'vol_3')).toBe(false);

    const outer2 = makeSave({ completedRunsByTier: { outer: 2, deep: 0, abyss: 0, ancient: 0 } });
    expect(isVolumeUnlocked(outer2, 'vol_3')).toBe(true);

    const deep2 = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 0, ancient: 0 } });
    expect(isVolumeUnlocked(deep2, 'vol_4')).toBe(true);

    const abyss2 = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 0 } });
    expect(isVolumeUnlocked(abyss2, 'vol_5')).toBe(true);
  });

  it('卷二：五殿齐开 / 在世筑基 1 人 / 外围累计 2 次', () => {
    const outer1WithUnlock = makeSave({
      completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 },
      unlockedBuildings: ['courtyard'],
    });
    expect(getUnlockedBuildings(outer1WithUnlock)).toEqual(['courtyard']);
    expect(evaluateQuest(outer1WithUnlock, 'q_2_1')).toMatchObject({ current: 1, target: 5, completed: false });

    const allFive = makeSave({
      unlockedBuildings: ['courtyard', 'meditation', 'library', 'forge', 'discipline'],
      completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 },
    });
    expect(evaluateQuest(allFive, 'q_2_1')).toMatchObject({ current: 5, target: 5, completed: true, claimable: true });
    // 旧存档缺省 unlockedBuildings 时 5 殿全开，达成但卷二未展开前不可领
    expect(evaluateQuest(makeSave(), 'q_2_1').completed).toBe(true);
    expect(evaluateQuest(makeSave(), 'q_2_1').claimable).toBe(false);

    const vol2Base = makeSave({ completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 } });
    const withLevel3 = setFirstDisciple(vol2Base, { level: 3 });
    expect(evaluateQuest(withLevel3, 'q_2_2')).toMatchObject({ current: 1, target: 1, completed: true, claimable: true });
    const deadLevel3 = setFirstDisciple(vol2Base, { level: 3, status: 'dead' });
    expect(evaluateQuest(deadLevel3, 'q_2_2').completed).toBe(false);

    const outer2 = makeSave({ completedRunsByTier: { outer: 2, deep: 0, abyss: 0, ancient: 0 } });
    expect(evaluateQuest(outer2, 'q_2_3')).toMatchObject({ current: 2, target: 2, completed: true, claimable: true });
  });

  it('卷三：奇遇或深处 1 次 / 在世金丹 1 人 / 深处累计 2 次', () => {
    const noOuter = makeSave({ completedRunsByTier: { outer: 2, deep: 0, abyss: 0, ancient: 0 } });
    expect(evaluateQuest(noOuter, 'q_3_1')).toMatchObject({ current: 0, target: 1, completed: false });
    const withEvent = makeSave({
      completedRunsByTier: { outer: 2, deep: 0, abyss: 0, ancient: 0 },
      eventsResolvedCount: 1,
    });
    expect(evaluateQuest(withEvent, 'q_3_1')).toMatchObject({ current: 1, target: 1, completed: true, claimable: true });
    const withDeep1 = makeSave({ completedRunsByTier: { outer: 2, deep: 1, abyss: 0, ancient: 0 } });
    expect(evaluateQuest(withDeep1, 'q_3_1').completed).toBe(true);

    const level5 = setFirstDisciple(noOuter, { level: 5 });
    expect(evaluateQuest(level5, 'q_3_2')).toMatchObject({ current: 1, target: 1, completed: true });
    const deadLevel5 = setFirstDisciple(noOuter, { level: 5, status: 'dead' });
    expect(evaluateQuest(deadLevel5, 'q_3_2')).toMatchObject({ current: 0, completed: false });

    const deep2 = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 0, ancient: 0 } });
    expect(evaluateQuest(deep2, 'q_3_3')).toMatchObject({ current: 2, target: 2, completed: true, claimable: true });
  });

  it('卷四：渊隙 1 次 / 在世元婴 1 人 / 渊隙累计 2 次', () => {
    const base = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 0, ancient: 0 } });
    expect(evaluateQuest(base, 'q_4_1')).toMatchObject({ current: 0, target: 1, completed: false });
    const abyss1 = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 1, ancient: 0 } });
    expect(evaluateQuest(abyss1, 'q_4_1')).toMatchObject({ current: 1, target: 1, completed: true, claimable: true });
    expect(evaluateQuest(abyss1, 'q_4_3')).toMatchObject({ current: 1, target: 2, completed: false });

    const level6 = setFirstDisciple(base, { level: 6 });
    expect(evaluateQuest(level6, 'q_4_2')).toMatchObject({ current: 1, target: 1, completed: true, claimable: true });

    const abyss2 = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 0 } });
    expect(evaluateQuest(abyss2, 'q_4_3')).toMatchObject({ current: 2, target: 2, completed: true, claimable: true });
  });

  it('卷五：在世元婴 4 人 / 太古禁地 1 次 / 已阅终局落款', () => {
    const abyss2 = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 0 } });
    expect(evaluateQuest(abyss2, 'q_5_1')).toMatchObject({ current: 0, target: 4, completed: false });

    const allSix = makeSave({
      completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 0 },
      disciples: Object.fromEntries(
        Object.entries(abyss2.disciples).map(([id, disciple]) => [id, { ...disciple, level: 6 }]),
      ),
    });
    expect(evaluateQuest(allSix, 'q_5_1')).toMatchObject({ current: 4, target: 4, completed: true, claimable: true });

    const ancient1 = makeSave({ completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 1 } });
    expect(evaluateQuest(ancient1, 'q_5_2')).toMatchObject({ current: 1, target: 1, completed: true, claimable: true });

    expect(evaluateQuest(ancient1, 'q_5_3')).toMatchObject({ current: 0, target: 1, completed: false });
    expect(evaluateQuest({ ...ancient1, endingSeen: true }, 'q_5_3')).toMatchObject({
      current: 1, target: 1, completed: true, claimable: true,
    });
  });

  it('提前达成自动可领：未领前卷赏格也可实时亮起后续卷已完成条目', () => {
    const save = makeSave({
      turnCount: 2,
      endingSeen: true,
      eventsResolvedCount: 1,
      completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 1 },
    });
    const evaluations = evaluateAllQuests(save);
    expect(evaluations).toHaveLength(15);
    const byId = new Map(evaluations.map((evaluation) => [evaluation.id, evaluation]));
    for (const id of ['q_1_1', 'q_1_2', 'q_1_3', 'q_2_1', 'q_2_3', 'q_3_1', 'q_3_3', 'q_4_1', 'q_4_3', 'q_5_2', 'q_5_3'] as QuestId[]) {
      expect(byId.get(id)?.completed).toBe(true);
      expect(byId.get(id)?.claimable).toBe(true);
    }
    // 未领奖不阻碍后续卷展开
    expect(isVolumeUnlocked(save, 'vol_5')).toBe(true);
    expect(hasQuestBadge(save)).toBe(true);
  });
});

describe('SPEC-060：确定性领奖、防重复领奖与卷宗红点', () => {
  it('领奖发放灵石与确定性法宝（rngSeed 推进、入宝库、不改原存档）', () => {
    const base = makeSave({ completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 } });
    const stonesBefore = base.spiritStones;
    const first = claimQuestReward(base, 'q_1_3');
    const second = claimQuestReward(base, 'q_1_3');
    expect(first.ok).toBe(true);
    expect(first.grantedStones).toBe(300);
    expect(first.nextSave.spiritStones).toBe(stonesBefore + 300);
    expect(first.grantedTreasureId).toBeTruthy();
    const granted = TREASURE_LIST.find((treasure) => treasure.id === first.grantedTreasureId);
    expect(granted?.tier).toBe('huang');
    expect(first.nextSave.inventoryTreasureIds).toContain(first.grantedTreasureId);
    expect(first.nextSave.rngSeed).not.toBe(base.rngSeed);
    // 同样输入完全确定：两次结果一致
    expect(second.grantedTreasureId).toBe(first.grantedTreasureId);
    expect(second.nextSave.rngSeed).toBe(first.nextSave.rngSeed);
    expect(second.nextSave.inventoryTreasureIds).toEqual(first.nextSave.inventoryTreasureIds);
    // 原存档不被修改
    expect(base.inventoryTreasureIds).toEqual([]);
    expect(base.questProgress).toBeUndefined();
    expect(base.spiritStones).toBe(stonesBefore);
    // 领取记录写入 claimedIds
    expect(first.nextSave.questProgress?.claimedIds).toEqual(['q_1_3']);
  });

  it('天级赏格与掌印赏格：q_5_2 发天级法宝，q_5_3 置 sealTitleEarned', () => {
    const save = makeSave({
      endingSeen: true,
      completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 2 },
    });
    const tian = claimQuestReward(save, 'q_5_2');
    expect(tian.ok).toBe(true);
    expect(tian.grantedStones).toBe(2500);
    const tianPool = TREASURE_LIST.filter((treasure) => treasure.tier === 'tian');
    expect(tianPool).toHaveLength(1);
    expect(tian.grantedTreasureId).toBe(tianPool[0].id);

    const sealSave = tian.nextSave;
    const seal = claimQuestReward(sealSave, 'q_5_3');
    expect(seal.ok).toBe(true);
    expect(seal.sealTitle).toBe('问心掌印');
    expect(seal.grantedStones).toBe(0);
    expect(seal.nextSave.questProgress?.sealTitleEarned).toBe(true);
    expect(seal.nextSave.questProgress?.claimedIds).toContain('q_5_3');
    // 再领一次被拒且不修改
    const again = claimQuestReward(seal.nextSave, 'q_5_3');
    expect(again.ok).toBe(false);
    expect(again.reason).toBeTruthy();
    expect(again.nextSave).toBe(seal.nextSave);
  });

  it('失败分支：已领 / 未达成 / 卷未展开 / 不存在', () => {
    const base = makeSave();
    const claimed = claimQuestReward(base, 'q_1_1');
    expect(claimed.ok).toBe(true);
    const dup = claimQuestReward(claimed.nextSave, 'q_1_1');
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('此条赏格已领');
    expect(dup.grantedStones).toBe(0);

    const notDone = claimQuestReward(base, 'q_1_2');
    expect(notDone.ok).toBe(false);
    expect(notDone.reason).toBe('此条尚未达成');
    expect(notDone.nextSave).toBe(base);

    const locked = claimQuestReward(base, 'q_2_1');
    expect(locked.ok).toBe(false);
    expect(locked.reason).toBe('此卷尚未展开');
    expect(locked.nextSave).toBe(base);

    const missing = claimQuestReward(base, 'q_9_9' as QuestId);
    expect(missing.ok).toBe(false);
    expect(missing.nextSave).toBe(base);
  });

  it('hasQuestBadge：可领赏或未阅新卷亮红点；已阅且无赏可领后熄灭', () => {
    expect(hasQuestBadge(null)).toBe(false);
    const base = makeSave();
    expect(hasQuestBadge(base)).toBe(true);
    const seen = markVolumeSeen(base, 'vol_1');
    expect(seen.questProgress?.seenVolumes).toEqual(['vol_1']);
    // 已阅卷一但 q_1_1 可领，仍亮红点
    expect(hasQuestBadge(seen)).toBe(true);
    // 重复标记保持幂等
    expect(markVolumeSeen(seen, 'vol_1')).toBe(seen);

    const claimed = claimQuestReward(seen, 'q_1_1').nextSave;
    expect(hasQuestBadge(claimed)).toBe(false);
    // 新卷展开后未阅 → 重新亮起
    const outer1 = { ...claimed, completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 } };
    expect(hasQuestBadge(outer1)).toBe(true);
    expect(markVolumeSeen(outer1, 'vol_2').questProgress?.seenVolumes).toEqual(['vol_1', 'vol_2']);
  });
});

describe('SPEC-060：痛点分步开殿引擎与保底解锁', () => {
  it('未启用分步解锁（缺省 undefined）时 sync 原样返回且不锁建筑', () => {
    const base = createInitialSave(11);
    expect(base.unlockedBuildings).toBeUndefined();
    const synced = syncUnlockedBuildings(base);
    expect(synced.nextSave).toBe(base);
    expect(synced.newlyUnlocked).toEqual([]);
    expect(getUnlockedBuildings(base)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(createInitialSave(11, { painPointUnlock: false }).unlockedBuildings).toBeUndefined();
    expect(createInitialSave(11, { tutorial: true }).unlockedBuildings).toBeUndefined();
  });

  it('painPointUnlock 新档仅开前院；按顺序解锁静心观/藏经阁/炼器坊/戒律院', () => {
    const rawBase = createInitialSave(11, { painPointUnlock: true });
    expect(rawBase.unlockedBuildings).toEqual(['courtyard']);
    expect(getUnlockedBuildings(rawBase)).toEqual(['courtyard']);
    const base = stripNegativeTraits(rawBase);
    expect(syncUnlockedBuildings(base).newlyUnlocked).toEqual([]);

    // 轮次 1 且灵石不足 800：只开静心观
    const turn1Poor = syncUnlockedBuildings({ ...base, turnCount: 1, spiritStones: 500 });
    expect(turn1Poor.newlyUnlocked).toEqual(['meditation']);
    expect(turn1Poor.nextSave.unlockedBuildings).toEqual(['courtyard', 'meditation']);

    // 轮次 1 且灵石 ≥ 800：静心观 + 藏经阁 + 炼器坊（保底解锁）
    const turn1Rich = syncUnlockedBuildings({ ...base, turnCount: 1, spiritStones: 800 });
    expect(turn1Rich.newlyUnlocked).toEqual(['meditation', 'library', 'forge']);
    expect(getUnlockedBuildings(turn1Rich.nextSave)).toEqual(['meditation', 'library', 'forge', 'courtyard']);

    // 轮次 2 无论灵石多少：静心观 + 藏经阁 + 炼器坊
    const turn2 = syncUnlockedBuildings({ ...base, turnCount: 2, spiritStones: 0 });
    expect(turn2.newlyUnlocked).toEqual(['meditation', 'library', 'forge']);
    expect(turn2.nextSave.unlockedBuildings).toEqual(['courtyard', 'meditation', 'library', 'forge']);

    // 任一弟子道心为负：开静心观
    const negativeHeart = syncUnlockedBuildings(setFirstDisciple(base, { daoHeart: -10 }));
    expect(negativeHeart.newlyUnlocked).toEqual(['meditation']);
    // 阵亡弟子道心为负不算
    const deadNegative = syncUnlockedBuildings(setFirstDisciple(base, { daoHeart: -10, status: 'dead' }));
    expect(deadNegative.newlyUnlocked).toEqual([]);
  });

  it('外围通关 1 次保底连开三殿；戒律院按负性格/筑基/外围 2 次开启', () => {
    const base = stripNegativeTraits(createInitialSave(12, { painPointUnlock: true }));
    const outer1 = syncUnlockedBuildings({
      ...base,
      completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 },
    });
    expect(outer1.newlyUnlocked).toEqual(['meditation', 'library', 'forge']);
    expect(getUnlockedBuildings(outer1.nextSave)).toEqual(['meditation', 'library', 'forge', 'courtyard']);
    expect(outer1.nextSave.unlockedBuildings).not.toContain('discipline');

    // 新增负面性格 → 戒律院
    const withNegative = setFirstDisciple(base, { negativeTraits: [{ id: 'trait_negative', locked: false }] });
    expect(syncUnlockedBuildings(withNegative).newlyUnlocked).toEqual(['discipline']);
    // 存活弟子达到筑基（Lv.3） → 戒律院
    expect(syncUnlockedBuildings(setFirstDisciple(base, { level: 3 })).newlyUnlocked).toEqual(['discipline']);
    // 阵亡弟子 Lv.3 不触发
    expect(syncUnlockedBuildings(setFirstDisciple(base, { level: 3, status: 'dead' })).newlyUnlocked).toEqual([]);
    // 外围通关 2 次 → 戒律院
    const outer2 = syncUnlockedBuildings({
      ...base,
      completedRunsByTier: { outer: 2, deep: 0, abyss: 0, ancient: 0 },
    });
    expect(outer2.newlyUnlocked).toContain('discipline');
    expect(outer2.nextSave.unlockedBuildings).toEqual(['courtyard', 'meditation', 'library', 'forge', 'discipline']);
  });

  it('getUnlockedBuildings 忽略存档中非法/重复殿堂 ID，空数组回落旧逻辑', () => {
    const base = makeSave();
    expect(getUnlockedBuildings({
      ...base,
      unlockedBuildings: ['meditation', 'bogus' as never, 'meditation', 'courtyard'],
    })).toEqual(['meditation', 'courtyard']);
    expect(getUnlockedBuildings({ ...base, unlockedBuildings: [] })).toEqual([
      'meditation', 'discipline', 'library', 'forge', 'courtyard',
    ]);
  });

  it('结算收尾自动同步开殿并在 SETTLEMENT 事件携带 newlyUnlockedBuildings', () => {
    const base = stripNegativeTraits(createInitialSave(21, { painPointUnlock: true }));
    const partyIds = Object.keys(base.disciples);
    const started = startExpedition(base, 'outer', partyIds, [], 'battle_hardened');
    expect(started.ok).toBe(true);
    const settled = settleExpedition(started.nextSave, 'victory');
    const event = settled.events.find((candidate) => candidate.type === 'SETTLEMENT');
    // 轮次 1 + 外围通关 1 次开静心观/藏经阁/炼器坊；胜利翻牌必得负面性格进一步开戒律院
    expect(event?.data?.newlyUnlockedBuildings).toEqual(['meditation', 'library', 'forge', 'discipline']);
    expect(settled.nextState.unlockedBuildings).toEqual(['courtyard', 'meditation', 'library', 'forge', 'discipline']);
    expect(settled.nextState.turnCount).toBe(1);
  });
});

describe('SPEC-060：旧存档兼容与 SaveService 安全透传', () => {
  it('旧存档缺 4 个新字段：载入不报错、字段保持 undefined、5 殿默认全开、卷宗实时按进度亮起', () => {
    const legacy = makeSave({
      turnCount: 2,
      completedRunsByTier: { outer: 1, deep: 0, abyss: 0, ancient: 0 },
    });
    expect('questProgress' in legacy).toBe(false);
    expect('unlockedBuildings' in legacy).toBe(false);
    globalScope.localStorage = new MemoryStorage();
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacy));
    const loaded = loadSave();
    expect(loaded).not.toBeNull();
    expect(loaded!.schemaVersion).toBe(1);
    expect(loaded!.questProgress).toBeUndefined();
    expect(loaded!.unlockedBuildings).toBeUndefined();
    expect(loaded!.endingSeen).toBeUndefined();
    expect(loaded!.eventsResolvedCount).toBeUndefined();
    expect(getUnlockedBuildings(loaded!)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(evaluateQuest(loaded!, 'q_1_2').claimable).toBe(true);
    expect(evaluateQuest(loaded!, 'q_1_3').claimable).toBe(true);
    expect(evaluateQuest(loaded!, 'q_2_1').claimable).toBe(true);
    expect(isVolumeUnlocked(loaded!, 'vol_2')).toBe(true);
  });

  it('SaveService：合法新字段过滤非法项后透传；非法类型整项丢弃', () => {
    const base = makeSave();
    const valid: GameSave = {
      ...base,
      questProgress: {
        claimedIds: ['q_1_1', 'q_1_2', 'bogus' as QuestId],
        seenVolumes: ['vol_1', 'vol_9' as never],
        sealTitleEarned: true,
      },
      unlockedBuildings: ['courtyard', 'meditation', 'bogus' as never],
      endingSeen: true,
      eventsResolvedCount: 2.9,
    };
    writeSave(valid);
    const loaded = loadSave();
    expect(loaded?.questProgress).toEqual({
      claimedIds: ['q_1_1', 'q_1_2'],
      seenVolumes: ['vol_1'],
      sealTitleEarned: true,
    });
    expect(loaded?.unlockedBuildings).toEqual(['courtyard', 'meditation']);
    expect(loaded?.endingSeen).toBe(true);
    expect(loaded?.eventsResolvedCount).toBe(2);

    const invalid = {
      ...base,
      questProgress: 'oops',
      unlockedBuildings: 'oops',
      endingSeen: 'yes',
      eventsResolvedCount: -5,
    };
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(invalid));
    const rejected = loadSave();
    expect(rejected).not.toBeNull();
    expect(rejected!.questProgress).toBeUndefined();
    expect(rejected!.unlockedBuildings).toBeUndefined();
    expect(rejected!.endingSeen).toBeUndefined();
    expect(rejected!.eventsResolvedCount).toBeUndefined();

    // claimedIds 非数组时整项丢弃
    const badQuest = { ...base, questProgress: { claimedIds: 'q_1_1', seenVolumes: [] } };
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(badQuest));
    expect(loadSave()?.questProgress).toBeUndefined();
  });
});

describe('SPEC-060：终局合笔落款触发、持久化与重温，Store 卷宗闭环', () => {
  beforeEach(freshBeforeEach);

  it('首次通关太古禁地：结算标记 triggerEndingTheater，关闭结算后写 endingSeen 并打开落款；二次通关不再自动触发', () => {
    store().startNewGame();
    const base = store().save!;
    const partyIds = Object.keys(base.disciples);
    useGameStore.setState({
      save: {
        ...base,
        turnCount: 3,
        completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 0 },
        activeExpedition: makeAncientExpedition(partyIds),
      },
    });
    store().settleRunWithOverlay('victory');
    expect(store().settlement?.outcome).toBe('victory');
    expect(store().settlement?.triggerEndingTheater).toBe(true);
    expect(store().save?.endingSeen).toBeUndefined();
    expect(store().endingTheaterOpen).toBe(false);

    store().closeSettlement();
    expect(store().settlement).toBeNull();
    expect(store().save?.endingSeen).toBe(true);
    expect(store().endingTheaterOpen).toBe(true);
    // 落款可在终卷随时重温
    store().setEndingTheaterOpen(false);
    expect(store().endingTheaterOpen).toBe(false);
    store().setEndingTheaterOpen(true);
    expect(store().endingTheaterOpen).toBe(true);

    // endingSeen 后再次通关太古禁地不再自动触发
    store().setEndingTheaterOpen(false);
    const afterFirst = store().save!;
    useGameStore.setState({
      save: {
        ...afterFirst,
        activeExpedition: makeAncientExpedition(partyIds),
      },
    });
    store().settleRunWithOverlay('victory');
    expect(store().settlement?.outcome).toBe('victory');
    expect(store().settlement?.triggerEndingTheater).toBeUndefined();
    store().closeSettlement();
    expect(store().endingTheaterOpen).toBe(false);
  });

  it('endingSeen 后卷五 q_5_3 可领「问心掌印」；未通关太古禁地时太古胜利以外的结局不触发落款', () => {
    store().startNewGame();
    const base = store().save!;
    const partyIds = Object.keys(base.disciples);
    useGameStore.setState({
      save: {
        ...base,
        completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 1 },
        endingSeen: true,
      },
    });
    expect(evaluateQuest(store().save!, 'q_5_3').claimable).toBe(true);
    store().claimQuestReward('q_5_3');
    expect(store().save?.questProgress?.sealTitleEarned).toBe(true);
    expect(store().save?.questProgress?.claimedIds).toContain('q_5_3');

    // 撤回（非 victory）即便在太古禁地也不触发落款
    useGameStore.setState({
      save: {
        ...base,
        endingSeen: undefined,
        activeExpedition: makeAncientExpedition(partyIds),
      },
    });
    store().settleRunWithOverlay('retreat');
    expect(store().settlement?.triggerEndingTheater).toBeUndefined();
    store().closeSettlement();
    expect(store().endingTheaterOpen).toBe(false);
    expect(store().save?.endingSeen).toBeUndefined();
    // 未 seen 时 q_5_3 仍为未达成
    expect(evaluateQuest(store().save!, 'q_5_3').completed).toBe(false);
  });

  it('新档痛点开殿、卷宗与英灵碑互斥、已阅/领赏清红点、store 领奖落盘', () => {
    store().startNewGame();
    const save = store().save!;
    expect(save.unlockedBuildings).toEqual(['courtyard']);
    expect(getUnlockedBuildings(save)).toEqual(['courtyard']);
    expect(hasQuestBadge(save)).toBe(true);

    store().setQuestOpen(true);
    expect(store().questOpen).toBe(true);
    store().setMemorialOpen(true);
    expect(store().memorialOpen).toBe(true);
    expect(store().questOpen).toBe(false);
    store().setQuestOpen(true);
    expect(store().questOpen).toBe(true);
    expect(store().memorialOpen).toBe(false);

    store().markQuestVolumeSeen('vol_1');
    expect(store().save?.questProgress?.seenVolumes).toEqual(['vol_1']);
    expect(hasQuestBadge(store().save)).toBe(true);
    const beforeStones = store().save!.spiritStones;
    store().claimQuestReward('q_1_1');
    expect(store().save!.spiritStones).toBe(beforeStones + 150);
    expect(store().save?.questProgress?.claimedIds).toEqual(['q_1_1']);
    expect(hasQuestBadge(store().save)).toBe(false);

    store().wipeSaveForNewGame();
    expect(store().questOpen).toBe(false);
    expect(store().save).toBeNull();
  });

  it('序章教学跳过：立刻写入全开五殿并提示新解锁殿堂；教学局不写分步开殿', () => {
    store().startNewGame({ tutorial: true });
    expect(store().save?.unlockedBuildings).toBeUndefined();
    expect(getUnlockedBuildings(store().save)).toEqual(['courtyard']);
    expect(hasQuestBadge(store().save)).toBe(true);

    useGameStore.setState({ toasts: [] });
    store().skipTutorial();
    expect(store().save?.unlockedBuildings).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(getUnlockedBuildings(store().save)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    const toastTexts = store().toasts.map((toast) => toast.text);
    for (const id of ['meditation', 'library', 'forge', 'discipline'] as const) {
      expect(toastTexts).toContain(BUILDING_UNLOCK_TOASTS[id]);
    }
  });

  it('chooseEventOption 成功结算奇遇后递增 eventsResolvedCount 并点亮卷三 q_3_1', () => {
    store().startNewGame();
    const base = store().save!;
    const partyIds = Object.keys(base.disciples);
    const started = startExpedition(base, 'outer', partyIds, [], 'battle_hardened');
    expect(started.ok).toBe(true);
    useGameStore.setState({
      save: {
        ...started.nextSave,
        completedRunsByTier: { ...started.nextSave.completedRunsByTier, outer: 2 },
        activeExpedition: {
          ...started.nextSave.activeExpedition!,
          activeEventId: 'evt_heart_demon_illusion',
        },
      },
    });
    expect(store().chooseEventOption('break_out')).toBe(true);
    expect(store().save?.eventsResolvedCount).toBe(1);
    expect(evaluateQuest(store().save!, 'q_3_1')).toMatchObject({ current: 1, target: 1, completed: true });
  });
});
