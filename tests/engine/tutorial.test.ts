import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/store/useGameStore';
import { SAVE_STORAGE_KEY, clearSave, loadSave, writeSave } from '../../src/services/SaveService';
import {
  LEGACY_TUTORIAL_STEPS,
  TUTORIAL_STEP_ORDER,
  advanceTutorialState,
  completeBuildingGuide,
  createInitialTutorialState,
  enqueueBuildingGuides,
  getActiveBuildingGuide,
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
  PROLOGUE_ANCESTOR_DISCIPLE_ID,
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
import { SKILL_LIST } from '../../src/data/tables/skills.table';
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
  const shenId = PROLOGUE_ANCESTOR_DISCIPLE_ID;
  const shen = base.disciples[shenId];
  const xie = base.disciples[PROLOGUE_XIE_WUCHEN_ID];
  useGameStore.setState({
    save: {
      ...base,
      disciples: {
        ...base.disciples,
        [shenId]: { ...shen, hp: Math.max(1, Math.round(shen.maxHp * 0.75)), daoHeart: -165 },
        [PROLOGUE_XIE_WUCHEN_ID]: { ...xie, hp: xie.maxHp, daoHeart: 120 },
      },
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

/** 直接快进到序章第 3 幕问心台并踏节点开战（触发沈青崖残血/谢无尘通明入场） */
function startPrologueDaoheartCombat(): void {
  store().startNewGame({ tutorial: true });
  const base = store().save!;
  const exp = base.activeExpedition!;
  useGameStore.setState({
    save: {
      ...base,
      tutorial: { active: true, skipped: false, step: 'prologue_daoheart', unlockTourIndex: 0 },
      activeExpedition: {
        ...exp,
        currentNodeId: PROLOGUE_NODE_IDS.miasma,
        nodes: Object.fromEntries(
          Object.entries(exp.nodes).map(([id, node]) => [
            id,
            { ...node, unlocked: true, visited: id === PROLOGUE_NODE_IDS.miasma },
          ]),
        ),
      },
    },
  });
  store().moveToNode(PROLOGUE_NODE_IDS.daoheart);
  expect(store().combat?.encounterKind).toBe('prologue_3');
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
    expect(xie.level).toBe(6);
    expect(shen?.level).toBe(6);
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
    expect(normal.tutorial).toEqual({
      active: true,
      skipped: false,
      step: 'sect_open_courtyard',
      unlockTourIndex: 0,
      pendingBuildingGuides: [],
      guidedBuildings: [],
    });
    expect(skipped.unlockedBuildings).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(skipped.tutorial).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
    expect(PROLOGUE_INTRO_LINES).toHaveLength(4);
    expect(PROLOGUE_SEAL_OUTRO_LINES).toHaveLength(3);
  });
});

describe('SPEC-061：序章三幕敌人阵容与专属名牌', () => {
  it('prologue_1 腐木傀儡 + 赤尾炎狐；prologue_3 腐木傀儡 + 蚀心妖鸦；prologue_boss 画影 + 蚀心妖鸦', () => {
    const p1 = buildEncounter('prologue_1', 12345, 'outer');
    expect(p1.nextState.map((unit) => unit.sourceId)).toEqual(['monster_rotten_wood_puppet', 'monster_crimson_tail_fox']);
    expect(PROLOGUE_1_HP_MULS).toEqual([1.4, 1.5]);
    expect(p1.nextState.map((unit) => unit.maxHp)).toEqual([224, 173]);
    expect(p1.nextState.every((unit) => !unit.isPrologueShadow && unit.displayNameOverride === undefined)).toBe(true);

    const p3 = buildEncounter('prologue_3', 12345, 'outer');
    expect(p3.nextState.map((unit) => unit.sourceId)).toEqual(['monster_rotten_wood_puppet', 'monster_heart_corrupt_crow']);
    expect(p3.nextState.map((unit) => unit.position)).toEqual([1, 2]);
    expect(PROLOGUE_3_HP_MULS).toEqual([1.8, 2.2]);
    expect(p3.nextState.map((unit) => unit.maxHp)).toEqual([288, 209]);

    const boss = buildEncounter('prologue_boss', 12345, 'outer');
    expect(boss.nextState.map((unit) => unit.sourceId)).toEqual(['monster_stone_smash_ape', 'monster_heart_corrupt_crow']);
    expect(PROLOGUE_BOSS_HP_MULS).toEqual([2.2, 1.4]);
    expect(boss.nextState.map((unit) => unit.maxHp)).toEqual([1364, 133]);
    expect(boss.nextState[0].displayNameOverride).toBe(PROLOGUE_BOSS_DISPLAY_NAME);
    expect(boss.nextState[0].displayNameOverride).toBe('无相天魔');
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

    // 第 3 幕：问心（沈青崖残血 14% 道心 -90，谢无尘满血道心 120 通明入场）
    expect(store().save!.disciples[PROLOGUE_XIE_WUCHEN_ID].daoHeart).toBe(100);
    store().moveToNode(PROLOGUE_NODE_IDS.daoheart);
    save = store().save!;
    expect(store().combat?.encounterKind).toBe('prologue_3');
    expect(save.tutorial?.step).toBe('prologue_daoheart');
    const shenDaoSave = save.disciples[PROLOGUE_ANCESTOR_DISCIPLE_ID];
    expect(shenDaoSave.daoHeart).toBe(-90);
    expect(shenDaoSave.hp).toBe(Math.max(20, Math.round(shenDaoSave.maxHp * 0.14)));
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].hp).toBe(save.disciples[PROLOGUE_XIE_WUCHEN_ID].maxHp);
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].daoHeart).toBe(120);
    const xieUnit = store().combat!.units.find((unit) => unit.sourceId === PROLOGUE_XIE_WUCHEN_ID);
    const shenUnit = store().combat!.units.find((unit) => unit.sourceId === PROLOGUE_ANCESTOR_DISCIPLE_ID);
    expect(xieUnit).toBeDefined();
    expect(xieUnit?.lockedEnlightenmentId).not.toBeNull();
    // 首回合敌方先手：凄厉魔音 -20 → 沈青崖 -110 蒙尘；藤蔓重击由谢无尘护道替挡（消耗 1 次；沈青崖保持入场残血且无护盾，谢无尘实际掉血）
    expect(shenUnit?.daoHeart).toBe(-110);
    expect(shenUnit?.hp).toBe(shenDaoSave.hp);
    expect(shenUnit?.shield).toBe(0);
    expect(xieUnit?.daoHeart).toBe(100);
    expect(xieUnit?.autonomousTriggersLeft).toBe(1);
    expect(xieUnit!.hp).toBeLessThan(xieUnit!.maxHp);
    forceVictoryAndFinish();
    expect(store().save!.activeExpedition?.nodes[PROLOGUE_NODE_IDS.sealBoss].unlocked).toBe(true);

    // 第 4 幕：封魔（沈青崖 75% 血道心 -165，谢无尘满血道心 120；画影先手压至 -200 并具象心魔）
    store().moveToNode(PROLOGUE_NODE_IDS.sealBoss);
    save = store().save!;
    expect(store().combat?.encounterKind).toBe('prologue_boss');
    expect(save.tutorial?.step).toBe('prologue_seal_boss');
    const shenBossSave = save.disciples[PROLOGUE_ANCESTOR_DISCIPLE_ID];
    expect(shenBossSave.daoHeart).toBe(-165);
    expect(shenBossSave.hp).toBe(Math.max(1, Math.round(shenBossSave.maxHp * 0.75)));
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].hp).toBe(save.disciples[PROLOGUE_XIE_WUCHEN_ID].maxHp);
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].daoHeart).toBe(120);
    const bossUnit = store().combat!.units.find((unit) => unit.isPrologueShadow);
    expect(bossUnit?.displayNameOverride).toBe('无相天魔');
    expect(bossUnit?.faction).toBe('enemy');
    const shenBossUnit = store().combat!.units.find((unit) => unit.sourceId === PROLOGUE_ANCESTOR_DISCIPLE_ID);
    expect(shenBossUnit?.daoHeart).toBe(-200);
    expect(shenBossUnit?.hasSpawnedHeartDemon).toBe(true);
    const demonUnit = store().combat!.units.find((unit) => unit.isHeartDemonProjection);
    expect(demonUnit).toBeDefined();
    expect(demonUnit?.position).toBe(3);
    expect(demonUnit?.obsessionId).toBe('love_trial');
    expect(demonUnit?.projectionOwnerUnitId).toBe(shenBossUnit?.unitId);
    forceVictoryAndFinish();
    expect(store().save!.tutorial?.step).toBe('prologue_seal_outro');
    expect(store().save!.activeExpedition).not.toBeNull();

    // 合笔落印读完 → 回归三百年后残宗初始状态
    store().finishPrologueToSect(false);
    save = store().save!;
    expect(save.activeExpedition).toBeNull();
    expect(save.tutorial).toEqual({
      active: true,
      skipped: false,
      step: 'sect_open_courtyard',
      unlockTourIndex: 0,
      pendingBuildingGuides: [],
      guidedBuildings: [],
    });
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
    expect(save.tutorial).toMatchObject({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });
    expect(save.tutorial?.pendingBuildingGuides?.[0]).toBe('courtyard');
    expect(save.tutorial?.guidedBuildings).toEqual([]);
    expect(isTutorialActive(save)).toBe(false);
    expect(store().toasts.some((toast) => toast.text.includes('画境之旅'))).toBe(true);
  });

  it('封魔战合笔：未斩心魔前画影锁血 36%；须先斩心魔再压画影 ≤ 35% 才收尾', () => {
    startPrologueBossCombat();
    const combat = store().combat!;
    const boss = combat.units.find((unit) => unit.isPrologueShadow)!;
    const demon = combat.units.find((unit) => unit.isHeartDemonProjection)!;
    expect(demon).toBeDefined();
    expect(demon.position).toBe(3);
    expect(boss.hp).toBeGreaterThan(Math.ceil(boss.maxHp * 0.36));

    // 心魔未斩：即使把画影打到 0 血也锁在 36%，绝不提前合笔
    store().debugPatchCombatUnit(boss.unitId, { hp: 0 });
    store().endTurn();
    let after = store().combat!;
    expect(after).not.toBeNull();
    const lockedBoss = after.units.find((unit) => unit.isPrologueShadow)!;
    expect(lockedBoss.hp).toBe(Math.ceil(lockedBoss.maxHp * 0.36));
    expect(store().save!.tutorial?.step).toBe('prologue_seal_boss');
    expect(after.outcome).toBe('ongoing');

    // 斩灭心魔但画影仍 > 35%：仍不合笔
    const demonNow = after.units.find((unit) => unit.isHeartDemonProjection)!;
    store().debugPatchCombatUnit(demonNow.unitId, { hp: 0 });
    store().endTurn();
    expect(store().combat).not.toBeNull();
    expect(store().save!.tutorial?.step).toBe('prologue_seal_boss');

    // 压画影至 ≤ 35%：立即合笔落印
    const bossNow = store().combat!.units.find((unit) => unit.isPrologueShadow)!;
    store().debugPatchCombatUnit(bossNow.unitId, { hp: Math.floor(bossNow.maxHp * 0.35) });
    store().endTurn();
    expect(store().save!.tutorial?.step).toBe('prologue_seal_outro');
    expect(store().combat).toBeNull();
    expect(store().save!.activeExpedition?.nodes[PROLOGUE_NODE_IDS.sealBoss].cleared).toBe(true);
    expect(store().settlement).toBeNull();
    expect(store().save!.completedRunsByTier.outer).toBe(0);
  });

  it('封魔战开场脚本：画影先手压沈青崖至 -200 并具象【心魔·情劫】，谢无尘保底不碎', () => {
    startPrologueBossCombat();
    const combat = store().combat!;
    const shen = combat.units.find((unit) => unit.sourceId === PROLOGUE_ANCESTOR_DISCIPLE_ID)!;
    const xie = combat.units.find((unit) => unit.sourceId === PROLOGUE_XIE_WUCHEN_ID)!;
    const demon = combat.units.find((unit) => unit.isHeartDemonProjection)!;
    expect(shen.daoHeart).toBe(-200);
    expect(shen.hasSpawnedHeartDemon).toBe(true);
    expect(xie.daoHeart).toBe(75);
    expect(xie.daoHeart).toBeGreaterThan(-200);
    expect(xie.hp).toBeGreaterThan(0);
    expect(demon.faction).toBe('enemy');
    expect(demon.position).toBe(3);
    expect(demon.obsessionId).toBe('love_trial');
    expect(demon.sourceId).toBe(PROLOGUE_ANCESTOR_DISCIPLE_ID);
    // 行动权已交给玩家先手反击
    const active = combat.units.find((unit) => unit.unitId === combat.activeUnitId)!;
    expect(active.faction).toBe('player');
    // 连续结束回合也不会判负 / 阵亡；沈青崖不再重复具象第二只心魔
    store().endTurn();
    store().endTurn();
    const after = store().combat!;
    if (after) {
      expect(after.outcome).not.toBe('defeat');
      expect(after.units.filter((unit) => unit.isHeartDemonProjection)).toHaveLength(1);
      for (const unit of after.units.filter((candidate) => candidate.faction === 'player')) {
        expect(unit.hp).toBeGreaterThanOrEqual(1);
        expect(unit.daoHeart).toBeGreaterThanOrEqual(-200);
      }
    }
    expect(store().save!.memorials ?? []).toHaveLength(0);
    expect(store().save!.completedRunsByTier.outer).toBe(0);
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
    expect(save.tutorial).toMatchObject({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });
    expect(save.tutorial?.pendingBuildingGuides?.[0]).toBe('courtyard');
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

describe('SPEC-062：问心幕先手蒙尘 + 100% 护道替挡脚本', () => {
  beforeEach(freshBeforeEach);

  it('开局即敌方先手：妖鸦凄厉魔音令沈青崖 -110 蒙尘，傀儡藤蔓重击由谢无尘护道替挡（无盾替承、消耗 1 次）', () => {
    startPrologueDaoheartCombat();
    const combat = store().combat!;
    const shen = combat.units.find((unit) => unit.sourceId === PROLOGUE_ANCESTOR_DISCIPLE_ID)!;
    const xie = combat.units.find((unit) => unit.sourceId === PROLOGUE_XIE_WUCHEN_ID)!;
    expect(shen.daoHeart).toBe(-110);
    expect(shen.daoHeart).toBeLessThanOrEqual(-100);
    // 沈青崖保持入场残血且不获得护盾；谢无尘直接承伤掉血并保留 1 次自主触发
    const shenSaveHp = store().save!.disciples[PROLOGUE_ANCESTOR_DISCIPLE_ID].hp;
    expect(shen.hp).toBe(shenSaveHp);
    expect(shen.hp).toBeGreaterThan(0);
    expect(shen.shield).toBe(0);
    expect(shen.isAtDeathsDoor).toBe(false);
    expect(xie.daoHeart).toBe(100);
    expect(xie.autonomousTriggersLeft).toBe(1);
    expect(xie.hp).toBeLessThan(xie.maxHp);
    expect(xie.hp).toBeGreaterThanOrEqual(1);
    // 战斗单位面板与存档入场数值：沈青崖残血 -90，谢无尘满血 120
    const save = store().save!;
    expect(save.disciples[PROLOGUE_ANCESTOR_DISCIPLE_ID].daoHeart).toBe(-90);
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].daoHeart).toBe(120);
    const active = combat.units.find((unit) => unit.unitId === combat.activeUnitId)!;
    expect(active.faction).toBe('player');
    // 玩家连续结束回合：绝不判负、沈青崖绝不再死
    for (let turn = 0; turn < 3; turn += 1) {
      if (!store().combat) break;
      store().endTurn();
      const after = store().combat;
      if (after) {
        expect(after.outcome).not.toBe('defeat');
        for (const unit of after.units.filter((candidate) => candidate.faction === 'player')) {
          expect(unit.hp).toBeGreaterThanOrEqual(1);
        }
      }
    }
    expect(store().save!.completedRunsByTier.outer).toBe(0);
    expect(store().save!.memorials ?? []).toHaveLength(0);
  });
});

describe('SPEC-062：五殿随殿开随殿教引导队列', () => {
  it('纯函数：入队去重、完成移出并记入 guided、skipped 不入队、仅 completed 步激活', () => {
    expect(getActiveBuildingGuide(null)).toBeNull();
    expect(getActiveBuildingGuide({})).toBeNull();
    const completed: TutorialState = {
      active: false,
      skipped: false,
      step: 'completed',
      pendingBuildingGuides: [],
      guidedBuildings: [],
    };
    expect(getActiveBuildingGuide({ tutorial: completed })).toBeNull();
    const enqueued = enqueueBuildingGuides(completed, ['meditation', 'library', 'meditation'])!;
    expect(enqueued.pendingBuildingGuides).toEqual(['meditation', 'library']);
    expect(enqueued.guidedBuildings).toEqual([]);
    expect(getActiveBuildingGuide({ tutorial: enqueued })).toBe('meditation');
    const more = enqueueBuildingGuides(enqueued, ['library', 'forge'])!;
    expect(more.pendingBuildingGuides).toEqual(['meditation', 'library', 'forge']);

    const done = completeBuildingGuide(enqueued, 'meditation')!;
    expect(done.pendingBuildingGuides).toEqual(['library']);
    expect(done.guidedBuildings).toEqual(['meditation']);
    expect(getActiveBuildingGuide({ tutorial: done })).toBe('library');
    // 已完成殿堂不重复入队；重复完成幂等
    expect(enqueueBuildingGuides(done, ['meditation'])!.pendingBuildingGuides).toEqual(['library']);
    expect(completeBuildingGuide(done, 'meditation')).toBe(done);

    const skipped = skipTutorialState();
    expect(enqueueBuildingGuides(skipped, ['meditation'])).toBe(skipped);
    expect(getActiveBuildingGuide({ tutorial: { ...completed, skipped: true, pendingBuildingGuides: ['meditation'] } })).toBeNull();
    // 序章与前院两步未完成前不抢焦点；旧存档缺省队列返回 null
    expect(getActiveBuildingGuide({
      tutorial: { active: true, skipped: false, step: 'sect_open_courtyard', pendingBuildingGuides: ['meditation'] },
    })).toBeNull();
    expect(getActiveBuildingGuide({ tutorial: { active: false, skipped: false, step: 'completed' } })).toBeNull();

    // 弹窗打开态：若当前打开的是另一座殿宇弹窗，隐藏其余殿宇牌匾引导；若打开的是排队中的殿宇，立即返回该殿引导
    const multi = enqueueBuildingGuides(completed, ['meditation', 'library', 'forge'])!;
    expect(getActiveBuildingGuide({ tutorial: multi }, 'courtyard')).toBeNull();
    expect(getActiveBuildingGuide({ tutorial: multi }, 'forge')).toBe('forge');
    expect(getActiveBuildingGuide({ tutorial: multi }, null)).toBe('meditation');
  });

  it('Store：前院招新结束后入队 courtyard；完成引导入 guided；skipTutorial 清空队列', () => {
    store().startNewGame({ tutorial: true });
    store().finishPrologueToSect(false);
    expect(getActiveBuildingGuide(store().save)).toBeNull();
    store().advanceTutorial('sect_open_courtyard');
    store().recruit(store().save!.recruitPool[0].id);
    let save = store().save!;
    expect(save.tutorial?.step).toBe('completed');
    expect(save.tutorial?.pendingBuildingGuides?.[0]).toBe('courtyard');
    expect(save.tutorial?.guidedBuildings).toEqual([]);
    expect(getActiveBuildingGuide(save)).toBe('courtyard');

    store().completeBuildingGuide('courtyard');
    save = store().save!;
    expect(save.tutorial?.pendingBuildingGuides).not.toContain('courtyard');
    expect(save.tutorial?.guidedBuildings).toContain('courtyard');
    // 跳过引导清空排队
    const withPending: GameSave = {
      ...save,
      tutorial: { ...save.tutorial!, pendingBuildingGuides: ['meditation', 'library'], guidedBuildings: [] },
    };
    useGameStore.setState({ save: withPending });
    store().skipTutorial();
    expect(store().save!.tutorial).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
    expect(store().save!.tutorial?.pendingBuildingGuides).toBeUndefined();
  });

  it('Store：痛点解锁自动入队；静心观/藏经阁/炼器坊/戒律院实操成功自动完成对应引导', () => {
    // 构造：残宗 4 弟子、已开前院、completed 引导队列为空；轮次 1 灵石 5000 使静心观可解锁
    store().startNewGame({ tutorial: true });
    store().finishPrologueToSect(false);
    store().advanceTutorial('sect_open_courtyard');
    store().recruit(store().save!.recruitPool[0].id);
    store().completeBuildingGuide('courtyard');
    const base = store().save!;
    const ids = Object.keys(base.disciples);
    const plainDisciples = Object.fromEntries(
      ids.map((id) => [id, { ...base.disciples[id], status: 'idle' as const, level: 1, daoHeart: 0, negativeTraits: [] as typeof base.disciples[string]['negativeTraits'] }]),
    );
    let crafted: GameSave = {
      ...base,
      turnCount: 1,
      spiritStones: 5000,
      unlockedBuildings: ['courtyard'],
      disciples: plainDisciples,
      recruitPool: base.recruitPool.slice(1).map((candidate) => ({ ...candidate, level: 1, negativeTraits: [] })),
      tutorial: { active: false, skipped: false, step: 'completed', unlockTourIndex: 4, pendingBuildingGuides: [], guidedBuildings: ['courtyard'] },
    };
    // 再招 1 人触发 syncUnlockedBuildings：轮次 1 灵石充足 → 静心观/藏经阁/炼器坊入队
    useGameStore.setState({ save: crafted });
    store().recruit(crafted.recruitPool[0].id);
    let save = store().save!;
    expect(save.tutorial?.pendingBuildingGuides).toEqual(['meditation', 'library', 'forge']);
    expect(getActiveBuildingGuide(save)).toBe('meditation');

    const [dMed, dLib, dForge, dDisc] = Object.keys(save.disciples);
    // 静心观：安排打坐成功 → 自动完成 meditation
    store().assignMeditation(dMed, 'sit', 0);
    save = store().save!;
    expect(save.tutorial?.guidedBuildings).toContain('meditation');
    expect(save.tutorial?.pendingBuildingGuides).not.toContain('meditation');
    expect(getActiveBuildingGuide(save)).toBe('library');

    // 藏经阁：学习本系未学技能成功 → 自动完成 library
    const libDisciple = save.disciples[dLib];
    const learnable = SKILL_LIST.find((skill) => skill.element === libDisciple.element && !libDisciple.learnedSkillIds.includes(skill.id))!;
    expect(learnable).toBeDefined();
    store().learnSkill(dLib, learnable.id);
    save = store().save!;
    expect(save.tutorial?.guidedBuildings).toContain('library');
    expect(getActiveBuildingGuide(save)).toBe('forge');

    // 炼器坊：淬炼灵力成功 → 自动完成 forge
    store().forgeDisciple(dForge, 'spirit');
    save = store().save!;
    expect(save.tutorial?.guidedBuildings).toContain('forge');
    expect(save.tutorial?.pendingBuildingGuides).toEqual([]);
    expect(getActiveBuildingGuide(save)).toBeNull();

    // 戒律院：注入负面性格后消除成功 → 自动完成 discipline
    const discWithTrait: GameSave = {
      ...save,
      disciples: {
        ...save.disciples,
        [dDisc]: {
          ...save.disciples[dDisc],
          negativeTraits: [{ id: 'neg_001', locked: false }],
        },
      },
      tutorial: { ...save.tutorial!, pendingBuildingGuides: ['discipline'] },
    };
    useGameStore.setState({ save: discWithTrait });
    store().assignDiscipline(dDisc, 'remove', 'negative', 'neg_001', 0);
    save = store().save!;
    expect(save.tutorial?.guidedBuildings).toContain('discipline');
    expect(save.tutorial?.pendingBuildingGuides).toEqual([]);
  });
});

describe('SPEC-065：序章执念、墨障显式锁与首局 Toast', () => {
  beforeEach(freshBeforeEach);

  it('沈青崖主执念改为情劫（初始单位与先贤碑文同步）；教学开局不弹「宗门新立」Toast', () => {
    const initial = createPrologueInitialSave();
    expect(initial.disciples[PROLOGUE_ANCESTOR_DISCIPLE_ID].obsessionId).toBe('love_trial');
    expect(initial.disciples[PROLOGUE_XIE_WUCHEN_ID].obsessionId).toBe('bloodlust');
    const sectSave = buildPostPrologueSectSave(20261212, { skipped: false });
    expect(sectSave.memorials?.[0].obsessionId).toBe('love_trial');

    store().startNewGame({ tutorial: true });
    expect(store().toasts.some((toast) => toast.text.includes('宗门新立'))).toBe(false);
    expect(store().save!.tutorial?.step).toBe('prologue_intro');
    store().startNewGame();
    expect(store().toasts.some((toast) => toast.text.includes('宗门新立'))).toBe(true);
  });

  it('踏入 pro_miasma 后显式保持 pro_daoheart.unlocked = false，点用破障珠清障才解锁问心', () => {
    store().startNewGame({ tutorial: true });
    const base = store().save!;
    const exp = base.activeExpedition!;
    const crafted: GameSave = {
      ...base,
      tutorial: { active: true, skipped: false, step: 'prologue_battle_1', unlockTourIndex: 0 },
      activeExpedition: {
        ...exp,
        currentNodeId: PROLOGUE_NODE_IDS.battle1,
        nodes: {
          ...exp.nodes,
          [PROLOGUE_NODE_IDS.battle1]: {
            ...exp.nodes[PROLOGUE_NODE_IDS.battle1],
            visited: true,
            unlocked: true,
            cleared: true,
          },
          [PROLOGUE_NODE_IDS.miasma]: {
            ...exp.nodes[PROLOGUE_NODE_IDS.miasma],
            unlocked: true,
          },
          // 人为让问心节点提前处于解锁态，验证踏入墨障会显式重新锁住
          [PROLOGUE_NODE_IDS.daoheart]: {
            ...exp.nodes[PROLOGUE_NODE_IDS.daoheart],
            unlocked: true,
            revealed: true,
          },
        },
      },
    };
    useGameStore.setState({ save: crafted, scene: 'expedition_map' });
    store().moveToNode(PROLOGUE_NODE_IDS.miasma);
    let save = store().save!;
    expect(save.activeExpedition?.currentNodeId).toBe(PROLOGUE_NODE_IDS.miasma);
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.daoheart].unlocked).toBe(false);
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.miasma].cleared).toBe(false);
    expect(save.activeExpedition?.backpack.some((slot) => slot.itemId === 'ward_orb' && slot.quantity >= 1)).toBe(true);

    // 未清障不可强闯问心
    store().moveToNode(PROLOGUE_NODE_IDS.daoheart);
    expect(store().save!.activeExpedition?.currentNodeId).toBe(PROLOGUE_NODE_IDS.miasma);
    expect(store().save!.tutorial?.step).toBe('prologue_miasma');

    store().useWardOrbNow();
    save = store().save!;
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.miasma].cleared).toBe(true);
    expect(save.activeExpedition?.nodes[PROLOGUE_NODE_IDS.daoheart].unlocked).toBe(true);
    expect(save.tutorial?.step).toBe('prologue_daoheart');
  });

  it('序章墨障防软锁：行囊中破障珠不可丢弃；若旧存档停在墨障且无珠则自动自愈清障', () => {
    store().startNewGame({ tutorial: true });
    const base = store().save!;
    const exp = base.activeExpedition!;
    const atMiasmaWithOrb: GameSave = {
      ...base,
      tutorial: { active: true, skipped: false, step: 'prologue_miasma', unlockTourIndex: 0 },
      activeExpedition: {
        ...exp,
        currentNodeId: PROLOGUE_NODE_IDS.miasma,
        miasma: 60,
        backpack: [{ itemId: 'ward_orb', kind: 'ward_orb', quantity: 1 }],
        nodes: {
          ...exp.nodes,
          [PROLOGUE_NODE_IDS.battle1]: { ...exp.nodes[PROLOGUE_NODE_IDS.battle1], visited: true, unlocked: true, cleared: true },
          [PROLOGUE_NODE_IDS.miasma]: { ...exp.nodes[PROLOGUE_NODE_IDS.miasma], visited: true, unlocked: true, cleared: false },
          [PROLOGUE_NODE_IDS.daoheart]: { ...exp.nodes[PROLOGUE_NODE_IDS.daoheart], unlocked: false },
        },
      },
    };
    useGameStore.setState({ save: atMiasmaWithOrb, scene: 'expedition_map' });
    store().discardSlot(0);
    expect(store().save!.activeExpedition?.backpack).toHaveLength(1);
    expect(store().toasts.some((toast) => toast.text.includes('序章破障珠不可丢弃'))).toBe(true);

    // 模拟已被旧版本丢弃破障珠卡死的存档：useWardOrbNow 自动补珠并清障解锁问心
    const softlocked: GameSave = {
      ...atMiasmaWithOrb,
      activeExpedition: { ...atMiasmaWithOrb.activeExpedition!, backpack: [] },
    };
    useGameStore.setState({ save: softlocked, scene: 'expedition_map' });
    store().useWardOrbNow();
    const healed = store().save!;
    expect(healed.activeExpedition?.miasma).toBe(35);
    expect(healed.activeExpedition?.nodes[PROLOGUE_NODE_IDS.miasma].cleared).toBe(true);
    expect(healed.activeExpedition?.nodes[PROLOGUE_NODE_IDS.daoheart].unlocked).toBe(true);
    expect(healed.tutorial?.step).toBe('prologue_daoheart');
  });
});
