import { useLayoutEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import {
  getActiveBuildingGuide,
  isTutorialActive,
  type TutorialStep,
} from '../../modules/tutorial/TutorialSystem';
import { PROLOGUE_NODE_IDS } from '../../modules/expedition/MapGenerator';
import { PROLOGUE_ANCESTOR_DISCIPLE_ID, PROLOGUE_XIE_WUCHEN_ID } from '../../modules/tutorial/PrologueBuilder';
import { SCENE_IDS, type SceneId } from '../../core/constants/scene.constants';
import { DUSTY_THRESHOLD } from '../../core/constants/combat.constants';
import type { BuildingId } from '../../data/tables/buildings.table';
import type { CombatState } from '../../core/types/common.types';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';

type CoachPlacement = 'sect-top' | 'page-top' | 'combat-hint' | 'bottom-left';

interface CoachAction {
  label: string;
  kind: 'advance' | 'complete-building';
  buildingId?: BuildingId;
}

interface CoachView {
  step: TutorialStep;
  scene: SceneId;
  placement: CoachPlacement;
  title: string;
  body: string;
  selector?: string;
  action?: CoachAction;
}

interface RingRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const PLACEMENT_CLASS: Record<CoachPlacement, string> = {
  'sect-top': 'is-pos-sect-top',
  'page-top': 'is-pos-page-top',
  'combat-hint': 'is-combat-hint',
  'bottom-left': 'is-pos-bottom-left',
};

const STAGE_WIDTH = 1600;
const STAGE_HEIGHT = 900;
const RING_PADDING = 4;

/** 选择器可含逗号（任一命中即可），按顺序取第一个存在的目标元素 */
function findTarget(selector: string): Element | null {
  if (typeof document === 'undefined') return null;
  const parts = selector.split(',').map((part) => part.trim()).filter(Boolean);
  for (const part of parts) {
    const element = document.querySelector(part);
    if (element) return element;
  }
  return null;
}

function sameRing(a: RingRect | null, b: RingRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

/** 五殿使用引导文案：牌匾步（高亮牌匾点开）→ 面板步（实操用法讲解） */
const BUILDING_GUIDES: Record<BuildingId, {
  name: string;
  plaqueHint: string;
  panelHint: string;
  panelSelector: string;
}> = {
  courtyard: {
    name: '弟子前院',
    plaqueHint: '点击「弟子前院」牌匾，查看弟子名册、待选散修与古宗信物。',
    panelHint: '在面板内查看弟子属性与待选散修；古宗信物可在弟子面板中为弟子佩戴上阵。',
    panelSelector: '[data-ui-id="courtyard.pool-list"]',
  },
  meditation: {
    name: '静心观',
    plaqueHint: '点击「静心观」牌匾，安排弟子打坐、品茶或问心，养成道心。',
    panelHint: '点选蒲团安排弟子静心：返程结算时恢复道心；灵石充裕可升级静坐、品茶与问道。',
    panelSelector: '[data-ui-id="meditation.cushion-sit-0"]',
  },
  library: {
    name: '藏经阁',
    plaqueHint: '点击「藏经阁」牌匾，为弟子参悟新技、升级技能并装配出战功法。',
    panelHint: '先选弟子再学新技能或升级已学功法；出战灵技需在藏经阁装配后方可带入秘境。',
    panelSelector: '[data-ui-id="library.skill-panel"]',
  },
  forge: {
    name: '炼器坊',
    plaqueHint: '点击「炼器坊」牌匾，为弟子淬炼灵力与气血，提升攻防底子。',
    panelHint: '消耗灵石淬炼灵力（加攻）或气血（加血）；越往后费用越高，优先培养主力弟子。',
    panelSelector: '[data-ui-id="forge.attr-panel"]',
  },
  discipline: {
    name: '戒律院',
    plaqueHint: '点击「戒律院」牌匾，消除负面性格或固化正面性格，稳住道心。',
    panelHint: '将弟子送入戒断室消除负面性格，或入自律室固化正面性格；性格越强花费越高。',
    panelSelector: '[data-ui-id="discipline.trait-panel"]',
  },
};

function resolveCombatCoach(step: TutorialStep, scene: SceneId, combat: CombatState | null): CoachView | null {
  if (!combat) return null;
  if (step === 'prologue_battle_1') {
    return {
      step,
      scene,
      placement: 'combat-hint',
      title: '站位与连招',
      body: '两名先贤各据 1、2 号位，独立灵气：先出低耗灵技，灵气未尽可连续出招；按「结束回合（Space）」交棒。',
    };
  }
  if (step === 'prologue_daoheart') {
    const shen = combat.units.find((unit) => unit.faction === 'player' && unit.sourceId === PROLOGUE_ANCESTOR_DISCIPLE_ID);
    const xie = combat.units.find((unit) => unit.faction === 'player' && unit.sourceId === PROLOGUE_XIE_WUCHEN_ID);
    const shenDusty = (shen?.daoHeart ?? 0) <= DUSTY_THRESHOLD;
    const guardUsed = (xie?.autonomousTriggersLeft ?? 2) < 2;
    if (!shenDusty) {
      return {
        step,
        scene,
        placement: 'combat-hint',
        title: '道心蒙尘',
        body: '蚀心妖鸦「凄厉魔音」将至：紧盯沈青崖道心刻度，跌破 -100 即入蒙尘，按执念触发双刃偏执。',
      };
    }
    if (!guardUsed) {
      return {
        step,
        scene,
        placement: 'combat-hint',
        title: '通明护道',
        body: '沈青崖已蒙尘残血；腐木傀儡「藤蔓重击」将至，通明谢无尘将 100% 舍身护道替挡。',
      };
    }
    return {
      step,
      scene,
      placement: 'combat-hint',
      title: '蒙尘与护道',
      body: '沈青崖道心蒙尘、被重击至残血；通明谢无尘已「护道替挡」挡下致命一击。轮到你了：用谢无尘出手反击，清空敌妖。',
    };
  }
  if (step === 'prologue_seal_boss') {
    const heartDemonSpawned = combat.units.some(
      (unit) => unit.originalFaction === 'player' && unit.hasSpawnedHeartDemon === true,
    );
    const heartDemonAlive = combat.units.some(
      (unit) => unit.isHeartDemonProjection && (unit.hp > 0 || unit.isAtDeathsDoor),
    );
    if (!heartDemonSpawned) {
      return {
        step,
        scene,
        placement: 'combat-hint',
        title: '无相天魔',
        body: '画影威压将至：沈青崖道心将被压至 -200 破碎，心魔即将在敌阵具象。',
      };
    }
    if (heartDemonAlive) {
      return {
        step,
        scene,
        placement: 'combat-hint',
        title: '断执 · 斩心魔',
        body: '沈青崖道心破碎，敌阵 3 号位已具象【心魔·求道】。先亲手斩灭它（本体回 +50 道心与 +2 灵气）；未斩心魔前画影被魔障护持，血量锁在四成。',
      };
    }
    return {
      step,
      scene,
      placement: 'combat-hint',
      title: '压血 · 合笔',
      body: '心魔已灭，魔障已破。把「无相天魔·画影」血量压至 35% 以下（或清空敌方），即合笔落印。',
    };
  }
  return null;
}

/**
 * SPEC-061/062 极简微叙事引导：覆盖序章 4 幕 + 残宗前院 2 步 + 五殿随殿引导。
 * 卷首 intro 与合笔 seal_outro 由 StoryPrologueOverlay 承接，此处自动隐藏。
 */
function resolveCoach(
  step: TutorialStep | undefined,
  scene: SceneId,
  currentNodeId: string | null,
  combat: CombatState | null,
): CoachView | null {
  if (!step || step === 'completed' || step === 'prologue_intro' || step === 'prologue_seal_outro') return null;
  if (scene === SCENE_IDS.combat) return resolveCombatCoach(step, scene, combat);
  if (step === 'prologue_battle_1') {
    return {
      step,
      scene: SCENE_IDS.expeditionMap,
      placement: 'page-top',
      title: '第一幕 · 初阵',
      body: '两名古宗先贤已就 1–2 号位。点击亮起的「初阵」，以独立灵气连招迎敌。',
      selector: `[data-node-id="${PROLOGUE_NODE_IDS.battle1}"]`,
    };
  }
  if (step === 'prologue_miasma') {
    if (currentNodeId !== PROLOGUE_NODE_IDS.miasma) {
      return {
        step,
        scene: SCENE_IDS.expeditionMap,
        placement: 'page-top',
        title: '第二幕 · 墨障',
        body: '前路墨雾翻涌。点击亮起的「墨障」节点踏入浓障区域。',
        selector: `[data-node-id="${PROLOGUE_NODE_IDS.miasma}"]`,
      };
    }
    return {
      step,
      scene: SCENE_IDS.expeditionMap,
      placement: 'page-top',
      title: '第二幕 · 破障清墨',
      body: '墨障骤浓至 60。点击顶部「破障珠」震散浊墨，清障后「问心」自现。',
      selector: '.expedition-topbar-actions .ink-btn',
    };
  }
  if (step === 'prologue_daoheart') {
    return {
      step,
      scene: SCENE_IDS.expeditionMap,
      placement: 'page-top',
      title: '第三幕 · 问心',
      body: '沈青崖残血蒙尘、谢无尘通明在侧。点击「问心」迎战蚀心妖兽，体悟蒙尘与护道。',
      selector: `[data-node-id="${PROLOGUE_NODE_IDS.daoheart}"]`,
    };
  }
  if (step === 'prologue_seal_boss') {
    return {
      step,
      scene: SCENE_IDS.expeditionMap,
      placement: 'page-top',
      title: '第四幕 · 封魔',
      body: '画影现形，封魔台开。点击「封魔」直面无相天魔：先斩心魔，再压画影至三成半，合笔落印。',
      selector: `[data-node-id="${PROLOGUE_NODE_IDS.sealBoss}"]`,
    };
  }
  if (step === 'sect_open_courtyard') {
    return {
      step,
      scene: SCENE_IDS.sect,
      placement: 'sect-top',
      title: '重燃香火',
      body: '三百年后，残山孤崖。点击「弟子前院」牌匾，先招一名散修补齐小队。',
      selector: '[data-ui-id="sect.plaque-courtyard"]',
    };
  }
  if (step === 'sect_recruit_disciple') {
    return {
      step,
      scene: SCENE_IDS.sect,
      placement: 'bottom-left',
      title: '前院招新',
      body: '从三位待选散修中招入 1 名弟子，凑齐 4 人小队，画境之旅就此开启。',
      selector: '[data-ui-id="courtyard.pool-list"]',
    };
  }
  return null;
}

/** 五殿随殿引导：先点牌匾，再在面板内讲解用法 */
function resolveBuildingGuide(
  buildingId: BuildingId | null,
  selectedBuilding: BuildingId | null,
  scene: SceneId,
): CoachView | null {
  if (!buildingId || scene !== SCENE_IDS.sect) return null;
  const guide = BUILDING_GUIDES[buildingId];
  if (selectedBuilding !== buildingId) {
    return {
      step: 'completed',
      scene,
      placement: 'sect-top',
      title: `${guide.name} · 新殿已开`,
      body: guide.plaqueHint,
      selector: `[data-ui-id="sect.plaque-${buildingId}"]`,
    };
  }
  return {
    step: 'completed',
    scene,
    placement: 'page-top',
    title: `${guide.name} · 用法`,
    body: guide.panelHint,
    selector: guide.panelSelector,
    action: { label: '明白了', kind: 'complete-building', buildingId },
  };
}

/**
 * 新手微叙事浮层：目标朱砂脉冲高亮框 + 宣纸引导卡片。
 * 任何模态弹窗打开时自动让路；场景与步骤不匹配时静默隐藏。
 */
export function TutorialOverlay(): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const scene = useGameStore((state) => state.scene);
  const combat = useGameStore((state) => state.combat);
  const selectedBuilding = useGameStore((state) => state.selectedBuilding);
  const paused = useGameStore((state) => state.paused);
  const confirm = useGameStore((state) => state.confirm);
  const settlement = useGameStore((state) => state.settlement);
  const pendingLoot = useGameStore((state) => state.pendingLoot);
  const glossaryOpen = useGameStore((state) => state.glossaryOpen);
  const debugOpen = useGameStore((state) => state.debugOpen);
  const expeditionModalOpen = useGameStore((state) => state.expeditionModalOpen);
  const endingTheaterOpen = useGameStore((state) => state.endingTheaterOpen);
  const currentNodeId = useGameStore((state) => state.save?.activeExpedition?.currentNodeId ?? null);
  const advanceTutorial = useGameStore((state) => state.advanceTutorial);
  const completeBuildingGuide = useGameStore((state) => state.completeBuildingGuide);
  const skipTutorial = useGameStore((state) => state.skipTutorial);

  const step = save?.tutorial?.step;
  const active = Boolean(save && isTutorialActive(save));
  const buildingGuideId = getActiveBuildingGuide(save);
  const blocked =
    paused ||
    Boolean(confirm) ||
    Boolean(settlement) ||
    Boolean(pendingLoot) ||
    expeditionModalOpen ||
    endingTheaterOpen ||
    glossaryOpen ||
    debugOpen;
  const coach = blocked
    ? null
    : active
      ? resolveCoach(step, scene, currentNodeId, combat)
      : resolveBuildingGuide(buildingGuideId, selectedBuilding, scene);
  const visible = Boolean(coach);
  const selector = visible && coach?.selector ? coach.selector : null;

  const [ring, setRing] = useState<RingRect | null>(null);

  useLayoutEffect(() => {
    if (!selector) {
      setRing((prev) => (prev === null ? prev : null));
      return undefined;
    }
    const measure = (): void => {
      const target = findTarget(selector);
      const stageRect = document.querySelector<HTMLElement>('.wxmj-stage')?.getBoundingClientRect();
      if (!target || !stageRect || stageRect.width <= 0 || stageRect.height <= 0) {
        setRing((prev) => (prev === null ? prev : null));
        return;
      }
      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        setRing((prev) => (prev === null ? prev : null));
        return;
      }
      // 舞台（1600×900）整体等比缩放，fixed 子元素坐标系即逻辑画布坐标
      const next: RingRect = {
        left: Math.round(((rect.left - stageRect.left) / stageRect.width) * STAGE_WIDTH - RING_PADDING),
        top: Math.round(((rect.top - stageRect.top) / stageRect.height) * STAGE_HEIGHT - RING_PADDING),
        width: Math.round((rect.width / stageRect.width) * STAGE_WIDTH + RING_PADDING * 2),
        height: Math.round((rect.height / stageRect.height) * STAGE_HEIGHT + RING_PADDING * 2),
      };
      setRing((prev) => (sameRing(prev, next) ? prev : next));
    };
    measure();
    let raf = 0;
    let frame = 0;
    // 目标随转场/弹窗动画落位，连续 36 帧（约 0.6 秒）校准后停止
    const tick = (): void => {
      measure();
      frame += 1;
      if (frame < 36) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [selector, scene, step, currentNodeId, selectedBuilding, buildingGuideId, combat?.activeUnitId]);

  if (!visible || !coach) return null;

  const skipButton = (
    <button type="button" className="tutorial-skip-link" onClick={skipTutorial}>
      跳过
    </button>
  );

  const runAction = (action: CoachAction): void => {
    if (action.kind === 'complete-building' && action.buildingId) {
      completeBuildingGuide(action.buildingId);
      return;
    }
    advanceTutorial(coach.step);
  };

  if (coach.placement === 'combat-hint') {
    return (
      <div className="tutorial-coach-card is-combat-hint" role="note" aria-label={coach.title}>
        <div className="tutorial-coach-body">
          <strong className="tutorial-coach-title">{coach.title}</strong>
          <span>{coach.body}</span>
        </div>
        <div className="tutorial-coach-head">{skipButton}</div>
      </div>
    );
  }

  return (
    <>
      {ring && (
        <div
          className="tutorial-pulse-ring"
          style={{ left: ring.left, top: ring.top, width: ring.width, height: ring.height }}
          aria-hidden="true"
        />
      )}
      <div
        className={`tutorial-coach-card ${PLACEMENT_CLASS[coach.placement]}`}
        role="note"
        aria-label={coach.title}
      >
        <div className="tutorial-coach-head">
          <span className="tutorial-coach-title">{coach.title}</span>
          {skipButton}
        </div>
        <div className="tutorial-coach-body">{coach.body}</div>
        {coach.action && (
          <div className="tutorial-coach-actions">
            <VermilionSealButton size="sm" onClick={() => runAction(coach.action!)}>
              {coach.action.label}
            </VermilionSealButton>
          </div>
        )}
      </div>
    </>
  );
}
