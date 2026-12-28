import { describe, expect, it } from 'vitest';
import type { GameSave } from '../../src/core/types/save.types';
import type { Disciple, ExpeditionTier } from '../../src/core/types/common.types';
import {
  TIER_CLEAR_STONE_OPTIONS,
  canEnterTier,
  createInitialSave,
  dismissDisciple,
  getTierRewardOffer,
  recruitDisciple,
  rollTierRewards,
  startExpedition,
} from '../../src/modules/sect/SectManager';
import { TREASURES } from '../../src/data/tables/treasures.table';
import { TREASURE_TIER_WEIGHTS_BY_EXPEDITION } from '../../src/modules/items/LootGenerator';
import { equipTreasure, returnTreasuresToInventory } from '../../src/modules/items/EquipmentService';
import { canEquipTreasure } from '../../src/core/utils/validator';
import { settleExpedition } from '../../src/modules/sect/SettlementService';
import { createMemorialRecord } from '../../src/modules/sect/MemorialService';
import { computeDiscipleStats, syncDisciplePanel } from '../../src/modules/stats/AttributeAggregator';
import { DiscipleEntity } from '../../src/modules/disciples/DiscipleEntity';
import { createDisciple, generateCultivatorName } from '../../src/modules/disciples/DiscipleFactory';
import { TRAITS } from '../../src/data/tables/traits.table';
import {
  assignDiscipline,
  assignMeditation,
  forgeDisciple,
  learnSkill,
  upgradeCourtyardTrack,
  upgradeDisciplineTrack,
  upgradeForgeTrack,
  upgradeLibraryTrack,
  upgradeMeditationActivity,
  upgradeSkill,
} from '../../src/modules/sect/BuildingService';
import {
  COURTYARD_UPGRADE_TRACK_ORDER,
  DISCIPLINE_ACTIVITIES,
  DISCIPLINE_LOCK_COSTS,
  DISCIPLINE_UPGRADE_TRACKS,
  DISCIPLINE_UPGRADE_TRACK_ORDER,
  FORGE_UPGRADE_TRACK_ORDER,
  LIBRARY_UPGRADE_TRACK_ORDER,
  MEDITATION_ACTIVITIES,
  MEDITATION_UPGRADE_STEPS,
  getCourtyardQualityWeights,
  getCourtyardRefreshCount,
  getCourtyardRosterCap,
  getDisciplineCost,
  getDisciplineNextUpgradeCost,
  getDisciplineUnlockedCushions,
  getForgeCost,
  getLibraryLearnCost,
  getLibraryUpgradeCost,
  getMeditationCost,
  getMeditationNextUpgradeCost,
  getMeditationRecovery,
  getMeditationUnlockedCushions,
} from '../../src/data/tables/buildings.table';
import { calculateSpiritRoot } from '../../src/modules/stats/SpiritRootCalculator';
import { SAVE_STORAGE_KEY, loadSave } from '../../src/services/SaveService';
import { SKILL_LIST, getSkillAtLevel, SKILLS } from '../../src/data/tables/skills.table';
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

  it('已阵亡弟子不占内门名额，且禁止编入出征', () => {
    const base = createInitialSave(9527);
    const aliveIds = Object.keys(base.disciples);
    const deadIds = [`${aliveIds[0]}_dead_a`, `${aliveIds[1]}_dead_b`, `${aliveIds[2]}_dead_c`, `${aliveIds[3]}_dead_d`];
    const deadDisciples = Object.fromEntries(
      deadIds.map((id) => [
        id,
        { ...base.disciples[aliveIds[0]], id, name: `亡者-${id}`, status: 'dead' as const, hp: 0 },
      ]),
    );
    const save: GameSave = {
      ...base,
      disciples: { ...base.disciples, ...deadDisciples },
    };
    const cap = getCourtyardRosterCap(save.courtyardUpgrades?.rosterCap ?? 0);
    expect(Object.keys(save.disciples)).toHaveLength(cap);
    expect(Object.values(save.disciples).filter((d) => d.status !== 'dead')).toHaveLength(aliveIds.length);

    const recruit = recruitDisciple(save, save.recruitPool[0].id);
    expect(recruit.ok).toBe(true);
    expect(recruit.nextSave.disciples[save.recruitPool[0].id].status).toBe('idle');

    expect(canEnterTier(save, 'outer', [aliveIds[0]])).toBe(true);
    expect(canEnterTier(save, 'outer', [aliveIds[0], deadIds[0]])).toBe(false);
  });
});

describe('静心观：三动作 6 级独立升级与蒲团安置', () => {
  it('每动作按固定阶梯顺序独立升 6 级，满级后拒绝继续升级', () => {
    expect(MEDITATION_UPGRADE_STEPS).toEqual(['recovery', 'discount', 'cushion', 'recovery', 'discount', 'cushion']);
    const upgradeCosts = MEDITATION_ACTIVITIES.sit.upgradeCosts;
    let save: GameSave = { ...createInitialSave(4242), spiritStones: 40000 };

    for (let level = 0; level < 6; level += 1) {
      expect(getMeditationNextUpgradeCost('sit', level)).toBe(upgradeCosts[level]);
      const stonesBefore = save.spiritStones;
      const result = upgradeMeditationActivity(save, 'sit');
      expect(result.ok).toBe(true);
      expect(result.cost).toBe(upgradeCosts[level]);
      save = result.nextSave;
      expect(save.meditationUpgrades.sit).toBe(level + 1);
      expect(save.spiritStones).toBe(stonesBefore - upgradeCosts[level]);
      // 三动作互相独立，升级打坐不影响喝茶与问心
      expect(save.meditationUpgrades.tea).toBe(0);
      expect(save.meditationUpgrades.inquire).toBe(0);
    }

    expect(getMeditationNextUpgradeCost('sit', 6)).toBeNull();
    const overflow = upgradeMeditationActivity(save, 'sit');
    expect(overflow.ok).toBe(false);
    expect(overflow.reason).toContain('满级');
    expect(overflow.nextSave.spiritStones).toBe(save.spiritStones);
  });

  it('恢复值与花费按 1/4 级与 2/5 级两档阶梯变化', () => {
    expect(getMeditationRecovery('sit', 0)).toBe(40);
    expect(getMeditationRecovery('sit', 1)).toBe(60);
    expect(getMeditationRecovery('sit', 3)).toBe(60);
    expect(getMeditationRecovery('sit', 4)).toBe(80);
    expect(getMeditationRecovery('inquire', 6)).toBe(190);

    expect(getMeditationCost('tea', 0)).toBe(300);
    expect(getMeditationCost('tea', 1)).toBe(300);
    expect(getMeditationCost('tea', 2)).toBe(255);
    expect(getMeditationCost('tea', 5)).toBe(210);
    expect(getMeditationCost('inquire', 6)).toBe(350);
  });

  it('蒲团随等级 1→2→3 解锁，未解锁槽位与已占槽位均拒入', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((level) => getMeditationUnlockedCushions(level))).toEqual([1, 1, 1, 2, 2, 2, 3]);

    const base: GameSave = { ...createInitialSave(2024), spiritStones: 8000 };
    const ids = Object.keys(base.disciples);

    const first = assignMeditation(base, ids[0], 'tea', 0);
    expect(first.ok).toBe(true);
    expect(first.nextSave.disciples[ids[0]].status).toBe('meditating');
    expect(first.nextSave.disciples[ids[0]].meditationSlotIndex).toBe(0);

    const occupied = assignMeditation(first.nextSave, ids[1], 'tea', 0);
    expect(occupied.ok).toBe(false);
    expect(occupied.reason).toContain('已有弟子');

    const busy = assignMeditation(first.nextSave, ids[0], 'sit', 0);
    expect(busy.ok).toBe(false);
    expect(busy.reason).toContain('疗养或受戒');

    const locked = assignMeditation(base, ids[1], 'tea', 1);
    expect(locked.ok).toBe(false);
    expect(locked.reason).toContain('解锁');

    // 打坐 0 级仅有 1 个蒲团，自动分配后第二人拒入
    const autoFirst = assignMeditation(base, ids[1], 'sit');
    expect(autoFirst.ok).toBe(true);
    expect(autoFirst.nextSave.disciples[ids[1]].meditationSlotIndex).toBe(0);
    const full = assignMeditation(autoFirst.nextSave, ids[2], 'sit');
    expect(full.ok).toBe(false);
    expect(full.reason).toContain('蒲团已满');
  });

  it('返程按弟子所处动作的独立等级结算道心恢复并清空占用', () => {
    const base = createInitialSave(777);
    const ids = Object.keys(base.disciples);
    const withLevels: GameSave = { ...base, meditationUpgrades: { sit: 0, tea: 2, inquire: 0 } };
    const assigned = assignMeditation(withLevels, ids[0], 'tea', 0);
    expect(assigned.ok).toBe(true);

    const dirty: GameSave = {
      ...assigned.nextSave,
      disciples: {
        ...assigned.nextSave.disciples,
        [ids[0]]: { ...assigned.nextSave.disciples[ids[0]], daoHeart: -150 },
      },
    };
    const settled = settleExpedition(dirty, 'retreat');
    const after = settled.nextState.disciples[ids[0]];
    expect(getMeditationRecovery('tea', 2)).toBe(100);
    expect(after.daoHeart).toBe(-50);
    expect(after.status).toBe('idle');
    expect(after.meditationActivity).toBeUndefined();
    expect(after.meditationSlotIndex).toBeUndefined();
  });

  it('旧存档缺失 meditationUpgrades 时自动补默认 0', () => {
    const legacy = createInitialSave(31) as unknown as Record<string, unknown>;
    delete legacy.meditationUpgrades;
    const scope = globalThis as unknown as { localStorage?: Storage };
    const map = new Map<string, string>();
    const fake = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: (key: string) => {
        map.delete(key);
      },
      clear: () => map.clear(),
      key: () => null,
      length: 0,
    } as unknown as Storage;
    scope.localStorage = fake;
    map.set(SAVE_STORAGE_KEY, JSON.stringify(legacy));

    const loaded = loadSave();
    expect(loaded?.meditationUpgrades).toEqual({ sit: 0, tea: 0, inquire: 0 });
    delete scope.localStorage;
  });
});

describe('戒律院：三线四级独立升级、二动作蒲团与结算清理', () => {
  it('三条 4 级路线各自独立顺序升级，满级与灵石不足均拒绝', () => {
    for (const track of DISCIPLINE_UPGRADE_TRACK_ORDER) {
      const costs = DISCIPLINE_UPGRADE_TRACKS[track].upgradeCosts;
      let save: GameSave = { ...createInitialSave(5150), spiritStones: 20000 };

      for (let level = 0; level < 4; level += 1) {
        expect(getDisciplineNextUpgradeCost(track, level)).toBe(costs[level]);
        const stonesBefore = save.spiritStones;
        const res = upgradeDisciplineTrack(save, track);
        expect(res.ok).toBe(true);
        expect(res.cost).toBe(costs[level]);
        save = res.nextSave;
        expect(save.disciplineUpgrades[track]).toBe(level + 1);
        expect(save.spiritStones).toBe(stonesBefore - costs[level]);
        for (const other of DISCIPLINE_UPGRADE_TRACK_ORDER) {
          if (other !== track) expect(save.disciplineUpgrades[other]).toBe(0);
        }
      }

      expect(getDisciplineNextUpgradeCost(track, 4)).toBeNull();
      const overflow = upgradeDisciplineTrack(save, track);
      expect(overflow.ok).toBe(false);
      expect(overflow.reason).toContain('满级');
      expect(overflow.nextSave.spiritStones).toBe(save.spiritStones);
    }

    const poor: GameSave = { ...createInitialSave(5151), spiritStones: 100 };
    const denied = upgradeDisciplineTrack(poor, 'expand');
    expect(denied.ok).toBe(false);
    expect(denied.reason).toContain('灵石不足');
  });

  it('扩建依次解锁自律与戒断蒲团（2→6），减费仅作用于对应动作（0%→-40%）', () => {
    expect([0, 1, 2, 3, 4].map((lv) => getDisciplineUnlockedCushions('self', lv))).toEqual([1, 2, 2, 3, 3]);
    expect([0, 1, 2, 3, 4].map((lv) => getDisciplineUnlockedCushions('abstain', lv))).toEqual([1, 1, 2, 2, 3]);
    expect(
      [0, 1, 2, 3, 4].map((lv) => getDisciplineUnlockedCushions('self', lv) + getDisciplineUnlockedCushions('abstain', lv)),
    ).toEqual([2, 3, 4, 5, 6]);

    // 阶梯费用按 0% → -40% 独立减免
    expect([0, 1, 2, 3, 4].map((lv) => getDisciplineCost('self', 1, lv))).toEqual([200, 180, 160, 140, 120]);
    expect([0, 1, 2, 3, 4].map((lv) => getDisciplineCost('abstain', 4, lv))).toEqual([1800, 1620, 1440, 1260, 1080]);

    const base = createInitialSave(6060);
    const ids = Object.keys(base.disciples);
    const prepared: GameSave = {
      ...base,
      spiritStones: 5000,
      disciplineUpgrades: { selfDiscount: 4, abstainDiscount: 0, expand: 0 },
      disciples: {
        ...base.disciples,
        [ids[0]]: {
          ...base.disciples[ids[0]],
          positiveTraits: [{ id: 'pos_001', locked: false }],
          negativeTraits: [{ id: 'neg_001', locked: false }],
        },
        [ids[1]]: {
          ...base.disciples[ids[1]],
          positiveTraits: [{ id: 'pos_001', locked: false }],
          negativeTraits: [{ id: 'neg_001', locked: false }],
        },
      },
    };
    const lockRes = assignDiscipline(prepared, ids[0], 'lock', 'positive', 'pos_001', 0);
    expect(lockRes.ok).toBe(true);
    expect(lockRes.cost).toBe(120);

    // 自律减费不影响戒断消除费用（一阶仍为原价 200）
    const removeRes = assignDiscipline(lockRes.nextSave, ids[1], 'remove', 'negative', 'neg_001', 0);
    expect(removeRes.ok).toBe(true);
    expect(removeRes.cost).toBe(200);
  });

  it('SPEC-035：未升级时消除与固化 1–4 阶基础费用完全一致（200/450/900/1800），升级各自减费后独立打折', () => {
    const expected = [200, 450, 900, 1800];
    expect(DISCIPLINE_LOCK_COSTS).toEqual(expected);
    expect(Array.from(DISCIPLINE_ACTIVITIES.self.baseCostsByTier)).toEqual(expected);
    expect(Array.from(DISCIPLINE_ACTIVITIES.abstain.baseCostsByTier)).toEqual(expected);
    for (let tier = 1; tier <= 4; tier += 1) {
      const lock = getDisciplineCost('self', tier, 0);
      const remove = getDisciplineCost('abstain', tier, 0);
      expect(lock).toBe(expected[tier - 1]);
      expect(remove).toBe(lock);
    }
    // 自律减费轨满级只作用于固化，戒断未升级仍原价；两侧各自满级均 6 折
    expect(getDisciplineCost('self', 1, 4)).toBe(120);
    expect(getDisciplineCost('abstain', 1, 0)).toBe(200);
    expect(getDisciplineCost('abstain', 1, 4)).toBe(120);
    expect(getDisciplineCost('self', 4, 0)).toBe(1800);
  });

  it('戒律院指定/自动槽位校验、已固化拦截与返程结算释放蒲团', () => {
    const base = createInitialSave(7070);
    const ids = Object.keys(base.disciples);
    const prepared: GameSave = {
      ...base,
      spiritStones: 8000,
      disciplineUpgrades: { selfDiscount: 0, abstainDiscount: 0, expand: 1 },
      disciples: {
        ...base.disciples,
        [ids[0]]: {
          ...base.disciples[ids[0]],
          positiveTraits: [{ id: 'pos_001', locked: false }, { id: 'pos_009', locked: true }],
          negativeTraits: [{ id: 'neg_001', locked: false }],
        },
        [ids[1]]: {
          ...base.disciples[ids[1]],
          positiveTraits: [{ id: 'pos_001', locked: false }],
          negativeTraits: [{ id: 'neg_001', locked: false }],
        },
        [ids[2]]: {
          ...base.disciples[ids[2]],
          positiveTraits: [{ id: 'pos_001', locked: false }],
          negativeTraits: [{ id: 'neg_001', locked: false }],
        },
      },
    };

    // 扩建 Lv.1 时戒断仅解锁 0 号蒲团，1 号位拒入
    const lockedSlot = assignDiscipline(prepared, ids[0], 'remove', 'negative', 'neg_001', 1);
    expect(lockedSlot.ok).toBe(false);
    expect(lockedSlot.reason).toContain('扩建 2 级解锁');

    // 已固化性格不可消除或再固化
    const removeLocked = assignDiscipline(prepared, ids[0], 'remove', 'positive', 'pos_009', 0);
    expect(removeLocked.ok).toBe(false);
    expect(removeLocked.reason).toContain('已固化');
    const relock = assignDiscipline(prepared, ids[0], 'lock', 'positive', 'pos_009', 0);
    expect(relock.ok).toBe(false);
    expect(relock.reason).toContain('已固化');

    // 指定自律 1 号位固化正面性格，立即生效并标记占槽
    const firstLock = assignDiscipline(prepared, ids[0], 'lock', 'positive', 'pos_001', 1);
    expect(firstLock.ok).toBe(true);
    expect(firstLock.nextSave.disciples[ids[0]].positiveTraits[0].locked).toBe(true);
    expect(firstLock.nextSave.disciples[ids[0]].status).toBe('disciplining');
    expect(firstLock.nextSave.disciples[ids[0]].disciplineActivity).toBe('self');
    expect(firstLock.nextSave.disciples[ids[0]].disciplineSlotIndex).toBe(1);

    // 同槽位已有弟子拒入；非空闲弟子拒入
    const sameSlot = assignDiscipline(firstLock.nextSave, ids[1], 'lock', 'positive', 'pos_001', 1);
    expect(sameSlot.ok).toBe(false);
    expect(sameSlot.reason).toContain('已有弟子');
    const busy = assignDiscipline(firstLock.nextSave, ids[0], 'remove', 'negative', 'neg_001');
    expect(busy.ok).toBe(false);
    expect(busy.reason).toContain('疗养或受戒');

    // 自动分配给戒断 0 号位并立即移除负面性格
    const autoRemove = assignDiscipline(firstLock.nextSave, ids[1], 'remove', 'negative', 'neg_001');
    expect(autoRemove.ok).toBe(true);
    expect(autoRemove.nextSave.disciples[ids[1]].negativeTraits).toHaveLength(0);
    expect(autoRemove.nextSave.disciples[ids[1]].disciplineActivity).toBe('abstain');
    expect(autoRemove.nextSave.disciples[ids[1]].disciplineSlotIndex).toBe(0);

    // 戒断满员后再自动分配拒入
    const fullAbstain = assignDiscipline(autoRemove.nextSave, ids[2], 'remove', 'negative', 'neg_001');
    expect(fullAbstain.ok).toBe(false);
    expect(fullAbstain.reason).toContain('蒲团已满');

    // 返程结算释放蒲团并清除 disciplineActivity / disciplineSlotIndex
    const settled = settleExpedition(autoRemove.nextSave, 'retreat');
    expect(settled.nextState.disciples[ids[0]].status).toBe('idle');
    expect(settled.nextState.disciples[ids[0]].disciplineActivity).toBeUndefined();
    expect(settled.nextState.disciples[ids[0]].disciplineSlotIndex).toBeUndefined();
    expect(settled.nextState.disciples[ids[1]].status).toBe('idle');
    expect(settled.nextState.disciples[ids[1]].disciplineActivity).toBeUndefined();
    expect(settled.nextState.disciples[ids[1]].disciplineSlotIndex).toBeUndefined();
  });

  it('旧存档缺失 disciplineUpgrades 时自动补默认 0', () => {
    const legacy = createInitialSave(91) as unknown as Record<string, unknown>;
    delete legacy.disciplineUpgrades;
    const scope = globalThis as unknown as { localStorage?: Storage };
    const map = new Map<string, string>();
    const fake = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: (key: string) => {
        map.delete(key);
      },
      clear: () => map.clear(),
      key: () => null,
      length: 0,
    } as unknown as Storage;
    scope.localStorage = fake;
    map.set(SAVE_STORAGE_KEY, JSON.stringify(legacy));

    const loaded = loadSave();
    expect(loaded?.disciplineUpgrades).toEqual({ selfDiscount: 0, abstainDiscount: 0, expand: 0 });
    delete scope.localStorage;
  });
});

describe('炼器坊、藏经阁与弟子前院独立路线改造', () => {
  it('炼器坊：灵力/生命各自独立 0→5 阶（受等级限制）且双减费路线互不干扰', () => {
    let save: GameSave = { ...createInitialSave(8080), spiritStones: 30000 };
    const id = Object.keys(save.disciples)[0];
    // 升满灵力减费 4 级（-40%），生命减费保持 0 级
    for (let i = 0; i < 4; i += 1) {
      const up = upgradeForgeTrack(save, 'spiritDiscount');
      expect(up.ok).toBe(true);
      save = up.nextSave;
    }
    expect(save.forgeUpgrades).toEqual({ spiritDiscount: 4, hpDiscount: 0 });
    expect(upgradeForgeTrack(save, 'spiritDiscount').ok).toBe(false);

    // Lv.1 弟子仅允许灵力/生命各强化 1 阶
    const atkBefore = save.disciples[id].atk;
    const maxHpBefore = save.disciples[id].maxHp;
    const spirit1 = forgeDisciple(save, id, 'spirit');
    expect(spirit1.ok).toBe(true);
    expect(spirit1.cost).toBe(getForgeCost(0, 4)); // 250 * 0.6 = 150
    expect(spirit1.nextSave.disciples[id].spiritForgeTier).toBe(1);
    expect(spirit1.nextSave.disciples[id].hpForgeTier).toBe(0);
    expect(spirit1.nextSave.disciples[id].atk).toBeGreaterThan(atkBefore);

    // 灵力已被 Lv.1 限制，但生命仍可强化 1 阶且按生命 0 级计费 250
    expect(forgeDisciple(spirit1.nextSave, id, 'spirit').ok).toBe(false);
    const hp1 = forgeDisciple(spirit1.nextSave, id, 'hp');
    expect(hp1.ok).toBe(true);
    expect(hp1.cost).toBe(250);
    expect(hp1.nextSave.disciples[id].hpForgeTier).toBe(1);
    expect(hp1.nextSave.disciples[id].maxHp).toBeGreaterThan(maxHpBefore);

    // 提升至 Lv.5 后可继续强化满 5 阶
    let lv5Save: GameSave = {
      ...hp1.nextSave,
      disciples: { ...hp1.nextSave.disciples, [id]: { ...hp1.nextSave.disciples[id], level: 5 } },
    };
    for (let tier = 1; tier < 5; tier += 1) {
      const res = forgeDisciple(lv5Save, id, 'spirit');
      expect(res.ok).toBe(true);
      lv5Save = res.nextSave;
    }
    expect(lv5Save.disciples[id].spiritForgeTier).toBe(5);
    expect(forgeDisciple(lv5Save, id, 'spirit').ok).toBe(false);
  });

  it('藏经阁：减学习(-15%..-60%)与减升级(-10%..-40%)独立升级并立即生效', () => {
    let save: GameSave = { ...createInitialSave(8181), spiritStones: 30000 };
    const id = Object.keys(save.disciples)[0];
    const disciple = save.disciples[id];

    for (let i = 0; i < 4; i += 1) {
      const learnUp = upgradeLibraryTrack(save, 'learnDiscount');
      expect(learnUp.ok).toBe(true);
      save = learnUp.nextSave;
    }
    expect(getLibraryLearnCost(save.libraryUpgrades.learnDiscount)).toBe(160); // 400 * 0.4
    expect(getLibraryUpgradeCost(1, save.libraryUpgrades.upgradeDiscount)).toBe(300); // 未升升级减费仍 300

    const unlearned = SKILL_LIST.find(
      (skill) => skill.element === disciple.element && !disciple.learnedSkillIds.includes(skill.id),
    )!;
    const learnedRes = learnSkill(save, id, unlearned.id);
    expect(learnedRes.ok).toBe(true);
    expect(learnedRes.cost).toBe(160);
    expect(learnedRes.nextSave.disciples[id].learnedSkillIds).toContain(unlearned.id);

    save = learnedRes.nextSave;
    for (let i = 0; i < 4; i += 1) {
      const up = upgradeLibraryTrack(save, 'upgradeDiscount');
      expect(up.ok).toBe(true);
      save = up.nextSave;
    }
    const skillUp = upgradeSkill(save, id, unlearned.id);
    expect(skillUp.ok).toBe(true);
    expect(skillUp.cost).toBe(180); // 300 * 0.6
    expect(skillUp.nextSave.disciples[id].skillLevels[unlearned.id]).toBe(2);
  });

  it('弟子前院：三条 4 级路线生效（刷新 3→8、上限 8→28、高阶概率提升）及旧存档兜底', () => {
    expect([0, 1, 2, 3, 4].map((lv) => getCourtyardRefreshCount(lv))).toEqual([3, 4, 5, 6, 8]);
    expect([0, 1, 2, 3, 4].map((lv) => getCourtyardRosterCap(lv))).toEqual([8, 12, 16, 20, 28]);
    expect(FORGE_UPGRADE_TRACK_ORDER).toHaveLength(2);
    expect(LIBRARY_UPGRADE_TRACK_ORDER).toHaveLength(2);
    expect(COURTYARD_UPGRADE_TRACK_ORDER).toHaveLength(3);

    let save: GameSave = { ...createInitialSave(8282), spiritStones: 40000 };
    for (const track of COURTYARD_UPGRADE_TRACK_ORDER) {
      for (let i = 0; i < 4; i += 1) {
        const up = upgradeCourtyardTrack(save, track);
        expect(up.ok).toBe(true);
        save = up.nextSave;
      }
      expect(upgradeCourtyardTrack(save, track).ok).toBe(false);
    }
    expect(save.courtyardUpgrades).toEqual({ refreshCount: 4, rosterCap: 4, highTierRate: 4 });

    // 返程刷新按 refreshCount=8 刷新，且含多种五行与高概率高阶弟子
    const settled = settleExpedition(save, 'retreat');
    expect(settled.nextState.recruitPool).toHaveLength(8);
    const elements = new Set(settled.nextState.recruitPool.map((d) => d.element));
    expect(elements.size).toBeGreaterThan(1);

    // 验证 Lv.4 高阶权重显著高于 Lv.0
    const w0 = getCourtyardQualityWeights(0);
    const w4 = getCourtyardQualityWeights(4);
    expect(w4.di + w4.tian).toBeGreaterThan(w0.di + w0.tian);
    let highCount = 0;
    let rng = 9001;
    for (let i = 0; i < 200; i += 1) {
      const res = settleExpedition({ ...save, rngSeed: rng }, 'retreat');
      rng = res.rngState;
      for (const d of res.nextState.recruitPool) {
        const tier = calculateSpiritRoot(d.spiritRootValue).tier;
        if (tier === 'di' || tier === 'tian') highCount += 1;
      }
    }
    expect(highCount / (200 * 8)).toBeGreaterThan(0.42);

    // 旧存档缺失三项新升级字段与弟子分项阶数时 loadSave 自动兜底
    const legacy = createInitialSave(99) as unknown as Record<string, unknown>;
    delete legacy.forgeUpgrades;
    delete legacy.libraryUpgrades;
    delete legacy.courtyardUpgrades;
    const scope = globalThis as unknown as { localStorage?: Storage };
    const map = new Map<string, string>();
    scope.localStorage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: (key: string) => {
        map.delete(key);
      },
      clear: () => map.clear(),
      key: () => null,
      length: 0,
    } as unknown as Storage;
    map.set(SAVE_STORAGE_KEY, JSON.stringify(legacy));
    const loaded = loadSave();
    expect(loaded?.forgeUpgrades).toEqual({ spiritDiscount: 0, hpDiscount: 0 });
    expect(loaded?.libraryUpgrades).toEqual({ learnDiscount: 0, upgradeDiscount: 0 });
    expect(loaded?.courtyardUpgrades).toEqual({ refreshCount: 0, rosterCap: 0, highTierRate: 0 });
    delete scope.localStorage;
  });
});

describe('SPEC-023：升级并获得加血上限性格后同步满血', () => {
  it('settleExpedition 结算完成后升级弟子 hp 等于 computeDiscipleStats 的 maxHp', () => {
    const base = createInitialSave(9);
    const discipleId = Object.keys(base.disciples)[0];
    const source = base.disciples[discipleId];
    const nodes = Object.fromEntries(
      Object.entries(createOuterNodes()).map(([id, node]) => [id, { ...node, cleared: false }]),
    );
    const battleId = Object.keys(nodes).find((id) => nodes[id].type === 'battle');
    expect(battleId).toBeDefined();
    nodes[battleId!] = { ...nodes[battleId!], cleared: true };

    let settled: GameSave | null = null;
    for (let seed = 1; seed <= 2000; seed += 1) {
      const save: GameSave = {
        ...base,
        rngSeed: seed,
        disciples: {
          ...base.disciples,
          [discipleId]: {
            ...source,
            level: 1,
            exp: 99,
            daoHeart: 100,
            positiveTraits: [],
            negativeTraits: [],
          },
        },
        activeExpedition: {
          tier: 'outer',
          objectiveType: 'explore',
          objectiveCompleted: false,
          nodes,
          currentNodeId: 'n0',
          unlockedNewNodeCount: 0,
          miasma: 0,
          partyOrder: [discipleId],
          backpack: [],
          earnedSpiritStones: 0,
          droppedTreasureIds: [],
        },
      };
      const result = settleExpedition(save, 'victory');
      const disciple = result.nextState.disciples[discipleId];
      const gainedHpTrait = disciple.positiveTraits.some((slot) => (TRAITS[slot.id]?.modifiers.hpPct ?? 0) > 0);
      if (disciple.level > 1 && gainedHpTrait) {
        settled = result.nextState;
        break;
      }
    }

    expect(settled).not.toBeNull();
    const upgraded = settled!.disciples[discipleId];
    expect(upgraded.level).toBeGreaterThan(1);
    expect(upgraded.positiveTraits.some((slot) => (TRAITS[slot.id]?.modifiers.hpPct ?? 0) > 0)).toBe(true);
    expect(upgraded.hp).toBe(computeDiscipleStats(upgraded).maxHp);
  });
});

describe('SPEC-029：返回宗门自动回满气血', () => {
  it.each(['victory', 'retreat'] as const)('秘境%s结算后存活弟子统一回满，阵亡弟子保持 dead 与 hp=0', (outcome) => {
    const base = createInitialSave(29);
    const ids = Object.keys(base.disciples);
    const partyId = ids[0];
    const restingId = ids[1];
    const deadId = ids[2];
    const nodes = Object.fromEntries(
      Object.entries(createOuterNodes()).map(([id, node]) => [id, { ...node, cleared: false }]),
    );
    const save: GameSave = {
      ...base,
      disciples: {
        ...base.disciples,
        [partyId]: { ...base.disciples[partyId], hp: 1, exp: 0 },
        [restingId]: { ...base.disciples[restingId], hp: 3, exp: 0 },
        [deadId]: { ...base.disciples[deadId], hp: 0, status: 'dead', exp: 0 },
      },
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes,
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: [partyId],
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    };

    const settled = settleExpedition(save, outcome).nextState;
    const partyMember = settled.disciples[partyId];
    const restingMember = settled.disciples[restingId];
    const deadMember = settled.disciples[deadId];
    expect(partyMember.hp).toBe(computeDiscipleStats(partyMember).maxHp);
    expect(restingMember.hp).toBe(computeDiscipleStats(restingMember).maxHp);
    expect(deadMember.status).toBe('dead');
    expect(deadMember.hp).toBe(0);
  });
});


describe('SPEC-034：确定性五行修仙姓名池', () => {
  it('generateCultivatorName 五系均返回确定性三字中文姓名，不含占位编号与数字', () => {
    const elements = ['metal', 'wood', 'water', 'fire', 'earth'] as const;
    for (const element of elements) {
      for (const seed of [1, 7, 42, 2026, 99991]) {
        const first = generateCultivatorName(element, seed);
        const second = generateCultivatorName(element, seed);
        expect(first.rngState).toBe(second.rngState);
        expect(first.name).toBe(second.name);
        expect(first.name.length).toBe(3);
        expect(first.name).not.toContain('修·');
        expect(/^[\u4e00-\u9fa5]{3}$/.test(first.name)).toBe(true);
        expect(first.name).not.toMatch(/[0-9]/);
      }
    }
    const names = new Set<string>();
    for (let seed = 1; seed <= 60; seed += 1) {
      for (const element of elements) names.add(generateCultivatorName(element, seed).name);
    }
    expect(names.size).toBeGreaterThan(30);
  });

  it('createDisciple 生成的弟子姓名来自修仙姓名池，保持返回结构不变', () => {
    for (const element of ['metal', 'wood', 'water', 'fire', 'earth'] as const) {
      const created = createDisciple(element, 12345);
      expect(created.nextState.name).toMatch(/^[\u4e00-\u9fa5]{3}$/);
      expect(created.nextState.name).not.toContain('修·');
      expect(created.nextState.id.startsWith(`disciple_${element}_`)).toBe(true);
      expect(created.nextState.element).toBe(element);
      expect(created.events.length).toBe(1);
    }
  });
});

describe('SPEC-036：当轮确定性通关奖励', () => {
  const TIERS = ['outer', 'deep', 'abyss', 'ancient'] as const;

  it('rollTierRewards / getTierRewardOffer 为四档生成具体灵石与合法法宝，旧存档确定性回退', () => {
    const first = rollTierRewards(42, 0);
    const second = rollTierRewards(42, 0);
    expect(first).toEqual(second);
    for (const tier of TIERS) {
      expect(TIER_CLEAR_STONE_OPTIONS[tier]).toContain(first[tier].clearStones);
      const treasure = TREASURES[first[tier].treasureId];
      expect(treasure).toBeDefined();
      expect(TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier].elite[treasure.tier]).toBeGreaterThan(0);
      // 旧存档无 tierRewards 时 getTierRewardOffer 与 rollTierRewards 确定一致且不抛异常
      expect(getTierRewardOffer({ rngSeed: 42, turnCount: 0 }, tier)).toEqual(first[tier]);
      expect(getTierRewardOffer({ tierRewards: undefined, rngSeed: 42, turnCount: 0 }, tier)).toEqual(first[tier]);
    }

    const initial = createInitialSave(2024);
    expect(initial.tierRewards).toEqual(rollTierRewards(initial.rngSeed, 0));
    const locked: GameSave = {
      ...initial,
      tierRewards: {
        ...initial.tierRewards!,
        outer: { clearStones: 777, treasureId: 'treasure_020' },
      },
    };
    expect(getTierRewardOffer(locked, 'outer')).toEqual({
      clearStones: 777,
      treasureId: 'treasure_020',
      minibossTreasureId: rollTierRewards(initial.rngSeed, 0).outer.minibossTreasureId,
    });
  });

  it('SPEC-045：四档 minibossTreasureId 取自本档普通池且确定性可复现', () => {
    for (const seed of [42, 2024, 7]) {
      const first = rollTierRewards(seed, 0);
      expect(rollTierRewards(seed, 0)).toEqual(first);
      for (const tier of TIERS) {
        const reward = first[tier];
        expect(reward.minibossTreasureId).toBeTruthy();
        const treasure = TREASURES[reward.minibossTreasureId!];
        expect(treasure).toBeDefined();
        expect(TREASURE_TIER_WEIGHTS_BY_EXPEDITION[tier].normal[treasure.tier]).toBeGreaterThan(0);
        // 旧存档无 tierRewards 时补齐的 minibossTreasureId 与 rollTierRewards 一致
        expect(getTierRewardOffer({ rngSeed: seed, turnCount: 0 }, tier)).toEqual(reward);
      }
    }
  });

  it('SPEC-045：旧存档 tierRewards 缺 minibossTreasureId 时仅补齐该字段，不改变既有灵石与通关法宝', () => {
    const initial = createInitialSave(2024);
    const legacySave: GameSave = {
      ...initial,
      tierRewards: {
        ...initial.tierRewards!,
        outer: { clearStones: 888, treasureId: 'treasure_020' },
      },
    };
    const offer = getTierRewardOffer(legacySave, 'outer');
    expect(offer.clearStones).toBe(888);
    expect(offer.treasureId).toBe('treasure_020');
    expect(offer.minibossTreasureId).toBe(rollTierRewards(initial.rngSeed, 0).outer.minibossTreasureId);
  });

  it('SPEC-045：startExpedition 选 slay_miniboss 时 100% 锁定当轮 minibossTreasureId', () => {
    const tierLevel: Record<ExpeditionTier, number> = { outer: 1, deep: 3, abyss: 5, ancient: 6 };
    for (const tier of TIERS) {
      const base = createInitialSave(2024 + TIERS.indexOf(tier));
      const save: GameSave = {
        ...base,
        completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 2 },
        disciples: Object.fromEntries(
          Object.entries(base.disciples).map(([id, disciple]) => [id, { ...disciple, level: tierLevel[tier] }]),
        ),
      };
      const ids = Object.keys(save.disciples);
      const offer = getTierRewardOffer(save, tier);
      const started = startExpedition(save, tier, ids, [], 'slay_miniboss');
      expect(started.ok, `${tier}: ${started.reason ?? ''}`).toBe(true);
      const expedition = started.nextSave.activeExpedition!;
      expect(expedition.objectiveType).toBe('slay_miniboss');
      expect(expedition.objectiveRewardTreasureId).toBe(offer.minibossTreasureId);
      expect(TREASURES[expedition.objectiveRewardTreasureId!]).toBeDefined();
      // 连续多次出征锁定同一法宝
      for (let attempt = 0; attempt < 3; attempt += 1) {
        expect(startExpedition(save, tier, ids, [], 'slay_miniboss').nextSave.activeExpedition!.objectiveRewardTreasureId).toBe(
          offer.minibossTreasureId,
        );
      }
    }
  });
});

describe('SPEC-037 P0-1：法宝与后天性格面板进战生效', () => {
  const makeCleanDisciple = (id: string): Disciple => ({
    id, name: id, avatarVariant: 1, element: 'metal', spiritRootValue: 50, level: 1, exp: 0,
    maxHp: 95, hp: 95, atk: 26, critRate: 12, hitRate: 92, evasion: 8, speed: 11,
    resistances: { metal: 20, wood: 5, water: 10, fire: 5, earth: 10 },
    deathDoorResist: 65, forgeTier: 0,
    learnedSkillIds: ['skill_metal_1'], equippedSkillIds: ['skill_metal_1'], skillLevels: { skill_metal_1: 1 },
    positiveTraits: [], negativeTraits: [], treasureIds: [null, null, null],
    status: 'idle', recoveryTurnsLeft: 1, daoHeart: 0,
  });
  const saveWith = (disciple: Disciple): GameSave => ({
    ...createInitialSave(1234),
    disciples: { [disciple.id]: disciple },
    inventoryTreasureIds: ['treasure_041', 'treasure_002'],
  });

  it('装备太虚八卦镜与淬锋短刃后面板与 getStats 同步生效，卸下后恢复', () => {
    const disciple = makeCleanDisciple('d_metal');
    const bare = computeDiscipleStats(disciple);
    const save = saveWith(disciple);

    const withMirror = equipTreasure(save, disciple.id, 0, 'treasure_041');
    expect(withMirror.ok).toBe(true);
    const afterMirror = withMirror.nextSave.disciples[disciple.id];
    expect(afterMirror.atk).toBeCloseTo(bare.atk * 1.16, 1);
    expect(afterMirror.critRate).toBe(bare.critRate + 12);
    expect(afterMirror.resistances.metal).toBe(bare.resistances.metal + 12);
    const mirrorStats = new DiscipleEntity(afterMirror, 1).getStats();
    expect(mirrorStats.atk).toBe(afterMirror.atk);
    expect(mirrorStats.critRate).toBe(afterMirror.critRate);

    const withBlade = equipTreasure(withMirror.nextSave, disciple.id, 1, 'treasure_002');
    expect(withBlade.ok).toBe(true);
    const afterBlade = withBlade.nextSave.disciples[disciple.id];
    expect(afterBlade.atk).toBeCloseTo(afterMirror.atk * 1.08, 1);
    expect(afterBlade.critRate).toBe(bare.critRate + 12);
    const bladeStats = new DiscipleEntity(afterBlade, 1).getStats();
    expect(bladeStats.atk).toBe(afterBlade.atk);
    expect(bladeStats.critRate).toBe(afterBlade.critRate);

    const unequipMirror = equipTreasure(withBlade.nextSave, disciple.id, 0, null);
    expect(unequipMirror.ok).toBe(true);
    const afterUnequip = unequipMirror.nextSave.disciples[disciple.id];
    expect(afterUnequip.atk).toBeCloseTo(bare.atk * 1.08, 1);
    expect(afterUnequip.critRate).toBe(bare.critRate);

    const returned = returnTreasuresToInventory(unequipMirror.nextSave, disciple.id);
    const bareAgain = returned.nextSave.disciples[disciple.id];
    expect(bareAgain.atk).toBe(bare.atk);
    expect(bareAgain.critRate).toBe(bare.critRate);
    expect(returned.nextSave.inventoryTreasureIds).toEqual(expect.arrayContaining(['treasure_041', 'treasure_002']));
    const bareStats = new DiscipleEntity(bareAgain, 1).getStats();
    expect(bareStats.atk).toBe(bare.atk);
    expect(bareStats.critRate).toBe(bare.critRate);
  });

  it('旧存档未同步面板时 getStats 自愈到聚合值，同时不覆盖手工 mock 的 speed/atk', () => {
    // 旧存档：面板停在「无任何法宝/特质」的裸聚合值，却已带法宝条目
    const staleBase = syncDisciplePanel(makeCleanDisciple('stale'));
    const stale: Disciple = { ...staleBase, treasureIds: ['treasure_041', null, null] };
    const bareStats = computeDiscipleStats({ ...stale, treasureIds: [null, null, null] });
    expect(stale.atk).toBe(bareStats.atk);
    const full = computeDiscipleStats(stale);
    const healed = new DiscipleEntity(stale, 1).getStats();
    expect(healed.atk).toBe(full.atk);
    expect(healed.critRate).toBe(full.critRate);
    expect(healed.resistances).toEqual(full.resistances);

    const mocked: Disciple = { ...makeCleanDisciple('mocked'), speed: 99, atk: 77 };
    const mockedStats = new DiscipleEntity(mocked, 1).getStats();
    expect(mockedStats.speed).toBe(99);
    expect(mockedStats.atk).toBe(77);
  });

  it('戒律院移除负面特质后 atk 面板同步恢复', () => {
    const clean = makeCleanDisciple('d_neg');
    const bare = computeDiscipleStats(clean);
    const withNeg = syncDisciplePanel({ ...clean, negativeTraits: [{ id: 'neg_006', locked: false }] });
    expect(withNeg.atk).toBeCloseTo(bare.atk * 0.9, 1);

    const removed = assignDiscipline({ ...saveWith(withNeg), spiritStones: 5000 }, 'd_neg', 'remove', 'negative', 'neg_006');
    expect(removed.ok).toBe(true);
    expect(removed.nextSave.disciples.d_neg.negativeTraits).toEqual([]);
    expect(removed.nextSave.disciples.d_neg.atk).toBe(bare.atk);
  });
});

describe('SPEC-037 P0-4：初始招募池首席固定土系', () => {
  it('createInitialSave 的 recruitPool 依次为 土/金/木，且内门首席仍为金系', () => {
    const save = createInitialSave(2024);
    expect(save.recruitPool.map((disciple) => disciple.element)).toEqual(['earth', 'metal', 'wood']);
    expect(save.recruitPool.some((disciple) => disciple.element === 'earth')).toBe(true);
    expect(save.disciples[Object.keys(save.disciples)[0]].element).toBe('metal');
  });
});

describe('SPEC-037 P0-5：团灭没收本趟收益', () => {
  it('wipe 不发放已获灵石、行囊折现与通关奖励且法宝不入库，retreat 照常', () => {
    const base = createInitialSave(55);
    const backpack = [
      { itemId: 'food', kind: 'food' as const, quantity: 6 },
      { itemId: 'relic_jade_fragment', kind: 'relic' as const, quantity: 2 },
      { itemId: 'treasure_001', kind: 'treasure' as const, quantity: 1 },
    ];
    const save: GameSave = {
      ...base,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: true,
        nodes: createOuterNodes(),
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: Object.keys(base.disciples),
        backpack,
        earnedSpiritStones: 320,
        clearRewardStones: 900,
        clearRewardTreasureId: 'treasure_020',
        droppedTreasureIds: [],
      },
    };
    const wipe = settleExpedition(save, 'wipe');
    expect(wipe.nextState.spiritStones).toBe(base.spiritStones);
    expect(wipe.nextState.inventoryTreasureIds).not.toContain('treasure_001');
    const wipeEvent = wipe.events.find((event) => event.type === 'SETTLEMENT')!;
    expect(wipeEvent.value).toBe(0);
    expect(wipeEvent.data?.clearRewardStones).toBe(0);

    const retreat = settleExpedition(save, 'retreat');
    expect(retreat.nextState.spiritStones).toBeGreaterThan(base.spiritStones);
    expect(retreat.nextState.inventoryTreasureIds).toContain('treasure_001');
  });
});

describe('SPEC-059：结算事件携带本趟陨落先贤摘要', () => {
  it('SETTLEMENT.fallenMemorials 仅列本趟阵亡先贤，并带传功玉简/遗志/高阶资格', () => {
    const base = createInitialSave(5901);
    const ids = Object.keys(base.disciples);
    const fallenId = ids[0];
    const otherId = ids[1];
    // 历史先贤（上一趟入碑），不得被误列为本趟陨落
    const historical = createMemorialRecord(
      { ...base.disciples[otherId], status: 'dead' },
      { deathTier: 'outer', deathTurn: 1 },
    );
    const save: GameSave = {
      ...base,
      memorials: [historical],
      disciples: {
        ...base.disciples,
        [fallenId]: {
          ...base.disciples[fallenId],
          element: 'metal',
          level: 5,
          expeditionsCompleted: 4,
          status: 'dead',
          learnedSkillIds: ['skill_metal_1'],
          skillLevels: { skill_metal_1: 2 },
          treasureIds: ['treasure_002', null, null],
        },
      },
      activeExpedition: {
        tier: 'deep',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes: createOuterNodes(),
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: [fallenId],
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
        fallenDiscipleIds: [fallenId],
      },
    };
    const result = settleExpedition(save, 'retreat');
    const settlement = result.events.find((event) => event.type === 'SETTLEMENT')!;
    const fallen = settlement.data?.fallenMemorials as Array<Record<string, unknown>>;
    expect(fallen).toHaveLength(1);
    expect(fallen[0].discipleId).toBe(fallenId);
    expect(fallen[0].name).toBe(save.disciples[fallenId].name);
    expect(fallen[0].element).toBe('metal');
    expect(fallen[0].levelAtDeath).toBe(5);
    expect(fallen[0].hasLegacyScroll).toBe(true);
    expect(typeof fallen[0].legacyWillName).toBe('string');
    expect(fallen[0].highTierEligible).toBe(true);
    expect(fallen.some((item) => item.discipleId === otherId)).toBe(false);
    expect(result.nextState.memorials?.some((record) => record.discipleId === historical.discipleId)).toBe(true);
  });

  it('无本趟阵亡时 SETTLEMENT 不附带 fallenMemorials（不误报历史先贤）', () => {
    const base = createInitialSave(5902);
    const ids = Object.keys(base.disciples);
    const historical = createMemorialRecord(
      { ...base.disciples[ids[0]], status: 'dead' },
      { deathTier: 'outer', deathTurn: 1 },
    );
    const save: GameSave = {
      ...base,
      memorials: [historical],
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes: createOuterNodes(),
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: [ids[1]],
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    };
    const result = settleExpedition(save, 'retreat');
    const settlement = result.events.find((event) => event.type === 'SETTLEMENT')!;
    expect(settlement.data?.fallenMemorials).toBeUndefined();
  });
});
