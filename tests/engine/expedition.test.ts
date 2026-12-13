import { describe, expect, it } from 'vitest';
import type { Disciple, ExpeditionState } from '../../src/core/types/common.types';
import { generateOuterMap, getVisibleNodeIds } from '../../src/modules/expedition/MapGenerator';
import { initialMiasmaForTier, useWardOrb } from '../../src/modules/expedition/MiasmaSystem';
import { moveToMapNode } from '../../src/modules/expedition/NodeEventResolver';
import { addItemToBackpack, countItem } from '../../src/modules/items/BackpackManager';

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

  it('外围 12 节点、功能配比正确且每层可通往终点', () => {
    const { exp } = initialExpedition();
    const nodes = Object.values(exp.nodes);
    expect(nodes).toHaveLength(12);
    expect(nodes.filter((node) => node.type === 'battle')).toHaveLength(5);
    expect(nodes.filter((node) => node.type === 'chest')).toHaveLength(3);
    expect(nodes.filter((node) => node.type === 'camp')).toHaveLength(1);
    expect(nodes.filter((node) => node.type === 'shop')).toHaveLength(1);
    expect(nodes.filter((node) => node.type === 'elite')).toHaveLength(1);
    expect(exp.nodes.n11.type).toBe('elite');
    for (const node of nodes.filter((candidate) => candidate.layer < 5)) {
      expect(node.nextIds.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('首次解锁新节点迷障 +12，走回头路不增长；局部迷雾仅显相邻', () => {
    const { exp, disciples } = initialExpedition();
    const first = moveToMapNode(exp, disciples, 'n1', 1);
    expect(first.nextState.expedition.miasma).toBe(12);
    expect(first.nextState.expedition.unlockedNewNodeCount).toBe(1);

    const visible = getVisibleNodeIds(first.nextState.expedition.nodes, 'n1');
    expect(visible).toContain('n0');
    expect(visible).toContain('n1');
    expect(visible).toContain('n3');
    expect(visible).toContain('n4');
    expect(visible).not.toContain('n7');
    expect(visible).not.toContain('n11');

    const back = moveToMapNode(first.nextState.expedition, first.nextState.disciples, 'n0', 2);
    expect(back.nextState.expedition.miasma).toBe(12);
    expect(back.nextState.expedition.unlockedNewNodeCount).toBe(1);
  });

  it('每 4 个新节点触发食物判定，破障珠 -25 且下限 0', () => {
    let { exp, disciples } = initialExpedition();
    for (const nodeId of ['n1', 'n3', 'n6', 'n9']) {
      const moved = moveToMapNode(exp, disciples, nodeId, 7);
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
