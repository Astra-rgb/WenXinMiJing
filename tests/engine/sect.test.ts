import { describe, expect, it } from 'vitest';
import type { GameSave } from '../../src/core/types/save.types';
import { canEnterTier, createInitialSave, dismissDisciple, recruitDisciple } from '../../src/modules/sect/SectManager';
import { equipTreasure } from '../../src/modules/items/EquipmentService';
import { canEquipTreasure } from '../../src/core/utils/validator';
import { settleExpedition } from '../../src/modules/sect/SettlementService';
import { upgradeSkill } from '../../src/modules/sect/BuildingService';
import { getSkillAtLevel, SKILLS } from '../../src/data/tables/skills.table';
import { createOuterNodes } from '../../src/data/levels/outer.level';
import { ITEMS } from '../../src/data/tables/items.table';

describe('矩阵3/6：宗门养成、装备规则与经济闭环', () => {
  it('初始存档 1000 灵石、4 名弟子且至少 1 名玄级保底', () => {
    const save = createInitialSave(12345);
    expect(save.schemaVersion).toBe(1);
    expect(save.spiritStones).toBe(1000);
    expect(Object.keys(save.disciples)).toHaveLength(4);
    expect(Object.values(save.disciples).some((disciple) => disciple.spiritRootValue >= 45)).toBe(true);
    expect(save.recruitPool).toHaveLength(3);
  });

  it('收入内门与外门置业：自动卸下并归还法宝', () => {
    const save = createInitialSave(777);
    const candidate = save.recruitPool[0];
    const recruited = recruitDisciple(save, candidate.id);
    expect(recruited.ok).toBe(true);
    expect(recruited.nextSave.disciples[candidate.id]).toBeDefined();

    const withTreasure: GameSave = {
      ...recruited.nextSave,
      inventoryTreasureIds: ['treasure_001', 'treasure_025'],
    };
    const equipped = equipTreasure(withTreasure, candidate.id, 0, 'treasure_025');
    expect(equipped.ok).toBe(true);
    expect(equipped.nextSave.disciples[candidate.id].treasureIds[0]).toBe('treasure_025');
    expect(equipped.nextSave.inventoryTreasureIds).not.toContain('treasure_025');

    const dismissed = dismissDisciple(equipped.nextSave, candidate.id);
    expect(dismissed.returnedTreasures).toEqual(['treasure_025']);
    expect(dismissed.nextSave.disciples[candidate.id]).toBeUndefined();
    expect(dismissed.nextSave.inventoryTreasureIds).toContain('treasure_025');
  });

  it('同名法宝与双天级装备校验', () => {
    const tiers = { treasure_001: 'huang' as const, tian_a: 'tian' as const, tian_b: 'tian' as const };
    expect(canEquipTreasure([null, null, null], 'treasure_001', 'huang', tiers).ok).toBe(true);
    expect(canEquipTreasure(['treasure_001', null, null], 'treasure_001', 'huang', tiers).reason).toContain('同名');
    expect(canEquipTreasure(['tian_a', null, null], 'tian_b', 'tian', tiers).reason).toContain('天级');
  });

  it('藏经阁技能升级不改变最低 AP/CD 底线', () => {
    const skill = SKILLS.skill_metal_6;
    expect(getSkillAtLevel(skill, 5).cd).toBeGreaterThanOrEqual(1);
    expect(getSkillAtLevel(skill, 5).ap).toBeGreaterThanOrEqual(1);
    const save = createInitialSave(31);
    const discipleId = Object.keys(save.disciples)[0];
    const upgraded = upgradeSkill(save, discipleId, 'skill_metal_1');
    expect(upgraded.ok).toBe(true);
    expect(upgraded.nextSave.disciples[discipleId].skillLevels.skill_metal_1).toBe(2);
  });

  it('返程按 40% 回收补给、宝物 100% 变现，并推进 1 轮', () => {
    const save = createInitialSave(55);
    const backpack = [
      { itemId: 'food', kind: 'food' as const, quantity: 8 },
      { itemId: 'ward_orb', kind: 'ward_orb' as const, quantity: 3 },
      { itemId: 'potion_heal', kind: 'potion' as const, quantity: 2 },
      { itemId: 'relic_jade_fragment', kind: 'relic' as const, quantity: 1 },
    ];
    const withExpedition: GameSave = {
      ...save,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes: createOuterNodes(),
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: Object.keys(save.disciples),
        backpack,
        earnedSpiritStones: 200,
        droppedTreasureIds: [],
      },
    };
    const refund = backpack.reduce((sum, slot) => {
      const item = ITEMS[slot.itemId];
      return sum + (slot.kind === 'relic' ? item.refundValue : Math.round(item.price * 0.4)) * slot.quantity;
    }, 0);
    const result = settleExpedition(withExpedition, 'retreat');
    expect(result.nextState.spiritStones).toBe(save.spiritStones + refund + 200);
    expect(result.nextState.turnCount).toBe(save.turnCount + 1);
    expect(result.nextState.activeExpedition).toBeNull();
    expect(result.nextState.recruitPool).toHaveLength(3);
  });

  it('Lv.3+ 弟子禁止进入外围秘境', () => {
    const save = createInitialSave(88);
    const ids = Object.keys(save.disciples);
    const blockedSave: GameSave = {
      ...save,
      disciples: { ...save.disciples, [ids[0]]: { ...save.disciples[ids[0]], level: 3 } },
    };
    expect(canEnterTier(save, 'outer', ids)).toBe(true);
    expect(canEnterTier(blockedSave, 'outer', ids)).toBe(false);
  });
});
