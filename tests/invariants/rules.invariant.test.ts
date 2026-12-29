import { describe, expect, it } from 'vitest';
import {
  createInitialSave,
  getExpeditionProfile,
  startExpedition,
} from '../../src/modules/sect/SectManager';
import {
  PROLOGUE_NODE_CHAIN,
  PROLOGUE_NODE_IDS,
  countEventNodes,
  countMinibossNodes,
  generateOuterMap,
  generatePrologueMap,
  generateTutorialMap,
  hasMinibossFreePath,
  maxNonFinalBattlesOnPath,
  minNonFinalBattlesOnPath,
} from '../../src/modules/expedition/MapGenerator';
import {
  PROLOGUE_ANCESTOR_NAME,
  PROLOGUE_HEIRLOOM_TREASURE_ID,
  PROLOGUE_XIE_WUCHEN_ID,
  PROLOGUE_XIE_WUCHEN_NAME,
  buildPostPrologueSectSave,
  createPrologueInitialSave,
} from '../../src/modules/tutorial/PrologueBuilder';
import { buildEncounter } from '../../src/modules/enemies/EncounterBuilder';
import {
  isInPrologueFlashback,
  isTutorialPreUnlock,
} from '../../src/modules/tutorial/TutorialSystem';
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
  Disciple,
  ExpeditionState,
  ExpeditionTier,
  PositionSlot,
} from '../../src/core/types/common.types';
import type { GameSave } from '../../src/core/types/save.types';
import { computeDiscipleStats } from '../../src/modules/stats/AttributeAggregator';
import { EXP_THRESHOLDS, settleExpedition } from '../../src/modules/sect/SettlementService';
import {
  REALM_STAGE_NAMES,
  WASH_SPIRIT_ROOT_RANGES,
  applyDiscipleExperience,
  attemptBreakthrough,
  canAttemptBreakthrough,
  formatRealmName,
  getEligibleWashTreasures,
  isBreakthroughReady,
} from '../../src/modules/disciples/RealmSystem';
import { syncHeartDemonProjections } from '../../src/modules/combat/HeartDemonSystem';
import { dispatchCombatAction } from '../../src/modules/combat/CombatEngine';
import { applyLoveTrialReaction } from '../../src/modules/combat/AutonomousBehavior';
import {
  claimHighTierHeir,
  claimHighTierRelic,
  createMemorialRecord,
  getActiveLegacyWill,
  setActiveLegacyWill,
} from '../../src/modules/sect/MemorialService';

declare const process: { cwd(): string };

async function readInkThemeCss(): Promise<string> {
  const moduleName = 'node:fs';
  const fs = (await import(/* @vite-ignore */ moduleName)) as {
    readFileSync(path: string, encoding: string): string;
  };
  return fs.readFileSync(`${process.cwd().replace(/\\/g, '/')}/src/ui/theme/inkTheme.css`, 'utf8');
}

async function readProjectFile(relativePath: string): Promise<string> {
  const moduleName = 'node:fs';
  const fs = (await import(/* @vite-ignore */ moduleName)) as {
    readFileSync(path: string, encoding: string): string;
  };
  return fs.readFileSync(`${process.cwd().replace(/\\/g, '/')}/${relativePath}`, 'utf8');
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
    expect(tutorialProfile.taskSummary).toBe('单线 4 节点（古匣 → 秘境宝肆 → 山石歇处 → 试炼首领）');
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
  it('调息 / 站位不符 / 灵气不足 / 敌方后排为空 / 敌方前排为空 / 正常可用态 全部精准一致', () => {
    const backRowSkill = SKILLS.skill_metal_3;
    expect(backRowSkill.name).toBe('飞剑穿云');
    expect(getNoTargetReason(backRowSkill)).toBe('敌方后排为空');

    // 调息优先于站位/灵气/目标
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
    expect(cooldownAvail.reasonText).toBe('调息 2');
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


describe('SPEC-055 不变量：修仙境界突破三原则', () => {
  const tierTreasure: Record<'huang' | 'xuan' | 'di' | 'tian', string> = {
    huang: 'treasure_001',
    xuan: 'treasure_013',
    di: 'treasure_025',
    tian: 'treasure_041',
  };
  const tierRoot: Record<'huang' | 'xuan' | 'di' | 'tian', number> = {
    huang: 30,
    xuan: 55,
    di: 80,
    tian: 95,
  };
  const tierRank: Record<'huang' | 'xuan' | 'di' | 'tian', number> = {
    huang: 0,
    xuan: 1,
    di: 2,
    tian: 3,
  };
  const tierOrder = ['huang', 'xuan', 'di', 'tian'] as const;

  it('瓶颈期不越级自动升级：Lv.2/4/5 满经验停在原级并置 breakthroughReady；Lv.1/3 正常升 1 级', () => {
    const base = createInitialSave(101);
    const id = Object.keys(base.disciples)[0];
    for (const level of [2, 4, 5] as const) {
      const disciple = { ...base.disciples[id], level, exp: 0, breakthroughReady: false } as Disciple;
      applyDiscipleExperience(disciple, 99999);
      expect(disciple.level).toBe(level);
      expect(disciple.breakthroughReady).toBe(true);
      expect(disciple.exp).toBe(Math.round(EXP_THRESHOLDS[level - 1] * 1.3));
    }
    for (const [level, next] of [[1, 2], [3, 4]] as const) {
      const disciple = { ...base.disciples[id], level, exp: 0, breakthroughReady: false } as Disciple;
      applyDiscipleExperience(disciple, EXP_THRESHOLDS[level - 1]);
      expect(disciple.level).toBe(next);
      expect(disciple.breakthroughReady).toBe(false);
    }
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      expect(REALM_STAGE_NAMES[level]).toBeTruthy();
      expect(formatRealmName(level)).toBe(REALM_STAGE_NAMES[level]);
    }
  });

  it('问心雷劫失败永不致死：三阶瓶颈 × 200 种子均保持存活（status≠dead、hp≥1），失败必定退回 80% 经验', () => {
    const base = createInitialSave(202);
    const id = Object.keys(base.disciples)[0];
    let failureCount = 0;
    for (const level of [2, 4, 5] as const) {
      const save: GameSave = {
        ...base,
        spiritStones: 50000,
        disciples: {
          ...base.disciples,
          [id]: {
            ...base.disciples[id],
            level,
            exp: EXP_THRESHOLDS[level - 1] + 10,
            breakthroughReady: true,
            daoHeart: -100,
            hp: 1,
            status: 'idle',
          },
        },
      };
      for (let seed = 1; seed <= 200; seed += 1) {
        const result = attemptBreakthrough(save, id, 'tribulation', seed);
        expect(result.ok).toBe(true);
        const disciple = result.nextSave.disciples[id];
        expect(disciple.status).not.toBe('dead');
        expect(disciple.hp).toBeGreaterThanOrEqual(1);
        if (!result.succeeded) {
          failureCount += 1;
          expect(disciple.level).toBe(level);
          expect(disciple.daoHeart).toBeGreaterThanOrEqual(-200);
          expect(disciple.exp).toBe(Math.round(EXP_THRESHOLDS[level - 1] * 0.8));
          expect(disciple.breakthroughReady).toBe(false);
          expect(disciple.negativeTraits.some((slot) => slot.id === 'neg_tribulation_aftershock')).toBe(true);
        }
      }
    }
    expect(failureCount).toBeGreaterThan(0);
  });

  it('洗髓灵根只升不降且必耗法宝与灵石：16 种（法宝品阶 × 当前灵根品阶）组合 × 12 种子', () => {
    const base = createInitialSave(303);
    const id = Object.keys(base.disciples)[0];
    for (const treasureTier of tierOrder) {
      for (const rootTier of tierOrder) {
        const treasureId = tierTreasure[treasureTier];
        const rootValue = tierRoot[rootTier];
        const save: GameSave = {
          ...base,
          spiritStones: 5000,
          inventoryTreasureIds: [treasureId, 'treasure_002'],
          disciples: {
            ...base.disciples,
            [id]: {
              ...base.disciples[id],
              level: 2,
              exp: EXP_THRESHOLDS[1],
              breakthroughReady: true,
              spiritRootValue: rootValue,
              status: 'idle',
            },
          },
        };
        const eligible = tierRank[treasureTier] >= tierRank[rootTier];
        expect(getEligibleWashTreasures(save, save.disciples[id]).includes(treasureId)).toBe(eligible);
        for (let seed = 1; seed <= 12; seed += 1) {
          const result = attemptBreakthrough(save, id, 'wash_root', seed, treasureId);
          if (!eligible) {
            expect(result.ok).toBe(false);
            expect(result.nextSave).toBe(save);
            expect(result.nextSave.spiritStones).toBe(5000);
            expect(result.nextSave.inventoryTreasureIds).toContain(treasureId);
            continue;
          }
          expect(result.ok).toBe(true);
          expect(result.succeeded).toBe(true);
          const disciple = result.nextSave.disciples[id];
          expect(disciple.spiritRootValue).toBeGreaterThanOrEqual(rootValue);
          expect(disciple.spiritRootValue).toBeGreaterThanOrEqual(WASH_SPIRIT_ROOT_RANGES[treasureTier].min);
          expect(disciple.spiritRootValue).toBeLessThanOrEqual(WASH_SPIRIT_ROOT_RANGES[treasureTier].max);
          expect(result.nextSave.spiritStones).toBe(5000 - 800);
          expect(result.nextSave.inventoryTreasureIds.filter((item) => item === treasureId)).toHaveLength(0);
          expect(result.nextSave.inventoryTreasureIds).toContain('treasure_002');
        }
      }
    }
  });

  it('旧存档无新字段自动兼容：breakthroughReady/realmPerks/tribulationLuck/rescuedDisciples 均缺省时零报错', () => {
    const base = createInitialSave(404);
    const id = Object.keys(base.disciples)[0];
    const legacyDisciple = { ...base.disciples[id], level: 2, exp: EXP_THRESHOLDS[1] } as Disciple;
    expect('breakthroughReady' in legacyDisciple).toBe(false);
    expect('realmPerks' in legacyDisciple).toBe(false);
    expect('tribulationLuck' in legacyDisciple).toBe(false);
    expect(isBreakthroughReady(legacyDisciple)).toBe(true);
    expect(Number.isFinite(computeDiscipleStats(legacyDisciple).apMax)).toBe(true);

    const legacyExpedition: ExpeditionState = {
      tier: 'outer',
      objectiveType: 'explore',
      objectiveCompleted: false,
      nodes: {},
      currentNodeId: 'n0',
      unlockedNewNodeCount: 0,
      miasma: 0,
      partyOrder: [id],
      backpack: [],
      earnedSpiritStones: 0,
      droppedTreasureIds: [],
    };
    expect('rescuedDisciples' in legacyExpedition).toBe(false);
    const legacySave: GameSave = {
      ...base,
      spiritStones: 1000,
      disciples: { ...base.disciples, [id]: legacyDisciple },
      activeExpedition: legacyExpedition,
    };
    // 旧秘境存档无 rescuedDisciples：结算零报错，照常重建招新池
    const settled = settleExpedition(legacySave, 'retreat');
    expect(settled.nextState.activeExpedition).toBeNull();
    expect(settled.nextState.recruitPool.length).toBeGreaterThan(0);

    // 旧弟子满经验停在 Lv.2 时可直接走守正破境
    const idleLegacySave: GameSave = { ...legacySave, activeExpedition: null };
    expect(canAttemptBreakthrough(idleLegacySave, id, 'stable').ok).toBe(true);
    const result = attemptBreakthrough(idleLegacySave, id, 'stable', 9);
    expect(result.ok).toBe(true);
    expect(result.succeeded).toBe(true);
    expect(result.nextSave.disciples[id].level).toBe(3);
    expect(result.nextSave.disciples[id].realmPerks).toBeUndefined();
    expect(result.nextSave.disciples[id].tribulationLuck).toBeUndefined();
  });
});

describe('SPEC-057 M3 不变量：心魔化身上限 · 不误删负面性格 · 不转阵营 · 自主行为防吞噬防死循环', () => {
  async function readSrc(relativePath: string): Promise<string> {
    const moduleName = 'node:fs';
    const fs = (await import(/* @vite-ignore */ moduleName)) as {
      readFileSync(path: string, encoding: string): string;
    };
    return fs.readFileSync(`${process.cwd().replace(/\\/g, '/')}/${relativePath}`, 'utf8');
  }

  it('心魔化身受敌方存活 4 人上限约束，且单名弟子每场至多具象 1 次', () => {
    const owner = makeUnit('owner', 'player', 1, { daoHeart: -200, maxHp: 200, hasSpawnedHeartDemon: false });
    const enemies = [1, 2, 3, 4].map((slot) => makeUnit(`foe${slot}`, 'enemy', slot as PositionSlot));
    const full = makeCombatState([owner, ...enemies], 'owner');
    const blocked = syncHeartDemonProjections(full, 11);
    expect(blocked.state.units.filter((unit) => unit.isHeartDemonProjection)).toHaveLength(0);
    expect(blocked.state.units.find((unit) => unit.unitId === 'owner')!.hasSpawnedHeartDemon).toBe(false);

    const withGap = makeCombatState([owner, ...enemies.map((enemy, index) => (index === 0 ? { ...enemy, hp: 0 } : enemy))], 'owner');
    const once = syncHeartDemonProjections(withGap, 11);
    const projections = once.state.units.filter((unit) => unit.isHeartDemonProjection);
    expect(projections).toHaveLength(1);
    expect(once.state.units.filter((unit) => unit.faction === 'enemy' && (unit.hp > 0 || unit.isAtDeathsDoor)).length).toBeLessThanOrEqual(4);
    const twice = syncHeartDemonProjections(once.state, 12);
    expect(twice.state.units.filter((unit) => unit.isHeartDemonProjection)).toHaveLength(1);
  });

  it('击杀心魔化身只回本体道心与灵气，不误删负面性格（源码级 + 运行时）', async () => {
    const heartDemonSrc = await readSrc('src/modules/combat/HeartDemonSystem.ts');
    const skillExecutorSrc = await readSrc('src/modules/combat/SkillExecutor.ts');
    expect(heartDemonSrc.includes('negativeTraits')).toBe(false);
    expect(heartDemonSrc.includes('positiveTraits')).toBe(false);
    // 击杀投影分支仅做 DaoHeart/AP 结算，不触碰性格字段
    const killRewardFn = heartDemonSrc.slice(heartDemonSrc.indexOf('export function resolveHeartDemonKill'));
    expect(killRewardFn.includes('negativeTraits')).toBe(false);
    expect(killRewardFn.includes('positiveTraits')).toBe(false);
    expect(skillExecutorSrc.includes('clearBerserkByAlly')).toBe(false);
  });

  it('单人破碎不把玩家 faction 改为 enemy，而是在敌方空位具象投影', () => {
    const owner = makeUnit('owner', 'player', 1, { daoHeart: -200, hasSpawnedHeartDemon: false });
    const healthy = makeUnit('healthy', 'player', 2, { daoHeart: 0 });
    const foe = makeUnit('foe', 'enemy', 1, { sourceId: 'monster_stone_smash_ape' });
    const state = makeCombatState([owner, healthy, foe], healthy.unitId);
    const result = dispatchCombatAction(state, { type: 'END_TURN', unitId: healthy.unitId }, 21);
    const ownerAfter = result.nextState.units.find((unit) => unit.unitId === 'owner')!;
    expect(ownerAfter.faction).toBe('player');
    const projection = result.nextState.units.find((unit) => unit.isHeartDemonProjection === true)!;
    expect(projection.faction).toBe('enemy');
    expect(projection.projectionOwnerUnitId).toBe('owner');
  });

  it('自主行为不吞法宝（不触碰背包/宝库/掉落）且同轮触发有上限、无递归', async () => {
    const autoSrc = await readSrc('src/modules/combat/AutonomousBehavior.ts');
    const heartDemonSrc = await readSrc('src/modules/combat/HeartDemonSystem.ts');
    for (const forbidden of ['inventoryTreasureIds', 'removeItemFromBackpack', 'treasureIds', 'droppedTreasureIds.push']) {
      expect(autoSrc.includes(forbidden)).toBe(false);
      expect(heartDemonSrc.includes(forbidden)).toBe(false);
    }
    // 情劫蒙尘偏执：同一大轮内反复受击只回 1 次灵气、道心只扣 1 次，不递归触发
    const victim = makeUnit('victim', 'player', 1);
    const love = makeUnit('love', 'player', 2, { ap: 1, maxAp: 7, daoHeart: -110, obsessionId: 'love_trial', hasTriggeredDustyChain: true });
    const events: Array<{ type: string }> = [];
    let units = [victim, love];
    for (let index = 0; index < 20; index += 1) {
      const result = applyLoveTrialReaction(units, victim, 1, 5, events as never);
      units = result.units;
    }
    expect(units.find((unit) => unit.unitId === 'love')!.ap).toBe(2);
    expect(units.find((unit) => unit.unitId === 'love')!.daoHeart).toBe(-120);
    expect(events.filter((event) => event.type === 'AP_GAINED')).toHaveLength(1);
  });
});

describe('SPEC-058 M4 不变量：防刷死传承 · 全宗唯一遗志 · 高阶二选一锁定', () => {
  function makeMemorialDisciple(
    id: string,
    element: Disciple['element'],
    overrides: Partial<Disciple> = {},
  ): Disciple {
    const skillId = `skill_${element}_1`;
    return {
      id,
      name: `弟子${id}`,
      avatarVariant: 1,
      element,
      spiritRootValue: 50,
      level: 5,
      exp: 0,
      maxHp: 100,
      hp: 100,
      atk: 20,
      critRate: 8,
      hitRate: 92,
      evasion: 8,
      speed: 10,
      resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
      deathDoorResist: 65,
      forgeTier: 0,
      learnedSkillIds: [skillId],
      equippedSkillIds: [skillId],
      skillLevels: { [skillId]: 1 },
      positiveTraits: [],
      negativeTraits: [],
      treasureIds: [null, null, null],
      status: 'idle',
      recoveryTurnsLeft: 0,
      daoHeart: 0,
      ...overrides,
    };
  }

  it('炼气期或历战不足两次阵亡必产出空传承：无玉简、无遗志、无高阶资格', () => {
    const ineligible: Disciple[] = [
      makeMemorialDisciple('qi_a', 'metal', { level: 1, expeditionsCompleted: 12 }),
      makeMemorialDisciple('qi_b', 'wood', { level: 2, expeditionsCompleted: 12 }),
      makeMemorialDisciple('vet_a', 'water', { level: 5, expeditionsCompleted: 1 }),
      makeMemorialDisciple('vet_b', 'fire', { level: 6, expeditionsCompleted: 0 }),
    ];
    for (const disciple of ineligible) {
      const record = createMemorialRecord(disciple, { deathTier: 'deep', deathTurn: 3 });
      expect(record.legacyScroll).toBeUndefined();
      expect(record.legacyWill).toBeUndefined();
      expect(record.highTierEligible).toBe(false);
      expect(record.id).toBe(`mem:${disciple.id}`);
    }
    // 紧邻边界（Lv.3 且历战 2）：解锁基础传承但不解锁高阶二选一
    const boundary = createMemorialRecord(
      makeMemorialDisciple('boundary', 'metal', { level: 3, expeditionsCompleted: 2 }),
      { deathTier: 'outer', deathTurn: 1 },
    );
    expect(boundary.legacyScroll).toBeDefined();
    expect(boundary.legacyWill).toBeDefined();
    expect(boundary.highTierEligible).toBe(false);
  });

  it('全宗门同时至多生效 1 道遗志：切换覆盖旧印、卸下置空、非法印记拒绝', () => {
    const discA = makeMemorialDisciple('will_a', 'metal', { level: 4, expeditionsCompleted: 3 });
    const discB = makeMemorialDisciple('will_b', 'wood', { level: 4, expeditionsCompleted: 3 });
    const memA = createMemorialRecord(discA, { deathTier: 'outer', deathTurn: 2 });
    const memB = createMemorialRecord(discB, { deathTier: 'deep', deathTurn: 4 });
    const base: GameSave = {
      ...createInitialSave(5801),
      memorials: [memA, memB],
      activeLegacyWillId: null,
    };

    const attachA = setActiveLegacyWill(base, memA.legacyWill!.id);
    expect(attachA.ok).toBe(true);
    expect(getActiveLegacyWill(attachA.nextSave)?.id).toBe(memA.legacyWill!.id);

    const attachB = setActiveLegacyWill(attachA.nextSave, memB.legacyWill!.id);
    expect(attachB.ok).toBe(true);
    expect(getActiveLegacyWill(attachB.nextSave)?.id).toBe(memB.legacyWill!.id);
    // 切换后只保留新印，不同时存在两道生效遗志
    const activeIds = [memA, memB]
      .map((mem) => mem.legacyWill!.id)
      .filter((id) => getActiveLegacyWill(attachB.nextSave)?.id === id);
    expect(activeIds).toHaveLength(1);
    expect(attachB.nextSave.memorials).toHaveLength(2);

    const detached = setActiveLegacyWill(attachB.nextSave, null);
    expect(detached.ok).toBe(true);
    expect(getActiveLegacyWill(detached.nextSave)).toBeNull();

    const rejected = setActiveLegacyWill(attachB.nextSave, 'will:missing');
    expect(rejected.ok).toBe(false);
    expect(rejected.nextSave).toBe(attachB.nextSave);
    expect(getActiveLegacyWill(rejected.nextSave)?.id).toBe(memB.legacyWill!.id);
  });

  it('金丹/元婴高阶传承二选一锁定：选本命遗物即封死师徒薪火，反之亦然', () => {
    const fallen = makeMemorialDisciple('high', 'metal', {
      level: 5,
      expeditionsCompleted: 4,
      treasureIds: ['treasure_002', null, null],
    });
    const ready = createMemorialRecord(fallen, { deathTier: 'abyss', deathTurn: 6 });
    expect(ready.highTierEligible).toBe(true);
    expect(ready.highTierLegacyChoice).toBeNull();
    const heir = makeMemorialDisciple('high_heir', 'metal', { level: 3 });
    const base: GameSave = {
      ...createInitialSave(5802),
      memorials: [ready],
      disciples: { [heir.id]: heir },
    };

    const relic = claimHighTierRelic(base, ready.id, 'treasure_002');
    expect(relic.ok).toBe(true);
    expect(relic.nextSave.memorials![0].highTierLegacyChoice).toBe('relic');
    expect(claimHighTierHeir(relic.nextSave, ready.id, heir.id).ok).toBe(false);
    expect(claimHighTierRelic(relic.nextSave, ready.id, 'treasure_002').ok).toBe(false);
    expect(relic.nextSave.inventoryTreasureIds.filter((id) => id.startsWith('legacy_relic:'))).toHaveLength(1);

    const inherited = claimHighTierHeir(base, ready.id, heir.id);
    expect(inherited.ok).toBe(true);
    expect(inherited.nextSave.memorials![0].highTierLegacyChoice).toBe('heir');
    expect(inherited.nextSave.disciples[heir.id].mentorRecordId).toBe(ready.id);
    expect(claimHighTierRelic(inherited.nextSave, ready.id, 'treasure_002').ok).toBe(false);
    expect(claimHighTierHeir(inherited.nextSave, ready.id, heir.id).ok).toBe(false);
    expect(inherited.nextSave.inventoryTreasureIds.filter((id) => id.startsWith('legacy_relic:'))).toHaveLength(0);

    // 未达金丹/元婴或历战不足四次：无资格碑不开放二选一
    const low = createMemorialRecord(
      makeMemorialDisciple('low', 'metal', { level: 4, expeditionsCompleted: 4 }),
      { deathTier: 'outer', deathTurn: 1 },
    );
    expect(low.highTierEligible).toBe(false);
    const lowSave: GameSave = { ...base, memorials: [low] };
    expect(claimHighTierRelic(lowSave, low.id, 'treasure_002').ok).toBe(false);
    expect(claimHighTierHeir(lowSave, low.id, heir.id).ok).toBe(false);
  });
});

describe('SPEC-059 不变量：弹层层级、提示安全区与行囊文案对齐', () => {
  it('BackpackGrid 干粮兜底提示按 FOOD_CHECK_INTERVAL 生成，不含过期「每 4 节点」', async () => {
    const src = await readProjectFile('src/ui/widgets/BackpackGrid.tsx');
    expect(src).not.toContain('每 4 节点');
    expect(src).toContain('每 ${FOOD_CHECK_INTERVAL} 节点消耗');
    expect(src).toContain('FOOD_CHECK_INTERVAL');
  });

  it('inkTheme.css：场景隔离层叠、宝匣弹窗不透明底与高 z-index、Toast 置顶安全区', async () => {
    const css = await readInkThemeCss();
    const blockOf = (selector: string): string => {
      const start = css.indexOf(selector);
      expect(start).toBeGreaterThanOrEqual(0);
      const end = css.indexOf('}', start);
      return css.slice(start, end);
    };
    const scene = blockOf('.wxmj-scene {');
    expect(scene).toContain('isolation: isolate;');
    expect(scene).toContain('z-index: 1;');
    expect(blockOf('.ink-modal-mask.loot-pick-mask {')).toContain('calc(var(--ink-z-modal) + 10)');
    expect(blockOf('.loot-pick-modal {')).toContain('background: var(--ink-paper-soft)');
    expect(blockOf('.ink-modal {')).toContain('background: var(--ink-paper-soft)');
    const toast = blockOf('.ink-toast-stack {');
    expect(toast).toContain('top: 72px;');
    expect(toast).toContain('bottom: auto;');
    expect(css).toContain('.cushion-quick-picker.is-floating');
    expect(css).toContain('.action-clash-fighter.is-heart-demon-projection');
    expect(css).toContain('.ink-intent-pill.is-acted');
    expect(css).toContain('.settlement-fallen-section');
  });
});

describe('SPEC-061 不变量：封魔残章五节点线性序章与回归孤崖', () => {
  it('序章画卷严格单线 5 节点：n0 → pro_battle_1 → pro_miasma → pro_daoheart → pro_seal_boss，终点唯一 elite', () => {
    const map = generatePrologueMap();
    const ids = Object.keys(map);
    expect(ids).toEqual([...PROLOGUE_NODE_CHAIN]);
    expect(ids).toHaveLength(5);
    expect(PROLOGUE_NODE_CHAIN).toEqual(['n0', 'pro_battle_1', 'pro_miasma', 'pro_daoheart', 'pro_seal_boss']);
    for (let index = 0; index < PROLOGUE_NODE_CHAIN.length; index += 1) {
      const node = map[PROLOGUE_NODE_CHAIN[index]];
      expect(node.layer).toBe(index);
      expect(node.lane).toBe(1);
      expect(node.revealed).toBe(true);
      const expectedNext = index < PROLOGUE_NODE_CHAIN.length - 1 ? [PROLOGUE_NODE_CHAIN[index + 1]] : [];
      expect(node.nextIds).toEqual(expectedNext);
    }
    expect(map[PROLOGUE_NODE_IDS.start]).toMatchObject({ type: 'start', visited: true, unlocked: true, cleared: false });
    expect(map[PROLOGUE_NODE_IDS.battle1]).toMatchObject({ type: 'battle', visited: false, unlocked: true });
    expect(map[PROLOGUE_NODE_IDS.miasma]).toMatchObject({ type: 'battle', unlocked: false });
    expect(map[PROLOGUE_NODE_IDS.daoheart]).toMatchObject({ type: 'battle', unlocked: false });
    expect(map[PROLOGUE_NODE_IDS.sealBoss]).toMatchObject({ type: 'elite', unlocked: false, nextIds: [] });
    // 唯一精英终点即封魔节点
    const elites = Object.values(map).filter((node) => node.type === 'elite');
    expect(elites).toHaveLength(1);
    expect(elites[0].id).toBe(PROLOGUE_NODE_IDS.sealBoss);
    // 旧导出 generateTutorialMap 必须与序章画卷逐项一致
    expect(generateTutorialMap()).toEqual(map);
  });

  it('序章初始存档即三百年前先贤双人队：仅一步 prologue_intro、无解锁殿宇、免分粮且闪回标记双开', () => {
    const save = createInitialSave(2024, { tutorial: true });
    const prologue = createPrologueInitialSave(2024);
    expect(save).toEqual(prologue);
    expect(save.schemaVersion).toBe(1);
    expect(save.turnCount).toBe(0);
    expect(save.spiritStones).toBe(1000);
    const party = save.activeExpedition!.partyOrder;
    expect(party).toHaveLength(2);
    expect(party).toEqual([Object.keys(save.disciples)[0], PROLOGUE_XIE_WUCHEN_ID]);
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].name).toBe(PROLOGUE_XIE_WUCHEN_NAME);
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].daoHeart).toBe(100);
    expect(save.disciples[PROLOGUE_XIE_WUCHEN_ID].level).toBe(6);
    const shen = Object.values(save.disciples).find((d) => d.name === PROLOGUE_ANCESTOR_NAME)!;
    expect(shen.daoHeart).toBe(0);
    expect(shen.level).toBe(6);
    expect(Object.keys(save.disciples)).toHaveLength(2);
    expect(save.tutorial).toMatchObject({ active: true, skipped: false, step: 'prologue_intro' });
    expect(isTutorialPreUnlock(save)).toBe(true);
    expect(save.unlockedBuildings).toBeUndefined();
    expect(save.activeExpedition).toMatchObject({
      isTutorial: true,
      isPrologueFlashback: true,
      currentNodeId: PROLOGUE_NODE_IDS.start,
      miasma: 0,
      tier: 'outer',
      objectiveType: 'slay_elite',
    });
    expect(isInPrologueFlashback(save)).toBe(true);
    expect(save.activeExpedition!.nodes).toEqual(generatePrologueMap());
    expect(getExpeditionProfile(save, 'ancient', { isTutorial: true }).exemptFoodCheck).toBe(true);
  });

  it('回归孤崖残宗：skipped 与否仅分叉 unlockedBuildings/tutorial，先贤英灵碑无玉简遗志且信物归库', () => {
    const normal = buildPostPrologueSectSave(2024, { skipped: false });
    const skipped = buildPostPrologueSectSave(2024, { skipped: true });
    // 相同种子：全部经济/弟子/待选/碑与信物逐项一致，仅建筑解锁与引导进度不同
    const { unlockedBuildings: nb, tutorial: nt, ...normalRest } = normal;
    const { unlockedBuildings: sb, tutorial: st, ...skippedRest } = skipped;
    expect(normalRest).toEqual(skippedRest);
    expect(nb).toEqual(['courtyard']);
    expect(nt).toMatchObject({ active: true, skipped: false, step: 'sect_open_courtyard' });
    expect(sb).toEqual(['meditation', 'discipline', 'library', 'forge', 'courtyard']);
    expect(st).toMatchObject({ active: false, skipped: true, step: 'completed' });

    expect(normal.turnCount).toBe(0);
    expect(normal.spiritStones).toBe(1000);
    expect(normal.activeExpedition).toBeNull();
    expect(Object.keys(normal.disciples)).toHaveLength(3);
    expect(Object.values(normal.disciples).map((d) => d.element)).toEqual(['metal', 'water', 'fire']);
    expect(normal.recruitPool).toHaveLength(3);
    expect(normal.recruitPool.map((d) => d.element)).toEqual(['earth', 'metal', 'wood']);
    expect(normal.inventoryTreasureIds).toEqual([PROLOGUE_HEIRLOOM_TREASURE_ID]);
    expect(normal.memorials).toHaveLength(1);
    const memorial = normal.memorials![0];
    expect(memorial.name).toBe(PROLOGUE_ANCESTOR_NAME);
    expect(memorial.deathTier).toBe('ancient');
    expect(memorial.deathTurn).toBe(0);
    expect(memorial.highTierEligible).toBe(false);
    expect(memorial.legacyScroll).toBeUndefined();
    expect(memorial.legacyWill).toBeUndefined();
    expect(normal.activeLegacyWillId).toBeNull();
    // 回归后不再处于序章闪回
    expect(isInPrologueFlashback(normal)).toBe(false);
    expect(isInPrologueFlashback(skipped)).toBe(false);
  });

  it('序章三幕敌人阵容与封魔画影名牌不变量：序章遭遇不食 tutorial_boss 减攻', () => {
    const p1 = buildEncounter('prologue_1', 12345, 'outer').nextState;
    const p3 = buildEncounter('prologue_3', 12345, 'outer').nextState;
    const boss = buildEncounter('prologue_boss', 12345, 'outer').nextState;
    expect(p1.map((unit) => unit.sourceId)).toEqual(['monster_rotten_wood_puppet', 'monster_crimson_tail_fox']);
    expect(p3.map((unit) => unit.sourceId)).toEqual(['monster_rotten_wood_puppet', 'monster_heart_corrupt_crow']);
    expect(boss.map((unit) => unit.sourceId)).toEqual(['monster_stone_smash_ape', 'monster_heart_corrupt_crow']);
    expect(boss[0].displayNameOverride).toBe('无相天魔·画影');
    expect(boss[0].isPrologueShadow).toBe(true);
    expect(boss[1].displayNameOverride).toBeUndefined();
    expect(boss[1].isPrologueShadow).toBeUndefined();
    // 序章 HP 倍率低于原始 1.0（低血可教），且均在 (0, 1) 区间
    for (const unit of [...p1, ...p3, ...boss]) {
      expect(unit.maxHp).toBeGreaterThan(0);
    }
    expect(p1.map((unit) => unit.maxHp)).toEqual([224, 173]);
    expect(p3.map((unit) => unit.maxHp)).toEqual([288, 209]);
    expect(boss.map((unit) => unit.maxHp)).toEqual([1364, 133]);
  });
});
