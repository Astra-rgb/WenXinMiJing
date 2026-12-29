import { ELEMENTS } from '../../core/constants/combat.constants';
import { INITIAL_MIN_XUAN_SPIRIT_ROOT, INITIAL_SPIRIT_STONES } from '../../core/constants/economy.constants';
import type { Disciple, ElementType, MemorialRecord, ObsessionId } from '../../core/types/common.types';
import type { GameSave } from '../../core/types/save.types';
import { createDisciple } from '../disciples/DiscipleFactory';
import { syncDisciplePanel } from '../stats/AttributeAggregator';
import { generatePrologueMap, PROLOGUE_NODE_IDS } from '../expedition/MapGenerator';
import { createInitialTutorialState, skipTutorialState } from './TutorialSystem';
import type { BuildingId } from '../../data/tables/buildings.table';

/** 卷首水墨引子 4 句（取自 WORLDVIEW_STORY.md 第一节） */
export const PROLOGUE_INTRO_LINES: readonly string[] = [
  '三百年前，问心古宗倾满门道基，以镇宗至宝《山河问心图》封镇「无相天魔」，自此山门倾覆，画卷化作四重秘境。',
  '三百年后，画中墨煞外溢，旧封将裂。你于残山孤崖重开山门，广纳四方散修，借古宗遗宝重兴五殿。',
  '步入画境，十二格行囊取舍生死与贪念，一念通明可破万法，一念蒙尘则心魔自生。',
  '每一趟秘境，皆是问心。',
];

/** 合笔封卷转场 · 三百年后 3 句 */
export const PROLOGUE_SEAL_OUTRO_LINES: readonly string[] = [
  '五脉合笔落印，无相天魔终被封入《山河问心图》最深处。',
  '古宗先贤道基耗尽，名姓化墨归碑，唯余一枚古宗信物随画卷遗落残宗。',
  '三百年光阴流转，残山孤崖之上，你于半块「问心」断匾下重燃香火……',
];

export const PROLOGUE_ANCESTOR_NAME = '沈青崖';
export const PROLOGUE_ANCESTOR_DISCIPLE_ID = 'prologue_ancestor_shen';
export const PROLOGUE_XIE_WUCHEN_NAME = '谢无尘';
export const PROLOGUE_XIE_WUCHEN_ID = 'prologue_ancestor_xie';
export const PROLOGUE_HEIRLOOM_TREASURE_ID = 'treasure_001';

const PROLOGUE_ANCESTOR_SPIRIT_ROOT_BASE = 80;
const PROLOGUE_XIE_WUCHEN_DAO_HEART = 100;

function zeroRuns(): Record<'outer' | 'deep' | 'abyss' | 'ancient', number> {
  return { outer: 0, deep: 0, abyss: 0, ancient: 0 };
}

function defaultBuildings(): Record<'meditation' | 'discipline' | 'library' | 'forge' | 'courtyard', number> {
  return { meditation: 1, discipline: 1, forge: 1, library: 1, courtyard: 1 };
}

function buildAncestor(
  element: ElementType,
  rngState: number,
  config: { id: string; name: string; daoHeart: number; obsessionId: ObsessionId },
): { disciple: Disciple; rngState: number } {
  const created = createDisciple(element, rngState, { minSpiritRoot: PROLOGUE_ANCESTOR_SPIRIT_ROOT_BASE });
  const base = created.nextState;
  const raw: Disciple = {
    ...base,
    id: config.id,
    name: config.name,
    level: 6,
    exp: 0,
    daoHeart: config.daoHeart,
    recoveryTurnsLeft: 0,
    positiveTraits: [],
    negativeTraits: [],
    obsessionId: config.obsessionId,
    treasureIds: [null, null, null],
    status: 'idle',
    expeditionsCompleted: 0,
  };
  return { disciple: syncDisciplePanel(raw, { fullHeal: true }), rngState: created.rngState };
}

/**
 * 三百年前「封魔残章」序章初始存档：
 * 1 号位土系长老沈青崖 + 2 号位金系剑修谢无尘（道心 +100 通明），五节点线性画卷仍在 n0。
 */
export function createPrologueInitialSave(rngSeed = 20261212): GameSave {
  let rng = rngSeed >>> 0;
  const shen = buildAncestor('earth', rng, {
    id: PROLOGUE_ANCESTOR_DISCIPLE_ID,
    name: PROLOGUE_ANCESTOR_NAME,
    daoHeart: 0,
    obsessionId: 'dao_seeking',
  });
  rng = shen.rngState;
  const xie = buildAncestor('metal', rng, {
    id: PROLOGUE_XIE_WUCHEN_ID,
    name: PROLOGUE_XIE_WUCHEN_NAME,
    daoHeart: PROLOGUE_XIE_WUCHEN_DAO_HEART,
    obsessionId: 'bloodlust',
  });
  rng = xie.rngState;

  return {
    schemaVersion: 1,
    turnCount: 0,
    spiritStones: INITIAL_SPIRIT_STONES,
    completedRunsByTier: zeroRuns(),
    buildings: defaultBuildings(),
    meditationUpgrades: { sit: 0, tea: 0, inquire: 0 },
    disciplineUpgrades: { selfDiscount: 0, abstainDiscount: 0, expand: 0 },
    forgeUpgrades: { spiritDiscount: 0, hpDiscount: 0 },
    libraryUpgrades: { learnDiscount: 0, upgradeDiscount: 0 },
    courtyardUpgrades: { refreshCount: 0, rosterCap: 0, highTierRate: 0 },
    disciples: {
      [shen.disciple.id]: shen.disciple,
      [xie.disciple.id]: xie.disciple,
    },
    recruitPool: [],
    inventoryTreasureIds: [],
    activeExpedition: {
      tier: 'outer',
      objectiveType: 'slay_elite',
      objectiveCompleted: false,
      nodes: generatePrologueMap(),
      currentNodeId: PROLOGUE_NODE_IDS.start,
      unlockedNewNodeCount: 0,
      miasma: 0,
      partyOrder: [shen.disciple.id, xie.disciple.id],
      backpack: [],
      earnedSpiritStones: 0,
      droppedTreasureIds: [],
      isTutorial: true,
      isPrologueFlashback: true,
    },
    rngSeed: rng,
    tutorial: createInitialTutorialState(),
  };
}

/**
 * 序章收束 / 跳过：回归三百年后孤崖残宗初始状态。
 * skipped 与否经济、3 名初始弟子、前院待选、宝库信物与先贤英灵碑完全等价，
 * 仅在 unlockedBuildings 与 tutorial 上有意分叉。
 */
export function buildPostPrologueSectSave(
  rngSeed: number,
  options: { skipped: boolean },
): GameSave {
  let rng = rngSeed >>> 0;
  const disciples: Record<string, Disciple> = {};
  const starterElements: readonly ElementType[] = ['metal', 'water', 'fire'];
  for (let index = 0; index < starterElements.length; index += 1) {
    const created = createDisciple(
      starterElements[index],
      rng,
      index === 0 ? { minSpiritRoot: INITIAL_MIN_XUAN_SPIRIT_ROOT } : undefined,
    );
    rng = created.rngState;
    disciples[created.nextState.id] = created.nextState;
  }

  const recruitPool: Disciple[] = [];
  for (let index = 0; index < 3; index += 1) {
    const element = ELEMENTS[(index + 4) % ELEMENTS.length];
    const created = createDisciple(
      element,
      rng,
      index === 0 ? { minSpiritRoot: INITIAL_MIN_XUAN_SPIRIT_ROOT } : undefined,
    );
    rng = created.rngState;
    recruitPool.push(created.nextState);
  }

  const ancestorMemorial: MemorialRecord = {
    id: `mem:${PROLOGUE_ANCESTOR_DISCIPLE_ID}`,
    discipleId: PROLOGUE_ANCESTOR_DISCIPLE_ID,
    name: PROLOGUE_ANCESTOR_NAME,
    element: 'earth',
    spiritRootValue: 96,
    levelAtDeath: 6,
    expeditionsCompleted: 1,
    obsessionId: 'dao_seeking',
    deathCause: '问心封魔，道基耗尽',
    deathTier: 'ancient',
    deathTurn: 0,
    equippedTreasureIds: [],
    realmPerksAtDeath: [],
    highTierEligible: false,
  };

  const fullUnlocked: BuildingId[] = ['meditation', 'discipline', 'library', 'forge', 'courtyard'];
  return {
    schemaVersion: 1,
    turnCount: 0,
    spiritStones: INITIAL_SPIRIT_STONES,
    completedRunsByTier: zeroRuns(),
    buildings: defaultBuildings(),
    meditationUpgrades: { sit: 0, tea: 0, inquire: 0 },
    disciplineUpgrades: { selfDiscount: 0, abstainDiscount: 0, expand: 0 },
    forgeUpgrades: { spiritDiscount: 0, hpDiscount: 0 },
    libraryUpgrades: { learnDiscount: 0, upgradeDiscount: 0 },
    courtyardUpgrades: { refreshCount: 0, rosterCap: 0, highTierRate: 0 },
    disciples,
    recruitPool,
    inventoryTreasureIds: [PROLOGUE_HEIRLOOM_TREASURE_ID],
    activeExpedition: null,
    rngSeed: rng,
    tutorial: options.skipped
      ? skipTutorialState()
      : {
        active: true,
        skipped: false,
        step: 'sect_open_courtyard',
        unlockTourIndex: 0,
        pendingBuildingGuides: [],
        guidedBuildings: [],
      },
    memorials: [ancestorMemorial],
    activeLegacyWillId: null,
    unlockedBuildings: options.skipped ? fullUnlocked : ['courtyard'],
  };
}
