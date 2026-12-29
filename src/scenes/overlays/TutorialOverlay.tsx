import { useLayoutEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { isTutorialActive, type TutorialStep } from '../../modules/tutorial/TutorialSystem';
import { PROLOGUE_NODE_IDS } from '../../modules/expedition/MapGenerator';
import { SCENE_IDS, type SceneId } from '../../core/constants/scene.constants';

type CoachPlacement = 'sect-top' | 'page-top' | 'combat-hint' | 'bottom-left';

interface CoachAction {
  label: string;
  kind: 'advance';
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

/**
 * SPEC-061 极简微叙事引导：仅覆盖序章 4 幕 + 残宗前院 2 步，每步 1–2 句。
 * 卷首 intro 与合笔 seal_outro 由 StoryPrologueOverlay 承接，此处自动隐藏。
 */
function resolveCoach(step: TutorialStep | undefined, scene: SceneId, currentNodeId: string | null): CoachView | null {
  if (!step || step === 'completed' || step === 'prologue_intro' || step === 'prologue_seal_outro') return null;
  if (scene === SCENE_IDS.combat) {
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
      return {
        step,
        scene,
        placement: 'combat-hint',
        title: '道心刻度',
        body: '谢无尘道心 100 为通明：通明可护道、触发协击；留意道心读数与执念异动。',
      };
    }
    if (step === 'prologue_seal_boss') {
      return {
        step,
        scene,
        placement: 'combat-hint',
        title: '合笔落印',
        body: '我方行动满 2 回合，或把「无相天魔·画影」血量压至半数，即合笔封卷。',
      };
    }
    return null;
  }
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
      body: '谢无尘道心通明，正宜体悟通明护道与协击。点击「问心」迎战蚀心妖兽。',
      selector: `[data-node-id="${PROLOGUE_NODE_IDS.daoheart}"]`,
    };
  }
  if (step === 'prologue_seal_boss') {
    return {
      step,
      scene: SCENE_IDS.expeditionMap,
      placement: 'page-top',
      title: '第四幕 · 封魔',
      body: '画影现形，封魔台开。点击「封魔」直面无相天魔，静候合笔落印。',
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

/**
 * 新手微叙事浮层：目标朱砂脉冲高亮框 + 宣纸引导卡片。
 * 任何模态弹窗打开时自动让路；场景与步骤不匹配时静默隐藏。
 */
export function TutorialOverlay(): JSX.Element | null {
  const save = useGameStore((state) => state.save);
  const scene = useGameStore((state) => state.scene);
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
  const skipTutorial = useGameStore((state) => state.skipTutorial);

  const step = save?.tutorial?.step;
  const active = Boolean(save && isTutorialActive(save));
  const blocked =
    paused ||
    Boolean(confirm) ||
    Boolean(settlement) ||
    Boolean(pendingLoot) ||
    expeditionModalOpen ||
    endingTheaterOpen ||
    glossaryOpen ||
    debugOpen;
  const coach = active && !blocked ? resolveCoach(step, scene, currentNodeId) : null;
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
  }, [selector, scene, step, currentNodeId]);

  if (!visible || !coach) return null;

  const skipButton = (
    <button type="button" className="ink-btn is-sm" onClick={skipTutorial}>
      跳过
    </button>
  );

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
            <button type="button" className="ink-btn" onClick={() => advanceTutorial(coach.step)}>
              {coach.action.label}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
