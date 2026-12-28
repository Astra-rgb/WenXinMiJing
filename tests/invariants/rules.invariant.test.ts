import { describe, expect, it } from 'vitest';
import {
  createInitialSave,
  getExpeditionProfile,
  startExpedition,
} from '../../src/modules/sect/SectManager';
import {
  countEventNodes,
  countMinibossNodes,
  generateOuterMap,
  generateTutorialMap,
  hasMinibossFreePath,
  maxNonFinalBattlesOnPath,
  minNonFinalBattlesOnPath,
} from '../../src/modules/expedition/MapGenerator';
import { evaluateEventOptions } from '../../src/modules/expedition/EventResolver';
import { EVENT_LIST } from '../../src/data/tables/events.table';
import {
  evaluateSkillAvailability,
  getLegalSkillTargets,
  getNoTargetReason,
} from '../../src/modules/combat/SkillAvailability';
import { SKILLS } from '../../src/data/tables/skills.table';
import { ITEMS } from '../../src/data/tables/items.table';
import {
  FOOD_CHECK_INTERVAL,
  OBJECTIVE_BATTLE_HARDENED_TARGET,
  SELECTABLE_OBJECTIVE_TYPES,
  WARD_ORB_MIASMA_REDUCTION,
} from '../../src/core/constants/economy.constants';
import type {
  CombatState,
  CombatUnit,
  ExpeditionTier,
  PositionSlot,
} from '../../src/core/types/common.types';
import type { GameSave } from '../../src/core/types/save.types';

declare const process: { cwd(): string };

async function readInkThemeCss(): Promise<string> {
  const moduleName = 'node:fs';
  const fs = (await import(/* @vite-ignore */ moduleName)) as {
    readFileSync(path: string, encoding: string): string;
  };
  return fs.readFileSync(`${process.cwd().replace(/\\/g, '/')}/src/ui/theme/inkTheme.css`, 'utf8');
}

function makeUnit(
  unitId: string,
  faction: CombatUnit['faction'],
  position: PositionSlot,
  overrides: Partial<CombatUnit> = {},
): CombatUnit {
  return {
    unitId,
    sourceId: unitId,
    faction,
    originalFaction: faction,
    position,
    element: 'metal',
    spiritRootValue: 50,
    hp: 100,
    maxHp: 100,
    deathDoorResist: 65,
    shield: 0,
    isAtDeathsDoor: false,
    ap: 3,
    maxAp: 7,
    skillCooldowns: {},
    potionCooldowns: {},
    daoHeart: 0,
    lockedEnlightenmentId: null,
    hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false,
    scarecrowUsedInRun: false,
    statuses: [],
    ...overrides,
  };
}

function makeCombatState(
  units: CombatUnit[],
  activeUnitId: string | null,
  outcome: CombatState['outcome'] = 'ongoing',
): CombatState {
  return {
    units,
    round: 1,
    activeUnitId,
    turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0,
    outcome,
    encounterKind: 'normal',
    miasma: 0,
    droppedTreasureIds: [],
    stats: {},
    treasureByDisciple: {},
    skillLevelsByUnit: {},
  };
}

describe('SPEC-052 不变量：出征配置 SSOT', () => {
  it('预览 ≡ 执行一致：序章与正式四档 getExpeditionProfile 与 startExpedition 逐项一致，序章悬赏强制收敛', () => {
    // 序章：无论请求哪一档、传入何种悬赏都收敛到 outer / slay_elite
    const tutorialSave = createInitialSave(2024, { tutorial: true });
    const tutorialParty = Object.keys(tutorialSave.disciples);
    const tutorialProfile = getExpeditionProfile(tutorialSave, 'outer', { isTutorial: true });
    expect(tutorialProfile.isTutorial).toBe(true);
    expect(tutorialProfile.tier).toBe('outer');
    expect(tutorialProfile.displayTitle).toBe('序章 · 问心试炼');
    expect(tutorialProfile.shopBadgeText).toBe('序章 · 问心试炼（4 节点）');
    expect(tutorialProfile.taskSummary).toBe('单线 4 节点（宝箱 → 商店 → 营地 → 试炼首领）');
    expect(tutorialProfile.bountySectionTitle).toBe('序章悬赏（试炼锁定）');
    expect(tutorialProfile.exemptFoodCheck).toBe(true);
    expect(tutorialProfile.minibossRewardTreasureId).toBeUndefined();
    expect(tutorialProfile.selectableObjectives).toEqual(['slay_elite']);
    expect(tutorialProfile.defaultObjective).toBe('slay_elite');

    for (const requestedTier of ['outer', 'ancient'] as const) {
      const profile = getExpeditionProfile(tutorialSave, requestedTier, { isTutorial: true });
      expect(profile.tier).toBe('outer');
      for (const attempted of ['battle_hardened', 'slay_miniboss', 'slay_elite'] as const) {
        const started = startExpedition(tutorialSave, requestedTier, tutorialParty, [], attempted, { isTutorial: true });
        expect(started.ok).toBe(true);
        const exp = started.nextSave.activeExpedition!;
        expect(exp.objectiveType).toBe('slay_elite');
        expect(exp.isTutorial).toBe(true);
        expect(exp.tier).toBe(profile.tier);
        expect(exp.miasma).toBe(profile.initialMiasma);
        expect(exp.clearRewardStones).toBe(profile.clearRewardStones);
        expect(exp.clearRewardTreasureId).toBe(profile.clearRewardTreasureId);
      }
    }

    // 正式四档：逐项比对 profile 与实际出征状态
    const tierLevel: Record<ExpeditionTier, number> = { outer: 1, deep: 3, abyss: 5, ancient: 6 };
    const tiers: readonly ExpeditionTier[] = ['outer', 'deep', 'abyss', 'ancient'];
    tiers.forEach((tier, index) => {
      const base = createInitialSave(4200 + index);
      const partyId = Object.keys(base.disciples)[0];
      const save: GameSave = {
        ...base,
        completedRunsByTier: { outer: 2, deep: 2, abyss: 2, ancient: 2 },
        disciples: {
          ...base.disciples,
          [partyId]: {
            ...base.disciples[partyId],
            level: tierLevel[tier],
            status: 'idle',
            hp: base.disciples[partyId].maxHp,
          },
        },
      };
      const profile = getExpeditionProfile(save, tier, { isTutorial: false });
      expect(profile.isTutorial).toBe(false);
      expect(profile.tier).toBe(tier);
      expect(profile.selectableObjectives).toEqual(SELECTABLE_OBJECTIVE_TYPES);
      expect(profile.defaultObjective).toBe('battle_hardened');
      expect(profile.exemptFoodCheck).toBe(false);
      expect(profile.initialMiasma).toBeGreaterThanOrEqual(0);
      expect(profile.clearRewardTreasureId.length).toBeGreaterThan(0);

      const started = startExpedition(save, tier, [partyId], [], undefined, { isTutorial: false });
      expect(started.ok).toBe(true);
      const exp = started.nextSave.activeExpedition!;
      expect(exp.tier).toBe(profile.tier);
      expect(exp.miasma).toBe(profile.initialMiasma);
      expect(exp.clearRewardStones).toBe(profile.clearRewardStones);
      expect(exp.clearRewardTreasureId).toBe(profile.clearRewardTreasureId);
      expect(exp.isTutorial).toBeUndefined();
    });
  });

  it('模式地图 × 开放悬赏 100% 可解：序章终局为 elite 且仅 slay_elite；正式 200 种子三项悬赏全部可解', () => {
    const tutorialMap = generateTutorialMap();
    expect(Object.values(tutorialMap).some((node) => node.type === 'elite')).toBe(true);
    const tutorialProfile = getExpeditionProfile(createInitialSave(7, { tutorial: true }), 'outer', { isTutorial: true });
    expect(tutorialProfile.selectableObjectives).toEqual(['slay_elite']);

    expect(SELECTABLE_OBJECTIVE_TYPES).toHaveLength(3);
    expect(SELECTABLE_OBJECTIVE_TYPES).toEqual(expect.arrayContaining(['battle_hardened', 'slay_miniboss', 'slay_elite']));

    for (let seed = 1; seed <= 200; seed += 1) {
      const nodes = generateOuterMap(seed).nextState;
      const list = Object.values(nodes);
      // battle_hardened：单路径非终局战斗 >= 4
      expect(maxNonFinalBattlesOnPath(nodes)).toBeGreaterThanOrEqual(OBJECTIVE_BATTLE_HARDENED_TARGET);
      // 最低 2 场非终局战斗，且强敌全局可绕行
      expect(minNonFinalBattlesOnPath(nodes)).toBeGreaterThanOrEqual(2);
      expect(hasMinibossFreePath(nodes)).toBe(true);
      // slay_miniboss：至少 1 处中段强敌
      expect(countMinibossNodes(nodes)).toBeGreaterThanOrEqual(1);
      // slay_elite：存在终点 elite 节点
      expect(list.some((node) => node.type === 'elite')).toBe(true);
      // SPEC-054：奇遇节点 >= 2、仅分布于层 2–7、禁止连续 event -> event
      expect(countEventNodes(nodes)).toBeGreaterThanOrEqual(2);
      for (const node of list) {
        if (node.type !== 'event') continue;
        expect(node.layer).toBeGreaterThanOrEqual(2);
        expect(node.layer).toBeLessThanOrEqual(7);
        for (const nextId of node.nextIds) {
          expect(nodes[nextId].type).not.toBe('event');
        }
      }
    }
  });

  it('事件表零空过 / 零无代价选项不变量：8 个正交事件各 3 个抉择，代价与收益均非空且非免费', () => {
    expect(EVENT_LIST).toHaveLength(8);
    expect(EVENT_LIST.map((event) => event.id).sort()).toEqual([
      'evt_forbidden_art',
      'evt_heart_demon_illusion',
      'evt_sacrifice_altar',
      'evt_sect_betrayal',
      'evt_shadow_auction',
      'evt_spirit_beast',
      'evt_tribulation_omen',
      'evt_wandering_rescue',
    ]);
    const baseline = createInitialSave(2026);
    for (const event of EVENT_LIST) {
      expect(event.title.trim().length).toBeGreaterThan(0);
      expect(event.description.trim().length).toBeGreaterThan(0);
      expect(event.options).toHaveLength(3);
      expect(new Set(event.options.map((option) => option.id)).size).toBe(3);
      for (const option of event.options) {
        expect(option.label.trim().length).toBeGreaterThan(0);
        expect(option.costSummary.trim().length).toBeGreaterThan(0);
        expect(option.rewardSummary.trim().length).toBeGreaterThan(0);
        expect(/免费|无事发生|无消耗|无代价/.test(option.costSummary)).toBe(false);
      }
      const evaluated = evaluateEventOptions(baseline, event.id);
      expect(evaluated).toHaveLength(3);
      for (const option of evaluated) {
        expect(option.costSummary.trim().length).toBeGreaterThan(0);
        expect(option.rewardSummary.trim().length).toBeGreaterThan(0);
        if (!option.enabled) expect(option.disabledReason?.trim().length ?? 0).toBeGreaterThan(0);
      }
    }
  });
});

describe('SPEC-052 不变量：技能可用性唯一裁决', () => {
  it('冷却 / 站位不符 / 灵气不足 / 敌方后排为空 / 敌方前排为空 / 正常可用态 全部精准一致', () => {
    const backRowSkill = SKILLS.skill_metal_3;
    expect(backRowSkill.name).toBe('飞剑穿云');
    expect(getNoTargetReason(backRowSkill)).toBe('敌方后排为空');

    // 冷却优先于站位/灵气/目标
    const cooldownState = makeCombatState(
      [
        makeUnit('p1', 'player', 2, { ap: 5, skillCooldowns: { skill_metal_3: 2 } }),
        makeUnit('e_front', 'enemy', 1),
        makeUnit('e_back', 'enemy', 3),
      ],
      'p1',
    );
    const cooldownAvail = evaluateSkillAvailability(cooldownState, 'p1', 'skill_metal_3');
    expect(cooldownAvail.usable).toBe(false);
    expect(cooldownAvail.blockReason).toBe('cooldown');
    expect(cooldownAvail.reasonText).toBe('冷却 2');
    expect(cooldownAvail.cooldown).toBe(2);
    expect(cooldownAvail.apCost).toBe(2);
    expect(cooldownAvail.slotOk).toBe(true);
    expect(cooldownAvail.apOk).toBe(true);
    expect(cooldownAvail.hasTarget).toBe(true);
    expect(cooldownAvail.legalTargets.map((unit) => unit.unitId)).toEqual(['e_back']);

    // 站位不符
    const slotState = makeCombatState(
      [
        makeUnit('p1', 'player', 1, { ap: 5 }),
        makeUnit('e_front', 'enemy', 1),
        makeUnit('e_back', 'enemy', 3),
      ],
      'p1',
    );
    const slotAvail = evaluateSkillAvailability(slotState, 'p1', 'skill_metal_3');
    expect(slotAvail.usable).toBe(false);
    expect(slotAvail.blockReason).toBe('slot_mismatch');
    expect(slotAvail.reasonText).toBe('站位不符');
    expect(slotAvail.slotOk).toBe(false);

    // 灵气不足
    const apState = makeCombatState(
      [
        makeUnit('p1', 'player', 2, { ap: 0 }),
        makeUnit('e_front', 'enemy', 1),
        makeUnit('e_back', 'enemy', 3),
      ],
      'p1',
    );
    const apAvail = evaluateSkillAvailability(apState, 'p1', 'skill_metal_3');
    expect(apAvail.usable).toBe(false);
    expect(apAvail.blockReason).toBe('insufficient_ap');
    expect(apAvail.reasonText).toBe('缺 2 灵气');
    expect(apAvail.apOk).toBe(false);
    expect(apAvail.apCost).toBe(2);

    // 敌方后排为空：飞剑穿云仅可命中 3/4 号位
    const noBackState = makeCombatState(
      [
        makeUnit('p1', 'player', 2, { ap: 5 }),
        makeUnit('e_front', 'enemy', 1),
      ],
      'p1',
    );
    const noBackAvail = evaluateSkillAvailability(noBackState, 'p1', 'skill_metal_3');
    expect(noBackAvail.usable).toBe(false);
    expect(noBackAvail.blockReason).toBe('no_legal_target');
    expect(noBackAvail.reasonText).toBe('敌方后排为空');
    expect(noBackAvail.legalTargets).toEqual([]);
    expect(noBackAvail.hasTarget).toBe(false);
    expect(getLegalSkillTargets(noBackState, noBackState.units[0], 'skill_metal_3')).toEqual([]);

    // 敌方前排为空：庚金剑气仅可命中 1/2 号位
    const noFrontState = makeCombatState(
      [
        makeUnit('p1', 'player', 1, { ap: 5 }),
        makeUnit('e_back', 'enemy', 3),
      ],
      'p1',
    );
    const noFrontAvail = evaluateSkillAvailability(noFrontState, 'p1', 'skill_metal_1');
    expect(noFrontAvail.usable).toBe(false);
    expect(noFrontAvail.blockReason).toBe('no_legal_target');
    expect(noFrontAvail.reasonText).toBe('敌方前排为空');
    expect(noFrontAvail.legalTargets).toEqual([]);

    // 正常可用态
    const readyState = makeCombatState(
      [
        makeUnit('p1', 'player', 1, { ap: 3 }),
        makeUnit('e_front', 'enemy', 1),
        makeUnit('e_back', 'enemy', 3),
      ],
      'p1',
    );
    const readyAvail = evaluateSkillAvailability(readyState, 'p1', 'skill_metal_1');
    expect(readyAvail.usable).toBe(true);
    expect(readyAvail.blockReason).toBeNull();
    expect(readyAvail.reasonText).toBe('');
    expect(readyAvail.apCost).toBe(1);
    expect(readyAvail.cooldown).toBe(0);
    expect(readyAvail.slotOk).toBe(true);
    expect(readyAvail.apOk).toBe(true);
    expect(readyAvail.hasTarget).toBe(true);
    expect(readyAvail.legalTargets.map((unit) => unit.unitId)).toEqual(['e_front']);

    // 未知技能与非我方回合兜底
    const unknownAvail = evaluateSkillAvailability(readyState, 'p1', 'skill_unknown_x');
    expect(unknownAvail.usable).toBe(false);
    expect(unknownAvail.blockReason).toBe('unknown_skill');
    expect(unknownAvail.legalTargets).toEqual([]);
    const endedState = makeCombatState(readyState.units, 'p1', 'victory');
    const endedAvail = evaluateSkillAvailability(endedState, 'p1', 'skill_metal_1');
    expect(endedAvail.usable).toBe(false);
    expect(endedAvail.blockReason).toBe('not_active_turn');
  });
});

describe('SPEC-052 不变量：文案常量对齐 & CSS 字号下限棘轮', () => {
  it('道具文案与当前常量一致且不含过期「每 4」表述', () => {
    expect(ITEMS.food.effectBrief).toContain(`每 ${FOOD_CHECK_INTERVAL} 步`);
    expect(ITEMS.food.effectDetail).toContain(`每 ${FOOD_CHECK_INTERVAL} 个新节点`);
    expect(ITEMS.food.effectDetail).not.toContain('每 4');
    expect(ITEMS.ward_orb.effectBrief).toContain(`${WARD_ORB_MIASMA_REDUCTION} 点`);
    expect(ITEMS.ward_orb.effectDetail).toContain(`${WARD_ORB_MIASMA_REDUCTION} 点`);
  });

  it('inkTheme.css 字号下限：--type-micro>=13 / --type-caption>=14 / --type-body>=15，无 <9px 且 <12px 硬编码不超过 42 条', async () => {
    const css = await readInkThemeCss();
    const rootStart = css.indexOf(':root');
    expect(rootStart).toBeGreaterThanOrEqual(0);
    const rootEnd = css.indexOf('}', rootStart);
    expect(rootEnd).toBeGreaterThan(rootStart);
    const rootBlock = css.slice(rootStart, rootEnd);
    const varPx = (name: string): number => {
      const match = new RegExp(`${name}:\\s*([0-9.]+)px`).exec(rootBlock);
      return match ? Number(match[1]) : Number.NaN;
    };
    expect(varPx('--type-micro')).toBeGreaterThanOrEqual(13);
    expect(varPx('--type-caption')).toBeGreaterThanOrEqual(14);
    expect(varPx('--type-body')).toBeGreaterThanOrEqual(15);

    const fontSizes: number[] = [];
    const pattern = /font-size:\s*([0-9.]+)px/g;
    let match = pattern.exec(css);
    while (match) {
      fontSizes.push(Number(match[1]));
      match = pattern.exec(css);
    }
    expect(fontSizes.length).toBeGreaterThan(0);
    expect(fontSizes.filter((value) => value < 9)).toEqual([]);
    expect(fontSizes.filter((value) => value < 12).length).toBeLessThanOrEqual(42);
  });
});
