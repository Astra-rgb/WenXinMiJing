import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/store/useGameStore';
import { clearSave, hasSave, loadSave, writeSave, SAVE_STORAGE_KEY } from '../../src/services/SaveService';
import { SKILLS } from '../../src/data/tables/skills.table';
import { initialMiasmaForTier } from '../../src/modules/expedition/MiasmaSystem';
import { generateOuterMap } from '../../src/modules/expedition/MapGenerator';
import { generateBattleLoot, generateChestChoiceLoot, generateChestLoot } from '../../src/modules/items/LootGenerator';
import { syncCombatOutcomeWithLoot } from '../../src/modules/expedition/NodeEventResolver';
import { OUTER_BOSS_NODE_ID } from '../../src/data/levels/outer.level';
import { confirmClosePendingLoot } from '../../src/scenes/overlays/LootPickModal';
import type { CombatState, CombatUnit } from '../../src/core/types/common.types';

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

function activeOf(): CombatUnit | undefined {
  const combat = store().combat;
  if (!combat?.activeUnitId) return undefined;
  return combat.units.find((unit) => unit.unitId === combat.activeUnitId);
}

/** 找一个当前行动者可释放、且 AP 足够的技能 */
function findCastableSkillId(): string | null {
  const unit = activeOf();
  if (!unit || unit.faction !== 'player') return null;
  for (const skillId of Object.keys(unit.skillCooldowns)) {
    const skill = SKILLS[skillId];
    if (!skill) continue;
    if (!skill.castSlots.includes(unit.position)) continue;
    if ((unit.skillCooldowns[skillId] ?? 0) > 0) continue;
    if (unit.ap < skill.ap) continue;
    return skillId;
  }
  return null;
}

describe('矩阵7：Layer3 Store 完整闭环', () => {
  beforeEach(() => {
    globalScope.localStorage = new MemoryStorage();
    clearSave();
    useGameStore.setState({
      scene: 'boot',
      paused: false,
      confirm: null,
      settlement: null,
      combat: null,
      pendingLoot: null,
      prep: { tier: 'outer', partyIds: [], supplies: {}, objectiveType: 'battle_hardened' },
      selectedDiscipleId: null,
      selectedBuilding: null,
      vaultOpen: false,
    });
  });

  it('开局 → 养成 → 出征 → 走图 → 战斗 → 结算 → 持久化闭环', () => {
    // 1. 开局
    store().startNewGame();
    const initial = store().save;
    expect(initial).not.toBeNull();
    expect(initial!.spiritStones).toBe(1000);
    expect(Object.keys(initial!.disciples)).toHaveLength(4);
    expect(hasSave()).toBe(true);

    // 2. 收入内门
    const candidateId = initial!.recruitPool[0].id;
    store().recruit(candidateId);
    expect(Object.keys(store().save!.disciples)).toHaveLength(5);

    // 3. 静心观：选择「喝茶」动作 0 号蒲团，扣 300 灵石并标记疗养
    const meditationTarget = Object.values(store().save!.disciples).find((disciple) => disciple.status === 'idle')!;
    const stonesBeforeMeditation = store().save!.spiritStones;
    store().assignMeditation(meditationTarget.id, 'tea', 0);
    expect(store().save!.spiritStones).toBe(stonesBeforeMeditation - 300);
    expect(store().save!.disciples[meditationTarget.id].status).toBe('meditating');
    expect(store().save!.disciples[meditationTarget.id].meditationActivity).toBe('tea');
    expect(store().save!.disciples[meditationTarget.id].meditationSlotIndex).toBe(0);

    // 4. 戒律院：消除负面性格（若无负面则固化正面）
    const disciplineTarget = Object.values(store().save!.disciples).find(
      (disciple) => disciple.status === 'idle' && (disciple.negativeTraits.length > 0 || disciple.positiveTraits.length > 0),
    )!;
    if (disciplineTarget.negativeTraits.length > 0) {
      const traitId = disciplineTarget.negativeTraits[0].id;
      const before = disciplineTarget.negativeTraits.length;
      store().assignDiscipline(disciplineTarget.id, 'remove', 'negative', traitId);
      expect(store().save!.disciples[disciplineTarget.id].negativeTraits).toHaveLength(before - 1);
      expect(store().save!.disciples[disciplineTarget.id].status).toBe('disciplining');
    } else {
      const traitId = disciplineTarget.positiveTraits[0].id;
      store().assignDiscipline(disciplineTarget.id, 'lock', 'positive', traitId);
      expect(store().save!.disciples[disciplineTarget.id].positiveTraits[0].locked).toBe(true);
    }

    // 5. 藏经阁：技能升级到 Lv.2
    const skillTarget = Object.values(store().save!.disciples).find(
      (disciple) => disciple.status === 'idle' && disciple.learnedSkillIds.length > 0,
    )!;
    const upgradeSkillId = skillTarget.learnedSkillIds[0];
    const stonesBeforeUpgrade = store().save!.spiritStones;
    store().upgradeSkill(skillTarget.id, upgradeSkillId);
    expect(store().save!.disciples[skillTarget.id].skillLevels[upgradeSkillId]).toBe(2);
    expect(store().save!.spiritStones).toBeLessThan(stonesBeforeUpgrade);

    // 6. 换装与 6 选 4
    const equipTarget = Object.values(store().save!.disciples).find((disciple) => disciple.status === 'idle' && disciple.id !== skillTarget.id)!;
    useGameStore.setState({ save: { ...store().save!, inventoryTreasureIds: ['treasure_001'] } });
    store().equipTreasure(equipTarget.id, 0, 'treasure_001');
    expect(store().save!.disciples[equipTarget.id].treasureIds[0]).toBe('treasure_001');
    const learned = store().save!.disciples[equipTarget.id].learnedSkillIds;
    store().changeEquippedSkills(equipTarget.id, learned.slice(0, 3));
    expect(store().save!.disciples[equipTarget.id].equippedSkillIds).toHaveLength(3);
    // 非法配置（超过 4 / 空）必须被拦截
    store().changeEquippedSkills(equipTarget.id, []);
    expect(store().save!.disciples[equipTarget.id].equippedSkillIds).toHaveLength(3);

    // 7. 外门置业：法宝自动归还
    const dismissTarget = Object.values(store().save!.disciples).find(
      (disciple) => disciple.id !== meditationTarget.id && disciple.id !== disciplineTarget.id && disciple.id !== equipTarget.id && disciple.status === 'idle',
    )!;
    useGameStore.setState({
      save: {
        ...store().save!,
        disciples: { ...store().save!.disciples, [dismissTarget.id]: { ...dismissTarget, treasureIds: ['treasure_001'] } },
      },
    });
    store().dismissDisciple(dismissTarget.id);
    expect(store().save!.disciples[dismissTarget.id]).toBeUndefined();
    expect(store().save!.inventoryTreasureIds).toContain('treasure_001');

    // 8. 出征编队 + 战前商店
    store().resetPrep();
    const party = Object.values(store().save!.disciples)
      .filter((disciple) => disciple.status === 'idle')
      .slice(0, 2)
      .map((disciple) => disciple.id);
    expect(party).toHaveLength(2);
    store().setPrepTier('outer');
    party.forEach((id) => store().togglePrepParty(id));
    expect(store().prep.partyIds).toHaveLength(2);
    // 模拟前几趟秘境积累的灵石，保证补给、破障珠与秘境商店都能覆盖
    useGameStore.setState({ save: { ...store().save!, spiritStones: store().save!.spiritStones + 600 } });
    // 模拟前几趟秘境积累的灵石，保证补给、破障珠与秘境商店都能覆盖
    useGameStore.setState({ save: { ...store().save!, spiritStones: store().save!.spiritStones + 600 } });
    store().setSupplyQty('food', 1);
    store().setSupplyQty('ward_orb', 1);
    store().setSupplyQty('potion_heal', 2);
    store().setSupplyQty('potion_clarity', 1);
    expect(store().enterShop()).toBe(true);
    expect(store().scene).toBe('expedition_shop');

    const stonesBeforeLaunch = store().save!.spiritStones;
    expect(store().launchExpedition()).toBe(true);
    store().finishLoading();
    expect(store().scene).toBe('expedition_map');
    const expedition = store().save!.activeExpedition!;
    expect(Object.keys(expedition.nodes).length).toBeGreaterThanOrEqual(20);
    expect(expedition.nodes.n19).toBeDefined();
    expect(expedition.miasma).toBe(initialMiasmaForTier('outer'));
    expect(expedition.partyOrder).toEqual(party);
    expect(expedition.backpack.length).toBe(4);
    expect(store().save!.spiritStones).toBe(stonesBeforeLaunch - (20 + 45 + 2 * 40 + 45));

    // 9. 走图：迷障 +12
    const firstNodeId = expedition.nodes.n0.nextIds[0];
    store().moveToNode(firstNodeId);
    const afterMove = store().save!.activeExpedition!;
    expect(afterMove.currentNodeId).toBe(firstNodeId);
    expect(afterMove.unlockedNewNodeCount).toBe(1);
    expect(afterMove.miasma).toBe(12);

    // 10. 战斗：多动 + 换位 + 独立丹药 CD
    store().startCombat('normal');
    expect(store().combat).not.toBeNull();

    let active = activeOf();
    if (active && active.faction !== 'player') {
      store().endTurn();
      active = activeOf();
    }
    expect(active?.faction).toBe('player');

    // SPEC-039：首轮首次出手严格 3 AP；推进到第 2 轮（+2 AP）后再验证连续多动 + 换位 + 两颗丹药
    let advanceGuard = 0;
    while (advanceGuard < 8) {
      const currentCombat = store().combat;
      if (!currentCombat || currentCombat.outcome !== 'ongoing' || currentCombat.round >= 2) break;
      const current = activeOf();
      if (!current || current.faction !== 'player') break;
      store().endTurn();
      advanceGuard += 1;
    }
    active = activeOf();
    expect(store().combat!.round).toBe(2);
    expect(active?.faction).toBe('player');
    expect(active!.ap).toBe(5);

    // 换位：相邻友方互换并扣 1 AP
    let didSwap = false;
    const ally = active
      ? store().combat!.units.find(
          (unit) => unit.faction === 'player' && unit.unitId !== active!.unitId && Math.abs(unit.position - active!.position) === 1,
        )
      : undefined;
    if (active && ally && active.ap >= 1) {
      const beforePos = active.position;
      store().swapWith(ally.unitId);
      const swapped = store().combat!.units.find((unit) => unit.unitId === active!.unitId)!;
      expect(swapped.position).toBe(ally.position);
      expect(swapped.ap).toBe(active.ap - 1);
      expect(swapped.position).not.toBe(beforePos);
      didSwap = true;
    }

    // 多动：释放技能后仍由同一弟子行动（不自动过回合）
    const currentActive = activeOf()!;
    const skillId = findCastableSkillId();
    expect(skillId).not.toBeNull();
    const apBeforeSkill = currentActive.ap;
    store().castSkill(skillId as string);
    const afterSkill = activeOf()!;
    if (store().combat!.outcome === 'ongoing') {
      expect(afterSkill.unitId).toBe(currentActive.unitId);
      expect(afterSkill.ap).toBeLessThan(apBeforeSkill);
    }

    // 丹药各自独立 1 CD
    let didPotionHeal = false;
    let didPotionClarity = false;
    const afterCast = activeOf();
    if (afterCast && store().combat?.outcome === 'ongoing' && afterCast.ap >= 1) {
      store().usePotion('potion_heal', afterCast.unitId);
      const healed = activeOf()!;
      expect(healed.potionCooldowns.potion_heal).toBe(1);
      expect(healed.potionCooldowns.potion_clarity).toBe(0);
      didPotionHeal = true;
      didPotionHeal = true;
      if (healed.ap >= 1) {
        store().usePotion('potion_clarity', healed.unitId);
        const calm = activeOf()!;
        expect(calm.potionCooldowns.potion_clarity).toBe(1);
        expect(calm.potionCooldowns.potion_purge).toBe(0);
        didPotionClarity = true;
        didPotionClarity = true;
      }
    }

    expect(didSwap).toBe(true);
    expect(didPotionHeal).toBe(true);
    expect(didPotionClarity).toBe(true);

    expect(didSwap).toBe(true);
    expect(didPotionHeal).toBe(true);
    expect(didPotionClarity).toBe(true);

    // 11. 战斗结果同步回秘境并返回舆图
    if (store().combat) store().finishCombat();
    expect(store().combat).toBeNull();
    expect(store().scene).toBe('expedition_map');

    // 12. 破障珠减压 + 丢弃一格行囊
    const miasmaBeforeOrb = store().save!.activeExpedition!.miasma;
    store().useWardOrbNow();
    expect(store().save!.activeExpedition!.miasma).toBe(Math.max(0, miasmaBeforeOrb - 25));
    const slotsBeforeDiscard = store().save!.activeExpedition!.backpack.length;
    store().discardSlot(0);
    expect(store().save!.activeExpedition!.backpack.length).toBe(slotsBeforeDiscard - 1);

    // 13. 撤回宗门：40% 回收、推进 1 轮、弹出结算
    const stonesBeforeRetreat = store().save!.spiritStones;
    store().retreatToSect();
    expect(store().save!.activeExpedition).toBeNull();
    expect(store().save!.turnCount).toBe(1);
    expect(store().save!.spiritStones).toBeGreaterThanOrEqual(stonesBeforeRetreat);
    expect(store().settlement).not.toBeNull();
    expect(store().settlement!.outcome).toBe('retreat');
    expect(store().scene).toBe('sect');
    store().closeSettlement();

    // 14. SaveService 序列化一致
    writeSave(store().save!);
    const reloaded = loadSave();
    expect(reloaded).not.toBeNull();
    expect(JSON.stringify(reloaded)).toBe(JSON.stringify(store().save));
  });

  it('SaveService 使用唯一键名并支持清档', () => {
    store().startNewGame();
    writeSave(store().save!);
    expect(globalScope.localStorage!.getItem(SAVE_STORAGE_KEY)).toBeTruthy();
    expect(hasSave()).toBe(true);
    clearSave();
    expect(hasSave()).toBe(false);
    expect(loadSave()).toBeNull();
  });

  it('出征整备支持空位随时调位与指定槽位落位', () => {
    store().startNewGame();
    const ids = Object.keys(store().save!.disciples).slice(0, 2);
    expect(ids).toHaveLength(2);

    store().togglePrepParty(ids[0]);
    expect(store().prep.partySlots).toEqual([ids[0], null, null, null]);

    // 将唯一已上阵弟子调至 4 号位（index 3）空位
    store().swapPrepParty(0, 3);
    expect(store().prep.partySlots).toEqual([null, null, null, ids[0]]);
    expect(store().prep.partyIds).toEqual([ids[0]]);

    // 直接从名册指定放入 2 号位（index 1）
    store().assignPrepSlot(ids[1], 1);
    expect(store().prep.partySlots).toEqual([null, ids[1], null, ids[0]]);
    expect(store().prep.partyIds).toEqual([ids[1], ids[0]]);
  });

  it('击败精英 Boss 节点 n19 后 finishCombat 自动胜利结算、回宗门并将战利品法宝收入宝库', () => {
    store().startNewGame();
    const save = store().save!;
    const partyOrder = Object.keys(save.disciples).slice(0, 2);
    const nodes = generateOuterMap(42).nextState;
    expect(OUTER_BOSS_NODE_ID).toBe('n19');
    expect(nodes[OUTER_BOSS_NODE_ID].type).toBe('elite');

    store().adoptSave({
      ...save,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes,
        currentNodeId: OUTER_BOSS_NODE_ID,
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder,
        backpack: [{ itemId: 'food', kind: 'food', quantity: 1 }],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    });

    const mkUnit = (unitId: string, sourceId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4): CombatUnit => ({
      unitId, sourceId, faction, originalFaction: faction, position,
      element: 'metal', spiritRootValue: 50, hp: faction === 'player' ? 100 : 0, maxHp: 100, deathDoorResist: 65,
      shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {}, daoHeart: 0,
      lockedEnlightenmentId: null, hasTriggeredDustyChain: false, hasTriggeredBrokenChain: false,
      scarecrowUsedInRun: false, statuses: [],
    });
    const combat: CombatState = {
      units: [
        ...partyOrder.map((id, index) => mkUnit(`player:${id}`, id, 'player', (index + 1) as 1 | 2 | 3 | 4)),
        mkUnit('enemy:monster_stone_smash_ape:1', 'monster_stone_smash_ape', 'enemy', 1),
      ],
      round: 1, activeUnitId: null, turnOrder: [], turnIndex: 0,
      outcome: 'victory', encounterKind: 'elite', miasma: 0, droppedTreasureIds: [],
      stats: {}, treasureByDisciple: {}, skillLevelsByUnit: {},
      backpack: [{ itemId: 'food', kind: 'food', quantity: 1 }],
    };
    useGameStore.setState({ combat, combatRng: 7, scene: 'combat', settlement: null });
    const stonesBefore = store().save!.spiritStones;
    store().finishCombat();

    expect(store().settlement?.outcome).toBe('victory');
    expect(store().scene).toBe('sect');
    expect(store().combat).toBeNull();
    expect(store().save!.activeExpedition).toBeNull();
    expect(store().save!.turnCount).toBe(1);
    const treasures = store().save!.inventoryTreasureIds.filter((id) => id.startsWith('treasure_'));
    expect(treasures.length).toBeGreaterThan(0);
    expect(store().settlement!.loot.some((id) => treasures.includes(id))).toBe(true);
    expect(store().save!.spiritStones).toBeGreaterThan(stonesBefore);
  });

  it('SPEC-041 宝箱二选一：踩箱先弹 ChestModal，深探秘匣伏击后弹 pendingLoot 再入战', () => {
    store().startNewGame();
    const base = store().save!;
    const party = Object.keys(base.disciples).slice(0, 2);
    let seed = 1;
    let preview = generateChestChoiceLoot(seed, 'deep');
    while (!(preview.ambush && preview.relicId && preview.treasureId) && seed < 2000) {
      seed += 1;
      preview = generateChestChoiceLoot(seed, 'deep');
    }
    expect(preview.ambush && preview.relicId && preview.treasureId).toBeTruthy();
    const nodes = generateOuterMap(42).nextState;
    const chestId = Object.values(nodes).find((node) => node.type === 'chest')!.id;
    nodes.n0 = { ...nodes.n0, nextIds: [chestId] };
    store().adoptSave({
      ...base,
      rngSeed: seed,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes,
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    });

    store().moveToNode(chestId);
    expect(store().pendingLoot).toBeNull();
    expect(store().save!.activeExpedition!.nodes[chestId].cleared).toBe(false);
    expect(store().chooseChestOption('deep')).toBe(true);
    const pending = store().pendingLoot!;
    expect(pending).not.toBeNull();
    expect(pending.source).toBe('chest');
    expect(pending.ambush).toBe(true);
    expect(pending.spiritStones).toBe(preview.spiritStones);
    expect(pending.items).toHaveLength(2);
    // 踩箱入节点 +12 迷障，深探额外 +12 共 24；伏击暂不立刻开战，且掉落未自动写入行囊
    expect(store().save!.activeExpedition!.miasma).toBe(24);
    expect(store().combat).toBeNull();
    expect(store().save!.activeExpedition!.backpack).toHaveLength(0);
    expect(store().save!.activeExpedition!.earnedSpiritStones).toBe(preview.spiritStones);

    const relicItem = pending.items.find((item) => item.kind === 'relic')!;
    const treasureItem = pending.items.find((item) => item.kind === 'treasure')!;
    expect(store().claimPendingLoot(relicItem.key)).toBe(true);
    expect(store().pendingLoot!.items.find((item) => item.key === relicItem.key)!.status).toBe('claimed');
    expect(store().save!.activeExpedition!.backpack.some((slot) => slot.itemId === relicItem.itemId)).toBe(true);
    store().discardPendingLoot(treasureItem.key);
    expect(store().pendingLoot!.items.find((item) => item.key === treasureItem.key)!.status).toBe('discarded');
    expect(store().save!.activeExpedition!.backpack.some((slot) => slot.itemId === treasureItem.itemId)).toBe(false);

    store().closePendingLoot();
    expect(store().pendingLoot).toBeNull();
    expect(store().combat).not.toBeNull();
    expect(store().scene).toBe('combat');
  });

  it('SPEC-018 pendingLoot 满包先丢弃旧物腾格，claimAll 遇满包停下', () => {
    store().startNewGame();
    const base = store().save!;
    const party = Object.keys(base.disciples).slice(0, 1);
    const fullBag = Array.from({ length: 12 }, () => ({ itemId: 'food', kind: 'food' as const, quantity: 8 }));
    store().adoptSave({
      ...base,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes: generateOuterMap(42).nextState,
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: fullBag,
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    });
    store().openPendingLoot({
      source: 'battle',
      title: '击溃敌人 · 战利品',
      spiritStones: 40,
      items: [
        { key: 'relic:relic_jade_fragment', itemId: 'relic_jade_fragment', kind: 'relic', quantity: 1, status: 'pending' },
        { key: 'treasure:treasure_001', itemId: 'treasure_001', kind: 'treasure', quantity: 1, status: 'pending' },
      ],
    });

    expect(store().claimPendingLoot('relic:relic_jade_fragment')).toBe(false);
    expect(store().pendingLoot!.items[0].status).toBe('pending');
    store().discardSlot(0);
    expect(store().save!.activeExpedition!.backpack).toHaveLength(11);
    expect(store().claimPendingLoot('relic:relic_jade_fragment')).toBe(true);
    expect(store().save!.activeExpedition!.backpack).toHaveLength(12);
    // 行囊再次满格时全部收入停在未收入项
    store().claimAllPendingLoot();
    expect(store().pendingLoot!.items[1].status).toBe('pending');
    store().discardSlot(0);
    store().claimAllPendingLoot();
    expect(store().pendingLoot!.items.every((item) => item.status === 'claimed')).toBe(true);
    expect(store().save!.activeExpedition!.backpack.some((slot) => slot.itemId === 'treasure_001')).toBe(true);
  });

  it('SPEC-018 普通战胜利爆出宝物/法宝时打开 pendingLoot 而非直接入包', () => {
    store().startNewGame();
    const base = store().save!;
    const party = Object.keys(base.disciples).slice(0, 1);
    let seed = 1;
    let preview = generateBattleLoot(seed, 'normal', 0);
    while (!preview.treasureId && seed < 2000) {
      seed += 1;
      preview = generateBattleLoot(seed, 'normal', 0);
    }
    expect(preview.relicIds.length).toBeGreaterThanOrEqual(1);
    expect(preview.treasureId).toBeTruthy();
    const nodes = generateOuterMap(42).nextState;
    store().adoptSave({
      ...base,
      rngSeed: seed,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes,
        currentNodeId: 'n1',
        unlockedNewNodeCount: 1,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    });
    const mkUnit = (unitId: string, sourceId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4): CombatUnit => ({
      unitId, sourceId, faction, originalFaction: faction, position,
      element: 'metal', spiritRootValue: 50, hp: faction === 'player' ? 100 : 0, maxHp: 100, deathDoorResist: 65,
      shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {}, daoHeart: 0,
      lockedEnlightenmentId: null, hasTriggeredDustyChain: false, hasTriggeredBrokenChain: false,
      scarecrowUsedInRun: false, statuses: [],
    });
    const combat: CombatState = {
      units: [
        mkUnit(`player:${party[0]}`, party[0], 'player', 1),
        mkUnit('enemy:monster_rotten_wood_puppet:1', 'monster_rotten_wood_puppet', 'enemy', 1),
      ],
      round: 1, activeUnitId: null, turnOrder: [], turnIndex: 0,
      outcome: 'victory', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
      stats: {}, treasureByDisciple: {}, skillLevelsByUnit: {},
      backpack: [],
    };
    useGameStore.setState({ combat, combatRng: seed, scene: 'combat', settlement: null, pendingLoot: null });
    store().finishCombat();

    expect(store().combat).toBeNull();
    expect(store().pendingLoot).not.toBeNull();
    expect(store().pendingLoot!.source).toBe('battle');
    const expectedItems = [...preview.relicIds, preview.treasureId as string];
    expect(store().pendingLoot!.items).toHaveLength(expectedItems.length);
    expect(store().pendingLoot!.items.map((item) => item.itemId)).toEqual(expectedItems);
    expect(new Set(store().pendingLoot!.items.map((item) => item.key)).size).toBe(expectedItems.length);
    expect(store().save!.activeExpedition!.backpack).toHaveLength(0);
    expect(store().save!.activeExpedition!.earnedSpiritStones).toBe(preview.spiritStones);
    store().claimAllPendingLoot();
    expect(store().save!.activeExpedition!.backpack.map((slot) => slot.itemId)).toEqual(expectedItems);
  });

  it('SPEC-018 settleRunWithOverlay(victory) 将 traitGains 写入 settlement', () => {
    store().startNewGame();
    const save = store().save!;
    const party = Object.keys(save.disciples).slice(0, 2);
    store().adoptSave({
      ...save,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes: generateOuterMap(42).nextState,
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    });
    store().settleRunWithOverlay('victory');
    expect(store().settlement).not.toBeNull();
    expect(store().settlement!.traitGains).toHaveLength(party.length);
    for (const gain of store().settlement!.traitGains) {
      expect(party).toContain(gain.discipleId);
      expect(gain.traits.length).toBeGreaterThan(0);
      const disciple = store().save!.disciples[gain.discipleId];
      const actualIds = [...disciple.positiveTraits, ...disciple.negativeTraits].map((slot) => slot.id);
      for (const item of gain.traits) expect(actualIds).toContain(item.traitId);
    }
  });
});

describe('SPEC-019：调试直达秘境任意节点', () => {
  beforeEach(() => {
    globalScope.localStorage = new MemoryStorage();
    clearSave();
    useGameStore.setState({
      scene: 'boot',
      paused: false,
      confirm: null,
      settlement: null,
      combat: null,
      pendingLoot: null,
      prep: { tier: 'outer', partyIds: [], supplies: {}, objectiveType: 'battle_hardened' },
      selectedDiscipleId: null,
      selectedBuilding: null,
      vaultOpen: false,
      save: null,
    });
  });

  it('无存档时自动建档并开启 20 节点外围秘境，一键落位并解锁目标节点', () => {
    expect(store().save).toBeNull();
    expect(store().debugJumpToNode('n19')).toBe(true);
    const save = store().save!;
    expect(save).not.toBeNull();
    expect(Object.keys(save.disciples).length).toBeGreaterThan(0);
    const expedition = save.activeExpedition!;
    expect(Object.keys(expedition.nodes).length).toBeGreaterThanOrEqual(20);
    expect(expedition.currentNodeId).toBe('n19');
    expect(expedition.nodes.n19.unlocked).toBe(true);
    expect(expedition.partyOrder.length).toBeGreaterThan(0);
    expect(store().scene).toBe('expedition_map');
  });

  it('不存在的节点返回 false 并温和提示，不改变已落位节点', () => {
    store().startNewGame();
    expect(store().debugJumpToNode('n99')).toBe(false);
    expect(store().save!.activeExpedition).toBeNull();
    expect(store().debugJumpToNode('n19')).toBe(true);
    expect(store().save!.activeExpedition!.currentNodeId).toBe('n19');
    expect(store().debugJumpToNode('no_such_node')).toBe(false);
    expect(store().save!.activeExpedition!.currentNodeId).toBe('n19');
  });

  it('triggerEvent 直达战斗节点开战、直达宝箱触发战利品弹窗；战斗中跳转先清场', () => {
    store().startNewGame();
    const base = store().save!;
    const nodes = generateOuterMap(42).nextState;
    const battleId = Object.values(nodes).find((node) => node.type === 'battle')!.id;
    const chestId = Object.values(nodes).find((node) => node.type === 'chest')!.id;
    const party = Object.keys(base.disciples).slice(0, 2);
    store().adoptSave({
      ...base,
      rngSeed: 42,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes,
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    });

    expect(store().debugJumpToNode(battleId, true)).toBe(true);
    expect(store().combat).not.toBeNull();
    expect(store().scene).toBe('combat');
    expect(store().save!.activeExpedition!.currentNodeId).toBe(battleId);

    expect(store().debugJumpToNode('n0')).toBe(true);
    expect(store().combat).toBeNull();
    expect(store().save!.activeExpedition!.currentNodeId).toBe('n0');
    expect(store().scene).toBe('expedition_map');

    expect(store().debugJumpToNode(chestId, true)).toBe(true);
    expect(store().pendingLoot).not.toBeNull();
    expect(store().pendingLoot!.source).toBe('chest');
    expect(store().pendingLoot!.items.length).toBeGreaterThanOrEqual(1);
    expect(store().save!.activeExpedition!.currentNodeId).toBe(chestId);
    expect(store().scene).toBe('expedition_map');
  });

  it('支持 type:event 快捷直达触发奇遇，以及真实 n_layer_lane 与 camp 节点直达', () => {
    expect(store().save).toBeNull();
    expect(store().debugJumpToNode('type:event', true)).toBe(true);
    const expAfterEvent = store().save!.activeExpedition!;
    expect(expAfterEvent.nodes[expAfterEvent.currentNodeId].type).toBe('event');
    expect(expAfterEvent.activeEventId).toBeTruthy();

    const realNode = Object.values(expAfterEvent.nodes).find((node) => /^n_[1-8]_[0-3]$/.test(node.id))!;
    expect(store().debugJumpToNode(realNode.id, false)).toBe(true);
    expect(store().save!.activeExpedition!.currentNodeId).toBe(realNode.id);
    expect(store().save!.activeExpedition!.activeEventId).toBeNull();

    const campNode = Object.values(expAfterEvent.nodes).find((node) => node.type === 'camp')!;
    expect(store().debugJumpToNode(campNode.id, true)).toBe(true);
    expect(store().save!.activeExpedition!.currentNodeId).toBe(campNode.id);
  });

  it('F3 战斗中修改出战弟子属性可实时同步到 combat.stats / units / skillLevels，且支持 debugPatchCombatUnit', () => {
    store().startNewGame();
    const base = store().save!;
    const nodes = generateOuterMap(42).nextState;
    const battleId = Object.values(nodes).find((node) => node.type === 'battle')!.id;
    const party = Object.keys(base.disciples).slice(0, 2);
    const targetId = party[0];
    store().adoptSave({
      ...base,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'explore',
        objectiveCompleted: false,
        nodes,
        currentNodeId: 'n0',
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
      },
    });
    expect(store().debugJumpToNode(battleId, true)).toBe(true);

    const combatBefore = store().combat!;
    const unitBefore = combatBefore.units.find((u) => u.originalFaction === 'player' && u.sourceId === targetId)!;
    const skillId = Object.keys(unitBefore.skillCooldowns)[0];
    const damagedHp = Math.max(1, unitBefore.hp - 17);
    store().debugPatchCombatUnit(unitBefore.unitId, { hp: damagedHp, shield: 24, ap: 2, daoHeart: 45 });
    expect(store().combat!.units.find((u) => u.unitId === unitBefore.unitId)!.hp).toBe(damagedHp);
    expect(store().combat!.units.find((u) => u.unitId === unitBefore.unitId)!.shield).toBe(24);
    expect(store().combat!.units.find((u) => u.unitId === unitBefore.unitId)!.ap).toBe(2);
    expect(store().combat!.units.find((u) => u.unitId === unitBefore.unitId)!.daoHeart).toBe(45);

    const saveNow = store().save!;
    const discipleNow = saveNow.disciples[targetId];
    store().adoptSave({
      ...saveNow,
      disciples: {
        ...saveNow.disciples,
        [targetId]: {
          ...discipleNow,
          atk: 999,
          speed: 77,
          resistances: { ...discipleNow.resistances, fire: 66 },
          skillLevels: { ...discipleNow.skillLevels, [skillId]: 5 },
          treasureIds: ['treasure_001', null, null],
        },
      },
    });
    store().debugSyncCombatDisciple(targetId);

    const combatAfter = store().combat!;
    const unitAfter = combatAfter.units.find((u) => u.unitId === unitBefore.unitId)!;
    expect(combatAfter.stats[unitBefore.unitId].atk).toBe(999);
    expect(combatAfter.stats[unitBefore.unitId].speed).toBe(77);
    expect(combatAfter.stats[unitBefore.unitId].resistances.fire).toBe(66);
    expect(combatAfter.skillLevelsByUnit[unitBefore.unitId][skillId]).toBe(5);
    expect(combatAfter.treasureByDisciple[targetId]).toEqual(['treasure_001']);
    // 默认不覆盖战斗中已扣减的血量与道心
    expect(unitAfter.hp).toBe(damagedHp);
    expect(unitAfter.daoHeart).toBe(45);

    // 显式要求同步血量与道心时立即生效
    const saveNow2 = store().save!;
    store().adoptSave({
      ...saveNow2,
      disciples: {
        ...saveNow2.disciples,
        [targetId]: { ...saveNow2.disciples[targetId], hp: 50, daoHeart: 110 },
      },
    });
    store().debugSyncCombatDisciple(targetId, { syncHp: true, syncDaoHeart: true });
    const unitSynced = store().combat!.units.find((u) => u.unitId === unitBefore.unitId)!;
    expect(unitSynced.hp).toBe(50);
    expect(unitSynced.daoHeart).toBe(110);
  });
});

describe('SPEC-032：P0-3 战利品弹窗收下离开不静默丢宝', () => {
  beforeEach(() => {
    globalScope.localStorage = new MemoryStorage();
    clearSave();
    useGameStore.setState({ pendingLoot: null, combat: null, toasts: [] });
    store().startNewGame();
  });

  it('未满包点「收下离开」自动领取全部待拾取物品并关闭弹窗', () => {
    const save = store().save!;
    useGameStore.setState({
      save: {
        ...save,
        activeExpedition: {
          tier: 'outer', objectiveType: 'explore', objectiveCompleted: false,
          nodes: {}, currentNodeId: 'n0', unlockedNewNodeCount: 0, miasma: 0,
          partyOrder: Object.keys(save.disciples).slice(0, 4),
          backpack: [], earnedSpiritStones: 0, droppedTreasureIds: [],
        },
      },
    });
    store().openPendingLoot({
      source: 'battle',
      title: '战斗所得',
      spiritStones: 50,
      items: [
        { key: 'a', itemId: 'relic_jade_fragment', kind: 'relic', quantity: 1, status: 'pending' },
        { key: 'b', itemId: 'treasure_001', kind: 'treasure', quantity: 1, status: 'pending' },
      ],
    });
    confirmClosePendingLoot();
    expect(useGameStore.getState().pendingLoot).toBeNull();
    expect(store().save!.activeExpedition!.backpack.map((slot) => slot.itemId).sort())
      .toEqual(['relic_jade_fragment', 'treasure_001']);
  });

  it('满包时阻断关闭并提示，手动舍弃全部待拾取项后才可关闭', () => {
    const save = store().save!;
    const fullBag = Array.from({ length: 12 }, () => ({ itemId: 'food', kind: 'food' as const, quantity: 8 }));
    useGameStore.setState({
      save: {
        ...save,
        activeExpedition: {
          tier: 'outer', objectiveType: 'explore', objectiveCompleted: false,
          nodes: {}, currentNodeId: 'n0', unlockedNewNodeCount: 0, miasma: 0,
          partyOrder: Object.keys(save.disciples).slice(0, 4),
          backpack: fullBag, earnedSpiritStones: 0, droppedTreasureIds: [],
        },
      },
    });
    store().openPendingLoot({
      source: 'battle',
      title: '战斗所得',
      spiritStones: 0,
      items: [
        { key: 'a', itemId: 'relic_jade_fragment', kind: 'relic', quantity: 1, status: 'pending' },
        { key: 'b', itemId: 'relic_ancient_scroll', kind: 'relic', quantity: 1, status: 'pending' },
      ],
    });
    confirmClosePendingLoot();
    expect(useGameStore.getState().pendingLoot).not.toBeNull();
    expect(useGameStore.getState().pendingLoot!.items.filter((item) => item.status === 'pending')).toHaveLength(2);
    expect(useGameStore.getState().toasts.some((toast) => toast.text.includes('行囊已满，请先丢弃旧物或手动舍弃多余战利品'))).toBe(true);

    store().discardPendingLoot('a');
    store().discardPendingLoot('b');
    confirmClosePendingLoot();
    expect(useGameStore.getState().pendingLoot).toBeNull();
  });
});

describe('SPEC-033：P1-3 结算弹窗展示秘境悬赏并在 startCombat 传入档位', () => {
  beforeEach(() => {
    globalScope.localStorage = new MemoryStorage();
    clearSave();
    useGameStore.setState({ pendingLoot: null, combat: null, settlement: null, toasts: [] });
    store().startNewGame();
  });

  it('settleRunWithOverlay 达标时在结算摘要中记录悬赏灵石', () => {
    const save = store().save!;
    const stonesBefore = save.spiritStones;
    useGameStore.setState({
      save: {
        ...save,
        activeExpedition: {
          tier: 'outer', objectiveType: 'explore', objectiveCompleted: true,
          nodes: generateOuterMap(42).nextState, currentNodeId: 'n0', unlockedNewNodeCount: 10,
          miasma: 0, partyOrder: Object.keys(save.disciples).slice(0, 4),
          backpack: [], earnedSpiritStones: 0, droppedTreasureIds: [],
        },
      },
    });
    store().settleRunWithOverlay('retreat');
    expect(store().settlement).toMatchObject({ outcome: 'retreat', objectiveCompleted: true, objectiveBonusStones: 250 });
    expect(store().settlement!.gained).toBe(250);
    expect(store().save!.spiritStones).toBe(stonesBefore + 250);
  });

  it('团灭时结算摘要不展示悬赏灵石', () => {
    const save = store().save!;
    useGameStore.setState({
      save: {
        ...save,
        activeExpedition: {
          tier: 'deep', objectiveType: 'explore', objectiveCompleted: true,
          nodes: generateOuterMap(42).nextState, currentNodeId: 'n0', unlockedNewNodeCount: 10,
          miasma: 0, partyOrder: Object.keys(save.disciples).slice(0, 4),
          backpack: [], earnedSpiritStones: 0, droppedTreasureIds: [],
        },
      },
    });
    store().settleRunWithOverlay('wipe');
    expect(store().settlement).toMatchObject({ outcome: 'wipe', objectiveCompleted: false, objectiveBonusStones: 0 });
  });
});

describe('SPEC-037 P0-5：团灭结算没收收益', () => {
  beforeEach(() => {
    globalScope.localStorage = new MemoryStorage();
    clearSave();
    useGameStore.setState({
      scene: 'sect',
      paused: false,
      confirm: null,
      settlement: null,
      combat: null,
      pendingLoot: null,
      prep: { tier: 'outer', partyIds: [], supplies: {}, objectiveType: 'battle_hardened' },
      selectedDiscipleId: null,
      selectedBuilding: null,
      vaultOpen: false,
    });
  });

  it('settleRunWithOverlay(wipe) 的 settlement.loot 为空数组，灵石增量与入库法宝均为零', () => {
    store().startNewGame();
    const save = store().save!;
    const stonesBefore = save.spiritStones;
    const inventoryBefore = save.inventoryTreasureIds.slice();
    useGameStore.setState({
      save: {
        ...save,
        activeExpedition: {
          tier: 'outer',
          objectiveType: 'explore',
          objectiveCompleted: true,
          nodes: generateOuterMap(42).nextState,
          currentNodeId: 'n0',
          unlockedNewNodeCount: 10,
          miasma: 0,
          partyOrder: Object.keys(save.disciples).slice(0, 4),
          backpack: [
            { itemId: 'food', kind: 'food' as const, quantity: 5 },
            { itemId: 'relic_jade_fragment', kind: 'relic' as const, quantity: 1 },
            { itemId: 'treasure_001', kind: 'treasure' as const, quantity: 1 },
          ],
          earnedSpiritStones: 300,
          droppedTreasureIds: [],
        },
      },
    });
    store().settleRunWithOverlay('wipe');
    expect(store().settlement!.loot).toEqual([]);
    expect(store().settlement!.gained).toBe(0);
    expect(store().save!.spiritStones).toBe(stonesBefore);
    expect(store().save!.inventoryTreasureIds).toEqual(inventoryBefore);
  });
});

describe('SPEC-041：悬赏达标弹窗与终局 Boss 直结', () => {
  beforeEach(() => {
    globalScope.localStorage = new MemoryStorage();
    clearSave();
    useGameStore.setState({
      scene: 'sect',
      paused: false,
      confirm: null,
      settlement: null,
      combat: null,
      pendingLoot: null,
      bountyPromptOpen: false,
      prep: { tier: 'outer', partyIds: [], supplies: {}, objectiveType: 'battle_hardened' },
      selectedDiscipleId: null,
      selectedBuilding: null,
      vaultOpen: false,
    });
  });

  const mkUnit = (
    unitId: string,
    sourceId: string,
    faction: 'player' | 'enemy',
    position: 1 | 2 | 3 | 4,
  ): CombatUnit => ({
    unitId, sourceId, faction, originalFaction: faction, position,
    element: 'metal', spiritRootValue: 50, hp: faction === 'player' ? 100 : 0, maxHp: 100, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {}, daoHeart: 0,
    lockedEnlightenmentId: null, hasTriggeredDustyChain: false, hasTriggeredBrokenChain: false,
    scarecrowUsedInRun: false, statuses: [],
  });

  const mkCombat = (
    partyIds: string[],
    enemySourceId: string,
    encounterKind: 'normal' | 'miniboss' | 'elite',
  ): CombatState => ({
    units: [
      ...partyIds.map((id, index) => mkUnit(`player:${id}`, id, 'player', (index + 1) as 1 | 2 | 3 | 4)),
      mkUnit(`enemy:${enemySourceId}:1`, enemySourceId, 'enemy', 1),
    ],
    round: 1, activeUnitId: null, turnOrder: [], turnIndex: 0,
    outcome: 'victory', encounterKind, miasma: 0, droppedTreasureIds: [],
    stats: {}, treasureByDisciple: {}, skillLevelsByUnit: {},
    backpack: [],
  });

  it('slay_elite 斩杀终点 Boss：isFinalBossVictory=true、objectiveJustCompleted=false，finishCombat 直接结算且 bountyPromptOpen=false', () => {
    store().startNewGame();
    const save = store().save!;
    const party = Object.keys(save.disciples).slice(0, 2);
    const nodes = generateOuterMap(42).nextState;
    store().adoptSave({
      ...save,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'slay_elite',
        objectiveCompleted: false,
        clearedCombatCount: 0,
        nodes,
        currentNodeId: OUTER_BOSS_NODE_ID,
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
        clearRewardStones: 300,
        clearRewardTreasureId: 'treasure_001',
        bountyPromptShown: false,
      },
    });
    const combat = mkCombat(party, 'monster_stone_smash_ape', 'elite');
    const synced = syncCombatOutcomeWithLoot(store().save!, combat, 7);
    expect(synced.isFinalBossVictory).toBe(true);
    expect(synced.objectiveJustCompleted).toBe(false);
    expect(synced.nextSave.activeExpedition!.objectiveCompleted).toBe(true);

    useGameStore.setState({ combat, combatRng: 7, scene: 'combat', settlement: null, bountyPromptOpen: false, pendingLoot: null });
    store().finishCombat();
    expect(store().settlement?.outcome).toBe('victory');
    expect(store().settlement?.objectiveCompleted).toBe(true);
    expect(store().settlement?.objectiveBonusStones).toBe(900);
    expect(store().bountyPromptOpen).toBe(false);
    expect(store().save!.activeExpedition).toBeNull();
    expect(store().scene).toBe('sect');
  });

  it('中段悬赏首次达标：战利品关完才打开 bountyPromptOpen，继续探险关闭后不再重复弹出', () => {
    store().startNewGame();
    const save = store().save!;
    const party = Object.keys(save.disciples).slice(0, 2);
    const nodes = generateOuterMap(42).nextState;
    const miniboss = Object.values(nodes).find((node) => node.type === 'miniboss')!;
    expect(miniboss).toBeDefined();
    store().adoptSave({
      ...save,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'slay_miniboss',
        objectiveCompleted: false,
        clearedCombatCount: 0,
        nodes,
        currentNodeId: miniboss.id,
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
        objectiveRewardTreasureId: 'treasure_001',
        bountyPromptShown: false,
      },
    });
    useGameStore.setState({
      combat: mkCombat(party, 'monster_rotten_wood_puppet', 'miniboss'),
      combatRng: 7,
      scene: 'combat',
      settlement: null,
      pendingLoot: null,
      bountyPromptOpen: false,
    });
    store().finishCombat();
    expect(store().pendingLoot).not.toBeNull();
    expect(store().bountyPromptOpen).toBe(false);
    expect(store().save!.activeExpedition!.bountyPromptShown).toBe(true);
    expect(store().save!.activeExpedition!.objectiveCompleted).toBe(true);

    store().claimAllPendingLoot();
    store().closePendingLoot();
    expect(store().pendingLoot).toBeNull();
    expect(store().bountyPromptOpen).toBe(true);

    store().dismissBountyPrompt();
    expect(store().bountyPromptOpen).toBe(false);

    // 已达成悬赏后再次中段战斗胜利：不重复弹出
    useGameStore.setState({ combat: mkCombat(party, 'monster_rotten_wood_puppet', 'miniboss'), combatRng: 9, scene: 'combat' });
    store().finishCombat();
    expect(store().bountyPromptOpen).toBe(false);
    expect(store().pendingLoot).not.toBeNull();
    store().claimAllPendingLoot();
    store().closePendingLoot();
    expect(store().bountyPromptOpen).toBe(false);
  });
});

describe('SPEC-041：悬赏达标弹窗与终局 Boss 直结', () => {
  beforeEach(() => {
    globalScope.localStorage = new MemoryStorage();
    clearSave();
    useGameStore.setState({
      scene: 'sect',
      paused: false,
      confirm: null,
      settlement: null,
      combat: null,
      pendingLoot: null,
      bountyPromptOpen: false,
      prep: { tier: 'outer', partyIds: [], supplies: {}, objectiveType: 'battle_hardened' },
      selectedDiscipleId: null,
      selectedBuilding: null,
      vaultOpen: false,
    });
  });

  const mkUnit = (
    unitId: string,
    sourceId: string,
    faction: 'player' | 'enemy',
    position: 1 | 2 | 3 | 4,
  ): CombatUnit => ({
    unitId, sourceId, faction, originalFaction: faction, position,
    element: 'metal', spiritRootValue: 50, hp: faction === 'player' ? 100 : 0, maxHp: 100, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {}, daoHeart: 0,
    lockedEnlightenmentId: null, hasTriggeredDustyChain: false, hasTriggeredBrokenChain: false,
    scarecrowUsedInRun: false, statuses: [],
  });

  const mkCombat = (
    partyIds: string[],
    enemySourceId: string,
    encounterKind: 'normal' | 'miniboss' | 'elite',
  ): CombatState => ({
    units: [
      ...partyIds.map((id, index) => mkUnit(`player:${id}`, id, 'player', (index + 1) as 1 | 2 | 3 | 4)),
      mkUnit(`enemy:${enemySourceId}:1`, enemySourceId, 'enemy', 1),
    ],
    round: 1, activeUnitId: null, turnOrder: [], turnIndex: 0,
    outcome: 'victory', encounterKind, miasma: 0, droppedTreasureIds: [],
    stats: {}, treasureByDisciple: {}, skillLevelsByUnit: {},
    backpack: [],
  });

  it('slay_elite 斩杀终点 Boss：isFinalBossVictory=true、objectiveJustCompleted=false，finishCombat 直接结算且 bountyPromptOpen=false', () => {
    store().startNewGame();
    const save = store().save!;
    const party = Object.keys(save.disciples).slice(0, 2);
    const nodes = generateOuterMap(42).nextState;
    store().adoptSave({
      ...save,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'slay_elite',
        objectiveCompleted: false,
        clearedCombatCount: 0,
        nodes,
        currentNodeId: OUTER_BOSS_NODE_ID,
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
        clearRewardStones: 300,
        clearRewardTreasureId: 'treasure_001',
        bountyPromptShown: false,
      },
    });
    const combat = mkCombat(party, 'monster_stone_smash_ape', 'elite');
    const synced = syncCombatOutcomeWithLoot(store().save!, combat, 7);
    expect(synced.isFinalBossVictory).toBe(true);
    expect(synced.objectiveJustCompleted).toBe(false);
    expect(synced.nextSave.activeExpedition!.objectiveCompleted).toBe(true);

    useGameStore.setState({ combat, combatRng: 7, scene: 'combat', settlement: null, bountyPromptOpen: false, pendingLoot: null });
    store().finishCombat();
    expect(store().settlement?.outcome).toBe('victory');
    expect(store().settlement?.objectiveCompleted).toBe(true);
    expect(store().settlement?.objectiveBonusStones).toBe(900);
    expect(store().bountyPromptOpen).toBe(false);
    expect(store().save!.activeExpedition).toBeNull();
    expect(store().scene).toBe('sect');
  });

  it('中段悬赏首次达标：战利品关完才打开 bountyPromptOpen，继续探险关闭后不再重复弹出', () => {
    store().startNewGame();
    const save = store().save!;
    const party = Object.keys(save.disciples).slice(0, 2);
    const nodes = generateOuterMap(42).nextState;
    const miniboss = Object.values(nodes).find((node) => node.type === 'miniboss')!;
    expect(miniboss).toBeDefined();
    store().adoptSave({
      ...save,
      activeExpedition: {
        tier: 'outer',
        objectiveType: 'slay_miniboss',
        objectiveCompleted: false,
        clearedCombatCount: 0,
        nodes,
        currentNodeId: miniboss.id,
        unlockedNewNodeCount: 0,
        miasma: 0,
        partyOrder: party,
        backpack: [],
        earnedSpiritStones: 0,
        droppedTreasureIds: [],
        objectiveRewardTreasureId: 'treasure_001',
        bountyPromptShown: false,
      },
    });
    useGameStore.setState({
      combat: mkCombat(party, 'monster_rotten_wood_puppet', 'miniboss'),
      combatRng: 7,
      scene: 'combat',
      settlement: null,
      pendingLoot: null,
      bountyPromptOpen: false,
    });
    store().finishCombat();
    expect(store().pendingLoot).not.toBeNull();
    expect(store().bountyPromptOpen).toBe(false);
    expect(store().save!.activeExpedition!.bountyPromptShown).toBe(true);
    expect(store().save!.activeExpedition!.objectiveCompleted).toBe(true);

    store().claimAllPendingLoot();
    store().closePendingLoot();
    expect(store().pendingLoot).toBeNull();
    expect(store().bountyPromptOpen).toBe(true);

    store().dismissBountyPrompt();
    expect(store().bountyPromptOpen).toBe(false);

    // 已达成悬赏后再次中段战斗胜利：不重复弹出
    useGameStore.setState({ combat: mkCombat(party, 'monster_rotten_wood_puppet', 'miniboss'), combatRng: 9, scene: 'combat' });
    store().finishCombat();
    expect(store().bountyPromptOpen).toBe(false);
    expect(store().pendingLoot).not.toBeNull();
    store().claimAllPendingLoot();
    store().closePendingLoot();
    expect(store().bountyPromptOpen).toBe(false);
  });
});
