import { describe, expect, it } from 'vitest';
import type { CombatState, CombatUnit, Disciple, ExpeditionState, MapNode, ExpeditionTier, QualityTier } from '../../src/core/types/common.types';
import type { GameSave } from '../../src/core/types/save.types';
import {
  OBJECTIVE_BONUS_STONES_BY_TIER,
  RELIC_VALUES,
  TIER_EXP_MULTIPLIERS,
  ITEM_PRICES,
  FOOD_CHECK_INTERVAL,
  getObjectiveBonusStones,
  MINIBOSS_BASE_EXP,
  OBJECTIVE_BATTLE_HARDENED_TARGET,
  OBJECTIVE_EXP_BONUS_RATIO,
  SELECTABLE_OBJECTIVE_TYPES,
} from '../../src/core/constants/economy.constants';
import { computeRecommendedSupplies } from '../../src/scenes/sect/ExpeditionShopScene';
import {
  MIN_NON_FINAL_BATTLES_ON_PATH,
  countEventNodes,
  countMinibossNodes,
  generateOuterMap,
  getVisibleNodeIds,
  hasMinibossFreePath,
  maxNonFinalBattlesOnPath,
  minNonFinalBattlesOnPath,
} from '../../src/modules/expedition/MapGenerator';
import {
  evaluateEventOptions,
  pickExpeditionEvent,
  resolveExpeditionEventChoice,
} from '../../src/modules/expedition/EventResolver';
import {
  AUCTION_BLINDBOX_PRICES,
  EVENT_DEFS,
  EVENT_LIST,
  PAWN_RELIC_RATE,
  SACRIFICE_MIN_TREASURE_TIER,
  TIER_EVENT_STONE_MUL,
  type ExpeditionEventId,
} from '../../src/data/tables/events.table';
import { SKILL_MAX_LEVEL } from '../../src/core/constants/combat.constants';
import { initialMiasmaForTier, useWardOrb } from '../../src/modules/expedition/MiasmaSystem';
import { moveToMapNode, resolveCampChoice, resolveChestChoice, syncCombatOutcomeWithLoot, buyDungeonTreasure } from '../../src/modules/expedition/NodeEventResolver';
import { settleExpedition } from '../../src/modules/sect/SettlementService';
import { addItemToBackpack, countItem, resolveMaxSlots } from '../../src/modules/items/BackpackManager';
import { generateBattleLoot, generateChestChoiceLoot, generateChestLoot, pickObjectiveBonusTreasure, TREASURE_TIER_WEIGHTS_BY_EXPEDITION } from '../../src/modules/items/LootGenerator';
import { TREASURES, TREASURE_LIST } from '../../src/data/tables/treasures.table';
import { ITEMS } from '../../src/data/tables/items.table';
import { getDungeonShopStock } from '../../src/scenes/expedition/modals/ShopModal';
import { TRAIT_LIST } from '../../src/data/tables/traits.table';
import type { SettlementTraitGain } from '../../src/modules/sect/SettlementService';
import { OUTER_BOSS_NODE_ID } from '../../src/data/levels/outer.level';
import { prepPartyLegal, unlockConditionText, TIER_STONE_REWARD_TEXT, TIER_TREASURE_REWARD_TEXT } from '../../src/store/selectors';
import type { GameStore } from '../../src/store/useGameStore';
import {
  createInitialSave,
  getTierRewardOffer,
  rollTierRewards,
  startExpedition,
} from '../../src/modules/sect/SectManager';

function makeDisciple(id: string): Disciple {
  return {
    id, name: id, avatarVariant: 1, element: 'metal', spiritRootValue: 50, level: 1, exp: 0,
    maxHp: 100, hp: 100, atk: 20, critRate: 5, hitRate: 90, evasion: 5, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65, forgeTier: 0, learnedSkillIds: [], equippedSkillIds: [], skillLevels: {},
    positiveTraits: [], negativeTraits: [], treasureIds: [null, null, null], status: 'idle',
    recoveryTurnsLeft: 1, daoHeart: 0,
  };
}

function initialExpedition(): { exp: ExpeditionState; disciples: Record<string, Disciple> } {
  const nodes = generateOuterMap(42).nextState;
  return {
    exp: {
      tier: 'outer',
      objectiveType: 'explore',
      objectiveCompleted: false,
      nodes,
      currentNodeId: 'n0',
      unlockedNewNodeCount: 0,
      miasma: 0,
      partyOrder: ['d1', 'd2', 'd3', 'd4'],
      backpack: [{ itemId: 'food', kind: 'food', quantity: 8 }, { itemId: 'ward_orb', kind: 'ward_orb', quantity: 3 }],
      earnedSpiritStones: 0,
      droppedTreasureIds: [],
    },
    disciples: Object.fromEntries(['d1', 'd2', 'd3', 'd4'].map((id) => [id, makeDisciple(id)])),
  };
}

describe('矩阵6：秘境地图、迷障、食物与背包', () => {
  it('四档秘境初始迷障为 0/25/50/75', () => {
    expect(initialMiasmaForTier('outer')).toBe(0);
    expect(initialMiasmaForTier('deep')).toBe(25);
    expect(initialMiasmaForTier('abyss')).toBe(50);
    expect(initialMiasmaForTier('ancient')).toBe(75);
  });

  it('杀戮尖塔式 10 层四道无交叉 DAG：无交叉边、双向斜向分叉、层 8 全营地、禁连续商店/营地且全图首回合可见', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const nodes = generateOuterMap(seed).nextState;
      const list = Object.values(nodes);
      expect(OUTER_BOSS_NODE_ID).toBe('n19');
      expect(nodes['n0'].layer).toBe(0);
      expect(nodes['n0'].type).toBe('start');
      expect(nodes[OUTER_BOSS_NODE_ID].type).toBe('elite');
      expect(nodes[OUTER_BOSS_NODE_ID].layer).toBe(9);
      expect(Math.max(...list.map((node) => node.layer))).toBe(9);

      // 全图首回合即完整可见
      for (const node of list) {
        expect(node.revealed).toBe(true);
      }
      expect(getVisibleNodeIds(nodes, 'n0').sort()).toEqual(Object.keys(nodes).sort());

      // 层 1 仅 battle/chest（至少 1 battle）；层 8 全 camp
      const l1 = list.filter((n) => n.layer === 1);
      expect(l1.length).toBeGreaterThanOrEqual(3);
      expect(l1.some((n) => n.type === 'battle')).toBe(true);
      for (const n of l1) expect(['battle', 'chest']).toContain(n.type);
      const l8 = list.filter((n) => n.layer === 8);
      expect(l8.length).toBeGreaterThanOrEqual(1);
      for (const n of l8) expect(n.type).toBe('camp');

      // 无交叉边 + 禁连续 shop/camp + 存在向上/向下分叉
      let upwardCount = 0;
      let downwardCount = 0;
      for (let layer = 1; layer < 8; layer += 1) {
        const layerNodes = list.filter((n) => n.layer === layer);
        const edges: Array<[number, number]> = [];
        for (const u of layerNodes) {
          for (const nextId of u.nextIds) {
            const v = nodes[nextId];
            expect(v.layer).toBe(layer + 1);
            edges.push([u.lane ?? 0, v.lane ?? 0]);
            if ((v.lane ?? 0) < (u.lane ?? 0)) upwardCount += 1;
            if ((v.lane ?? 0) > (u.lane ?? 0)) downwardCount += 1;
            if (u.type === 'shop') expect(v.type).not.toBe('shop');
            if (u.type === 'camp') expect(v.type).not.toBe('camp');
          }
        }
        for (let i = 0; i < edges.length; i += 1) {
          for (let j = i + 1; j < edges.length; j += 1) {
            const [u1, v1] = edges[i];
            const [u2, v2] = edges[j];
            expect((u1 < u2 && v1 > v2) || (u1 > u2 && v1 < v2)).toBe(false);
          }
        }
      }
      expect(upwardCount).toBeGreaterThanOrEqual(1);
      expect(downwardCount).toBeGreaterThanOrEqual(1);

      // 所有节点路径均能汇入终点 n19
      for (const node of list) {
        const seen = new Set<string>();
        const walk = [node.id];
        let reachesBoss = false;
        while (walk.length > 0) {
          const id = walk.shift()!;
          if (id === OUTER_BOSS_NODE_ID) { reachesBoss = true; break; }
          if (seen.has(id)) continue;
          seen.add(id);
          for (const nextId of nodes[id]?.nextIds ?? []) walk.push(nextId);
        }
        expect(reachesBoss).toBe(true);
      }
    }
  });

  it('严格单向推进：禁止折返已访节点，首次解锁迷障 +12，全图初始可见', () => {
    const { exp, disciples } = initialExpedition();
    const firstId = exp.nodes['n0'].nextIds[0];
    const first = moveToMapNode(exp, disciples, firstId, 1);
    expect(first.nextState.expedition.miasma).toBe(12);
    expect(first.nextState.expedition.unlockedNewNodeCount).toBe(1);

    const visible = getVisibleNodeIds(first.nextState.expedition.nodes, firstId);
    expect(visible).toContain('n0');
    expect(visible).toContain(OUTER_BOSS_NODE_ID);

    // 尝试折返起点 n0 必须被拒绝
    const back = moveToMapNode(first.nextState.expedition, first.nextState.disciples, 'n0', 2);
    expect(back.nextState.expedition.currentNodeId).toBe(firstId);
    expect(back.nextState.expedition.miasma).toBe(12);
    expect(back.nextState.expedition.unlockedNewNodeCount).toBe(1);
  });

  it('每 4 个新节点触发食物判定，破障珠 -25 且下限 0', () => {
    let { exp, disciples } = initialExpedition();
    for (let step = 0; step < 4; step += 1) {
      const nextId = exp.nodes[exp.currentNodeId].nextIds[0];
      const moved = moveToMapNode(exp, disciples, nextId, 7);
      exp = moved.nextState.expedition;
      disciples = moved.nextState.disciples;
    }
    expect(exp.unlockedNewNodeCount).toBe(4);
    expect(countItem(exp.backpack, 'food')).toBe(4);
    expect(exp.miasma).toBe(48);

    const orbUsed = useWardOrb(exp);
    expect(orbUsed.ok).toBe(true);
    expect(orbUsed.nextState.miasma).toBe(23);
    expect(countItem(orbUsed.nextState.backpack, 'ward_orb')).toBe(2);
    const empty = { ...exp, backpack: [] };
    expect(useWardOrb(empty).ok).toBe(false);
  });

  it('断粮、营地与迷障道心判定只影响出征小队，留守弟子不受影响', () => {
    const { exp, disciples } = initialExpedition();
    // 留守弟子 d5 不在 partyOrder 中
    disciples['d5'] = makeDisciple('d5');
    const before = { daoHeart: disciples['d5'].daoHeart, hp: disciples['d5'].hp };

    // 高迷障（绝域档 -30/节点）触发迷障道心；走到第 4 个新节点触发断粮
    const stuck = { ...exp, miasma: 95, backpack: exp.backpack.filter((slot) => slot.itemId !== 'food') };
    let cur = stuck;
    let roster = disciples;
    for (let step = 0; step < 4; step += 1) {
      const nextId = cur.nodes[cur.currentNodeId].nextIds[0];
      const moved = moveToMapNode(cur, roster, nextId, 5);
      cur = moved.nextState.expedition;
      roster = moved.nextState.disciples;
    }
    expect(roster['d1'].daoHeart).not.toBe(0);
    expect(roster['d5'].daoHeart).toBe(before.daoHeart);
    expect(roster['d5'].hp).toBe(before.hp);
  });

  it('单向推进到达第 8 处新节点即可一次完成 explore 目标（无需折返刷节点）', () => {
    let { exp, disciples } = initialExpedition();
    for (let step = 0; step < 8; step += 1) {
      const nextId = exp.nodes[exp.currentNodeId].nextIds[0];
      const moved = moveToMapNode(exp, disciples, nextId, 12);
      exp = moved.nextState.expedition;
      disciples = moved.nextState.disciples;
    }
    expect(exp.unlockedNewNodeCount).toBe(8);
    expect(exp.objectiveCompleted).toBe(true);
  });

  it('食物×8、破障珠×3、不同丹药与宝物均按 itemId 独立占格', () => {
    const food = addItemToBackpack([], 12, 'food', 9);
    expect(food.backpack.map((slot) => slot.quantity)).toEqual([8, 1]);
    expect(food.overflow).toBe(0);

    const orb = addItemToBackpack([], 12, 'ward_orb', 4);
    expect(orb.backpack.map((slot) => slot.quantity)).toEqual([3, 1]);

    const potions = addItemToBackpack([], 12, 'potion_heal', 2);
    const mixed = addItemToBackpack(potions.backpack, 12, 'potion_clarity', 2);
    expect(mixed.backpack).toHaveLength(2);
    expect(mixed.backpack.map((slot) => slot.itemId)).toEqual(['potion_heal', 'potion_clarity']);

    const relics = addItemToBackpack([], 12, 'relic_jade_fragment', 5);
    expect(relics.backpack.map((slot) => slot.quantity)).toEqual([4, 1]);
    const overCapacity = addItemToBackpack([], 1, 'food', 20);
    expect(overCapacity.overflow).toBe(12);
  });
});

describe('SPEC-016：干粮保底与高迷障单向推进', () => {
  it('干粮不足扣血最低保留 1 HP，不会把弟子扣至 0 导致入战僵死', () => {
    const { exp, disciples } = initialExpedition();
    const chainIds = exp.nodes['n0'].nextIds;
    const f1 = chainIds[0];
    const f2 = exp.nodes[f1].nextIds[0];
    const f3 = exp.nodes[f2].nextIds[0];
    const f4 = exp.nodes[f3].nextIds[0];
    for (const id of exp.partyOrder) disciples[id].hp = 5;

    let cur: ExpeditionState = { ...exp, miasma: 0, backpack: [] };
    let roster = disciples;
    let starved = false;
    for (const nodeId of [f1, f2, f3, f4]) {
      const moved = moveToMapNode(cur, roster, nodeId, 9);
      cur = moved.nextState.expedition;
      roster = moved.nextState.disciples;
      starved = starved || moved.events.some((event) => event.type === 'FOOD_CHECK' && event.label === 'starved');
    }
    expect(cur.unlockedNewNodeCount).toBe(4);
    expect(starved).toBe(true);
    for (const id of exp.partyOrder) expect(roster[id].hp).toBe(1);
  });

  it('高迷障下推进触发 perNodeDaoHeart，重复点击当前节点不重复扣减', () => {
    const { exp, disciples } = initialExpedition();
    const firstId = exp.nodes['n0'].nextIds[0];
    let cur: ExpeditionState = { ...exp, miasma: 95 };
    let roster = disciples;
    const first = moveToMapNode(cur, roster, firstId, 21);
    cur = first.nextState.expedition;
    roster = first.nextState.disciples;
    expect(roster['d1'].daoHeart).toBe(-30);

    const same = moveToMapNode(cur, roster, firstId, 22);
    expect(same.nextState.disciples['d1'].daoHeart).toBe(-30);
    expect(same.nextState.expedition.miasma).toBe(cur.miasma);
  });
});

function makeSave(exp: ExpeditionState, disciples: Record<string, Disciple>): GameSave {
  return {
    schemaVersion: 1,
    turnCount: 0,
    spiritStones: 100,
    completedRunsByTier: { outer: 0, deep: 0, abyss: 0, ancient: 0 },
    buildings: { meditation: 0, discipline: 0, forge: 0, library: 0, courtyard: 0 },
    meditationUpgrades: { sit: 0, tea: 0, inquire: 0 },
    disciplineUpgrades: { selfDiscount: 0, abstainDiscount: 0, expand: 0 },
    forgeUpgrades: { spiritDiscount: 0, hpDiscount: 0 },
    libraryUpgrades: { learnDiscount: 0, upgradeDiscount: 0 },
    courtyardUpgrades: { refreshCount: 0, rosterCap: 0, highTierRate: 0 },
    disciples,
    recruitPool: [],
    inventoryTreasureIds: [],
    activeExpedition: exp,
    rngSeed: 42,
  };
}

function makePlayerUnit(discipleId: string, overrides: Partial<CombatUnit> = {}): CombatUnit {
  return {
    unitId: `player:${discipleId}`, sourceId: discipleId, faction: 'player', originalFaction: 'player', position: 1,
    element: 'metal', spiritRootValue: 50, hp: 100, maxHp: 100, deathDoorResist: 65, shield: 0,
    isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {}, daoHeart: 0,
    lockedEnlightenmentId: null, hasTriggeredDustyChain: false, hasTriggeredBrokenChain: false,
    scarecrowUsedInRun: false, statuses: [], ...overrides,
  };
}

function makeEnemyUnit(sourceId = 'monster_rotten_wood_puppet'): CombatUnit {
  return makePlayerUnit('x', {
    unitId: `enemy:${sourceId}:1`, sourceId, faction: 'enemy', originalFaction: 'enemy', hp: 0,
  });
}

function makeVictoryCombat(
  units: CombatUnit[],
  overrides: Partial<CombatState> = {},
): CombatState {
  return {
    units, round: 1, activeUnitId: null, turnOrder: [], turnIndex: 0,
    outcome: 'victory', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
    stats: {}, treasureByDisciple: {}, skillLevelsByUnit: {}, backpack: [],
    ...overrides,
  };
}

describe('SPEC-017：宝箱必出宝物、战斗掉落与结算入库', () => {
  it('generateChestLoot 默认 100% 掉落宝物，并有概率附带法宝', () => {
    let treasureHits = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const loot = generateChestLoot(seed);
      expect(loot.relicId).not.toBeNull();
      expect(loot.spiritStones).toBeGreaterThanOrEqual(60);
      if (loot.treasureId) {
        expect(TREASURES[loot.treasureId]).toBeDefined();
        treasureHits += 1;
      }
    }
    expect(treasureHits).toBeGreaterThan(0);

    let relicMisses = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      if (generateChestLoot(seed, { dropBonus: -0.6 }).relicId === null) relicMisses += 1;
    }
    expect(relicMisses).toBeGreaterThan(0);
  });

  it('generateBattleLoot 普通战必掉 1–2 件宝物并有概率附带法宝，精英 Boss 必掉 2–3 件宝物与法宝', () => {
    let normalRelics = 0;
    let normalTreasures = 0;
    let normalTwoRelics = 0;
    for (let seed = 1; seed <= 80; seed += 1) {
      const loot = generateBattleLoot(seed, 'normal', 0);
      expect(loot.spiritStones).toBeGreaterThanOrEqual(35);
      expect(loot.spiritStones).toBeLessThanOrEqual(75);
      expect(loot.relicIds.length).toBeGreaterThanOrEqual(1);
      expect(loot.relicIds.length).toBeLessThanOrEqual(2);
      expect(loot.relicId).toBe(loot.relicIds[0]);
      for (const relicId of loot.relicIds) expect(RELIC_VALUES[relicId]).toBeGreaterThan(0);
      normalRelics += loot.relicIds.length;
      if (loot.relicIds.length === 2) normalTwoRelics += 1;
      if (loot.treasureId) {
        expect(TREASURES[loot.treasureId]).toBeDefined();
        normalTreasures += 1;
      }
    }
    expect(normalRelics).toBeGreaterThanOrEqual(80);
    expect(normalTwoRelics).toBeGreaterThan(0);
    expect(normalTreasures).toBeGreaterThan(0);

    let eliteThreeRelics = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const elite = generateBattleLoot(seed, 'elite', 0);
      expect(elite.spiritStones).toBeGreaterThanOrEqual(120);
      expect(elite.spiritStones).toBeLessThanOrEqual(200);
      expect(elite.relicIds.length).toBeGreaterThanOrEqual(2);
      expect(elite.relicIds.length).toBeLessThanOrEqual(3);
      expect(elite.relicId).toBe(elite.relicIds[0]);
      if (elite.relicIds.length === 3) eliteThreeRelics += 1;
      for (const relicId of elite.relicIds) expect(RELIC_VALUES[relicId]).toBeGreaterThan(0);
      expect(elite.treasureId).not.toBeNull();
      expect(TREASURES[elite.treasureId as string]).toBeDefined();
    }
    expect(eliteThreeRelics).toBeGreaterThan(0);
  });

  it('addItemToBackpack 将法宝 ID 识别为 treasure 类型', () => {
    const added = addItemToBackpack([], 12, 'treasure_001', 1);
    expect(added.backpack[0].kind).toBe('treasure');
  });

  it('syncCombatOutcomeWithLoot 普通战将掉落写入行囊，濒死弟子胜利后保底 1 HP', () => {
    const { exp, disciples } = initialExpedition();
    let seed = 1;
    const hasBoth = (value: number): boolean => {
      const loot = generateBattleLoot(value, 'normal', 0);
      return Boolean(loot.relicId && loot.treasureId);
    };
    while (!hasBoth(seed)) seed += 1;

    const combat = makeVictoryCombat(
      [makePlayerUnit('d1', { isAtDeathsDoor: true, hp: 0 }), makeEnemyUnit()],
      { backpack: [] },
    );
    const save = makeSave(exp, disciples);
    const result = syncCombatOutcomeWithLoot(save, combat, seed);
    const loot = result.loot!;
    expect(loot.relicId).toBeTruthy();
    expect(loot.treasureId).toBeTruthy();
    expect(result.isFinalBossVictory).toBe(false);

    const nextExp = result.nextSave.activeExpedition!;
    expect(nextExp.backpack.some((slot) => slot.itemId === loot.relicId)).toBe(true);
    expect(nextExp.backpack.some((slot) => slot.itemId === loot.treasureId && slot.kind === 'treasure')).toBe(true);
    expect(nextExp.earnedSpiritStones).toBe(loot.spiritStones);
    expect(result.nextSave.disciples['d1'].hp).toBe(1);
  });

  it('精英 Boss 满包时宝物折算灵石、法宝直入宗门宝库绝不丢奖', () => {
    const { exp, disciples } = initialExpedition();
    const fullBag = Array.from({ length: 12 }, () => ({ itemId: 'food', kind: 'food' as const, quantity: 8 }));
    const combat = makeVictoryCombat(
      [makePlayerUnit('d1'), makeEnemyUnit('monster_stone_smash_ape')],
      { encounterKind: 'elite', backpack: fullBag },
    );
    const save = makeSave({ ...exp, backpack: fullBag, currentNodeId: OUTER_BOSS_NODE_ID }, disciples);
    const result = syncCombatOutcomeWithLoot(save, combat, 17);
    expect(result.isFinalBossVictory).toBe(true);
    const loot = result.loot!;
    expect(loot.relicId).toBeTruthy();
    expect(loot.relicIds.length).toBeGreaterThanOrEqual(2);
    expect(loot.relicIds.length).toBeLessThanOrEqual(3);
    expect(loot.treasureId).toBeTruthy();

    const nextExp = result.nextSave.activeExpedition!;
    expect(nextExp.backpack).toHaveLength(12);
    expect(nextExp.backpack.some((slot) => slot.itemId === loot.treasureId)).toBe(false);
    const overflowStones = loot.relicIds.reduce((sum, relicId) => sum + (RELIC_VALUES[relicId] ?? 0), 0);
    expect(nextExp.earnedSpiritStones).toBe(loot.spiritStones + overflowStones);
    expect(result.nextSave.inventoryTreasureIds).toContain(loot.treasureId);
  });

  it('settleExpedition 将行囊法宝转入宗门宝库，团灭不转', () => {
    const { exp, disciples } = initialExpedition();
    const save = makeSave(
      { ...exp, backpack: [...exp.backpack, { itemId: 'treasure_001', kind: 'treasure', quantity: 1 }] },
      disciples,
    );
    const victory = settleExpedition(save, 'victory');
    expect(victory.nextState.inventoryTreasureIds).toContain('treasure_001');
    const wipe = settleExpedition(save, 'wipe');
    expect(wipe.nextState.inventoryTreasureIds).not.toContain('treasure_001');
  });
});

describe('SPEC-018：战利品延迟入包与返程性格记录', () => {
  it('moveToMapNode(autoStoreItems:false) 开箱只结算灵石/事件，不自动写入行囊', () => {
    const { exp, disciples } = initialExpedition();
    const chestId = Object.values(exp.nodes).find((node) => node.type === 'chest')!.id;
    const nodes: Record<string, MapNode> = {
      ...exp.nodes,
      n0: { ...exp.nodes.n0, nextIds: [chestId] },
    };
    const base: ExpeditionState = { ...exp, nodes, backpack: [] };
    const preview = generateChestLoot(1);
    const deferred = moveToMapNode(base, disciples, chestId, 1, { autoStoreItems: false });
    const chestEvent = deferred.events.find((event) => event.type === 'CHEST_OPENED')!;
    expect(chestEvent.data?.relicId).toBe(preview.relicId);
    expect(chestEvent.data?.treasureId).toBe(preview.treasureId);
    expect(chestEvent.data?.daoHeartChange).toBe(preview.daoHeartChange);
    expect(chestEvent.data?.ambush).toBe(preview.ambush);
    expect(deferred.nextState.expedition.backpack).toHaveLength(0);
    expect(deferred.nextState.expedition.earnedSpiritStones).toBe(preview.spiritStones);

    const stored = moveToMapNode(base, disciples, chestId, 1);
    expect(stored.nextState.expedition.backpack.some((slot) => slot.itemId === preview.relicId)).toBe(true);
  });

  it('syncCombatOutcomeWithLoot(autoStoreItems:false) 返回掉落但不写入行囊', () => {
    const { exp, disciples } = initialExpedition();
    let seed = 1;
    while (!(generateBattleLoot(seed, 'normal', 0).relicId && generateBattleLoot(seed, 'normal', 0).treasureId)) seed += 1;
    const combat = makeVictoryCombat(
      [makePlayerUnit('d1'), makeEnemyUnit()],
      { backpack: [] },
    );
    const save = makeSave(exp, disciples);
    const result = syncCombatOutcomeWithLoot(save, combat, seed, { autoStoreItems: false });
    const loot = result.loot!;
    expect(loot.relicId).toBeTruthy();
    expect(loot.treasureId).toBeTruthy();
    const nextExp = result.nextSave.activeExpedition!;
    expect(nextExp.backpack).toHaveLength(0);
    expect(nextExp.earnedSpiritStones).toBe(loot.spiritStones);
  });

  it('settleExpedition 仅对参战存活弟子翻牌并记录 traitGains（含替换旧性格 ID）', () => {
    const { exp, disciples } = initialExpedition();
    const party = ['d1', 'd2', 'd3'];
    const roster: Record<string, Disciple> = {
      ...disciples,
      d2: { ...disciples['d2'], status: 'dead' },
      d5: makeDisciple('d5'),
    };
    const save = makeSave({ ...exp, partyOrder: party }, roster);
    const result = settleExpedition(save, 'victory');
    const settlementEvent = result.events.find((event) => event.type === 'SETTLEMENT')!;
    const gains = settlementEvent.data?.traitGains as SettlementTraitGain[];
    expect(gains.map((gain) => gain.discipleId)).toEqual(['d1', 'd3']);
    for (const gain of gains) {
      const disciple = result.nextState.disciples[gain.discipleId];
      const actualIds = [...disciple.positiveTraits, ...disciple.negativeTraits].map((slot) => slot.id);
      for (const item of gain.traits) expect(actualIds).toContain(item.traitId);
      expect(gain.discipleName).toBe(disciple.name);
      expect(gain.element).toBe(disciple.element);
      expect(gain.daoHeart).toBe(disciple.daoHeart);
    }
    expect(result.nextState.disciples['d2'].positiveTraits).toHaveLength(0);
    expect(result.nextState.disciples['d5'].positiveTraits).toHaveLength(0);

    // 满 5 格时替换旧性格并精确记录 replacedTraitId
    const positiveIds = TRAIT_LIST.filter((trait) => trait.polarity === 'positive').slice(0, 5).map((trait) => trait.id);
    const negativeIds = TRAIT_LIST.filter((trait) => trait.polarity === 'negative').slice(0, 5).map((trait) => trait.id);
    const full: Disciple = {
      ...makeDisciple('d9'),
      positiveTraits: positiveIds.map((id) => ({ id, locked: false })),
      negativeTraits: negativeIds.map((id) => ({ id, locked: false })),
    };
    const fullSave = makeSave({ ...exp, partyOrder: ['d9'] }, { d9: full });
    const fullResult = settleExpedition(fullSave, 'victory');
    const fullGains = fullResult.events.find((event) => event.type === 'SETTLEMENT')!.data?.traitGains as SettlementTraitGain[];
    expect(fullGains).toHaveLength(1);
    expect(fullGains[0].traits).toHaveLength(2);
    const replacedPos = fullGains[0].traits.find((item) => item.polarity === 'positive')!;
    const replacedNeg = fullGains[0].traits.find((item) => item.polarity === 'negative')!;
    expect(replacedPos.replacedTraitId).toBe(positiveIds[0]);
    expect(replacedNeg.replacedTraitId).toBe(negativeIds[0]);
    expect(fullResult.nextState.disciples['d9'].positiveTraits[0].id).toBe(replacedPos.traitId);
    expect(fullResult.nextState.disciples['d9'].negativeTraits[0].id).toBe(replacedNeg.traitId);
    expect(fullResult.nextState.disciples['d9'].positiveTraits).toHaveLength(5);
    expect(fullResult.nextState.disciples['d9'].negativeTraits).toHaveLength(5);

    // 非胜利结算不产出 traitGains
    const retreatEvent = settleExpedition(fullSave, 'retreat').events.find((event) => event.type === 'SETTLEMENT')!;
    expect(retreatEvent.data?.traitGains).toEqual([]);
  });
});

describe('SPEC-019：打怪必爆多件宝物与 20 节点外围', () => {
  it('syncCombatOutcomeWithLoot 普通战必掉 1–2 件宝物并逐件写入行囊，保留概率法宝', () => {
    const { exp, disciples } = initialExpedition();
    const combat = makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit()], { backpack: [] });
    const save = makeSave(exp, disciples);
    let multiRelicSeeds = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const preview = generateBattleLoot(seed, 'normal', 0);
      const result = syncCombatOutcomeWithLoot(save, combat, seed);
      const loot = result.loot!;
      expect(loot.relicIds).toEqual(preview.relicIds);
      expect(loot.relicIds.length).toBeGreaterThanOrEqual(1);
      expect(loot.relicIds.length).toBeLessThanOrEqual(2);
      expect(loot.relicId).toBe(loot.relicIds[0]);
      expect(loot.treasureId).toBe(preview.treasureId);
      const nextExp = result.nextSave.activeExpedition!;
      for (const relicId of preview.relicIds) {
        expect(nextExp.backpack.some((slot) => slot.itemId === relicId && slot.kind === 'relic')).toBe(true);
      }
      if (preview.treasureId) {
        expect(nextExp.backpack.some((slot) => slot.itemId === preview.treasureId && slot.kind === 'treasure')).toBe(true);
      }
      if (preview.relicIds.length === 2) multiRelicSeeds += 1;
    }
    expect(multiRelicSeeds).toBeGreaterThan(0);
  });

  it('Boss 战 100% 掉 2–3 件宝物并逐件折算满包溢出灵石，autoStoreItems:false 时不写入行囊', () => {
    const { exp, disciples } = initialExpedition();
    const fullBag = Array.from({ length: 12 }, () => ({ itemId: 'food', kind: 'food' as const, quantity: 8 }));
    const combat = makeVictoryCombat(
      [makePlayerUnit('d1'), makeEnemyUnit('monster_stone_smash_ape')],
      { encounterKind: 'elite', backpack: fullBag },
    );
    const save = makeSave({ ...exp, backpack: fullBag, currentNodeId: OUTER_BOSS_NODE_ID }, disciples);
    let threeRelicFound = false;
    for (let seed = 1; seed <= 20; seed += 1) {
      const result = syncCombatOutcomeWithLoot(save, combat, seed);
      expect(result.isFinalBossVictory).toBe(true);
      const loot = result.loot!;
      expect(loot.relicIds.length).toBeGreaterThanOrEqual(2);
      expect(loot.relicIds.length).toBeLessThanOrEqual(3);
      if (loot.relicIds.length === 3) threeRelicFound = true;
      expect(loot.treasureId).not.toBeNull();
      const nextExp = result.nextSave.activeExpedition!;
      expect(nextExp.backpack).toHaveLength(12);
      const overflowStones = loot.relicIds.reduce((sum, relicId) => sum + (RELIC_VALUES[relicId] ?? 0), 0);
      expect(nextExp.earnedSpiritStones).toBe(loot.spiritStones + overflowStones);
      expect(result.nextSave.inventoryTreasureIds).toContain(loot.treasureId);
    }
    expect(threeRelicFound).toBe(true);

    const deferred = syncCombatOutcomeWithLoot(save, combat, 17, { autoStoreItems: false });
    expect(deferred.loot!.relicIds.length).toBeGreaterThanOrEqual(2);
    expect(deferred.loot!.treasureId).toBeTruthy();
    expect(deferred.nextSave.activeExpedition!.backpack).toHaveLength(12);
    expect(deferred.nextSave.activeExpedition!.earnedSpiritStones).toBe(deferred.loot!.spiritStones);
  });
});

describe('SPEC-024：山石歇处三选一策略', () => {
  const setupCamp = () => {
    const { exp, disciples } = initialExpedition();
    const campId = Object.values(exp.nodes).find((node) => node.type === 'camp')!.id;
    disciples['d1'].hp = 20;
    disciples['d2'].hp = 50;
    const campExp: ExpeditionState = {
      ...exp,
      nodes: { ...exp.nodes, [campId]: { ...exp.nodes[campId], cleared: false } },
      currentNodeId: campId,
      miasma: 60,
    };
    return { exp: campExp, disciples, campId };
  };

  it('扎营疗伤：全队 +40% 生命与 +15 道心，并锁定营地', () => {
    const { exp, disciples, campId } = setupCamp();
    const result = resolveCampChoice(exp, disciples, campId, 'heal');
    expect(result.ok).toBe(true);
    expect(result.expedition.nodes[campId].cleared).toBe(true);
    expect(result.disciples['d1'].hp).toBe(60);
    expect(result.disciples['d2'].hp).toBe(90);
    expect(result.disciples['d1'].daoHeart).toBe(15);
    expect(result.events.some((event) => event.type === 'CAMP_REST')).toBe(true);
    expect(disciples['d1'].hp).toBe(20);

    const again = resolveCampChoice(result.expedition, result.disciples, campId, 'purify');
    expect(again.ok).toBe(false);
    expect(again.reason).toBe('该歇处已休整过');
  });

  it('焚香清障：迷障 -35 与全队道心 +35，并派发迷障变动事件', () => {
    const { exp, disciples, campId } = setupCamp();
    const result = resolveCampChoice(exp, disciples, campId, 'purify');
    expect(result.ok).toBe(true);
    expect(result.expedition.miasma).toBe(25);
    expect(result.disciples['d1'].daoHeart).toBe(35);
    expect(result.disciples['d2'].hp).toBe(50);
    expect(result.events.some((event) => event.type === 'MIASMA_CHANGED' && event.value === 25)).toBe(true);
  });

  it('炊烟砺剑：耗干粮 ×3，全队 +45% 生命、+30 道心、迷障 -15', () => {
    const { exp, disciples, campId } = setupCamp();
    const result = resolveCampChoice(exp, disciples, campId, 'feast');
    expect(result.ok).toBe(true);
    expect(countItem(result.expedition.backpack, 'food')).toBe(5);
    expect(result.expedition.miasma).toBe(45);
    expect(result.disciples['d1'].hp).toBe(65);
    expect(result.disciples['d2'].hp).toBe(95);
    expect(result.disciples['d1'].daoHeart).toBe(30);
    expect(result.events.some((event) => event.type === 'MIASMA_CHANGED' && event.value === 45)).toBe(true);
  });

  it('干粮不足 3 份时拒绝炊烟砺剑且不改动任何状态', () => {
    const { exp, disciples, campId } = setupCamp();
    const lowFood: ExpeditionState = { ...exp, backpack: [{ itemId: 'food', kind: 'food', quantity: 2 }] };
    const result = resolveCampChoice(lowFood, disciples, campId, 'feast');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('干粮不足（需 3 份）');
    expect(result.expedition.nodes[campId].cleared).toBe(false);
    expect(result.disciples['d1'].hp).toBe(20);
  });
});

describe('SPEC-024：高阶秘境解锁文案与禁入校验', () => {
  const storeOf = (save: GameSave, tier: ExpeditionTier, partyIds: string[]): GameStore =>
    ({
      save,
      prep: { tier, partyIds, partySlots: [partyIds[0] ?? null, null, null, null], supplies: {} },
    } as unknown as GameStore);

  it('unlockConditionText 给出明确解锁进度文案，prepPartyLegal 阻止未解锁档位出征', () => {
    const { exp, disciples } = initialExpedition();
    const base = makeSave(exp, disciples);
    const locked = storeOf(base, 'deep', ['d1']);
    expect(unlockConditionText(locked, 'outer')).toBe('已开启');
    expect(unlockConditionText(locked, 'deep')).toBe('外围通关 0/2 解锁');
    expect(unlockConditionText(locked, 'abyss')).toBe('深处通关 0/2 解锁');
    expect(unlockConditionText(locked, 'ancient')).toBe('渊隙通关 0/2 解锁');
    expect(prepPartyLegal(locked)).toBe(false);

    const progressed = { ...base, completedRunsByTier: { outer: 1, deep: 2, abyss: 1, ancient: 0 } };
    expect(unlockConditionText(storeOf(progressed, 'deep', ['d1']), 'deep')).toBe('外围通关 1/2 解锁');
    expect(unlockConditionText(storeOf(progressed, 'deep', ['d1']), 'abyss')).toBe('深处通关 2/2 解锁');
    expect(unlockConditionText(storeOf(progressed, 'deep', ['d1']), 'ancient')).toBe('渊隙通关 1/2 解锁');

    const unlocked = {
      ...base,
      completedRunsByTier: { outer: 2, deep: 2, abyss: 0, ancient: 0 },
      disciples: {
        ...disciples,
        d1: { ...disciples['d1'], level: 1 },
        d2: { ...disciples['d2'], level: 3 },
        d3: { ...disciples['d3'], level: 4 },
        d4: { ...disciples['d4'], level: 5 },
      },
    };
    expect(prepPartyLegal(storeOf(unlocked, 'outer', ['d1']))).toBe(true);
    expect(prepPartyLegal(storeOf(unlocked, 'deep', ['d1']))).toBe(false);
    expect(prepPartyLegal(storeOf(unlocked, 'deep', ['d2', 'd3']))).toBe(true);
    expect(prepPartyLegal(storeOf(unlocked, 'deep', ['d4']))).toBe(false);
    expect(prepPartyLegal(storeOf(unlocked, 'abyss', ['d3']))).toBe(false);
    expect(prepPartyLegal(storeOf(unlocked, 'abyss', ['d4']))).toBe(true);
  });
});

describe('SPEC-030：全秘境分级随机法宝奖励', () => {
  const TIER_ORDER: ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];

  it('treasure_041 太虚八卦镜存在且为天级法宝', () => {
    expect(TREASURES['treasure_041']).toBeDefined();
    expect(TREASURES['treasure_041'].tier).toBe('tian');
    expect(TREASURES['treasure_041'].name).toBe('太虚八卦镜');
  });

  it('所有秘境 Elite 掉落均合法，且高品阶（地+天 / 天）比例随秘境等级严格递增', () => {
    const stats = TIER_ORDER.map((tier) => {
      let total = 0;
      let high = 0;
      let tian = 0;
      const kinds = new Set<string>();
      for (let seed = 1; seed <= 1500; seed += 1) {
        const loot = generateBattleLoot(seed, 'elite', 0, tier);
        expect(loot.treasureId).not.toBeNull();
        const treasure = TREASURES[loot.treasureId as string];
        expect(treasure).toBeDefined();
        total += 1;
        kinds.add(loot.treasureId as string);
        if (treasure.tier === 'di' || treasure.tier === 'tian') high += 1;
        if (treasure.tier === 'tian') tian += 1;
      }
      expect(kinds.size).toBeGreaterThan(1);
      return { tier, highRate: high / total, tianRate: tian / total };
    });
    for (let index = 1; index < stats.length; index += 1) {
      expect(stats[index].highRate).toBeGreaterThan(stats[index - 1].highRate);
      expect(stats[index].tianRate).toBeGreaterThan(stats[index - 1].tianRate);
    }
  });

  it('所有秘境宝箱掉落均合法，且高品阶（地+天 / 天）比例随秘境等级严格递增', () => {
    const stats = TIER_ORDER.map((tier) => {
      let total = 0;
      let high = 0;
      let tian = 0;
      let treasures = 0;
      for (let seed = 1; seed <= 4000; seed += 1) {
        const loot = generateChestLoot(seed, { expeditionTier: tier });
        if (!loot.treasureId) continue;
        const treasure = TREASURES[loot.treasureId];
        expect(treasure).toBeDefined();
        treasures += 1;
        total += 1;
        if (treasure.tier === 'di' || treasure.tier === 'tian') high += 1;
        if (treasure.tier === 'tian') tian += 1;
      }
      expect(treasures).toBeGreaterThan(0);
      return { highRate: high / total, tianRate: tian / total };
    });
    for (let index = 1; index < stats.length; index += 1) {
      expect(stats[index].highRate).toBeGreaterThan(stats[index - 1].highRate);
      expect(stats[index].tianRate).toBeGreaterThan(stats[index - 1].tianRate);
    }
  });
});

describe('SPEC-030：全秘境分级随机法宝奖励', () => {
  const TIER_ORDER: ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];

  it('treasure_041 太虚八卦镜存在且为天级法宝', () => {
    expect(TREASURES['treasure_041']).toBeDefined();
    expect(TREASURES['treasure_041'].tier).toBe('tian');
    expect(TREASURES['treasure_041'].name).toBe('太虚八卦镜');
  });

  it('所有秘境 Elite 掉落均合法，且高品阶（地+天 / 天）比例随秘境等级严格递增', () => {
    const stats = TIER_ORDER.map((tier) => {
      let total = 0;
      let high = 0;
      let tian = 0;
      const kinds = new Set<string>();
      for (let seed = 1; seed <= 1500; seed += 1) {
        const loot = generateBattleLoot(seed, 'elite', 0, tier);
        expect(loot.treasureId).not.toBeNull();
        const treasure = TREASURES[loot.treasureId as string];
        expect(treasure).toBeDefined();
        total += 1;
        kinds.add(loot.treasureId as string);
        if (treasure.tier === 'di' || treasure.tier === 'tian') high += 1;
        if (treasure.tier === 'tian') tian += 1;
      }
      expect(kinds.size).toBeGreaterThan(1);
      return { tier, highRate: high / total, tianRate: tian / total };
    });
    for (let index = 1; index < stats.length; index += 1) {
      expect(stats[index].highRate).toBeGreaterThan(stats[index - 1].highRate);
      expect(stats[index].tianRate).toBeGreaterThan(stats[index - 1].tianRate);
    }
  });

  it('所有秘境宝箱掉落均合法，且高品阶（地+天 / 天）比例随秘境等级严格递增', () => {
    const stats = TIER_ORDER.map((tier) => {
      let total = 0;
      let high = 0;
      let tian = 0;
      let treasures = 0;
      for (let seed = 1; seed <= 4000; seed += 1) {
        const loot = generateChestLoot(seed, { expeditionTier: tier });
        if (!loot.treasureId) continue;
        const treasure = TREASURES[loot.treasureId];
        expect(treasure).toBeDefined();
        treasures += 1;
        total += 1;
        if (treasure.tier === 'di' || treasure.tier === 'tian') high += 1;
        if (treasure.tier === 'tian') tian += 1;
      }
      expect(treasures).toBeGreaterThan(0);
      return { highRate: high / total, tianRate: tian / total };
    });
    for (let index = 1; index < stats.length; index += 1) {
      expect(stats[index].highRate).toBeGreaterThan(stats[index - 1].highRate);
      expect(stats[index].tianRate).toBeGreaterThan(stats[index - 1].tianRate);
    }
  });
});


describe('SPEC-032：P0-5 秘境性格/法宝词条与乾坤小袋容量', () => {
  it('清苦自守（food_immunity_chance）与口腹挑剔（food_extra_chance）按存活弟子逐名结算干粮', () => {
    const runFoodCheck = (traitId: string | null, seed: number): number => {
      const { exp, disciples } = initialExpedition();
      const nodes: Record<string, MapNode> = { ...exp.nodes, n0: { ...exp.nodes.n0, nextIds: ['n1', 'n2', 'n3', 'n4'] } };
      for (const id of ['n1', 'n2', 'n3', 'n4']) nodes[id] = { ...nodes[id], type: 'start', nextIds: ['n0'] };
      for (const id of exp.partyOrder) {
        if (traitId) disciples[id].negativeTraits = [{ id: traitId, locked: false }];
      }
      let cur: ExpeditionState = { ...exp, nodes, miasma: 0 };
      let roster = disciples;
      let required: number | null = null;
      for (const nodeId of ['n1', 'n2', 'n3', 'n4']) {
        const moved = moveToMapNode(cur, roster, nodeId, seed);
        cur = moved.nextState.expedition;
        roster = moved.nextState.disciples;
        const check = moved.events.find((event) => event.type === 'FOOD_CHECK');
        if (check) required = check.value ?? null;
        if (nodeId !== 'n4') {
          const back = moveToMapNode(cur, roster, 'n0', seed);
          cur = back.nextState.expedition;
          roster = back.nextState.disciples;
        }
      }
      return required ?? -1;
    };
    expect(runFoodCheck(null, 1)).toBe(4);
    expect(runFoodCheck('neg_034', 1)).toBe(8);
    const immunityResults = Array.from({ length: 20 }, (_, index) => runFoodCheck('pos_034', index + 1));
    expect(immunityResults.every((value) => value <= 4)).toBe(true);
    expect(immunityResults.some((value) => value < 4)).toBe(true);
  });

  it('畏瘴心惊每踏入新节点额外 -5 道心，财迷心窍开箱额外 -15 道心', () => {
    const { exp, disciples } = initialExpedition();
    const nodes: Record<string, MapNode> = {
      ...exp.nodes,
      n0: { ...exp.nodes.n0, nextIds: ['n1'] },
      n1: { ...exp.nodes.n1, type: 'start', nextIds: ['n0'] },
    };
    disciples['d1'].negativeTraits = [{ id: 'neg_049', locked: false }];
    const sensitive = moveToMapNode({ ...exp, nodes, miasma: 0 }, disciples, 'n1', 1);
    expect(sensitive.nextState.disciples['d1'].daoHeart).toBe(-5);
    expect(sensitive.nextState.disciples['d2'].daoHeart).toBe(0);

    const chestNodes: Record<string, MapNode> = {
      ...exp.nodes,
      n0: { ...exp.nodes.n0, nextIds: ['n1'] },
      n1: { ...exp.nodes.n1, type: 'chest', nextIds: ['n0'] },
    };
    const base = initialExpedition();
    const plain = moveToMapNode({ ...base.exp, nodes: chestNodes, miasma: 0 }, base.disciples, 'n1', 7);
    const greedy = initialExpedition();
    greedy.disciples['d1'].negativeTraits = [{ id: 'neg_039', locked: false }];
    const withTrait = moveToMapNode({ ...greedy.exp, nodes: chestNodes, miasma: 0 }, greedy.disciples, 'n1', 7);
    expect(withTrait.nextState.disciples['d1'].daoHeart - plain.nextState.disciples['d1'].daoHeart).toBe(-15);
  });

  it('清心玉佩（post_battle_dao_heart_15）战后胜利为存活出征弟子回复 15 道心并钳制上限', () => {
    const { exp, disciples } = initialExpedition();
    disciples['d1'].treasureIds = ['treasure_013', null, null];
    disciples['d3'].treasureIds = ['treasure_013', null, null];
    const combat = makeVictoryCombat([
      makePlayerUnit('d1', { daoHeart: -10 }),
      makePlayerUnit('d2', { daoHeart: 195 }),
      makePlayerUnit('d3', { daoHeart: 195, hp: 0, isAtDeathsDoor: true }),
      makeEnemyUnit(),
    ]);
    const result = syncCombatOutcomeWithLoot(makeSave(exp, disciples), combat, 3);
    expect(result.nextSave.disciples['d1'].daoHeart).toBe(5);
    expect(result.nextSave.disciples['d2'].daoHeart).toBe(195);
    expect(result.nextSave.disciples['d3'].daoHeart).toBe(200);
  });

  it('乾坤小袋（treasure_028）使行囊容量解析为 14 格', () => {
    expect(resolveMaxSlots([['treasure_001', null, null]])).toBe(12);
    expect(resolveMaxSlots([['treasure_001', null, null], ['treasure_028', null, null]])).toBe(14);
  });
});

describe('SPEC-033：P1-2 分层保底与已探分支不重雾、P1-3 悬赏与目标、P1-4 经验收口', () => {
  it('P1-2：seed 1..50 全部分层约束成立，全图初始 revealed，层 1..7 含宝箱与商店且层 8 全营地', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const nodes = Object.values(generateOuterMap(seed).nextState);
      const l1 = nodes.filter((node) => node.layer === 1);
      const l2 = nodes.filter((node) => node.layer === 2);
      const l8 = nodes.filter((node) => node.layer === 8);
      expect(l1.filter((node) => node.type === 'battle').length).toBeGreaterThanOrEqual(1);
      expect(l1.some((node) => node.type === 'camp' || node.type === 'shop')).toBe(false);
      expect(l2.some((node) => node.type === 'camp')).toBe(false);
      expect(l8.every((node) => node.type === 'camp')).toBe(true);
      expect(nodes.filter((node) => node.type === 'chest').length).toBeGreaterThanOrEqual(2);
      expect(nodes.filter((node) => node.type === 'shop').length).toBeGreaterThanOrEqual(1);
      for (const node of nodes) expect(node.revealed).toBe(true);
    }
  });

  it('P1-2：严格单向推进，不可折返或跨线瞬移', () => {
    const { exp, disciples } = initialExpedition();
    const firstId = exp.nodes.n0.nextIds[0];
    const first = moveToMapNode(exp, disciples, firstId, 1);
    expect(first.nextState.expedition.currentNodeId).toBe(firstId);
    const back = moveToMapNode(first.nextState.expedition, first.nextState.disciples, 'n0', 2);
    expect(back.nextState.expedition.currentNodeId).toBe(firstId);
    const secondId = first.nextState.expedition.nodes[firstId].nextIds[0];
    expect(first.nextState.expedition.nodes.n0.nextIds).not.toContain(secondId);
  });

  it('P1-3：达标时胜利与撤回按秘境档位发放悬赏灵石，团灭不发放', () => {
    const tiers: ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];
    for (const tier of tiers) {
      const { exp, disciples } = initialExpedition();
      const save = makeSave({ ...exp, tier, objectiveCompleted: true, backpack: [], earnedSpiritStones: 0 }, disciples);
      for (const outcome of ['victory', 'retreat'] as const) {
        const result = settleExpedition(save, outcome);
        const event = result.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
        expect(event.value).toBe(OBJECTIVE_BONUS_STONES_BY_TIER[tier]);
        expect(event.data?.objectiveCompleted).toBe(true);
        expect(event.data?.objectiveBonusStones).toBe(OBJECTIVE_BONUS_STONES_BY_TIER[tier]);
        expect(result.nextState.spiritStones - save.spiritStones).toBe(OBJECTIVE_BONUS_STONES_BY_TIER[tier]);
      }
      const wipe = settleExpedition(save, 'wipe');
      expect(wipe.nextState.spiritStones).toBe(save.spiritStones);
      expect(wipe.events.find((candidate) => candidate.type === 'SETTLEMENT')!.data?.objectiveBonusStones).toBe(0);
    }
  });

  it('P1-3：collect_relics 行囊 2 件宝物抵达终点并击败 Boss 时可靠达标', () => {
    const { exp, disciples } = initialExpedition();
    const bag = [{ itemId: 'relic_jade_fragment', kind: 'relic' as const, quantity: 2 }];
    const save = makeSave({
      ...exp,
      objectiveType: 'collect_relics',
      currentNodeId: OUTER_BOSS_NODE_ID,
      backpack: bag,
    }, disciples);
    const combat = makeVictoryCombat(
      [makePlayerUnit('d1'), makeEnemyUnit('monster_stone_smash_ape')],
      { encounterKind: 'elite', backpack: bag },
    );
    const synced = syncCombatOutcomeWithLoot(save, combat, 3);
    expect(synced.nextSave.activeExpedition!.objectiveCompleted).toBe(true);

    const chestRoute: Record<string, MapNode> = { ...exp.nodes };
    const firstTwoIds = Object.keys(chestRoute).filter((id) => id !== 'n0' && id !== OUTER_BOSS_NODE_ID).slice(0, 2);
    for (const id of firstTwoIds) chestRoute[id] = { ...chestRoute[id], type: 'chest', cleared: true };
    const withChests = makeSave({
      ...exp,
      nodes: chestRoute,
      objectiveType: 'collect_relics',
      currentNodeId: OUTER_BOSS_NODE_ID,
      backpack: [],
    }, disciples);
    const byChests = syncCombatOutcomeWithLoot(withChests, makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit()], { backpack: [] }), 3);
    expect(byChests.nextSave.activeExpedition!.objectiveCompleted).toBe(true);

    const notAtBoss = makeSave({ ...exp, objectiveType: 'collect_relics', backpack: bag, currentNodeId: firstTwoIds[0] }, disciples);
    const early = syncCombatOutcomeWithLoot(notAtBoss, makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit()], { backpack: bag }), 3);
    expect(early.nextSave.activeExpedition!.objectiveCompleted).toBe(false);
  });

  it('P1-4：战中胜利不重复累加弟子经验，结算按档位倍率统一发放', () => {
    const { exp, disciples } = initialExpedition();
    const combat = makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit('monster_stone_smash_ape')]);
    const result = syncCombatOutcomeWithLoot(makeSave(exp, disciples), combat, 3);
    expect(result.nextSave.disciples['d1'].exp).toBe(0);
    expect(result.nextSave.disciples['d2'].exp).toBe(0);

    const nodes: Record<string, MapNode> = { ...exp.nodes };
    let clearedBattles = 0;
    for (const node of Object.values(nodes)) {
      if (node.type === 'battle') {
        nodes[node.id] = { ...node, cleared: true };
        clearedBattles += 1;
      }
    }
    const outer = settleExpedition(makeSave({ ...exp, tier: 'outer', nodes }, disciples), 'victory');
    const deep = settleExpedition(makeSave({ ...exp, tier: 'deep', nodes }, disciples), 'victory');
    const outerExp = outer.nextState.disciples['d1'].exp;
    const deepExp = deep.nextState.disciples['d1'].exp;
    expect(outerExp).toBe(Math.floor(Math.round(clearedBattles * 40 * TIER_EXP_MULTIPLIERS.outer) / 4));
    expect(deepExp).toBe(Math.floor(Math.round(clearedBattles * 40 * TIER_EXP_MULTIPLIERS.deep) / 4));
    expect(deepExp).toBeGreaterThan(outerExp);
  });

  it('P1-4：外围未通关 2 次前撤退将 Lv.2 弟子等级与经验钳制在 Lv.2 / 259；通关 2 次后满经验停在 Lv.2 且可破境', () => {
    const { exp, disciples } = initialExpedition();
    disciples['d1'].level = 2;
    disciples['d1'].exp = 255;
    const nodes: Record<string, MapNode> = { ...exp.nodes };
    for (const node of Object.values(nodes)) {
      if (node.type === 'battle') nodes[node.id] = { ...node, cleared: true };
    }
    const save = makeSave({ ...exp, tier: 'outer', nodes }, disciples);
    const capped = settleExpedition(save, 'retreat');
    expect(capped.nextState.disciples['d1'].level).toBe(2);
    expect(capped.nextState.disciples['d1'].exp).toBe(259);
    expect(capped.nextState.disciples['d1'].breakthroughReady).toBe(false);

    const unlocked = { ...save, completedRunsByTier: { ...save.completedRunsByTier, outer: 2 } };
    const allowed = settleExpedition(unlocked, 'retreat');
    // SPEC-055：Lv.2→3 设筑基瓶颈，满经验停在 Lv.2 并置 breakthroughReady（需宗门闭关破境）
    expect(allowed.nextState.disciples['d1'].level).toBe(2);
    expect(allowed.nextState.disciples['d1'].breakthroughReady).toBe(true);
    expect(allowed.nextState.disciples['d1'].exp).toBeLessThanOrEqual(Math.round(260 * 1.3));
  });
});

describe('SPEC-034：战前补给依议备齐', () => {
  it('外围档位灵石充足时全额补齐干粮 8 份与破障珠 3 颗', () => {
    expect(computeRecommendedSupplies('outer', {}, 1000, 12)).toEqual({ food: 8, ward_orb: 3 });
    expect(computeRecommendedSupplies('deep', {}, 1000, 12)).toEqual({ food: 12, ward_orb: 5 });
    expect(computeRecommendedSupplies('abyss', {}, 1000, 12)).toEqual({ food: 16, ward_orb: 6 });
    expect(computeRecommendedSupplies('ancient', {}, 1000, 12)).toEqual({ food: 16, ward_orb: 6 });
  });

  it('灵石受限时优先补足干粮再补破障珠，总花费绝不超过预算', () => {
    // 250 灵石：干粮 8 份 160，余 90 恰可买 2 颗破障珠（90），第 3 颗买不起
    expect(computeRecommendedSupplies('outer', {}, 250, 12)).toEqual({ food: 8, ward_orb: 2 });
    // 100 灵石：仅够 5 份干粮，破障珠 0 颗
    expect(computeRecommendedSupplies('outer', {}, 100, 12)).toEqual({ food: 5 });
    // 预算不足 1 份干粮时不产出任何条目，不出现负数
    expect(computeRecommendedSupplies('outer', {}, 10, 12)).toEqual({});
    expect(computeRecommendedSupplies('outer', {}, -50, 12)).toEqual({});

    const current = { potion_heal: 2 };
    const filled = computeRecommendedSupplies('outer', current, 400, 12);
    expect(filled.potion_heal).toBe(2);
    const addedCost =
      (filled.food - 0) * ITEM_PRICES.food + (filled.ward_orb - 0) * ITEM_PRICES.ward_orb;
    expect(addedCost).toBeLessThanOrEqual(400);
  });

  it('行囊格数受限时只补到容量上限，不超格', () => {
    // 干粮 8 份占 1 格；maxSlots=1 时破障珠无处可放
    expect(computeRecommendedSupplies('outer', {}, 1000, 1)).toEqual({ food: 8 });
    // 已有 1 格丹药占用后只剩 1 格，仅能补干粮
    expect(computeRecommendedSupplies('outer', { potion_heal: 3 }, 1000, 2)).toEqual({ potion_heal: 3, food: 8 });
    // 2 格容量恰好容纳干粮 1 格 + 破障珠 1 格
    expect(computeRecommendedSupplies('outer', {}, 1000, 2)).toEqual({ food: 8, ward_orb: 3 });
    // 已买 6 份干粮（仍占 1 格）补到 8 份不再增格，破障珠 3 颗需另 1 格
    expect(computeRecommendedSupplies('outer', { food: 6 }, 1000, 1)).toEqual({ food: 8 });
    // 容量为 0 时不做任何补足
    expect(computeRecommendedSupplies('outer', {}, 1000, 0)).toEqual({});
  });

  it('已超额购买干粮时保留原数量不回退，仅补齐缺项', () => {
    const kept = computeRecommendedSupplies('outer', { food: 10 }, 1000, 12);
    expect(kept.food).toBe(10);
    expect(kept.ward_orb).toBe(3);
    const deepKept = computeRecommendedSupplies('deep', { food: 14, ward_orb: 6 }, 1000, 12);
    expect(deepKept).toEqual({ food: 14, ward_orb: 6 });
  });
});

describe('SPEC-035：秘境宝肆确定性 4 格与奖励文案', () => {
  const ALL_TIERS: ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];

  it('同 (rngSeed, nodeId, tier) 陈列稳定、最多 4 件且不重复', () => {
    for (const tier of ALL_TIERS) {
      const first = getDungeonShopStock(42, 'shop_a', tier, 4);
      const second = getDungeonShopStock(42, 'shop_a', tier, 4);
      expect(first.length).toBeLessThanOrEqual(4);
      expect(first.length).toBeGreaterThan(0);
      expect(second.map((item) => item.id)).toEqual(first.map((item) => item.id));
      const ids = first.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const item of first) {
        expect(TREASURES[item.id]).toBeDefined();
        expect(item.tier).toBe(TREASURES[item.id].tier);
      }
    }
  });

  it('不同种子/节点/品阶的抽样均不重复且不超过 limit 与全池数量', () => {
    const seeds = [1, 7, 42, 999, 123456];
    const nodeIds = ['n0', 'n5', 'shop_a', 'shop_b'];
    for (const tier of ALL_TIERS) {
      for (const seed of seeds) {
        for (const nodeId of nodeIds) {
          const stock = getDungeonShopStock(seed, nodeId, tier, 4);
          const ids = stock.map((item) => item.id);
          expect(ids.length).toBeLessThanOrEqual(4);
          expect(new Set(ids).size).toBe(ids.length);
          for (const item of stock) expect(TREASURES[item.id]).toBeDefined();
        }
      }
    }
    expect(getDungeonShopStock(42, 'shop_a', 'outer', 0)).toEqual([]);
    expect(getDungeonShopStock(42, 'shop_a', 'outer', -3)).toEqual([]);
    const huge = getDungeonShopStock(42, 'shop_a', 'outer', 999);
    expect(huge.length).toBe(TREASURE_LIST.length);
    expect(new Set(huge.map((item) => item.id)).size).toBe(huge.length);
  });

  it('买入后记录到 purchasedShopItems，同节点重复购买同一法宝被拒且不扣灵石', () => {
    const { exp, disciples } = initialExpedition();
    const shopNode = Object.values(exp.nodes).find((node) => node.type === 'shop');
    expect(shopNode).toBeDefined();
    const nodeId = shopNode!.id;
    const richSave: GameSave = { ...makeSave({ ...exp, currentNodeId: nodeId, backpack: [], earnedSpiritStones: 0 }, disciples), spiritStones: 99999 };
    const stock = getDungeonShopStock(richSave.rngSeed, nodeId, exp.tier, 4);
    expect(stock.length).toBeGreaterThanOrEqual(2);
    const [firstItem, secondItem] = stock;

    const bought = buyDungeonTreasure(richSave, firstItem.id);
    expect(bought.ok).toBe(true);
    expect(bought.nextSave.activeExpedition!.purchasedShopItems?.[nodeId]).toContain(firstItem.id);
    const afterFirstStones = bought.nextSave.spiritStones;
    expect(afterFirstStones).toBeLessThan(richSave.spiritStones);

    const duplicate = buyDungeonTreasure(bought.nextSave, firstItem.id);
    expect(duplicate.ok).toBe(false);
    expect(duplicate.reason).toContain('售罄');
    expect(duplicate.nextSave.spiritStones).toBe(afterFirstStones);
    expect(duplicate.nextSave.activeExpedition!.purchasedShopItems?.[nodeId]).toEqual([firstItem.id]);

    const boughtSecond = buyDungeonTreasure(bought.nextSave, secondItem.id);
    expect(boughtSecond.ok).toBe(true);
    expect(boughtSecond.nextSave.activeExpedition!.purchasedShopItems?.[nodeId]).toEqual([firstItem.id, secondItem.id]);
  });

  it('通关灵石与通关法宝文案四档齐全并与悬赏常量、精英必掉权重对齐', () => {
    const tierLabels: Record<QualityTier, string> = { huang: '黄', xuan: '玄', di: '地', tian: '天' };
    for (const tier of ALL_TIERS) {
      const stoneText = TIER_STONE_REWARD_TEXT[tier];
      expect(stoneText).toBeTruthy();
      expect(stoneText).toContain(`悬赏 +${OBJECTIVE_BONUS_STONES_BY_TIER[tier]}`);

      const treasureText = TIER_TREASURE_REWARD_TEXT[tier];
      expect(treasureText).toContain('必得 1 件');
      const weights = TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier].elite;
      for (const quality of Object.keys(weights) as QualityTier[]) {
        const weight = weights[quality];
        if (weight > 0) expect(treasureText).toContain(`${tierLabels[quality]}${weight}%`);
        else expect(treasureText).not.toContain(tierLabels[quality]);
      }
    }
  });
});

describe('SPEC-036：确定性具体通关奖励与 100% 兑现', () => {
  const TIERS: ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];

  it('出征锁定当轮奖励，击败镇境大妖 100% 发放指定法宝与通关灵石，轮次推进后刷新下一轮', () => {
    const base: GameSave = { ...createInitialSave(2024), spiritStones: 5000 };
    const ids = Object.keys(base.disciples);
    const offer = getTierRewardOffer(base, 'outer');
    const started = startExpedition(base, 'outer', ids, []);
    expect(started.ok).toBe(true);
    const exp = started.nextSave.activeExpedition!;
    expect(exp.clearRewardStones).toBe(offer.clearStones);
    expect(exp.clearRewardTreasureId).toBe(offer.treasureId);

    // 旧存档无 tierRewards 时，出征仍按同一确定性回退锁定并兑现
    const legacy: GameSave = { ...base };
    delete legacy.tierRewards;
    const legacyOffer = getTierRewardOffer(legacy, 'outer');
    const legacyStarted = startExpedition(legacy, 'outer', ids, []);
    expect(legacyStarted.ok).toBe(true);
    expect(legacyStarted.nextSave.activeExpedition!.clearRewardStones).toBe(legacyOffer.clearStones);
    expect(legacyStarted.nextSave.activeExpedition!.clearRewardTreasureId).toBe(legacyOffer.treasureId);

    const bossSave: GameSave = {
      ...started.nextSave,
      activeExpedition: {
        ...exp,
        currentNodeId: OUTER_BOSS_NODE_ID,
        backpack: [],
        earnedSpiritStones: 0,
      },
    };
    const combat = makeVictoryCombat(
      [makePlayerUnit(ids[0]), makeEnemyUnit('monster_stone_smash_ape')],
      { encounterKind: 'elite', backpack: [] },
    );
    const synced = syncCombatOutcomeWithLoot(bossSave, combat, 3);
    expect(synced.isFinalBossVictory).toBe(true);
    expect(synced.loot?.treasureId).toBe(offer.treasureId);
    const backpackIds = (synced.nextSave.activeExpedition?.backpack ?? [])
      .filter((slot) => slot.kind === 'treasure')
      .map((slot) => slot.itemId);
    expect(backpackIds).toEqual([offer.treasureId]);

    const settled = settleExpedition(synced.nextSave, 'victory');
    const event = settled.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(event.data?.clearRewardStones).toBe(offer.clearStones);
    expect(event.data?.clearRewardTreasureId).toBe(offer.treasureId);
    const beforeStones = synced.nextSave.spiritStones;
    const relicRefund = (synced.nextSave.activeExpedition?.backpack ?? [])
      .filter((slot) => slot.kind === 'relic')
      .reduce((sum, slot) => sum + (ITEMS[slot.itemId]?.refundValue ?? 0) * slot.quantity, 0);
    const expectedDelta =
      offer.clearStones + Number(event.data?.objectiveBonusStones ?? 0) + (synced.loot?.spiritStones ?? 0) + relicRefund;
    expect(settled.nextState.spiritStones - beforeStones).toBe(expectedDelta);
    expect(settled.nextState.inventoryTreasureIds).toContain(offer.treasureId);
    expect(settled.nextState.turnCount).toBe(started.nextSave.turnCount + 1);
    expect(settled.nextState.tierRewards).toEqual(
      rollTierRewards(settled.nextState.rngSeed, settled.nextState.turnCount),
    );

    // 撤回不发放通关灵石（仅结算应有回收与已获灵石）
    const retreat = settleExpedition(bossSave, 'retreat');
    const retreatEvent = retreat.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(retreatEvent.data?.clearRewardStones).toBe(0);
    expect(retreat.nextState.spiritStones - bossSave.spiritStones).toBe(0);
    expect(retreat.nextState.tierRewards).toEqual(
      rollTierRewards(retreat.nextState.rngSeed, retreat.nextState.turnCount),
    );
  });
});

describe('SPEC-037 P0-5：团灭没收本趟收益', () => {
  it('settleExpedition(wipe) 不发放已获灵石与行囊折现且法宝不入库，retreat 照常带回', () => {
    const { exp, disciples } = initialExpedition();
    const save = makeSave(
      {
        ...exp,
        objectiveCompleted: true,
        earnedSpiritStones: 260,
        backpack: [
          { itemId: 'food', kind: 'food', quantity: 4 },
          { itemId: 'relic_jade_fragment', kind: 'relic', quantity: 2 },
          { itemId: 'treasure_001', kind: 'treasure', quantity: 1 },
        ],
      },
      disciples,
    );
    const wipe = settleExpedition(save, 'wipe');
    expect(wipe.nextState.spiritStones).toBe(save.spiritStones);
    expect(wipe.nextState.inventoryTreasureIds).not.toContain('treasure_001');
    expect(wipe.events.find((event) => event.type === 'SETTLEMENT')!.value).toBe(0);

    const retreat = settleExpedition(save, 'retreat');
    expect(retreat.nextState.inventoryTreasureIds).toContain('treasure_001');
    const event = retreat.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(retreat.nextState.spiritStones - save.spiritStones).toBe(event.value);
    expect(event.value).toBeGreaterThan(260);
  });
});

describe('SPEC-041 Phase 3A：三选一悬赏、强敌、宝箱二选一与干粮错峰', () => {
  const TIERS: ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];

  it('三档悬赏倍率：0.8x / 0.8x / 3.6x 按档位精确，旧 explore/collect_relics 维持 1.0x', () => {
    expect(SELECTABLE_OBJECTIVE_TYPES).toEqual(['battle_hardened', 'slay_miniboss', 'slay_elite']);
    const expectedStones: Record<ExpeditionTier, Record<string, number>> = {
      outer: { battle_hardened: 200, slay_miniboss: 200, slay_elite: 900, explore: 250, collect_relics: 250 },
      deep: { battle_hardened: 300, slay_miniboss: 300, slay_elite: 1350, explore: 375, collect_relics: 375 },
      abyss: { battle_hardened: 440, slay_miniboss: 440, slay_elite: 1980, explore: 550, collect_relics: 550 },
      ancient: { battle_hardened: 600, slay_miniboss: 600, slay_elite: 2700, explore: 750, collect_relics: 750 },
    };
    for (const tier of TIERS) {
      for (const objectiveType of ['battle_hardened', 'slay_miniboss', 'slay_elite', 'explore', 'collect_relics'] as const) {
        expect(getObjectiveBonusStones(tier, objectiveType)).toBe(expectedStones[tier][objectiveType]);
      }
    }
  });

  it('battle_hardened：4 场非终局战斗后首次达标 objectiveJustCompleted，结算 +35% 经验与 0.8x 悬赏灵石', () => {
    const { exp, disciples } = initialExpedition();
    const battleIds = ['b1', 'b2', 'b3', 'b4'];
    const nodes: Record<string, MapNode> = {
      n0: { ...exp.nodes.n0 },
      n19: { ...exp.nodes[OUTER_BOSS_NODE_ID] },
    };
    for (const id of battleIds) {
      nodes[id] = { ...exp.nodes.n0, id, layer: 2, type: 'battle', cleared: false, nextIds: [] };
    }
    let save = makeSave({
      ...exp,
      objectiveType: 'battle_hardened',
      objectiveCompleted: false,
      clearedCombatCount: 0,
      nodes,
      currentNodeId: 'n0',
      backpack: [{ itemId: 'food', kind: 'food', quantity: 4 }],
      earnedSpiritStones: 0,
    }, disciples);

    for (let index = 0; index < battleIds.length; index += 1) {
      save = {
        ...save,
        activeExpedition: { ...save.activeExpedition!, currentNodeId: battleIds[index] },
      };
      const combat = makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit()]);
      const synced = syncCombatOutcomeWithLoot(save, combat, 11 + index, { autoStoreItems: false });
      save = synced.nextSave;
      expect(save.activeExpedition!.clearedCombatCount).toBe(index + 1);
      expect(synced.objectiveJustCompleted).toBe(index === battleIds.length - 1);
      expect(save.activeExpedition!.objectiveCompleted).toBe(index === battleIds.length - 1);
    }

    // 结算：4 场战斗 rawExp = 160；达标 +35% 取整 216，团均 54；悬赏灵石 200；无损返宗不扣道心
    for (const disciple of Object.values(save.disciples)) {
      disciple.daoHeart = 20;
      disciple.exp = 0;
    }
    save = { ...save, spiritStones: 0, activeExpedition: { ...save.activeExpedition!, earnedSpiritStones: 0, backpack: [] } };
    const settled = settleExpedition(save, 'retreat');
    const event = settled.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(event.data?.objectiveCompleted).toBe(true);
    expect(event.data?.objectiveExpBonusPct).toBe(Math.round(OBJECTIVE_EXP_BONUS_RATIO * 100));
    expect(event.data?.objectiveBonusStones).toBe(200);
    expect(event.data?.penaltyFreeRetreat).toBe(true);
    expect(event.data?.clearRewardStones).toBe(0);
    expect(event.value).toBe(200);
    expect(settled.nextState.spiritStones).toBe(200);
    for (const id of ['d1', 'd2', 'd3', 'd4']) {
      expect(settled.nextState.disciples[id].daoHeart).toBe(20);
      expect(settled.nextState.disciples[id].exp).toBe(54);
    }
    expect(settled.nextState.completedRunsByTier.outer).toBe(0);
  });

  it('slay_miniboss：出征预锁定本档普通池法宝，达标发放 0.8x 悬赏灵石与 1 件悬赏法宝', () => {
    const base = createInitialSave(2024);
    const ids = Object.keys(base.disciples);
    const started = startExpedition(base, 'outer', ids, [], 'slay_miniboss');
    expect(started.ok).toBe(true);
    const exp = started.nextSave.activeExpedition!;
    expect(exp.objectiveType).toBe('slay_miniboss');
    const lockedId = exp.objectiveRewardTreasureId!;
    expect(TREASURES[lockedId]).toBeDefined();
    expect(TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer.normal[TREASURES[lockedId].tier]).toBeGreaterThan(0);
    // 确定性：同存档同档位同悬赏重复出征得到同一法宝
    expect(startExpedition(base, 'outer', ids, [], 'slay_miniboss').nextSave.activeExpedition!.objectiveRewardTreasureId).toBe(lockedId);

    const ready = {
      ...started.nextSave,
      spiritStones: 0,
      activeExpedition: {
        ...exp,
        objectiveCompleted: true,
        backpack: [],
        earnedSpiritStones: 0,
        nodes: {
          ...exp.nodes,
          [exp.currentNodeId]: { ...exp.nodes[exp.currentNodeId], cleared: false },
        },
      },
    };
    const settled = settleExpedition(ready, 'retreat');
    const event = settled.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(event.data?.objectiveBonusStones).toBe(200);
    expect(event.data?.objectiveRewardTreasureId).toBe(lockedId);
    expect(event.value).toBe(200);
    expect(settled.nextState.inventoryTreasureIds).toContain(lockedId);
    expect(settled.nextState.disciples[ids[0]].daoHeart).toBe(ready.disciples[ids[0]].daoHeart);
    expect(settled.nextState.completedRunsByTier.outer).toBe(0);

    // 缺省未预锁定（旧存档）时结算确定性补抽本档普通池法宝
    const legacy = {
      ...ready,
      activeExpedition: { ...ready.activeExpedition!, objectiveRewardTreasureId: undefined },
    };
    const fallback = settleExpedition(legacy, 'retreat');
    const fallbackEvent = fallback.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    const rewardId = fallbackEvent.data?.objectiveRewardTreasureId as string;
    expect(TREASURES[rewardId]).toBeDefined();
    expect(TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer.normal[TREASURES[rewardId].tier]).toBeGreaterThan(0);
    expect(fallback.nextState.inventoryTreasureIds).toContain(rewardId);

    // pickObjectiveBonusTreasure 输出始终落在本档普通池
    for (let seed = 1; seed <= 30; seed += 1) {
      const picked = pickObjectiveBonusTreasure(seed, 'outer');
      expect(picked.value).toBeTruthy();
      expect(TREASURE_TIER_WEIGHTS_BY_EXPEDITION.outer.normal[TREASURES[picked.value!].tier]).toBeGreaterThan(0);
    }
  });

  it('slay_elite：3.6x 巨额悬赏灵石 900/1350/1980/2700 按档位精确兑现', () => {
    const expected: Record<ExpeditionTier, number> = { outer: 900, deep: 1350, abyss: 1980, ancient: 2700 };
    for (const tier of TIERS) {
      const { exp, disciples } = initialExpedition();
      const save = makeSave({
        ...exp,
        tier,
        objectiveType: 'slay_elite',
        objectiveCompleted: true,
        backpack: [],
        earnedSpiritStones: 0,
      }, disciples);
      const settled = settleExpedition({ ...save, spiritStones: 0 }, 'victory');
      const event = settled.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
      expect(event.data?.objectiveBonusStones).toBe(expected[tier]);
      expect(settled.nextState.spiritStones).toBe(expected[tier]);
    }
  });

  it('悬赏达标撤回：道心 0 扣减、经验 100%、悬赏全额且不递增通关次数/不发通关灵石；未达标仍 -50/-40%；达标后团灭全额没收', () => {
    const setup = () => {
      const { exp, disciples } = initialExpedition();
      for (const disciple of Object.values(disciples)) disciple.daoHeart = 20;
      const nodes: Record<string, MapNode> = {
        n0: { ...exp.nodes.n0, cleared: false },
        n19: { ...exp.nodes[OUTER_BOSS_NODE_ID], cleared: false },
      };
      for (const id of ['b1', 'b2', 'b3', 'b4']) {
        nodes[id] = { ...exp.nodes.n0, id, layer: 2, type: 'battle', cleared: true, nextIds: [] };
      }
      const baseExp: ExpeditionState = {
        ...exp,
        objectiveType: 'explore',
        objectiveCompleted: true,
        nodes,
        backpack: [],
        earnedSpiritStones: 0,
        clearRewardStones: 300,
        clearRewardTreasureId: 'treasure_001',
      };
      return { baseExp, disciples };
    };

    // 达标撤回：4 场战斗 rawExp 160 → 100% = 160，团均 40；悬赏 250；道心不扣；胜利通关奖励不发；通关次数不加
    const done = setup();
    const retreated = settleExpedition({ ...makeSave(done.baseExp, done.disciples), spiritStones: 0 }, 'retreat');
    const doneEvent = retreated.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(doneEvent.data?.penaltyFreeRetreat).toBe(true);
    expect(doneEvent.data?.objectiveBonusStones).toBe(250);
    expect(doneEvent.data?.clearRewardStones).toBe(0);
    expect(doneEvent.value).toBe(250);
    expect(retreated.nextState.spiritStones).toBe(250);
    expect(retreated.nextState.completedRunsByTier.outer).toBe(0);
    expect(retreated.nextState.inventoryTreasureIds).not.toContain('treasure_001');
    for (const id of ['d1', 'd2', 'd3', 'd4']) {
      expect(retreated.nextState.disciples[id].daoHeart).toBe(20);
      expect(retreated.nextState.disciples[id].exp).toBe(40);
    }

    // 未达标撤回：道心 -50、经验 40%（160→64，团均 16）、无悬赏
    const undone = setup();
    const failed = settleExpedition({ ...makeSave({ ...undone.baseExp, objectiveCompleted: false }, undone.disciples), spiritStones: 0 }, 'retreat');
    const failedEvent = failed.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(failedEvent.data?.penaltyFreeRetreat).toBe(false);
    expect(failedEvent.data?.objectiveBonusStones).toBe(0);
    expect(failedEvent.value).toBe(0);
    expect(failed.nextState.spiritStones).toBe(0);
    for (const id of ['d1', 'd2', 'd3', 'd4']) {
      expect(failed.nextState.disciples[id].daoHeart).toBe(-30);
      expect(failed.nextState.disciples[id].exp).toBe(16);
    }

    // 达标后团灭：全额没收（含悬赏灵石与悬赏法宝）
    const wiped = setup();
    const successReward = makeSave({
      ...wiped.baseExp,
      objectiveType: 'slay_miniboss',
      objectiveRewardTreasureId: 'treasure_002',
      earnedSpiritStones: 500,
    }, wiped.disciples);
    const wipe = settleExpedition({ ...successReward, spiritStones: 0 }, 'wipe');
    const wipeEvent = wipe.events.find((candidate) => candidate.type === 'SETTLEMENT')!;
    expect(wipeEvent.data?.objectiveBonusStones).toBe(0);
    expect(wipeEvent.value).toBe(0);
    expect(wipe.nextState.spiritStones).toBe(0);
    expect(wipe.nextState.inventoryTreasureIds).toEqual([]);
  });

  it('中段强敌：50 种子全含层 4–6 miniboss 且同层保留绕行路径，胜利非终局、全队道心 +15 并累计战斗场次', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const nodes = Object.values(generateOuterMap(seed).nextState);
      const minibosses = nodes.filter((node) => node.type === 'miniboss');
      expect(minibosses.length).toBeGreaterThanOrEqual(1);
      expect(minibosses.length).toBeLessThanOrEqual(2);
      for (const node of minibosses) {
        expect(node.layer).toBeGreaterThanOrEqual(4);
        expect(node.layer).toBeLessThanOrEqual(6);
        const sameLayer = nodes.filter((candidate) => candidate.layer === node.layer);
        expect(sameLayer.some((candidate) => candidate.type !== 'miniboss')).toBe(true);
        const parents = nodes.filter((candidate) => candidate.nextIds.includes(node.id));
        expect(parents.every((parent) => parent.type !== 'miniboss')).toBe(true);
      }
    }

    const { exp, disciples } = initialExpedition();
    const nodes = generateOuterMap(42).nextState;
    const minibossNode = Object.values(nodes).find((node) => node.type === 'miniboss')!;
    expect(minibossNode).toBeDefined();
    const save = makeSave({
      ...exp,
      objectiveType: 'battle_hardened',
      objectiveCompleted: false,
      clearedCombatCount: 0,
      nodes,
      currentNodeId: minibossNode.id,
      backpack: [],
      earnedSpiritStones: 0,
    }, disciples);
    const combat = makeVictoryCombat(
      [makePlayerUnit('d1', { daoHeart: 0 }), makePlayerUnit('d2', { daoHeart: 0 }), makeEnemyUnit()],
      { encounterKind: 'miniboss' },
    );
    const synced = syncCombatOutcomeWithLoot(save, combat, 9, { autoStoreItems: false });
    expect(synced.isFinalBossVictory).toBe(false);
    expect(synced.nextSave.activeExpedition!.nodes[minibossNode.id].cleared).toBe(true);
    expect(synced.nextSave.activeExpedition!.clearedCombatCount).toBe(1);
    expect(synced.nextSave.disciples['d1'].daoHeart).toBe(15);
    expect(synced.nextSave.disciples['d2'].daoHeart).toBe(15);
    expect(synced.objectiveJustCompleted).toBe(false);

    // 中段强敌战利品：90–150 灵石、保底 2 件精英宝物、法宝率 50%+（绝域必掉）
    for (let seed = 1; seed <= 200; seed += 1) {
      const loot = generateBattleLoot(seed, 'miniboss', 0, 'outer');
      expect(loot.spiritStones).toBeGreaterThanOrEqual(90);
      expect(loot.spiritStones).toBeLessThanOrEqual(150);
      expect(loot.relicIds.length).toBeGreaterThanOrEqual(2);
      const deepLoot = generateBattleLoot(seed, 'miniboss', 91, 'outer');
      expect(deepLoot.treasureId).not.toBeNull();
    }
    expect(MINIBOSS_BASE_EXP).toBe(110);
  });

  it('宝箱二选一：safe 0 伏击 0 迷障 50–80 灵石；deep 迷障 +12、道心 -10、40% 伏击、100–160 灵石', () => {
    let safeTreasureHits = 0;
    let deepAmbushHits = 0;
    let deepTreasureHits = 0;
    for (let seed = 1; seed <= 500; seed += 1) {
      const safe = generateChestChoiceLoot(seed, 'safe', { expeditionTier: 'outer' });
      expect(safe.ambush).toBe(false);
      expect(safe.daoHeartChange).toBe(0);
      expect(safe.spiritStones).toBeGreaterThanOrEqual(50);
      expect(safe.spiritStones).toBeLessThanOrEqual(80);
      expect(safe.relicId).toBeTruthy();
      if (safe.treasureId) safeTreasureHits += 1;

      const deep = generateChestChoiceLoot(seed, 'deep', { expeditionTier: 'outer' });
      expect(deep.daoHeartChange).toBe(-10);
      expect(deep.spiritStones).toBeGreaterThanOrEqual(100);
      expect(deep.spiritStones).toBeLessThanOrEqual(160);
      expect(deep.relicId).toBeTruthy();
      if (deep.ambush) deepAmbushHits += 1;
      if (deep.treasureId) deepTreasureHits += 1;
    }
    expect(safeTreasureHits).toBeGreaterThan(30);
    expect(safeTreasureHits).toBeLessThan(120);
    expect(deepAmbushHits).toBeGreaterThan(150);
    expect(deepAmbushHits).toBeLessThan(250);
    expect(deepTreasureHits).toBeGreaterThan(250);

    // 实战：deep 额外迷障 +12 并应用道心 -10 与财迷特质 -15；未伏击置 cleared
    const { exp, disciples } = initialExpedition();
    disciples['d1'].negativeTraits = [{ id: 'neg_039', locked: false }];
    const chestId = Object.values(exp.nodes).find((node) => node.type === 'chest')!.id;
    const chestNodes: Record<string, MapNode> = {
      ...exp.nodes,
      n0: { ...exp.nodes.n0, nextIds: [chestId] },
      [chestId]: { ...exp.nodes[chestId], type: 'chest', cleared: false },
    };
    let seed = 1;
    let preview = generateChestChoiceLoot(seed, 'deep', {});
    while (preview.ambush && seed < 500) {
      seed += 1;
      preview = generateChestChoiceLoot(seed, 'deep', {});
    }
    const baseExp: ExpeditionState = { ...exp, nodes: chestNodes, currentNodeId: 'n0', miasma: 0, backpack: [], earnedSpiritStones: 0 };
    const deepResult = resolveChestChoice(baseExp, disciples, chestId, 'deep', seed, { autoStoreItems: false });
    expect(deepResult.nextState.expedition.miasma).toBe(12);
    expect(deepResult.nextState.disciples['d1'].daoHeart).toBe(-25);
    expect(deepResult.nextState.disciples['d2'].daoHeart).toBe(-10);
    expect(deepResult.nextState.expedition.earnedSpiritStones).toBe(preview.spiritStones);
    expect(deepResult.nextState.expedition.nodes[chestId].cleared).toBe(true);
    expect(deepResult.nextState.triggeredEncounter).toBe('none');
    expect(deepResult.nextState.loot.ambush).toBe(false);

    // safe 不增迷障
    const safeBase: ExpeditionState = { ...baseExp, nodes: { ...chestNodes, [chestId]: { ...chestNodes[chestId], cleared: false } } };
    const safeResult = resolveChestChoice(safeBase, disciples, chestId, 'safe', 3, { autoStoreItems: true });
    expect(safeResult.nextState.expedition.miasma).toBe(0);
    expect(safeResult.nextState.expedition.nodes[chestId].cleared).toBe(true);
    expect(safeResult.nextState.expedition.backpack.some((slot) => slot.itemId === safeResult.nextState.loot.relicId)).toBe(true);
  });

  it('干粮错峰与营地再平衡：9 步仅第 3、6 步检定（镇境大妖不触发），feast 需 3 粮回 45% HP/+30 道心/-15 迷障', () => {
    expect(FOOD_CHECK_INTERVAL).toBe(3);
    const { exp, disciples } = initialExpedition();
    for (const disciple of Object.values(disciples)) {
      disciple.hp = 100;
      disciple.daoHeart = 0;
    }
    const chain: Record<string, MapNode> = {};
    const ids = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n19'];
    ids.forEach((id, index) => {
      const isStart = index === 0;
      const isBoss = index === ids.length - 1;
      chain[id] = {
        id,
        layer: index,
        lane: 0,
        type: isStart ? 'start' : isBoss ? 'elite' : 'battle',
        nextIds: index < ids.length - 1 ? [ids[index + 1]] : [],
        visited: isStart,
        unlocked: isStart,
        cleared: false,
        revealed: true,
      };
    });
    let cur: ExpeditionState = { ...exp, nodes: chain, currentNodeId: 'n0', unlockedNewNodeCount: 0, miasma: 0, backpack: [{ itemId: 'food', kind: 'food', quantity: 20 }] };
    let roster = disciples;
    const checkSteps: number[] = [];
    let guard = 0;
    while (cur.currentNodeId !== 'n19' && guard < 12) {
      const nextId = cur.nodes[cur.currentNodeId].nextIds[0];
      const moved = moveToMapNode(cur, roster, nextId, 5, { deferChestChoice: true });
      cur = moved.nextState.expedition;
      roster = moved.nextState.disciples;
      for (const event of moved.events) {
        if (event.type === 'FOOD_CHECK') checkSteps.push(cur.unlockedNewNodeCount);
      }
      guard += 1;
    }
    expect(cur.currentNodeId).toBe('n19');
    expect(cur.unlockedNewNodeCount).toBe(9);
    expect(checkSteps).toEqual([3, 6]);
    expect(countItem(cur.backpack, 'food')).toBe(20 - 8);

    // 营地三选一再平衡
    const campBase: ExpeditionState = {
      ...exp,
      miasma: 60,
      backpack: [{ itemId: 'food', kind: 'food', quantity: 20 }],
      currentNodeId: 'camp1',
      nodes: {
        ...exp.nodes,
        camp1: { ...exp.nodes.n0, id: 'camp1', layer: 3, type: 'camp', cleared: false, nextIds: [] },
      },
    };
    const weakDisciples = Object.fromEntries(
      Object.entries(disciples).map(([id, disciple]) => [id, { ...disciple, hp: 20, maxHp: 100, daoHeart: 0 }]),
    ) as Record<string, Disciple>;
    const heal = resolveCampChoice(campBase, weakDisciples, 'camp1', 'heal');
    expect(heal.ok).toBe(true);
    expect(heal.disciples['d1'].hp).toBe(60);
    expect(heal.disciples['d1'].daoHeart).toBe(15);

    const feast = resolveCampChoice(campBase, weakDisciples, 'camp1', 'feast');
    expect(feast.ok).toBe(true);
    expect(feast.disciples['d1'].hp).toBe(65);
    expect(feast.disciples['d1'].daoHeart).toBe(30);
    expect(feast.expedition.miasma).toBe(45);
    expect(countItem(feast.expedition.backpack, 'food')).toBe(20 - 3);

    const lowFood = { ...campBase, backpack: [{ itemId: 'food', kind: 'food' as const, quantity: 2 }] };
    const refused = resolveCampChoice(lowFood, weakDisciples, 'camp1', 'feast');
    expect(refused.ok).toBe(false);
    expect(refused.reason).toBe('干粮不足（需 3 份）');
  });
});

describe('SPEC-051：随机图悬赏可达性保底与干粮文案一致性', () => {
  it('连续 500 种子：每图强敌 >=1、单条路径非终局战斗 >=4，且既有 DAG 不变量不破坏', () => {
    for (let seed = 1; seed <= 500; seed += 1) {
      const nodes = generateOuterMap(seed).nextState;
      const list = Object.values(nodes);
      expect(countMinibossNodes(nodes)).toBeGreaterThanOrEqual(1);
      expect(maxNonFinalBattlesOnPath(nodes)).toBeGreaterThanOrEqual(OBJECTIVE_BATTLE_HARDENED_TARGET);
      expect(list.filter((node) => node.type === 'chest').length).toBeGreaterThanOrEqual(2);
      expect(list.filter((node) => node.type === 'shop').length).toBeGreaterThanOrEqual(1);
      for (const node of list) {
        if (node.layer === 1) expect(['battle', 'chest']).toContain(node.type);
        if (node.layer === 8) expect(node.type).toBe('camp');
        for (const nextId of node.nextIds) {
          const next = nodes[nextId];
          expect(next).toBeDefined();
          if (node.type === 'shop') expect(next.type).not.toBe('shop');
          if (node.type === 'camp') expect(next.type).not.toBe('camp');
        }
      }
      // 每个节点都必须能沿有向边汇入终点 n19
      const canReachBoss: Record<string, boolean> = {};
      const maxLayer = Math.max(...list.map((node) => node.layer));
      for (let layer = maxLayer; layer >= 0; layer -= 1) {
        for (const node of list.filter((candidate) => candidate.layer === layer)) {
          canReachBoss[node.id] = node.nextIds.length === 0
            ? node.id === OUTER_BOSS_NODE_ID
            : node.nextIds.some((nextId) => Boolean(canReachBoss[nextId]));
        }
      }
      for (const node of list) expect(canReachBoss[node.id]).toBe(true);
    }
  });

  it('ITEMS.food 文案对齐每 3 个新节点、破障珠标注战中使用', () => {
    expect(ITEMS.food.effectBrief).toContain('3');
    expect(ITEMS.food.effectBrief).not.toContain('4');
    expect(ITEMS.food.effectDetail).toContain('每 3 个新节点');
    expect(ITEMS.food.effectDetail).not.toContain('每 4');
    expect(ITEMS.ward_orb.effectDetail).toContain('战斗');
  });
});

describe('SPEC-053：随机地图强敌可绕行与最低战斗下限不变量', () => {
  it('连续 1000 种子：强敌可绕行、单路径非终局战斗 ∈ [2, ...] 且 >=4、强敌 >=1 与全部 DAG 不变量', () => {
    expect(MIN_NON_FINAL_BATTLES_ON_PATH).toBe(2);
    for (let seed = 1; seed <= 1000; seed += 1) {
      const nodes = generateOuterMap(seed).nextState;
      const list = Object.values(nodes);

      expect(countMinibossNodes(nodes)).toBeGreaterThanOrEqual(1);
      expect(hasMinibossFreePath(nodes)).toBe(true);
      expect(maxNonFinalBattlesOnPath(nodes)).toBeGreaterThanOrEqual(OBJECTIVE_BATTLE_HARDENED_TARGET);
      expect(minNonFinalBattlesOnPath(nodes)).toBeGreaterThanOrEqual(MIN_NON_FINAL_BATTLES_ON_PATH);

      // 既有 DAG 不变量回归
      expect(list.filter((node) => node.type === 'chest').length).toBeGreaterThanOrEqual(2);
      expect(list.filter((node) => node.type === 'shop').length).toBeGreaterThanOrEqual(1);
      expect(nodes[OUTER_BOSS_NODE_ID].type).toBe('elite');
      const l1 = list.filter((node) => node.layer === 1);
      expect(l1.some((node) => node.type === 'battle')).toBe(true);
      for (const node of l1) expect(['battle', 'chest']).toContain(node.type);
      for (const node of list) {
        if (node.layer === 8) expect(node.type).toBe('camp');
        if (node.layer >= 4 && node.layer <= 6 && node.type === 'miniboss') {
          const layerNodes = list.filter((candidate) => candidate.layer === node.layer);
          expect(layerNodes.filter((candidate) => candidate.type !== 'miniboss').length).toBeGreaterThanOrEqual(2);
        }
        for (const nextId of node.nextIds) {
          const next = nodes[nextId];
          expect(next).toBeDefined();
          if (node.type === 'shop') expect(next.type).not.toBe('shop');
          if (node.type === 'camp') expect(next.type).not.toBe('camp');
        }
      }

      // 无交叉边
      for (let layer = 1; layer < 8; layer += 1) {
        const layerNodes = list.filter((node) => node.layer === layer);
        const layerEdges: Array<[number, number]> = [];
        for (const u of layerNodes) {
          for (const nextId of u.nextIds) {
            const v = nodes[nextId];
            expect(v.layer).toBe(layer + 1);
            layerEdges.push([u.lane ?? 0, v.lane ?? 0]);
          }
        }
        for (let i = 0; i < layerEdges.length; i += 1) {
          for (let j = i + 1; j < layerEdges.length; j += 1) {
            const [u1, v1] = layerEdges[i];
            const [u2, v2] = layerEdges[j];
            expect((u1 < u2 && v1 > v2) || (u1 > u2 && v1 < v2)).toBe(false);
          }
        }
      }

      // 每个节点都必须能沿有向边汇入终点 n19
      const canReachBoss: Record<string, boolean> = {};
      const maxLayer = Math.max(...list.map((node) => node.layer));
      for (let layer = maxLayer; layer >= 0; layer -= 1) {
        for (const node of list.filter((candidate) => candidate.layer === layer)) {
          canReachBoss[node.id] = node.nextIds.length === 0
            ? node.id === OUTER_BOSS_NODE_ID
            : node.nextIds.some((nextId) => Boolean(canReachBoss[nextId]));
        }
      }
      for (const node of list) expect(canReachBoss[node.id]).toBe(true);
    }
  });
});

describe('SPEC-054：秘境奇遇事件系统（8 个正交事件 + 单趟去重 + 战后奖励）', () => {
  function makeEventSetup(
    eventId: ExpeditionEventId,
    opts: {
      tier?: ExpeditionTier;
      overrides?: Partial<ExpeditionState>;
      saveOverrides?: Partial<GameSave>;
      mutate?: (disciples: Record<string, Disciple>) => void;
    } = {},
  ): { save: GameSave; expedition: ExpeditionState; disciples: Record<string, Disciple> } {
    const { exp, disciples } = initialExpedition();
    if (opts.mutate) opts.mutate(disciples);
    const eventNode: MapNode = {
      ...exp.nodes.n0,
      id: 'ev0',
      layer: 2,
      type: 'event',
      cleared: false,
      nextIds: [],
    };
    const expedition: ExpeditionState = {
      ...exp,
      tier: opts.tier ?? 'outer',
      currentNodeId: 'ev0',
      nodes: { ...exp.nodes, ev0: eventNode },
      activeEventId: eventId,
      seenEventIds: [eventId],
      ...(opts.overrides ?? {}),
    };
    return {
      save: { ...makeSave(expedition, disciples), ...(opts.saveOverrides ?? {}) },
      expedition,
      disciples,
    };
  }

  it('pickExpeditionEvent 单趟去重：已见事件不再抽中，8 个全见后才循环复用', () => {
    const allIds = EVENT_LIST.map((event) => event.id);
    expect(allIds).toHaveLength(8);
    const first = pickExpeditionEvent([], 123);
    expect(allIds).toContain(first.eventId);
    const seen = [first.eventId];
    const second = pickExpeditionEvent(seen, first.rngState);
    expect(second.eventId).not.toBe(first.eventId);
    const sevenSeen = allIds.slice(0, 7);
    for (let seed = 1; seed <= 30; seed += 1) {
      expect(pickExpeditionEvent(sevenSeen, seed).eventId).toBe(allIds[7]);
    }
    const allSeen = pickExpeditionEvent(allIds, 77);
    expect(allIds).toContain(allSeen.eventId);
  });

  it('moveToMapNode 踩入未清 event 节点：写入 activeEventId 与 seenEventIds，不直接触发战斗', () => {
    const { exp, disciples } = initialExpedition();
    const withEvent: ExpeditionState = {
      ...exp,
      nodes: {
        ...exp.nodes,
        ev1: { ...exp.nodes.n0, id: 'ev1', layer: 1, type: 'event', cleared: false, nextIds: [] },
      },
    };
    withEvent.nodes.n0 = { ...withEvent.nodes.n0, nextIds: ['ev1'] };
    const moved = moveToMapNode(withEvent, disciples, 'ev1', 55);
    const nextExp = moved.nextState.expedition;
    expect(moved.nextState.triggeredEncounter).toBe('none');
    expect(nextExp.activeEventId).toBeTruthy();
    expect(nextExp.seenEventIds).toEqual([nextExp.activeEventId]);
    expect(nextExp.nodes.ev1.cleared).toBe(false);
  });

  it('evt_wandering_rescue：分粮相救（干粮/回春丹兜底 + 前院招新 + 宝物）、趁危劫掠按档缩放、袖手疾走', () => {
    const rescue = makeEventSetup('evt_wandering_rescue');
    const rescued = resolveExpeditionEventChoice(rescue.save, 'evt_wandering_rescue', 'rescue', 10);
    expect(rescued.ok).toBe(true);
    expect(rescued.nextSave.activeExpedition!.activeEventId).toBeNull();
    expect(rescued.nextSave.activeExpedition!.nodes.ev0.cleared).toBe(true);
    expect(rescued.nextSave.rngSeed).toBe(rescued.rngState);
    expect(countItem(rescued.nextSave.activeExpedition!.backpack, 'food')).toBe(8 - 2);
    // SPEC-055：获救散修暂存于本趟秘境 rescuedDisciples，不再直接写入会被结算清空的 recruitPool
    expect(rescued.nextSave.recruitPool).toHaveLength(0);
    expect(rescued.nextSave.activeExpedition!.rescuedDisciples).toHaveLength(1);
    expect(rescued.pendingLoot?.items).toHaveLength(1);
    expect(rescued.pendingLoot?.items[0].kind).toBe('relic');

    // 无干粮但有回春丹：改扣回春丹 ×1
    const noFood = makeEventSetup('evt_wandering_rescue', {
      overrides: {
        backpack: [
          { itemId: 'potion_heal', kind: 'potion', quantity: 1 },
          { itemId: 'ward_orb', kind: 'ward_orb', quantity: 3 },
        ],
      },
    });
    const viaHeal = resolveExpeditionEventChoice(noFood.save, 'evt_wandering_rescue', 'rescue', 11);
    expect(viaHeal.ok).toBe(true);
    expect(countItem(viaHeal.nextSave.activeExpedition!.backpack, 'potion_heal')).toBe(0);

    // 干粮与回春丹均不足：不可选
    const empty = makeEventSetup('evt_wandering_rescue', { overrides: { backpack: [] } });
    const rescueOpt = evaluateEventOptions(empty.save, 'evt_wandering_rescue').find((opt) => opt.id === 'rescue')!;
    expect(rescueOpt.enabled).toBe(false);
    expect(rescueOpt.disabledReason).toBeTruthy();
    expect(resolveExpeditionEventChoice(empty.save, 'evt_wandering_rescue', 'rescue', 12).ok).toBe(false);

    // 趁危劫掠：按档位倍率缩放灵石
    const deep = makeEventSetup('evt_wandering_rescue', { tier: 'deep' });
    const plundered = resolveExpeditionEventChoice(deep.save, 'evt_wandering_rescue', 'plunder', 13);
    expect(plundered.ok).toBe(true);
    expect(plundered.nextSave.activeExpedition!.earnedSpiritStones).toBe(Math.round(120 * TIER_EVENT_STONE_MUL.deep));
    expect(plundered.nextSave.disciples.d1.daoHeart).toBe(-25);
    expect(plundered.nextSave.activeExpedition!.miasma).toBe(8);

    const left = resolveExpeditionEventChoice(rescue.save, 'evt_wandering_rescue', 'leave', 14);
    expect(left.ok).toBe(true);
    expect(left.nextSave.disciples.d1.daoHeart).toBe(-10);
  });

  it('evt_heart_demon_illusion：直面本心挂载强敌战与战后奖励、强压心念扣最低道心者、破阵硬闯', () => {
    const base = makeEventSetup('evt_heart_demon_illusion');
    const confront = resolveExpeditionEventChoice(base.save, 'evt_heart_demon_illusion', 'confront', 20);
    expect(confront.ok).toBe(true);
    expect(confront.triggeredEncounter).toBe('heart_demon_trial');
    expect(confront.nextSave.activeExpedition!.pendingEventReward).toEqual({
      eventId: 'evt_heart_demon_illusion',
      daoHeartDelta: 40,
      miasmaDelta: -15,
    });

    const suppress = makeEventSetup('evt_heart_demon_illusion', {
      overrides: { miasma: 40 },
      mutate: (disciples) => {
        disciples.d2.daoHeart = -50;
        disciples.d2.hp = 100;
        disciples.d3.daoHeart = -5;
      },
    });
    const suppressed = resolveExpeditionEventChoice(suppress.save, 'evt_heart_demon_illusion', 'suppress', 21);
    expect(suppressed.ok).toBe(true);
    expect(suppressed.nextSave.disciples.d2.daoHeart).toBe(-70);
    expect(suppressed.nextSave.disciples.d2.hp).toBe(90);
    expect(suppressed.nextSave.activeExpedition!.miasma).toBe(20);

    const breakout = resolveExpeditionEventChoice(base.save, 'evt_heart_demon_illusion', 'break_out', 22);
    expect(breakout.ok).toBe(true);
    expect(breakout.nextSave.activeExpedition!.miasma).toBe(12);
  });

  it('evt_spirit_beast：以食通灵（通明扣道心/否则扣干粮 + 防具法宝 + 回血 25%）、强行降服挂普通战奖励、绕行避兽', () => {
    const feed = makeEventSetup('evt_spirit_beast', {
      overrides: { partyOrder: ['d1'] },
      mutate: (disciples) => {
        disciples.d1.hp = 40;
      },
    });
    const fed = resolveExpeditionEventChoice(feed.save, 'evt_spirit_beast', 'feed', 30);
    expect(fed.ok).toBe(true);
    expect(countItem(fed.nextSave.activeExpedition!.backpack, 'food')).toBe(5);
    expect(fed.nextSave.disciples.d1.hp).toBe(65);
    expect(fed.pendingLoot?.items).toHaveLength(1);
    const fedTreasureId = fed.pendingLoot!.items[0].itemId;
    expect(TREASURES[fedTreasureId]).toBeDefined();

    const enlightened = makeEventSetup('evt_spirit_beast', {
      overrides: { partyOrder: ['d1'] },
      mutate: (disciples) => {
        disciples.d1.daoHeart = 100;
      },
    });
    const fedByDao = resolveExpeditionEventChoice(enlightened.save, 'evt_spirit_beast', 'feed', 31);
    expect(fedByDao.ok).toBe(true);
    expect(fedByDao.nextSave.disciples.d1.daoHeart).toBe(85);
    expect(countItem(fedByDao.nextSave.activeExpedition!.backpack, 'food')).toBe(8);

    const noUse = makeEventSetup('evt_spirit_beast', { overrides: { backpack: [] } });
    const feedOpt = evaluateEventOptions(noUse.save, 'evt_spirit_beast').find((opt) => opt.id === 'feed')!;
    expect(feedOpt.enabled).toBe(false);

    const subdue = resolveExpeditionEventChoice(feed.save, 'evt_spirit_beast', 'subdue', 32);
    expect(subdue.ok).toBe(true);
    expect(subdue.triggeredEncounter).toBe('normal');
    expect(subdue.nextSave.activeExpedition!.miasma).toBe(10);
    expect(subdue.nextSave.activeExpedition!.pendingEventReward).toEqual({
      eventId: 'evt_spirit_beast',
      spiritStones: Math.round(140 * TIER_EVENT_STONE_MUL.outer),
      grantEliteRelic: true,
    });

    const detourFood = resolveExpeditionEventChoice(feed.save, 'evt_spirit_beast', 'detour', 33);
    expect(detourFood.ok).toBe(true);
    expect(countItem(detourFood.nextSave.activeExpedition!.backpack, 'food')).toBe(7);
    const detourEmpty = resolveExpeditionEventChoice(noUse.save, 'evt_spirit_beast', 'detour', 34);
    expect(detourEmpty.ok).toBe(true);
    expect(detourEmpty.nextSave.activeExpedition!.miasma).toBe(8);
  });

  it('evt_sect_betrayal：清心渡化（清心丹 + 正面性格 + 宝物）、清理门户挂强敌战奖励、破财买路与不足降级', () => {
    const purify = makeEventSetup('evt_sect_betrayal', {
      overrides: {
        partyOrder: ['d1'],
        backpack: [
          { itemId: 'potion_clarity', kind: 'potion', quantity: 1 },
          { itemId: 'food', kind: 'food', quantity: 2 },
        ],
      },
    });
    const purified = resolveExpeditionEventChoice(purify.save, 'evt_sect_betrayal', 'purify', 40);
    expect(purified.ok).toBe(true);
    expect(countItem(purified.nextSave.activeExpedition!.backpack, 'potion_clarity')).toBe(0);
    expect(purified.nextSave.disciples.d1.daoHeart).toBe(-15);
    expect(purified.nextSave.disciples.d1.positiveTraits).toHaveLength(1);
    expect(purified.pendingLoot?.items[0].kind).toBe('relic');

    const noClarity = makeEventSetup('evt_sect_betrayal', { overrides: { backpack: [] } });
    const purifyOpt = evaluateEventOptions(noClarity.save, 'evt_sect_betrayal').find((opt) => opt.id === 'purify')!;
    expect(purifyOpt.enabled).toBe(false);

    const purge = resolveExpeditionEventChoice(purify.save, 'evt_sect_betrayal', 'purge', 41);
    expect(purge.ok).toBe(true);
    expect(purge.triggeredEncounter).toBe('miniboss');
    expect(purge.nextSave.activeExpedition!.pendingEventReward).toEqual({
      eventId: 'evt_sect_betrayal',
      spiritStones: Math.round(180 * TIER_EVENT_STONE_MUL.outer),
      daoHeartDelta: 15,
      grantEliteRelic: true,
    });

    const bribeOk = makeEventSetup('evt_sect_betrayal', {
      overrides: { earnedSpiritStones: 50 },
      saveOverrides: { spiritStones: 200 },
    });
    const bribed = resolveExpeditionEventChoice(bribeOk.save, 'evt_sect_betrayal', 'bribe', 42);
    expect(bribed.ok).toBe(true);
    expect(bribed.nextSave.activeExpedition!.earnedSpiritStones).toBe(0);
    expect(bribed.nextSave.spiritStones).toBe(200 - (120 - 50));

    const bribePoor = makeEventSetup('evt_sect_betrayal', {
      saveOverrides: { spiritStones: 10 },
    });
    const forced = resolveExpeditionEventChoice(bribePoor.save, 'evt_sect_betrayal', 'bribe', 43);
    expect(forced.ok).toBe(true);
    expect(forced.nextSave.spiritStones).toBe(10);
    expect(forced.nextSave.activeExpedition!.miasma).toBe(18);
  });

  it('evt_shadow_auction：暗拍古匣按档定价/扣款/品阶权重、七折典当最高估值宝物、速离鬼市', () => {
    const rich = makeEventSetup('evt_shadow_auction', {
      tier: 'ancient',
      overrides: { earnedSpiritStones: 500, miasma: 0 },
      saveOverrides: { spiritStones: 5000 },
    });
    const boxed = resolveExpeditionEventChoice(rich.save, 'evt_shadow_auction', 'blindbox', 50);
    expect(boxed.ok).toBe(true);
    const price = AUCTION_BLINDBOX_PRICES.ancient;
    expect(boxed.nextSave.activeExpedition!.earnedSpiritStones).toBe(0);
    expect(boxed.nextSave.spiritStones).toBe(5000 - (price - 500));
    expect(boxed.nextSave.activeExpedition!.miasma).toBe(10);
    expect(boxed.pendingLoot?.items).toHaveLength(1);
    expect(boxed.pendingLoot?.items[0].kind).toBe('treasure');
    // 太古古匣黄阶权重为 0
    expect(TREASURES[boxed.pendingLoot!.items[0].itemId].tier).not.toBe('huang');

    const poor = makeEventSetup('evt_shadow_auction', {
      saveOverrides: { spiritStones: 100 },
    });
    const boxOpt = evaluateEventOptions(poor.save, 'evt_shadow_auction').find((opt) => opt.id === 'blindbox')!;
    expect(boxOpt.enabled).toBe(false);
    expect(boxOpt.disabledReason).toContain(`${AUCTION_BLINDBOX_PRICES.outer}`);

    const pawn = makeEventSetup('evt_shadow_auction', {
      overrides: {
        backpack: [
          { itemId: 'food', kind: 'food', quantity: 2 },
          { itemId: 'relic_jade_fragment', kind: 'relic', quantity: 1 },
          { itemId: 'relic_primeval_jade', kind: 'relic', quantity: 1 },
        ],
      },
    });
    const pawned = resolveExpeditionEventChoice(pawn.save, 'evt_shadow_auction', 'pawn', 51);
    expect(pawned.ok).toBe(true);
    expect(pawned.nextSave.activeExpedition!.earnedSpiritStones).toBe(
      Math.round(RELIC_VALUES.relic_primeval_jade * PAWN_RELIC_RATE),
    );
    expect(countItem(pawned.nextSave.activeExpedition!.backpack, 'relic_primeval_jade')).toBe(0);
    expect(countItem(pawned.nextSave.activeExpedition!.backpack, 'relic_jade_fragment')).toBe(1);

    const pawnEmpty = makeEventSetup('evt_shadow_auction', { overrides: { backpack: [] } });
    const pawnOpt = evaluateEventOptions(pawnEmpty.save, 'evt_shadow_auction').find((opt) => opt.id === 'pawn')!;
    expect(pawnOpt.enabled).toBe(false);

    const left = resolveExpeditionEventChoice(pawn.save, 'evt_shadow_auction', 'leave', 52);
    expect(left.ok).toBe(true);
    expect(left.nextSave.activeExpedition!.miasma).toBe(8);
  });

  it('evt_forbidden_art：强悟禁碑（道心 -40 + 二/三阶负面性格 + 技能升级/满级转经验）、拓印残篇平分经验、封碑撤离', () => {
    const learn = makeEventSetup('evt_forbidden_art', {
      overrides: { partyOrder: ['d1'] },
      mutate: (disciples) => {
        disciples.d1.level = 3;
        disciples.d1.equippedSkillIds = ['skill_metal_1'];
        disciples.d1.skillLevels = { skill_metal_1: 1 };
      },
    });
    const learned = resolveExpeditionEventChoice(learn.save, 'evt_forbidden_art', 'comprehend', 60);
    expect(learned.ok).toBe(true);
    expect(learned.nextSave.disciples.d1.daoHeart).toBe(-40);
    expect(learned.nextSave.disciples.d1.skillLevels.skill_metal_1).toBe(2);
    const negId = learned.nextSave.disciples.d1.negativeTraits[0]?.id;
    expect(negId).toBeTruthy();
    const negDef = TRAIT_LIST.find((trait) => trait.id === negId)!;
    expect(negDef.polarity).toBe('negative');
    expect([2, 3]).toContain(negDef.tier);

    const maxed = makeEventSetup('evt_forbidden_art', {
      overrides: { partyOrder: ['d1'] },
      mutate: (disciples) => {
        disciples.d1.equippedSkillIds = ['skill_metal_1'];
        disciples.d1.skillLevels = { skill_metal_1: SKILL_MAX_LEVEL };
      },
    });
    const expGain = resolveExpeditionEventChoice(maxed.save, 'evt_forbidden_art', 'comprehend', 61);
    expect(expGain.ok).toBe(true);
    expect(expGain.nextSave.disciples.d1.exp).toBe(Math.round(180 * TIER_EVENT_STONE_MUL.outer));

    const rubbing = resolveExpeditionEventChoice(learn.save, 'evt_forbidden_art', 'rubbing', 62);
    expect(rubbing.ok).toBe(true);
    expect(rubbing.nextSave.disciples.d1.hp).toBe(85);
    expect(rubbing.nextSave.activeExpedition!.miasma).toBe(10);
    expect(rubbing.nextSave.disciples.d1.exp).toBe(Math.round(120 / 1));

    const seal = resolveExpeditionEventChoice(learn.save, 'evt_forbidden_art', 'seal', 63);
    expect(seal.ok).toBe(true);
    expect(seal.nextSave.activeExpedition!.miasma).toBe(8);
  });

  it('evt_tribulation_omen：借雷洗髓标记 tribulationLuck、破障引雷耗珠清障得灵石、贴壁避雷', () => {
    const temper = makeEventSetup('evt_tribulation_omen', {
      overrides: { partyOrder: ['d1'] },
    });
    const tempered = resolveExpeditionEventChoice(temper.save, 'evt_tribulation_omen', 'temper', 70);
    expect(tempered.ok).toBe(true);
    expect(tempered.nextSave.disciples.d1.hp).toBe(75);
    expect(tempered.nextSave.disciples.d1.daoHeart).toBe(-10);
    expect(tempered.nextSave.disciples.d1.tribulationLuck).toBe(true);
    expect(tempered.nextSave.disciples.d1.exp).toBe(Math.round(80 * TIER_EVENT_STONE_MUL.outer));

    const channel = makeEventSetup('evt_tribulation_omen', { overrides: { miasma: 50 } });
    const channeled = resolveExpeditionEventChoice(channel.save, 'evt_tribulation_omen', 'channel', 71);
    expect(channeled.ok).toBe(true);
    expect(countItem(channeled.nextSave.activeExpedition!.backpack, 'ward_orb')).toBe(2);
    expect(channeled.nextSave.activeExpedition!.miasma).toBe(20);
    expect(channeled.nextSave.activeExpedition!.earnedSpiritStones).toBe(
      Math.round(110 * TIER_EVENT_STONE_MUL.outer),
    );

    const noOrb = makeEventSetup('evt_tribulation_omen', { overrides: { backpack: [] } });
    const channelOpt = evaluateEventOptions(noOrb.save, 'evt_tribulation_omen').find((opt) => opt.id === 'channel')!;
    expect(channelOpt.enabled).toBe(false);

    const shelter = resolveExpeditionEventChoice(temper.save, 'evt_tribulation_omen', 'shelter', 72);
    expect(shelter.ok).toBe(true);
    expect(shelter.nextSave.disciples.d1.hp).toBe(90);
    expect(shelter.nextSave.activeExpedition!.miasma).toBe(6);
  });

  it('evt_sacrifice_altar：献宝镇魂按档校验最低品阶并优先消耗最低符合品阶、重血换器必得法宝、踏碎石坛概率伏击', () => {
    const offer = makeEventSetup('evt_sacrifice_altar', {
      overrides: {
        miasma: 60,
        backpack: [
          { itemId: 'treasure_001', kind: 'treasure', quantity: 1 },
          { itemId: 'treasure_041', kind: 'treasure', quantity: 1 },
        ],
      },
    });
    const offered = resolveExpeditionEventChoice(offer.save, 'evt_sacrifice_altar', 'offer_treasure', 80);
    expect(offered.ok).toBe(true);
    expect(countItem(offered.nextSave.activeExpedition!.backpack, 'treasure_001')).toBe(0);
    expect(countItem(offered.nextSave.activeExpedition!.backpack, 'treasure_041')).toBe(1);
    expect(offered.nextSave.activeExpedition!.miasma).toBe(20);
    expect(offered.nextSave.disciples.d1.daoHeart).toBe(35);

    // 深处要求玄级及以上：仅黄级法宝时不可选
    const deepLow = makeEventSetup('evt_sacrifice_altar', {
      tier: 'deep',
      overrides: { backpack: [{ itemId: 'treasure_001', kind: 'treasure', quantity: 1 }] },
    });
    expect(SACRIFICE_MIN_TREASURE_TIER.deep).toBe('xuan');
    const offerOpt = evaluateEventOptions(deepLow.save, 'evt_sacrifice_altar').find((opt) => opt.id === 'offer_treasure')!;
    expect(offerOpt.enabled).toBe(false);
    expect(resolveExpeditionEventChoice(deepLow.save, 'evt_sacrifice_altar', 'offer_treasure', 81).ok).toBe(false);

    const deepMixed = makeEventSetup('evt_sacrifice_altar', {
      tier: 'deep',
      overrides: {
        backpack: [
          { itemId: 'treasure_001', kind: 'treasure', quantity: 1 },
          { itemId: 'treasure_013', kind: 'treasure', quantity: 1 },
        ],
      },
    });
    const deepOffered = resolveExpeditionEventChoice(deepMixed.save, 'evt_sacrifice_altar', 'offer_treasure', 82);
    expect(deepOffered.ok).toBe(true);
    expect(countItem(deepOffered.nextSave.activeExpedition!.backpack, 'treasure_013')).toBe(0);
    expect(countItem(deepOffered.nextSave.activeExpedition!.backpack, 'treasure_001')).toBe(1);

    const blood = resolveExpeditionEventChoice(offer.save, 'evt_sacrifice_altar', 'blood_pact', 83);
    expect(blood.ok).toBe(true);
    expect(blood.nextSave.disciples.d1.hp).toBe(65);
    expect(blood.nextSave.disciples.d1.daoHeart).toBe(-20);
    expect(blood.nextSave.activeExpedition!.miasma).toBe(75);
    expect(blood.pendingLoot?.items[0].kind).toBe('treasure');
    expect(TREASURES[blood.pendingLoot!.items[0].itemId]).toBeDefined();

    let ambushCount = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const smashed = resolveExpeditionEventChoice(offer.save, 'evt_sacrifice_altar', 'smash', seed);
      expect(smashed.ok).toBe(true);
      expect(smashed.nextSave.activeExpedition!.miasma).toBe(60 + 12 > 100 ? 100 : 72);
      if (smashed.triggeredEncounter === 'normal') ambushCount += 1;
    }
    expect(ambushCount).toBeGreaterThan(0);
    expect(ambushCount).toBeLessThan(40);
  });

  it('事件触发战斗的 pendingEventReward：胜利兑现一次并清空（含精英宝物），战败/遁走仅清空不发奖', () => {
    const reward = {
      eventId: 'evt_sect_betrayal',
      spiritStones: 180,
      daoHeartDelta: 15,
      grantEliteRelic: true,
    };
    const { save } = makeEventSetup('evt_sect_betrayal', {
      overrides: { pendingEventReward: reward, earnedSpiritStones: 0, miasma: 30 },
    });
    const victoryCombat = makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit()], { encounterKind: 'normal' });
    const won = syncCombatOutcomeWithLoot(save, victoryCombat, 17, { autoStoreItems: false });
    expect(won.nextSave.activeExpedition!.pendingEventReward).toBeNull();
    expect(won.nextSave.disciples.d1.daoHeart).toBe(15);
    expect(won.nextSave.activeExpedition!.earnedSpiritStones).toBeGreaterThanOrEqual(180 + 35);
    // 普通战斗至少 1 件宝物 + 奇遇奖励 1 件精英宝物
    expect(won.loot!.relicIds.length).toBeGreaterThanOrEqual(2);

    const fledCombat = makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit()], { outcome: 'fled' });
    const fled = syncCombatOutcomeWithLoot(save, fledCombat, 17, { autoStoreItems: false });
    expect(fled.nextSave.activeExpedition!.pendingEventReward).toBeNull();
    expect(fled.nextSave.activeExpedition!.earnedSpiritStones).toBe(0);
    expect(fled.nextSave.disciples.d1.daoHeart).toBe(0);
    expect(fled.loot).toBeNull();

    // 心魔幻境胜利：道心 +40、迷障 -15
    const heart = makeEventSetup('evt_heart_demon_illusion', {
      overrides: {
        miasma: 40,
        pendingEventReward: { eventId: 'evt_heart_demon_illusion', daoHeartDelta: 40, miasmaDelta: -15 },
      },
    });
    const heartCombat = makeVictoryCombat([makePlayerUnit('d1'), makeEnemyUnit()], { miasma: 40 });
    const heartWon = syncCombatOutcomeWithLoot(heart.save, heartCombat, 19, { autoStoreItems: false });
    expect(heartWon.nextSave.activeExpedition!.pendingEventReward).toBeNull();
    expect(heartWon.nextSave.disciples.d1.daoHeart).toBe(40);
    expect(heartWon.nextSave.activeExpedition!.miasma).toBe(25);
  });

  it('地图生成 200 种子：奇遇节点 >=2、仅分布于层 2–7 且无连续 event -> event（既有悬赏不变量零回归）', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const nodes = generateOuterMap(seed).nextState;
      expect(countEventNodes(nodes)).toBeGreaterThanOrEqual(2);
      expect(countMinibossNodes(nodes)).toBeGreaterThanOrEqual(1);
      expect(hasMinibossFreePath(nodes)).toBe(true);
      expect(maxNonFinalBattlesOnPath(nodes)).toBeGreaterThanOrEqual(OBJECTIVE_BATTLE_HARDENED_TARGET);
      expect(minNonFinalBattlesOnPath(nodes)).toBeGreaterThanOrEqual(MIN_NON_FINAL_BATTLES_ON_PATH);
      for (const node of Object.values(nodes)) {
        if (node.type !== 'event') continue;
        expect(node.layer).toBeGreaterThanOrEqual(2);
        expect(node.layer).toBeLessThanOrEqual(7);
        for (const nextId of node.nextIds) {
          expect(nodes[nextId].type).not.toBe('event');
        }
      }
    }
    // 第八个事件表项存在且定义完整
    expect(Object.keys(EVENT_DEFS)).toHaveLength(8);
  });
});
