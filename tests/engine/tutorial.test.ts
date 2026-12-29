import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/store/useGameStore';
import { SAVE_STORAGE_KEY, clearSave, loadSave, writeSave } from '../../src/services/SaveService';
import {
  LEGACY_TUTORIAL_STEPS,
  TUTORIAL_STEP_ORDER,
  advanceTutorialState,
  createInitialTutorialState,
  getUnlockedBuildings,
  isInPrologueFlashback,
  isTutorialActive,
  isTutorialPreUnlock,
  nextTutorialStep,
  setTutorialStateStep,
  skipTutorialState,
  type TutorialState,
} from '../../src/modules/tutorial/TutorialSystem';
import {
  PROLOGUE_ANCESTOR_NAME,
  PROLOGUE_HEIRLOOM_TREASURE_ID,
  PROLOGUE_INTRO_LINES,
  PROLOGUE_SEAL_OUTRO_LINES,
  PROLOGUE_XIE_WUCHEN_ID,
  buildPostPrologueSectSave,
  createPrologueInitialSave,
} from '../../src/modules/tutorial/PrologueBuilder';
import { PROLOGUE_NODE_CHAIN, PROLOGUE_NODE_IDS, generateTutorialMap } from '../../src/modules/expedition/MapGenerator';
import {
  PROLOGUE_1_HP_MULS,
  PROLOGUE_3_HP_MULS,
  PROLOGUE_BOSS_DISPLAY_NAME,
  PROLOGUE_BOSS_HP_MULS,
  TUTORIAL_BOSS_HP_MULS,
  buildEncounter,
} from '../../src/modules/enemies/EncounterBuilder';
import { moveToMapNode } from '../../src/modules/expedition/NodeEventResolver';
import { createInitialSave } from '../../src/modules/sect/SectManager';
import { BUILDING_UNLOCK_TOASTS } from '../../src/modules/quest/QuestSystem';
import { INITIAL_SPIRIT_STONES } from '../../src/core/constants/economy.constants';
import { SPIRIT_ROOT_RANGES } from '../../src/core/constants/taxonomy.constants';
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
    save: null,
    toasts: [],
  });
}

function forceVictoryAndFinish(): void {
  const combat = store().combat;
  expect(combat).not.toBeNull();
  useGameStore.setState({ combat: { ...combat!, outcome: 'victory' } });
  store().finishCombat();
}

/** 直接快进到序章第 4 幕封魔台并开战（不依赖前 3 幕战斗细节） */
function startPrologueBossCombat(): void {
  store().startNewGame({ tutorial: true });
  const base = store().save!;
  const exp = base.activeExpedition!;
  useGameStore.setState({
    save: {
      ...base,
      tutorial: { active: true, skipped: false, step: 'prologue_seal_boss', unlockTourIndex: 0 },
      activeExpedition: {
        ...exp,
        currentNodeId: PROLOGUE_NODE_IDS.sealBoss,
        nodes: Object.fromEntries(
          Object.entries(exp.nodes).map(([id, node]) => [
            id,
            { ...node, unlocked: true, visited: id === PROLOGUE_NODE_IDS.sealBoss ? true : node.visited },
          ]),
        ),
      },
    },
  });
  store().startCombat('prologue_boss');
  expect(store().combat?.encounterKind).toBe('prologue_boss');
}

describe('SPEC-061：序章引导状态机与节点常量', () => {
  it('TutorialStep 9 步顺序、初始态、序章判定与建筑解锁', () => {
    expect(TUTORIAL_STEP_ORDER).toEqual([
      'prologue_intro',
      'prologue_battle_1',
      'prologue_miasma',
      'prologue_daoheart',
      'prologue_seal_boss',
      'prologue_seal_outro',
      'sect_open_courtyard',
      'sect_recruit_disciple',
      'completed',
    ]);
    expect(TUTORIAL_STEP_ORDER).toHaveLength(9);
    const initial = createInitialTutorialState();
    expect(initial).toEqual({ active: true, skipped: false, step: 'prologue_intro', unlockTourIndex: 0 });

    expect(nextTutorialStep('prologue_intro')).toBe('prologue_battle_1');
    expect(nextTutorialStep('prologue_battle_1')).toBe('prologue_miasma');
    expect(nextTutorialStep('prologue_miasma')).toBe('prologue_daoheart');
    expect(nextTutorialStep('prologue_daoheart')).toBe('prologue_seal_boss');
    expect(nextTutorialStep('prologue_seal_boss')).toBe('prologue_seal_outro');
    expect(nextTutorialStep('prologue_seal_outro')).toBe('sect_open_courtyard');
    expect(nextTutorialStep('sect_open_courtyard')).toBe('sect_recruit_disciple');
    expect(nextTutorialStep('sect_recruit_disciple')).toBe('completed');
    expect(nextTutorialStep('completed')).toBe('completed');

    expect(isTutorialActive(undefined)).toBe(false);
    expect(isTutorialActive({ tutorial: initial })).toBe(true);
    expect(isTutorialPreUnlock({ tutorial: initial })).toBe(true);
    expect(getUnlockedBuildings({ tutorial: initial })).toEqual(['courtyard']);

    const sealOutro = setTutorialStateStep(initial, 'prologue_seal_outro');
    expect(isTutorialPreUnlock({ tutorial: sealOutro })).toBe(true);
    expect(getUnlockedBuildings({ tutorial: sealOutro })).toEqual(['courtyard']);

    const sectStep = setTutorialStateStep(initial, 'sect_open_courtyard');
    expect(isTutorialActive({ tutorial: sectStep })).toBe(true);
    expect(isTutorialPreUnlock({ tutorial: sectStep })).toBe(false);
    // 残宗阶段缺省不再锁建筑；实际由 unlockedBuildings 承载 SPEC-060 分步开殿
    expect(getUnlockedBuildings({ tutorial: sectStep })).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(getUnlockedBuildings({ tutorial: sectStep, unlockedBuildings: ['courtyard'] })).toEqual(['courtyard']);
    expect(getUnlockedBuildings({ tutorial: skipTutorialState() })).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);

    expect(isInPrologueFlashback({ tutorial: initial })).toBe(true);
    expect(isInPrologueFlashback({ tutorial: sectStep })).toBe(false);
    expect(isInPrologueFlashback({ tutorial: skipTutorialState() })).toBe(false);
    expect(isInPrologueFlashback({
      tutorial: { active: false, skipped: false, step: 'completed' },
      activeExpedition: { isPrologueFlashback: true } as GameSave['activeExpedition'],
    })).toBe(true);

    expect(advanceTutorialState(undefined)).toBeUndefined();
    const unchanged = advanceTutorialState(initial, 'prologue_seal_boss');
    expect(unchanged).toEqual(initial);
    expect(advanceTutorialState(initial)?.step).toBe('prologue_battle_1');
    expect(advanceTutorialState(initial, 'prologue_intro')?.step).toBe('prologue_battle_1');
    expect(advanceTutorialState({ active: true, skipped: false, step: 'sect_recruit_disciple' }, 'sect_recruit_disciple'))
      .toEqual({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });
    expect(advanceTutorialState({ active: true, skipped: true, step: 'sect_recruit_disciple' }, 'sect_recruit_disciple'))
      .toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });

    expect(setTutorialStateStep(undefined, 'prologue_miasma')).toBeUndefined();
    expect(setTutorialStateStep(initial, 'prologue_miasma', 2)).toEqual({
      active: true,
      skipped: false,
      step: 'prologue_miasma',
      unlockTourIndex: 2,
    });
    expect(skipTutorialState()).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
    expect(LEGACY_TUTORIAL_STEPS).toContain('sect_unlock_tour');
    expect(LEGACY_TUTORIAL_STEPS).toContain('map_visit_chest');
    expect(LEGACY_TUTORIAL_STEPS).toContain('combat_ap_and_skills');
  });

  it('generateTutorialMap / generatePrologueMap：5 节点单线（n0 → 初阵 → 墨障 → 问心 → 封魔）', () => {
    const map = generateTutorialMap();
    expect(PROLOGUE_NODE_IDS).toEqual({
      start: 'n0',
      battle1: 'pro_battle_1',
      miasma: 'pro_miasma',
      daoheart: 'pro_daoheart',
      sealBoss: 'pro_seal_boss',
    });
    expect(PROLOGUE_NODE_CHAIN).toEqual(['n0', 'pro_battle_1', 'pro_miasma', 'pro_daoheart', 'pro_seal_boss']);
    expect(Object.keys(map)).toEqual(['n0', 'pro_battle_1', 'pro_miasma', 'pro_daoheart', 'pro_seal_boss']);
    expect(map.n0).toMatchObject({ layer: 0, lane: 1, type: 'start', nextIds: ['pro_battle_1'], visited: true, unlocked: true, revealed: true });
    expect(map.pro_battle_1).toMatchObject({ layer: 1, lane: 1, type: 'battle', nextIds: ['pro_miasma'], visited: false, unlocked: true, revealed: true });
    expect(map.pro_miasma).toMatchObject({ layer: 2, lane: 1, type: 'battle', nextIds: ['pro_daoheart'], visited: false, unlocked: false, revealed: true });
    expect(map.pro_daoheart).toMatchObject({ layer: 3, lane: 1, type: 'battle', nextIds: ['pro_seal_boss'], visited: false, unlocked: false, revealed: true });
    expect(map.pro_seal_boss).toMatchObject({ layer: 4, lane: 1, type: 'elite', nextIds: [], visited: false, unlocked: false, revealed: true });
  });
});

describe('SPEC-061：三百年前「封魔残章」初始存档与残宗回归存档', () => {
  it('createPrologueInitialSave：先贤沈青崖 + 谢无尘（道心 100）与五节点序章画卷', () => {
    const save = createPrologueInitialSave(2024);
    expect(save.schemaVersion).toBe(1);
    expect(save.turnCount).toBe(0);
    expect(save.spiritStones).toBe(INITIAL_SPIRIT_STONES);
    expect(save.completedRunsByTier).toEqual({ outer: 0, deep: 0, abyss: 0, ancient: 0 });
    const disciples = Object.values(save.disciples);
    expect(disciples).toHaveLength(2);
    expect(disciples.map((disciple) => disciple.element)).toEqual(['earth', 'metal']);
    const shen = disciples.find((disciple) => disciple.name === PROLOGUE_ANCESTOR_NAME);
    const xie = save.disciples[PROLOGUE_XIE_WUCHEN_ID];
    expect(shen).toBeDefined();
    expect(shen?.daoHeart).toBe(0);
    expect(xie.name).toBe('谢无尘');
    expect(xie.daoHeart).toBe(100);
    expect(xie.level).toBe(2);
    expect(shen?.level).toBe(2);
    expect(save.recruitPool).toEqual([]);
    expect(save.inventoryTreasureIds).toEqual([]);
    expect(save.tutorial).toEqual({ active: true, skipped: false, step: 'prologue_intro', unlockTourIndex: 0 });

    const exp = save.activeExpedition!;
    expect(exp).not.toBeNull();
    expect(exp.isTutorial).toBe(true);
    expect(exp.isPrologueFlashback).toBe(true);
    expect(exp.currentNodeId).toBe(PROLOGUE_NODE_IDS.start);
    expect(exp.miasma).toBe(0);
    expect(exp.backpack).toEqual([]);
    expect(exp.partyOrder).toEqual([shen!.id, PROLOGUE_XIE_WUCHEN_ID]);
    expect(Object.keys(exp.nodes)).toEqual(['n0', 'pro_battle_1', 'pro_miasma', 'pro_daoheart', 'pro_seal_boss']);
    expect(createInitialSave(2024, { tutorial: true }).tutorial?.step).toBe('prologue_intro');
  });

  it('buildPostPrologueSectSave：正常与跳过在回合/灵石/弟子/信物/先贤碑上完全等价，仅开殿与引导分叉', () => {
    const base = createPrologueInitialSave(2024);
    const normal = buildPostPrologueSectSave(base.rngSeed, { skipped: false });
    const skipped = buildPostPrologueSectSave(base.rngSeed, { skipped: true });
    for (const save of [normal, skipped]) {
      expect(save.schemaVersion).toBe(1);
      expect(save.turnCount).toBe(0);
      expect(save.spiritStones).toBe(INITIAL_SPIRIT_STONES);
      expect(save.completedRunsByTier).toEqual({ outer: 0, deep: 0, abyss: 0, ancient: 0 });
      expect(Object.values(save.disciples).map((disciple) => disciple.element)).toEqual(['metal', 'water', 'fire']);
      // 首席弟子沿用 INITIAL_MIN_XUAN_SPIRIT_ROOT 保底（黄阶封顶 35，玄阶起 45+）
      expect(Object.values(save.disciples)[0].spiritRootValue).toBeGreaterThanOrEqual(SPIRIT_ROOT_RANGES.huang.max);
      expect(save.recruitPool).toHaveLength(3);
      expect(save.recruitPool.map((disciple) => disciple.element)).toEqual(['earth', 'metal', 'wood']);
      expect(save.recruitPool[0].spiritRootValue).toBeGreaterThanOrEqual(SPIRIT_ROOT_RANGES.huang.max);
      expect(save.inventoryTreasureIds).toEqual([PROLOGUE_HEIRLOOM_TREASURE_ID]);
      expect(save.memorials).toHaveLength(1);
      expect(save.memorials![0]).toMatchObject({
        name: PROLOGUE_ANCESTOR_NAME,
        element: 'earth',
        deathTier: 'ancient',
        deathTurn: 0,
        highTierEligible: false,
      });
      expect(save.memorials![0].legacyScroll).toBeUndefined();
      expect(save.memorials![0].legacyWill).toBeUndefined();
      expect(save.activeExpedition).toBeNull();
    }
    // 等价性：弟子、招募池、信物、先贤碑与经济完全一致
    expect(Object.keys(normal.disciples)).toEqual(Object.keys(skipped.disciples));
    expect(normal.recruitPool.map((d) => d.id)).toEqual(skipped.recruitPool.map((d) => d.id));
    expect(normal.rngSeed).toBe(skipped.rngSeed);
    expect(normal.memorials).toEqual(skipped.memorials);
    expect(normal.inventoryTreasureIds).toEqual(skipped.inventoryTreasureIds);

    expect(normal.unlockedBuildings).toEqual(['courtyard']);
    expect(normal.tutorial).toEqual({ active: true, skipped: false, step: 'sect_open_courtyard', unlockTourIndex: 0 });
    expect(skipped.unlockedBuildings).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(skipped.tutorial).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
    expect(PROLOGUE_INTRO_LINES).toHaveLength(4);
    expect(PROLOGUE_SEAL_OUTRO_LINES).toHaveLength(3);
  });
});

describe('SPEC-061：序章三幕敌人阵容与专属名牌', () => {
  it('prologue_1 低血腐木傀儡 + 赤尾炎狐；prologue_3 蚀心妖鸦 + 腐木傀儡；prologue_boss 画影 + 蚀心妖鸦', () => {
    const p1 = buildEncounter('prologue_1', 12345, 'outer');
    expect(p1.nextState.map((unit) => unit.sourceId)).toEqual(['monster_rotten_wood_puppet', 'monster_crimson_tail_fox']);
    expect(PROLOGUE_1_HP_MULS).toEqual([0.55, 0.7]);
    expect(p1.nextState.map((unit) => unit.maxHp)).toEqual([88, 81]);
    expect(p1.nextState.every((unit) => !unit.isPrologueShadow && unit.displayNameOverride === undefined)).toBe(true);

    const p3 = buildEncounter('prologue_3', 12345, 'outer');
    expect(p3.nextState.map((unit) => unit.sourceId)).toEqual(['monster_heart_corrupt_crow', 'monster_rotten_wood_puppet']);
    expect(PROLOGUE_3_HP_MULS).toEqual([0.7, 0.65]);
    expect(p3.nextState.map((unit) => unit.maxHp)).toEqual([67, 104]);

    const boss = buildEncounter('prologue_boss', 12345, 'outer');
    expect(boss.nextState.map((unit) => unit.sourceId)).toEqual(['monster_stone_smash_ape', 'monster_heart_corrupt_crow']);
    expect(PROLOGUE_BOSS_HP_MULS).toEqual([0.55, 0.6]);
    expect(boss.nextState.map((unit) => unit.maxHp)).toEqual([341, 57]);
    expect(boss.nextState[0].displayNameOverride).toBe(PROLOGUE_BOSS_DISPLAY_NAME);
    expect(boss.nextState[0].displayNameOverride).toBe('无相天魔·画影');
    expect(boss.nextState[0].isPrologueShadow).toBe(true);
    expect(boss.nextState[1].displayNameOverride).toBeUndefined();
    expect(boss.nextState[1].isPrologueShadow).toBeUndefined();

    // 旧 tutorial_boss 阵容保留
    expect(TUTORIAL_BOSS_HP_MULS).toEqual([0.75, 0.7, 0.7]);
    expect(buildEncounter('tutorial_boss', 12345, 'outer').nextState).toHaveLength(3);
  });
});

describe('SPEC-061：Store 序章全流程（引子 → 初阵 → 墨障 → 问心 → 封魔 → 回归残宗）', () => {
  beforeEach(freshBeforeEach);

  it('四幕线性推进、破障珠解节点、合笔收束与残宗两步交棒', () => {
    store().startNewGame({ tutorial: true });
    let save = store().save!;
    expect(save.tutorial).toEqual({ active: true, skipped: false, step: 'prologue_intro', unlockTourIndex: 0 });
    expect(save.activeExpedition?.isPrologueFlashback).toBe(true);
    expect(getUnlockedBuildings(save)).toEqual(['courtyard']);
    expect(save.unlockedBuildings).toBeUndefined();

    // 卷首引子读完 → 第 1 幕
    store().completePrologueIntro();
    expect(store().save!.tutorial?.step).toBe('prologue_battle_1');

    // 第 1 幕：初阵
    store().moveToNode(PROLOGUE_NODE_IDS.battle1);
    expect(store().combat?.encounterKind).toBe('prologue_1');
    expect(store().save!.activeExpedition?.currentNodeId).toBe(PROLOGUE_NODE_IDS.battle1);
    forceVictoryAndFinish();
    save = store().save!;
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.battle1].cleared).toBe(true);
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.miasma].unlocked).toBe(true);
    expect(store().settlement).toBeNull();
    expect(save.completedRunsByTier.outer).toBe(0);
    expect(save.memorials ?? []).toHaveLength(0);

    // 第 2 幕：墨障
    store().moveToNode(PROLOGUE_NODE_IDS.miasma);
    save = store().save!;
    expect(save.activeExpedition?.currentNodeId).toBe(PROLOGUE_NODE_IDS.miasma);
    expect(save.activeExpedition?.miasma).toBe(60);
    expect(save.activeExpedition?.backpack.filter((slot) => slot.itemId === 'ward_orb').reduce((sum, slot) => sum + slot.quantity, 0)).toBe(1);
    expect(save.tutorial?.step).toBe('prologue_miasma');
    expect(store().combat).toBeNull();
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.daoheart].unlocked).toBe(false);
    // 未清障不可强闯下一幕
    store().moveToNode(PROLOGUE_NODE_IDS.daoheart);
    expect(store().save!.activeExpedition?.currentNodeId).toBe(PROLOGUE_NODE_IDS.miasma);
    expect(store().combat).toBeNull();

    store().useWardOrbNow();
    save = store().save!;
    expect(save.activeExpedition?.miasma).toBe(35);
    expect(save.activeExpedition?.backpack.some((slot) => slot.itemId === 'ward_orb')).toBe(false);
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.miasma].cleared).toBe(true);
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.daoheart].unlocked).toBe(true);
    expect(save.tutorial?.step).toBe('prologue_daoheart');

    // 第 3 幕：问心（谢无尘以道心 100 通明入场）
    expect(store().save!.disciples[PROLOGUE_XIE_WUCHEN_ID].daoHeart).toBe(100);
    store().moveToNode(PROLOGUE_NODE_IDS.daoheart);
    save = store().save!;
    expect(store().combat?.encounterKind).toBe('prologue_3');
    expect(save.tutorial?.step).toBe('prologue_daoheart');
    const xieUnit = store().combat!.units.find((unit) => unit.sourceId === PROLOGUE_XIE_WUCHEN_ID);
    expect(xieUnit).toBeDefined();
    expect(xieUnit?.lockedEnlightenmentId).not.toBeNull();
    forceVictoryAndFinish();
    expect(store().save!.activeExpedition?.nodes[PROLOGUE_NODE_IDS.sealBoss].unlocked).toBe(true);

    // 第 4 幕：封魔
    store().moveToNode(PROLOGUE_NODE_IDS.sealBoss);
    save = store().save!;
    expect(store().combat?.encounterKind).toBe('prologue_boss');
    expect(save.tutorial?.step).toBe('prologue_seal_boss');
    const bossUnit = store().combat!.units.find((unit) => unit.isPrologueShadow);
    expect(bossUnit?.displayNameOverride).toBe('无相天魔·画影');
    expect(bossUnit?.faction).toBe('enemy');
    forceVictoryAndFinish();
    expect(store().save!.tutorial?.step).toBe('prologue_seal_outro');
    expect(store().save!.activeExpedition).not.toBeNull();

    // 合笔落印读完 → 回归三百年后残宗初始状态
    store().finishPrologueToSect(false);
    save = store().save!;
    expect(save.activeExpedition).toBeNull();
    expect(save.tutorial).toEqual({ active: true, skipped: false, step: 'sect_open_courtyard', unlockTourIndex: 0 });
    expect(save.unlockedBuildings).toEqual(['courtyard']);
    expect(getUnlockedBuildings(save)).toEqual(['courtyard']);
    expect(save.turnCount).toBe(0);
    expect(save.spiritStones).toBe(INITIAL_SPIRIT_STONES);
    expect(save.completedRunsByTier).toEqual({ outer: 0, deep: 0, abyss: 0, ancient: 0 });
    expect(Object.values(save.disciples).map((disciple) => disciple.element)).toEqual(['metal', 'water', 'fire']);
    expect(save.recruitPool).toHaveLength(3);
    expect(save.recruitPool[0].element).toBe('earth');
    expect(save.recruitPool[0].spiritRootValue).toBeGreaterThanOrEqual(SPIRIT_ROOT_RANGES.huang.max);
    expect(save.memorials).toHaveLength(1);
    expect(save.memorials![0]).toMatchObject({ name: PROLOGUE_ANCESTOR_NAME, deathTier: 'ancient', deathTurn: 0, highTierEligible: false });
    expect(save.memorials![0].legacyScroll).toBeUndefined();
    expect(save.memorials![0].legacyWill).toBeUndefined();
    expect(save.inventoryTreasureIds).toEqual(['treasure_001']);
    expect(store().scene).toBe('sect');
    expect(store().combat).toBeNull();
    expect(store().settlement).toBeNull();

    // 残宗前院 2 步：开前院 → 招 1 人 → completed
    store().advanceTutorial('sect_open_courtyard');
    expect(store().save!.tutorial?.step).toBe('sect_recruit_disciple');
    const candidate = store().save!.recruitPool[0];
    store().recruit(candidate.id);
    save = store().save!;
    expect(Object.keys(save.disciples)).toHaveLength(4);
    expect(save.tutorial).toEqual({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });
    expect(isTutorialActive(save)).toBe(false);
    expect(store().toasts.some((toast) => toast.text.includes('画境之旅'))).toBe(true);
  });

  it('封魔战合笔触发条件一：无相天魔·画影血量 ≤ 50% 即自动收尾', () => {
    startPrologueBossCombat();
    const combat = store().combat!;
    const boss = combat.units.find((unit) => unit.isPrologueShadow)!;
    store().debugPatchCombatUnit(boss.unitId, { hp: Math.floor(boss.maxHp * 0.5) });
    expect(store().save!.tutorial?.step).toBe('prologue_seal_boss');
    store().endTurn();
    expect(store().save!.tutorial?.step).toBe('prologue_seal_outro');
    expect(store().combat).toBeNull();
    expect(store().save!.activeExpedition?.nodes[PROLOGUE_NODE_IDS.sealBoss].cleared).toBe(true);
    expect(store().settlement).toBeNull();
    expect(store().save!.completedRunsByTier.outer).toBe(0);
  });

  it('封魔战合笔触发条件二：我方行动满 2 次即自动收尾（无需压低画影血量）', () => {
    startPrologueBossCombat();
    const initialHp = store().combat!.units.find((unit) => unit.isPrologueShadow)!.hp;
    store().endTurn();
    expect(store().combat).not.toBeNull();
    expect(store().save!.tutorial?.step).toBe('prologue_seal_boss');
    expect(store().combat!.units.find((unit) => unit.isPrologueShadow)!.hp).toBe(initialHp);
    store().endTurn();
    expect(store().save!.tutorial?.step).toBe('prologue_seal_outro');
    expect(store().combat).toBeNull();
  });

  it('序章战斗濒死保底：我方自动护盾回血至 30%，绝不阵亡 / 团灭 / 入碑', () => {
    store().startNewGame({ tutorial: true });
    store().completePrologueIntro();
    store().moveToNode(PROLOGUE_NODE_IDS.battle1);
    const combat = store().combat!;
    const players = combat.units.filter((unit) => unit.faction === 'player');
    for (const unit of players) {
      store().debugPatchCombatUnit(unit.unitId, { hp: 0, shield: 0 });
    }
    store().endTurn();
    const after = store().combat!;
    for (const unit of after.units.filter((candidate) => candidate.faction === 'player')) {
      expect(unit.hp).toBeGreaterThanOrEqual(1);
      expect(unit.isAtDeathsDoor).toBe(false);
    }
    expect(after.outcome).not.toBe('defeat');
    expect(store().save!.completedRunsByTier.outer).toBe(0);
    expect(store().save!.memorials ?? []).toHaveLength(0);
    for (const disciple of Object.values(store().save!.disciples)) {
      expect(disciple.status).not.toBe('dead');
    }
  });

  it('序章战斗结算绝不计阵亡：即使战斗态 hp 归零也只保底 1 血返回舆图', () => {
    store().startNewGame({ tutorial: true });
    store().completePrologueIntro();
    store().moveToNode(PROLOGUE_NODE_IDS.battle1);
    const combat = store().combat!;
    const deadUnits = combat.units.map((unit) => (
      unit.faction === 'player' ? { ...unit, hp: 0, isAtDeathsDoor: false } : unit
    ));
    useGameStore.setState({ combat: { ...combat, units: deadUnits, outcome: 'defeat' } });
    store().finishCombat();
    expect(store().settlement).toBeNull();
    expect(store().save!.activeExpedition).not.toBeNull();
    expect(store().save!.memorials ?? []).toHaveLength(0);
    expect(store().save!.completedRunsByTier.outer).toBe(0);
    expect(store().combat).toBeNull();
    for (const disciple of Object.values(store().save!.disciples)) {
      expect(disciple.status).not.toBe('dead');
      expect(disciple.hp).toBeGreaterThanOrEqual(1);
    }
  });

  it('跳过序章：直接经 buildPostPrologueSectSave(true) 回归全开五殿，经济与正常通关等价', () => {
    // 正常收束存档快照
    store().startNewGame({ tutorial: true });
    store().finishPrologueToSect(false);
    const normal = store().save!;
    const normalSnapshot = {
      turnCount: normal.turnCount,
      spiritStones: normal.spiritStones,
      completedRunsByTier: normal.completedRunsByTier,
      discipleIds: Object.keys(normal.disciples),
      discipleElements: Object.values(normal.disciples).map((disciple) => disciple.element),
      recruitPoolIds: normal.recruitPool.map((candidate) => candidate.id),
      inventoryTreasureIds: normal.inventoryTreasureIds,
      memorials: normal.memorials,
      rngSeed: normal.rngSeed,
    };

    // 跳过序章
    useGameStore.setState({ toasts: [] });
    store().startNewGame({ tutorial: true });
    expect(store().save!.tutorial?.step).toBe('prologue_intro');
    store().skipTutorial();
    const skipped = store().save!;
    expect(skipped.tutorial).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
    expect(skipped.unlockedBuildings).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(getUnlockedBuildings(skipped)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(isTutorialActive(skipped)).toBe(false);
    expect(skipped.activeExpedition).toBeNull();
    expect(store().scene).toBe('sect');
    expect(store().combat).toBeNull();
    expect(store().settlement).toBeNull();
    const toastTexts = store().toasts.map((toast) => toast.text);
    for (const id of ['meditation', 'library', 'forge', 'discipline'] as const) {
      expect(toastTexts).toContain(BUILDING_UNLOCK_TOASTS[id]);
    }
    // 跳过与正常回归在关键资产上完全一致
    expect({
      turnCount: skipped.turnCount,
      spiritStones: skipped.spiritStones,
      completedRunsByTier: skipped.completedRunsByTier,
      discipleIds: Object.keys(skipped.disciples),
      discipleElements: Object.values(skipped.disciples).map((disciple) => disciple.element),
      recruitPoolIds: skipped.recruitPool.map((candidate) => candidate.id),
      inventoryTreasureIds: skipped.inventoryTreasureIds,
      memorials: skipped.memorials,
      rngSeed: skipped.rngSeed,
    }).toEqual(normalSnapshot);
    expect(skipped.memorials).toHaveLength(1);
    expect(skipped.memorials![0].name).toBe(PROLOGUE_ANCESTOR_NAME);
    expect(skipped.inventoryTreasureIds).toEqual(['treasure_001']);
    // 完成后不再推进引导
    store().advanceTutorial();
    expect(store().save!.tutorial?.step).toBe('completed');
  });

  it('序章中点击跳过同样回归残宗全开五殿（与完成合笔同源）', () => {
    store().startNewGame({ tutorial: true });
    store().completePrologueIntro();
    store().moveToNode(PROLOGUE_NODE_IDS.battle1);
    expect(store().combat?.encounterKind).toBe('prologue_1');
    store().skipTutorial();
    const save = store().save!;
    expect(save.activeExpedition).toBeNull();
    expect(save.tutorial).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
    expect(save.unlockedBuildings).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(store().combat).toBeNull();
    expect(store().scene).toBe('sect');
    expect(Object.keys(save.disciples)).toHaveLength(3);
    expect(save.memorials).toHaveLength(1);
  });

  it('残宗前院招新：sect_recruit_disciple 招入第 4 人后推进至 completed 并提示开启画境之旅', () => {
    store().startNewGame({ tutorial: true });
    store().finishPrologueToSect(false);
    store().advanceTutorial('sect_open_courtyard');
    expect(store().save!.tutorial?.step).toBe('sect_recruit_disciple');
    const candidateId = store().save!.recruitPool[0].id;
    store().recruit(candidateId);
    const save = store().save!;
    expect(Object.keys(save.disciples)).toHaveLength(4);
    expect(save.tutorial).toEqual({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });
    expect(store().toasts.some((toast) => toast.text.includes('画境之旅'))).toBe(true);
  });
});

describe('SPEC-061：SaveService 旧·新引导步名兼容', () => {
  it('旧存档残留废弃旧步名且 active:true 时静默归一化为 completed，不锁建筑不崩档', () => {
    const legacy = createInitialSave(42);
    globalScope.localStorage = new MemoryStorage();
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacy));
    expect(loadSave()?.tutorial).toBeUndefined();

    for (const legacyStep of ['map_visit_chest', 'sect_unlock_tour', 'combat_ap_and_skills']) {
      const withLegacy: GameSave = {
        ...legacy,
        tutorial: { active: true, skipped: false, step: legacyStep as TutorialState['step'], unlockTourIndex: 2 },
      };
      globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(withLegacy));
      const loaded = loadSave();
      expect(loaded).not.toBeNull();
      expect(loaded?.tutorial).toEqual({ active: false, skipped: false, step: 'completed' });
      expect(isTutorialActive(loaded)).toBe(false);
      expect(getUnlockedBuildings(loaded)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    }

    // 新序章步名合法透传
    const withPrologue: GameSave = {
      ...legacy,
      tutorial: { active: true, skipped: false, step: 'prologue_miasma', unlockTourIndex: 0 },
    };
    writeSave(withPrologue);
    expect(loadSave()?.tutorial).toEqual(withPrologue.tutorial);

    const invalid = { ...legacy, tutorial: { active: true, skipped: false, step: 'bogus_step' } };
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(invalid));
    expect(loadSave()?.tutorial).toBeUndefined();

    const malformed = { ...legacy, tutorial: 'oops' };
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(malformed));
    expect(loadSave()?.tutorial).toBeUndefined();
  });
});

describe('SPEC-061：序章免扎营分食判定', () => {
  it('序章线性画卷连续踏入 3 个新节点不触发 FOOD_CHECK；同配置非教学局第 3 节点触发饿肚子', () => {
    const base = createInitialSave(2024, { tutorial: true });
    const exp = base.activeExpedition!;
    let state = { expedition: exp, disciples: base.disciples, rngState: base.rngSeed };
    const events: { type: string; label?: string }[] = [];
    for (const nodeId of [PROLOGUE_NODE_IDS.battle1, PROLOGUE_NODE_IDS.miasma, PROLOGUE_NODE_IDS.daoheart]) {
      const moved = moveToMapNode(state.expedition, state.disciples, nodeId, state.rngState);
      events.push(...moved.events);
      state = { expedition: moved.nextState.expedition, disciples: moved.nextState.disciples, rngState: moved.rngState };
    }
    expect(state.expedition.unlockedNewNodeCount).toBe(3);
    expect(events.some((event) => event.type === 'FOOD_CHECK')).toBe(false);

    const plainExp = { ...exp, isTutorial: false, isPrologueFlashback: false };
    let plain: { expedition: NonNullable<GameSave['activeExpedition']>; disciples: GameSave['disciples']; rngState: number } = {
      expedition: plainExp,
      disciples: base.disciples,
      rngState: base.rngSeed,
    };
    const plainEvents: { type: string; label?: string }[] = [];
    for (const nodeId of [PROLOGUE_NODE_IDS.battle1, PROLOGUE_NODE_IDS.miasma, PROLOGUE_NODE_IDS.daoheart]) {
      const moved = moveToMapNode(plain.expedition, plain.disciples, nodeId, plain.rngState);
      plainEvents.push(...moved.events);
      plain = { expedition: moved.nextState.expedition, disciples: moved.nextState.disciples, rngState: moved.rngState };
    }
    expect(plainEvents.some((event) => event.type === 'FOOD_CHECK' && event.label === 'starved')).toBe(true);
  });
});
