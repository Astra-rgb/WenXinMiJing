import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/store/useGameStore';
import { SAVE_STORAGE_KEY, clearSave, loadSave, writeSave } from '../../src/services/SaveService';
import {
  TUTORIAL_STEP_ORDER,
  advanceTutorialState,
  advanceUnlockTourState,
  createInitialTutorialState,
  getUnlockedBuildings,
  isTutorialActive,
  isTutorialPreUnlock,
  nextTutorialStep,
  setTutorialStateStep,
  skipTutorialState,
} from '../../src/modules/tutorial/TutorialSystem';
import { TUTORIAL_NODE_IDS, generateTutorialMap } from '../../src/modules/expedition/MapGenerator';
import { buildEncounter, TUTORIAL_BOSS_HP_MULS } from '../../src/modules/enemies/EncounterBuilder';
import { createCombatState } from '../../src/modules/combat/CombatEngine';
import { createInitialSave, startExpedition } from '../../src/modules/sect/SectManager';
import { settleExpedition } from '../../src/modules/sect/SettlementService';
import { moveToMapNode, resolveChestChoice, syncCombatOutcomeWithLoot } from '../../src/modules/expedition/NodeEventResolver';
import type { CombatState, CombatUnit } from '../../src/core/types/common.types';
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
    save: null,
  });
}

function tutorialSaveWithExpedition(seed = 20261212): { save: GameSave; partyIds: string[] } {
  const base = createInitialSave(seed, { tutorial: true });
  const partyIds = Object.keys(base.disciples);
  const started = startExpedition(base, 'outer', partyIds, [], 'battle_hardened', { isTutorial: true });
  expect(started.ok).toBe(true);
  return { save: started.nextSave, partyIds };
}

const mkUnit = (
  unitId: string,
  sourceId: string,
  faction: 'player' | 'enemy',
  position: 1 | 2 | 3 | 4,
): CombatUnit => ({
  unitId,
  sourceId,
  faction,
  originalFaction: faction,
  position,
  element: 'metal',
  spiritRootValue: 50,
  hp: faction === 'player' ? 100 : 0,
  maxHp: 100,
  deathDoorResist: 65,
  shield: 0,
  isAtDeathsDoor: false,
  ap: 7,
  maxAp: 7,
  skillCooldowns: {},
  potionCooldowns: {},
  daoHeart: 0,
  lockedEnlightenmentId: null,
  hasTriggeredDustyChain: false,
  hasTriggeredBrokenChain: false,
  scarecrowUsedInRun: false,
  statuses: [],
});

describe('SPEC-048：新手引导状态机与建筑解锁判定', () => {
  it('TutorialSystem 纯函数：初始状态、步进、显式设步、解锁巡礼与跳过', () => {
    expect(TUTORIAL_STEP_ORDER[0]).toBe('sect_open_courtyard');
    expect(TUTORIAL_STEP_ORDER[TUTORIAL_STEP_ORDER.length - 1]).toBe('completed');
    expect(TUTORIAL_STEP_ORDER).toHaveLength(15);

    const initial = createInitialTutorialState();
    expect(initial).toEqual({ active: true, skipped: false, step: 'sect_open_courtyard', unlockTourIndex: 0 });
    expect(nextTutorialStep('sect_open_courtyard')).toBe('sect_recruit_disciple');
    expect(nextTutorialStep('combat_cast_skill')).toBe('sect_unlock_tour');
    expect(nextTutorialStep('sect_unlock_tour')).toBe('completed');
    expect(nextTutorialStep('completed')).toBe('completed');

    expect(isTutorialActive(undefined)).toBe(false);
    expect(isTutorialActive({ tutorial: initial })).toBe(true);
    expect(isTutorialPreUnlock({ tutorial: initial })).toBe(true);
    expect(getUnlockedBuildings({ tutorial: initial })).toEqual(['courtyard']);

    const unlockedStep = setTutorialStateStep(initial, 'sect_unlock_tour');
    expect(unlockedStep?.step).toBe('sect_unlock_tour');
    expect(isTutorialActive({ tutorial: unlockedStep })).toBe(true);
    expect(isTutorialPreUnlock({ tutorial: unlockedStep })).toBe(false);
    expect(getUnlockedBuildings({ tutorial: unlockedStep })).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(getUnlockedBuildings(undefined)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(getUnlockedBuildings({ tutorial: skipTutorialState() })).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);

    expect(advanceTutorialState(undefined)).toBeUndefined();
    const unchanged = advanceTutorialState(initial, 'sect_inspect_disciple');
    expect(unchanged).toBe(initial);
    expect(advanceTutorialState(initial, 'sect_open_courtyard')?.step).toBe('sect_recruit_disciple');
    expect(advanceTutorialState(initial)?.step).toBe('sect_recruit_disciple');
    const completed = skipTutorialState();
    expect(advanceTutorialState(completed)?.step).toBe('completed');

    expect(setTutorialStateStep(undefined, 'map_overview')).toBeUndefined();
    expect(setTutorialStateStep(initial, 'sect_unlock_tour', 2)).toEqual({
      active: true,
      skipped: false,
      step: 'sect_unlock_tour',
      unlockTourIndex: 2,
    });

    expect(advanceUnlockTourState(undefined)).toBeUndefined();
    const t1 = advanceUnlockTourState(initial);
    expect(t1?.unlockTourIndex).toBe(1);
    const t2 = advanceUnlockTourState(t1);
    expect(t2?.unlockTourIndex).toBe(2);
    const t3 = advanceUnlockTourState(t2);
    expect(t3?.unlockTourIndex).toBe(3);
    const done = advanceUnlockTourState(t3);
    expect(done).toEqual({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });
    expect(isTutorialActive({ tutorial: done })).toBe(false);

    expect(skipTutorialState()).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
  });
});

describe('SPEC-048：教学初始存档与单线序章地图', () => {
  it('createInitialSave 无参保持 4 名弟子且无 tutorial 字段；教学模式 3 名金/水/火弟子 + 土系前排', () => {
    const legacy = createInitialSave(2024);
    expect(Object.keys(legacy.disciples)).toHaveLength(4);
    expect('tutorial' in legacy).toBe(false);
    expect(Object.values(legacy.disciples).map((disciple) => disciple.element)).toEqual(['metal', 'wood', 'water', 'fire']);

    const tutorial = createInitialSave(2024, { tutorial: true });
    expect(Object.keys(tutorial.disciples)).toHaveLength(3);
    expect(Object.values(tutorial.disciples).map((disciple) => disciple.element)).toEqual(['metal', 'water', 'fire']);
    expect(tutorial.tutorial).toEqual({ active: true, skipped: false, step: 'sect_open_courtyard', unlockTourIndex: 0 });
    expect(tutorial.recruitPool).toHaveLength(3);
    expect(tutorial.recruitPool[0].element).toBe('earth');
    expect(tutorial.recruitPool[0].spiritRootValue).toBeGreaterThan(0);
    expect(tutorial.recruitPool.map((disciple) => disciple.element)).toEqual(['earth', 'metal', 'wood']);
    // 首名弟子同样带玄阶保底选项创建（避免随机落入空值）
    expect(Object.values(tutorial.disciples)[0].spiritRootValue).toBeGreaterThan(0);
  });

  it('generateTutorialMap 生成严格单线 5 节点（层 0..4、lane 1、revealed）', () => {
    const map = generateTutorialMap();
    expect(Object.keys(map)).toEqual(['n0', 'tut_chest', 'tut_shop', 'tut_camp', 'tut_boss']);
    expect(TUTORIAL_NODE_IDS).toEqual({ start: 'n0', chest: 'tut_chest', shop: 'tut_shop', camp: 'tut_camp', boss: 'tut_boss' });
    expect(map.n0).toMatchObject({ layer: 0, lane: 1, type: 'start', nextIds: ['tut_chest'], visited: true, unlocked: true, revealed: true });
    expect(map.tut_chest).toMatchObject({ layer: 1, lane: 1, type: 'chest', nextIds: ['tut_shop'], visited: false, unlocked: true, revealed: true });
    expect(map.tut_shop).toMatchObject({ layer: 2, lane: 1, type: 'shop', nextIds: ['tut_camp'], visited: false, unlocked: false, revealed: true });
    expect(map.tut_camp).toMatchObject({ layer: 3, lane: 1, type: 'camp', nextIds: ['tut_boss'], visited: false, unlocked: false, revealed: true });
    expect(map.tut_boss).toMatchObject({ layer: 4, lane: 1, type: 'elite', nextIds: [], visited: false, unlocked: false, revealed: true });
    for (const node of Object.values(map)) expect(node.cleared).toBe(false);
  });

  it('startExpedition 教学选项：单线地图、miasma 15、clearRewardStones 300 与 isTutorial 标记', () => {
    const { save } = tutorialSaveWithExpedition();
    const expedition = save.activeExpedition!;
    expect(expedition.isTutorial).toBe(true);
    expect(expedition.objectiveType).toBe('slay_elite');
    expect(expedition.objectiveRewardTreasureId).toBeUndefined();
    expect(expedition.miasma).toBe(15);
    expect(expedition.clearRewardStones).toBe(300);
    expect(Object.keys(expedition.nodes)).toEqual(['n0', 'tut_chest', 'tut_shop', 'tut_camp', 'tut_boss']);
    expect(expedition.currentNodeId).toBe('n0');
    expect(expedition.partyOrder).toHaveLength(3);
    expect(save.completedRunsByTier.outer).toBe(0);
  });
});

describe('SPEC-048：试炼首领阵与教学宝箱免伏击', () => {
  it('buildEncounter tutorial_boss 固定三怪且按 0.75/0.7/0.7 缩放；CombatEngine 敌方攻击 ×0.85', () => {
    const built = buildEncounter('tutorial_boss', 12345, 'outer');
    expect(built.nextState.map((unit) => unit.sourceId)).toEqual([
      'monster_rotten_wood_puppet',
      'monster_crimson_tail_fox',
      'monster_heart_corrupt_crow',
    ]);
    expect(built.nextState.map((unit) => unit.position)).toEqual([1, 2, 3]);
    expect(TUTORIAL_BOSS_HP_MULS).toEqual([0.75, 0.7, 0.7]);
    expect(built.nextState.map((unit) => unit.maxHp)).toEqual([120, 81, 67]);
    expect(built.nextState.map((unit) => unit.hp)).toEqual([120, 81, 67]);

    const save = createInitialSave(2024, { tutorial: true });
    const partyIds = Object.keys(save.disciples);
    const created = createCombatState(
      partyIds.map((id) => save.disciples[id]),
      partyIds,
      'tutorial_boss',
      15,
      save.rngSeed,
      [],
      'outer',
    );
    const enemies = created.nextState.units.filter((unit) => unit.faction === 'enemy');
    expect(enemies).toHaveLength(3);
    expect(enemies.map((unit) => unit.sourceId).sort()).toEqual([
      'monster_crimson_tail_fox',
      'monster_heart_corrupt_crow',
      'monster_rotten_wood_puppet',
    ]);
    expect(created.nextState.encounterKind).toBe('tutorial_boss');
    for (const enemy of enemies) {
      const baseAtk = enemy.sourceId === 'monster_rotten_wood_puppet' ? 12 : enemy.sourceId === 'monster_crimson_tail_fox' ? 13 : 10;
      expect(created.nextState.stats[enemy.unitId].atk).toBe(Math.round(baseAtk * 0.85 * 100) / 100);
    }
  });

  it('教学宝箱稳妥与深探均不触发伏击且节点标记已清', () => {
    const { save } = tutorialSaveWithExpedition();
    const exp = save.activeExpedition!;
    const moved = moveToMapNode(exp, save.disciples, TUTORIAL_NODE_IDS.chest, save.rngSeed, { deferChestChoice: true });
    expect(moved.nextState.triggeredEncounter).toBe('none');
    expect(moved.nextState.expedition.currentNodeId).toBe(TUTORIAL_NODE_IDS.chest);
    expect(moved.nextState.expedition.nodes[TUTORIAL_NODE_IDS.chest].cleared).toBe(false);

    for (let seed = 1; seed <= 30; seed += 1) {
      for (const choice of ['safe', 'deep'] as const) {
        const result = resolveChestChoice(moved.nextState.expedition, moved.nextState.disciples, TUTORIAL_NODE_IDS.chest, choice, seed, { autoStoreItems: false });
        expect(result.nextState.triggeredEncounter).toBe('none');
        expect(result.nextState.loot.ambush).toBe(false);
        expect(result.nextState.expedition.nodes[TUTORIAL_NODE_IDS.chest].cleared).toBe(true);
        const chestEvent = result.events.find((event) => event.type === 'CHEST_OPENED');
        expect(chestEvent?.data?.ambush).toBe(false);
      }
    }

    for (let seed = 1; seed <= 10; seed += 1) {
      const direct = moveToMapNode(exp, save.disciples, TUTORIAL_NODE_IDS.chest, seed, { autoStoreItems: false });
      expect(direct.nextState.triggeredEncounter).toBe('none');
      expect(direct.nextState.expedition.nodes[TUTORIAL_NODE_IDS.chest].cleared).toBe(true);
    }
  });

  it('走入 tut_boss 触发 tutorial_boss 遭遇，试炼胜利视同终局凯旋并兼容掉落', () => {
    const { save, partyIds } = tutorialSaveWithExpedition();
    const exp = save.activeExpedition!;
    const atCamp = { ...exp, currentNodeId: TUTORIAL_NODE_IDS.camp };
    const moved = moveToMapNode(atCamp, save.disciples, TUTORIAL_NODE_IDS.boss, save.rngSeed);
    expect(moved.nextState.triggeredEncounter).toBe('tutorial_boss');

    const combat: CombatState = {
      units: [
        ...partyIds.map((id, index) => mkUnit(`player:${id}`, id, 'player', (index + 1) as 1 | 2 | 3 | 4)),
        mkUnit('enemy:monster_rotten_wood_puppet:1', 'monster_rotten_wood_puppet', 'enemy', 1),
      ],
      round: 1,
      activeUnitId: null,
      turnOrder: [],
      turnIndex: 0,
      outcome: 'victory',
      encounterKind: 'tutorial_boss',
      miasma: 15,
      droppedTreasureIds: [],
      stats: {},
      treasureByDisciple: {},
      skillLevelsByUnit: {},
      backpack: [],
    };
    const synced = syncCombatOutcomeWithLoot(
      { ...save, activeExpedition: { ...exp, currentNodeId: TUTORIAL_NODE_IDS.boss } },
      combat,
      save.rngSeed,
      { autoStoreItems: false },
    );
    expect(synced.isFinalBossVictory).toBe(true);
    expect(synced.nextSave.activeExpedition?.objectiveCompleted).toBe(true);
    expect(synced.nextSave.activeExpedition?.nodes[TUTORIAL_NODE_IDS.boss].cleared).toBe(true);
    expect(synced.loot).not.toBeNull();
    expect(synced.loot?.spiritStones).toBeGreaterThan(0);
    expect(synced.nextSave.activeExpedition?.earnedSpiritStones).toBe((synced.loot?.spiritStones ?? 0));
  });
});

describe('SPEC-048：教学局结算、跳过与旧存档兼容', () => {
  it('教学胜利：不计通关次数、全员至少 Lv.2（≥120 经验）、首位存活参战弟子道心 -25 并推进 sect_unlock_tour', () => {
    const { save, partyIds } = tutorialSaveWithExpedition();
    const exp = save.activeExpedition!;
    const boss = exp.nodes[TUTORIAL_NODE_IDS.boss];
    const settled = settleExpedition(
      {
        ...save,
        activeExpedition: { ...exp, nodes: { ...exp.nodes, [TUTORIAL_NODE_IDS.boss]: { ...boss, cleared: true } } },
      },
      'victory',
    );
    const next = settled.nextState;
    expect(next.completedRunsByTier.outer).toBe(0);
    expect(next.activeExpedition).toBeNull();
    expect(next.tutorial).toEqual({ active: true, skipped: false, step: 'sect_unlock_tour', unlockTourIndex: 0 });
    for (const id of partyIds) {
      expect(next.disciples[id].level).toBeGreaterThanOrEqual(2);
      expect(next.disciples[id].exp).toBeGreaterThanOrEqual(120);
    }
    expect(next.disciples[partyIds[0]].daoHeart).toBe(-25);
    for (const id of partyIds.slice(1)) expect(next.disciples[id].daoHeart).toBeGreaterThanOrEqual(0);
  });

  it('教学胜利时若已有参战弟子道心为负，不再额外扣减首位弟子道心', () => {
    const { save, partyIds } = tutorialSaveWithExpedition();
    const exp = save.activeExpedition!;
    const boss = exp.nodes[TUTORIAL_NODE_IDS.boss];
    const firstId = partyIds[0];
    const settled = settleExpedition(
      {
        ...save,
        disciples: { ...save.disciples, [firstId]: { ...save.disciples[firstId], daoHeart: -10 } },
        activeExpedition: { ...exp, nodes: { ...exp.nodes, [TUTORIAL_NODE_IDS.boss]: { ...boss, cleared: true } } },
      },
      'victory',
    );
    expect(settled.nextState.disciples[firstId].daoHeart).toBe(-10);
    expect(settled.nextState.tutorial?.step).toBe('sect_unlock_tour');
    expect(settled.nextState.disciples[firstId].level).toBe(2);
  });

  it('教学战败/撤回：全员复活满血 idle、引导重置到 sect_go_expedition 且不计通关次数', () => {
    for (const outcome of ['wipe', 'retreat'] as const) {
      const { save, partyIds } = tutorialSaveWithExpedition();
      const deadId = partyIds[0];
      const exp = save.activeExpedition!;
      const withDead: GameSave = {
        ...save,
        disciples: {
          ...save.disciples,
          [deadId]: { ...save.disciples[deadId], status: 'dead', hp: 0 },
        },
        activeExpedition: { ...exp, partyOrder: partyIds.slice(1) },
      };
      const settled = settleExpedition(withDead, outcome);
      expect(settled.nextState.activeExpedition).toBeNull();
      expect(settled.nextState.completedRunsByTier.outer).toBe(0);
      expect(settled.nextState.tutorial).toEqual({ active: true, skipped: false, step: 'sect_go_expedition', unlockTourIndex: 0 });
      for (const disciple of Object.values(settled.nextState.disciples)) {
        expect(disciple.status).toBe('idle');
        expect(disciple.hp).toBe(disciple.maxHp);
        expect(disciple.hp).toBeGreaterThan(0);
      }
      expect(settled.nextState.disciples[deadId].status).toBe('idle');
    }
  });

  it('普通非教学远征仍正常递增 completedRunsByTier 且无 tutorial 生成', () => {
    const base = createInitialSave(2024);
    const partyIds = Object.keys(base.disciples);
    const started = startExpedition(base, 'outer', partyIds, [], 'battle_hardened');
    expect(started.ok).toBe(true);
    const exp = started.nextSave.activeExpedition!;
    expect(exp.isTutorial).toBeUndefined();
    const settled = settleExpedition(started.nextSave, 'victory');
    expect(settled.nextState.completedRunsByTier.outer).toBe(1);
    expect(settled.nextState.tutorial).toBeUndefined();
  });

  it('SaveService：旧存档无 tutorial 不开启引导；合法 tutorial 透传；非法 tutorial 丢弃', () => {
    const legacy = createInitialSave(42);
    globalScope.localStorage = new MemoryStorage();
    expect(globalScope.localStorage).toBeDefined();
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacy));
    const loadedLegacy = loadSave();
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.tutorial).toBeUndefined();

    const withTutorial: GameSave = {
      ...legacy,
      tutorial: { active: true, skipped: false, step: 'map_visit_chest', unlockTourIndex: 2 },
    };
    writeSave(withTutorial);
    expect(loadSave()?.tutorial).toEqual(withTutorial.tutorial);

    const invalid = { ...legacy, tutorial: { active: true, skipped: false, step: 'bogus_step' } };
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(invalid));
    expect(loadSave()?.tutorial).toBeUndefined();

    const malformed = { ...legacy, tutorial: 'oops' };
    globalScope.localStorage!.setItem(SAVE_STORAGE_KEY, JSON.stringify(malformed));
    expect(loadSave()?.tutorial).toBeUndefined();
  });
});

describe('SPEC-048：Store 接通引导状态流转', () => {
  beforeEach(freshBeforeEach);

  it('startNewGame({tutorial:true})、setTutorialStep、recruit 自动推进、advanceTutorial、advanceUnlockTour 与 skipTutorial', () => {
    store().startNewGame({ tutorial: true });
    let save = store().save!;
    expect(Object.keys(save.disciples)).toHaveLength(3);
    expect(save.tutorial).toEqual({ active: true, skipped: false, step: 'sect_open_courtyard', unlockTourIndex: 0 });

    store().setTutorialStep('sect_recruit_disciple');
    expect(store().save!.tutorial?.step).toBe('sect_recruit_disciple');
    const candidateId = store().save!.recruitPool[0].id;
    store().recruit(candidateId);
    save = store().save!;
    expect(Object.keys(save.disciples)).toHaveLength(4);
    expect(save.tutorial?.step).toBe('sect_inspect_disciple');

    store().advanceTutorial('sect_open_courtyard');
    expect(store().save!.tutorial?.step).toBe('sect_inspect_disciple');
    store().advanceTutorial();
    expect(store().save!.tutorial?.step).toBe('sect_go_expedition');

    store().setTutorialStep('sect_unlock_tour', 0);
    store().advanceUnlockTour();
    expect(store().save!.tutorial?.unlockTourIndex).toBe(1);
    store().advanceUnlockTour();
    expect(store().save!.tutorial?.unlockTourIndex).toBe(2);
    store().advanceUnlockTour();
    expect(store().save!.tutorial?.unlockTourIndex).toBe(3);
    store().advanceUnlockTour();
    expect(store().save!.tutorial).toEqual({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });

    store().skipTutorial();
    expect(store().save!.tutorial).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
  });

  it('无 tutorial 的 startNewGame 保持旧逻辑；launchExpedition 教学时传 isTutorial 并把引导推至 map_overview', () => {
    store().startNewGame();
    expect(Object.keys(store().save!.disciples)).toHaveLength(4);
    expect(store().save!.tutorial).toBeUndefined();

    store().startNewGame({ tutorial: true });
    const ids = Object.keys(store().save!.disciples);
    ids.forEach((id) => store().togglePrepParty(id));
    store().setTutorialStep('sect_go_expedition');
    expect(store().launchExpedition()).toBe(true);
    store().finishLoading();
    const save = store().save!;
    expect(save.tutorial?.step).toBe('map_overview');
    expect(save.activeExpedition?.isTutorial).toBe(true);
    expect(Object.keys(save.activeExpedition!.nodes)).toEqual(['n0', 'tut_chest', 'tut_shop', 'tut_camp', 'tut_boss']);
    expect(save.activeExpedition!.miasma).toBe(15);
    expect(save.activeExpedition!.clearRewardStones).toBe(300);
  });

  it('startCombat(tutorial_boss) 将教学步推至 combat_ap_and_skills；finishCombat 胜利直接结算并推进 sect_unlock_tour', () => {
    store().startNewGame({ tutorial: true });
    const partyIds = Object.keys(store().save!.disciples);
    partyIds.forEach((id) => store().togglePrepParty(id));
    store().launchExpedition();
    store().finishLoading();
    const launched = store().save!;
    const exp = launched.activeExpedition!;
    useGameStore.setState({
      save: {
        ...launched,
        activeExpedition: { ...exp, currentNodeId: TUTORIAL_NODE_IDS.boss },
      },
    });

    store().startCombat('tutorial_boss');
    expect(store().save!.tutorial?.step).toBe('combat_ap_and_skills');
    expect(store().combat?.encounterKind).toBe('tutorial_boss');

    const combat: CombatState = {
      units: [
        ...partyIds.map((id, index) => mkUnit(`player:${id}`, id, 'player', (index + 1) as 1 | 2 | 3 | 4)),
        mkUnit('enemy:monster_rotten_wood_puppet:1', 'monster_rotten_wood_puppet', 'enemy', 1),
      ],
      round: 1,
      activeUnitId: null,
      turnOrder: [],
      turnIndex: 0,
      outcome: 'victory',
      encounterKind: 'tutorial_boss',
      miasma: 15,
      droppedTreasureIds: [],
      stats: {},
      treasureByDisciple: {},
      skillLevelsByUnit: {},
      backpack: [],
    };
    useGameStore.setState({ combat, combatRng: 7 });
    store().finishCombat();
    expect(store().settlement?.outcome).toBe('victory');
    expect(store().save?.activeExpedition).toBeNull();
    expect(store().save?.completedRunsByTier.outer).toBe(0);
    expect(store().save?.tutorial?.step).toBe('sect_unlock_tour');
    expect(store().scene).toBe('sect');
    for (const id of partyIds) {
      expect(store().save?.disciples[id].level).toBeGreaterThanOrEqual(2);
    }
    expect(store().save?.disciples[partyIds[0]].daoHeart).toBe(-25);
  });
});

describe('SPEC-049：新手引导全流程 store 闭环（零死锁）', () => {
  beforeEach(freshBeforeEach);

  it('从 startNewGame({ tutorial: true }) 一路推进到 completed，5 座建筑全解锁', () => {
    store().startNewGame({ tutorial: true });
    useGameStore.setState({ scene: 'sect' });
    expect(store().save!.tutorial).toEqual({ active: true, skipped: false, step: 'sect_open_courtyard', unlockTourIndex: 0 });
    expect(getUnlockedBuildings(store().save!)).toEqual(['courtyard']);

    // 1) 点击前院名牌：SectScene 推进并打开前院
    store().advanceTutorial('sect_open_courtyard');
    expect(store().save!.tutorial?.step).toBe('sect_recruit_disciple');

    // 2) 前院池免费招入首位土系弟子：store.recruit 自动推进至查看弟子
    const candidate = store().save!.recruitPool[0];
    expect(candidate.element).toBe('earth');
    store().recruit(candidate.id);
    expect(Object.keys(store().save!.disciples)).toHaveLength(4);
    expect(store().save!.tutorial?.step).toBe('sect_inspect_disciple');

    // 3) 打开弟子面板并关闭：DisciplePanel / 引导按钮推进至出征提示
    store().openDisciplePanel(candidate.id);
    expect(store().selectedDiscipleId).toBe(candidate.id);
    store().advanceTutorial('sect_inspect_disciple');
    store().openDisciplePanel(null);
    expect(store().save!.tutorial?.step).toBe('sect_go_expedition');

    // 4) 点击「秘境出征」：SectScene 推进并切到战前整备
    store().advanceTutorial('sect_go_expedition');
    store().setScene('expedition_prep');
    expect(store().save!.tutorial?.step).toBe('prep_bounty_and_slots');

    // 5) 选悬赏、编入 4 人后点击「战前准备」进入补给页
    const partyIds = Object.keys(store().save!.disciples);
    partyIds.forEach((id) => store().togglePrepParty(id));
    store().setPrepObjective('slay_miniboss');
    expect(store().prep.partyIds).toHaveLength(4);
    store().advanceTutorial('prep_bounty_and_slots');
    expect(store().enterShop()).toBe(true);
    expect(store().save!.tutorial?.step).toBe('shop_supplies');
    expect(store().scene).toBe('expedition_shop');

    // 6) 补给页直接点击「秘境出征」
    expect(store().launchExpedition()).toBe(true);
    store().finishLoading();
    expect(store().scene).toBe('expedition_map');
    expect(store().save!.tutorial?.step).toBe('map_overview');
    const launched = store().save!.activeExpedition!;
    expect(launched.isTutorial).toBe(true);
    expect(Object.keys(launched.nodes)).toEqual(['n0', 'tut_chest', 'tut_shop', 'tut_camp', 'tut_boss']);
    expect(launched.currentNodeId).toBe('n0');

    // 7) 序章总览点击「开始探索」
    store().advanceTutorial('map_overview');
    expect(store().save!.tutorial?.step).toBe('map_visit_chest');

    // 8) 点击宝箱 → 稳妥启箱 → 关闭拾取（对应 ExpeditionScene 保护：宝箱已清且无待拾取 → 商店）
    store().moveToNode(TUTORIAL_NODE_IDS.chest);
    expect(store().save!.tutorial?.step).toBe('map_visit_chest');
    expect(store().chooseChestOption('safe')).toBe(true);
    expect(store().pendingLoot).not.toBeNull();
    expect(store().save!.activeExpedition!.nodes[TUTORIAL_NODE_IDS.chest].cleared).toBe(true);
    store().closePendingLoot();
    expect(store().pendingLoot).toBeNull();
    store().setTutorialStep('map_visit_shop');
    expect(store().save!.tutorial?.step).toBe('map_visit_shop');

    // 9) 前往秘境宝肆 → 关闭商店（对应 ExpeditionScene 保护 → 营地）
    store().moveToNode(TUTORIAL_NODE_IDS.shop);
    expect(store().save!.activeExpedition!.currentNodeId).toBe(TUTORIAL_NODE_IDS.shop);
    store().setTutorialStep('map_visit_camp');
    expect(store().save!.tutorial?.step).toBe('map_visit_camp');

    // 10) 进入营地并休整（对应 ExpeditionScene 保护：营地已清 → 试炼首领）
    store().moveToNode(TUTORIAL_NODE_IDS.camp);
    expect(store().chooseCampOption('heal')).toBe(true);
    expect(store().save!.activeExpedition!.nodes[TUTORIAL_NODE_IDS.camp].cleared).toBe(true);
    store().setTutorialStep('map_visit_boss');
    expect(store().save!.tutorial?.step).toBe('map_visit_boss');

    // 11) 点击试炼首领：startCombat('tutorial_boss') 自动推至灵气教学
    store().moveToNode(TUTORIAL_NODE_IDS.boss);
    expect(store().combat?.encounterKind).toBe('tutorial_boss');
    expect(store().save!.tutorial?.step).toBe('combat_ap_and_skills');

    // 12) 点击「明白了，开始出招」进入出招提示
    store().advanceTutorial('combat_ap_and_skills');
    expect(store().save!.tutorial?.step).toBe('combat_cast_skill');

    // 13) 击败试炼首领：直接结算回宗并推进至建筑解锁导览
    const combat: CombatState = {
      units: [
        ...partyIds.map((id, index) => mkUnit(`player:${id}`, id, 'player', (index + 1) as 1 | 2 | 3 | 4)),
        mkUnit('enemy:monster_rotten_wood_puppet:1', 'monster_rotten_wood_puppet', 'enemy', 1),
      ],
      round: 1,
      activeUnitId: null,
      turnOrder: [],
      turnIndex: 0,
      outcome: 'victory',
      encounterKind: 'tutorial_boss',
      miasma: 15,
      droppedTreasureIds: [],
      stats: {},
      treasureByDisciple: {},
      skillLevelsByUnit: {},
      backpack: [],
    };
    useGameStore.setState({ combat, combatRng: 7 });
    store().finishCombat();
    expect(store().settlement?.outcome).toBe('victory');
    expect(store().save!.activeExpedition).toBeNull();
    expect(store().save!.tutorial).toEqual({ active: true, skipped: false, step: 'sect_unlock_tour', unlockTourIndex: 0 });
    expect(store().scene).toBe('sect');
    expect(getUnlockedBuildings(store().save!)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);

    // 14) 关闭结算后依次导览 4 座建筑，最后一步完成引导
    store().closeSettlement();
    expect(store().settlement).toBeNull();
    for (const expectedIndex of [1, 2, 3]) {
      store().advanceUnlockTour();
      expect(store().save!.tutorial?.step).toBe('sect_unlock_tour');
      expect(store().save!.tutorial?.unlockTourIndex).toBe(expectedIndex);
    }
    store().advanceUnlockTour();
    expect(store().save!.tutorial).toEqual({ active: false, skipped: false, step: 'completed', unlockTourIndex: 4 });
    expect(isTutorialActive(store().save)).toBe(false);
    expect(getUnlockedBuildings(store().save!)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
  });

  it('引导中途跳过：立刻开放全部 5 座建筑且后续不再推进', () => {
    store().startNewGame({ tutorial: true });
    store().advanceTutorial('sect_open_courtyard');
    expect(getUnlockedBuildings(store().save!)).toEqual(['courtyard']);
    store().skipTutorial();
    expect(store().save!.tutorial).toEqual({ active: false, skipped: true, step: 'completed', unlockTourIndex: 4 });
    expect(isTutorialActive(store().save)).toBe(false);
    expect(getUnlockedBuildings(store().save!)).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    store().advanceTutorial();
    expect(store().save!.tutorial?.step).toBe('completed');
  });
});

describe('SPEC-050：序章教学局免扎营分食判定', () => {
  it('序章连续踏入 3 个新节点不触发 FOOD_CHECK 饿肚子扣道心；同配置非教学局会触发', () => {
    const { save, partyIds } = tutorialSaveWithExpedition();
    const startHearts = Object.fromEntries(partyIds.map((id) => [id, save.disciples[id].daoHeart]));

    let state = { expedition: save.activeExpedition!, disciples: save.disciples, rngState: save.rngSeed };
    const events: { type: string; label?: string }[] = [];
    for (const nodeId of [TUTORIAL_NODE_IDS.chest, TUTORIAL_NODE_IDS.shop, TUTORIAL_NODE_IDS.camp]) {
      const moved = moveToMapNode(state.expedition, state.disciples, nodeId, state.rngState, { deferChestChoice: true });
      events.push(...moved.events);
      state = { expedition: moved.nextState.expedition, disciples: moved.nextState.disciples, rngState: moved.rngState };
    }
    expect(state.expedition.unlockedNewNodeCount).toBe(3);
    expect(events.some((event) => event.type === 'FOOD_CHECK')).toBe(false);
    // 仅受迷障档位扣减：15→27(-5)、27→39(-5)、39→51(-12)，合计 -22，不含饿肚子 -30
    for (const id of partyIds) {
      expect(state.disciples[id].daoHeart).toBe(startHearts[id] - 22);
    }

    // 对照组：去掉 isTutorial 标记后，第 3 个新节点应触发 FOOD_CHECK starved 并追加 -30 道心
    const plainExp = { ...save.activeExpedition!, isTutorial: false };
    let plain: typeof state = { expedition: plainExp, disciples: save.disciples, rngState: save.rngSeed };
    const plainEvents: { type: string; label?: string }[] = [];
    for (const nodeId of [TUTORIAL_NODE_IDS.chest, TUTORIAL_NODE_IDS.shop, TUTORIAL_NODE_IDS.camp]) {
      const moved = moveToMapNode(plain.expedition, plain.disciples, nodeId, plain.rngState, { deferChestChoice: true });
      plainEvents.push(...moved.events);
      plain = { expedition: moved.nextState.expedition, disciples: moved.nextState.disciples, rngState: moved.rngState };
    }
    expect(plainEvents.some((event) => event.type === 'FOOD_CHECK' && event.label === 'starved')).toBe(true);
    for (const id of partyIds) {
      expect(plain.disciples[id].daoHeart).toBe(startHearts[id] - 52);
    }
  });
});
