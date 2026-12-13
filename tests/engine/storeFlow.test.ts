import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/store/useGameStore';
import { clearSave, hasSave, loadSave, writeSave, SAVE_STORAGE_KEY } from '../../src/services/SaveService';
import { SKILLS } from '../../src/data/tables/skills.table';
import { initialMiasmaForTier } from '../../src/modules/expedition/MiasmaSystem';
import type { CombatUnit } from '../../src/core/types/common.types';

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
      prep: { tier: 'outer', partyIds: [], supplies: {} },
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

    // 3. 静心观：扣 300 灵石并标记疗养
    const meditationTarget = Object.values(store().save!.disciples).find((disciple) => disciple.status === 'idle')!;
    const stonesBeforeMeditation = store().save!.spiritStones;
    store().assignMeditation(meditationTarget.id);
    expect(store().save!.spiritStones).toBe(stonesBeforeMeditation - 300);
    expect(store().save!.disciples[meditationTarget.id].status).toBe('meditating');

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
    const skillTarget = Object.values(store().save!.disciples).find((disciple) => disciple.learnedSkillIds.length > 0)!;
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
    expect(Object.keys(expedition.nodes)).toHaveLength(12);
    expect(expedition.miasma).toBe(initialMiasmaForTier('outer'));
    expect(expedition.partyOrder).toEqual(party);
    expect(expedition.backpack.length).toBe(4);
    expect(store().save!.spiritStones).toBe(stonesBeforeLaunch - (20 + 45 + 2 * 40 + 45));

    // 9. 走图：迷障 +12
    store().moveToNode('n1');
    const afterMove = store().save!.activeExpedition!;
    expect(afterMove.currentNodeId).toBe('n1');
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
});
