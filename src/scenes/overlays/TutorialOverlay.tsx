import { useLayoutEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { isTutorialActive, type TutorialStep } from '../../modules/tutorial/TutorialSystem';
import { SCENE_IDS, type SceneId } from '../../core/constants/scene.constants';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { AP_INITIAL, AP_MAX, AP_PER_ROUND } from '../../core/constants/combat.constants';
import { FOOD_CHECK_INTERVAL, WARD_ORB_MIASMA_REDUCTION } from '../../core/constants/economy.constants';

type CoachScene = 'sect' | 'expedition_prep' | 'expedition_shop' | 'expedition_map' | 'combat';

type CoachPlacement =
  | 'sect-top'
  | 'page-top'
  | 'combat-top'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'combat-hint';

interface CoachAction {
  label: string;
  kind: 'advance' | 'advanceClosePanel' | 'unlockTour';
}

interface CoachView {
  step: TutorialStep;
  scene: CoachScene;
  placement: CoachPlacement;
  title: string;
  body: string;
  selector?: string;
  action?: CoachAction;
}

interface CoachContext {
  selectedDiscipleId: string | null;
  currentNodeId: string | null;
  unlockTourIndex: number;
}

interface RingRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const COACH_SCENE_ID: Record<CoachScene, SceneId> = {
  sect: SCENE_IDS.sect,
  expedition_prep: SCENE_IDS.expeditionPrep,
  expedition_shop: SCENE_IDS.expeditionShop,
  expedition_map: SCENE_IDS.expeditionMap,
  combat: SCENE_IDS.combat,
};

const PLACEMENT_CLASS: Record<CoachPlacement, string> = {
  'sect-top': 'is-pos-sect-top',
  'page-top': 'is-pos-page-top',
  'combat-top': 'is-pos-combat-top',
  'top-center': 'is-pos-top-center',
  'top-right': 'is-pos-top-right',
  'bottom-left': 'is-pos-bottom-left',
  'combat-hint': 'is-combat-hint',
};

const UNLOCK_TOUR_ORDER = ['meditation', 'library', 'forge', 'discipline'] as const;
type UnlockTourBuilding = (typeof UNLOCK_TOUR_ORDER)[number];

const UNLOCK_TOUR_COPY: Record<UnlockTourBuilding, { name: string; summary: string }> = {
  meditation: { name: '静心观', summary: '安排弟子打坐、喝茶或问心调息，返程结算时恢复道心。' },
  library: { name: '藏经阁', summary: '参悟新灵技、升级已有灵技，是提升战力的根本。' },
  forge: { name: '炼器坊', summary: '淬炼弟子体魄，强化灵力与生命成长。' },
  discipline: { name: '戒律院', summary: '固化正面性格、消除负面性格，让弟子道心更稳。' },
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

/** 14 步引导文案与推进契约（completed 与非法步返回 null 静默隐藏） */
function resolveCoach(step: TutorialStep | undefined, ctx: CoachContext): CoachView | null {
  if (!step || step === 'completed') return null;
  switch (step) {
    case 'sect_open_courtyard':
      return {
        step,
        scene: 'sect',
        placement: 'sect-top',
        title: '初入宗门',
        body: '宗门初立，眼下只开放「弟子前院」。点击前院名牌进去，招收第 4 名弟子补齐小队。',
        selector: '[data-ui-id="sect.plaque-courtyard"]',
      };
    case 'sect_recruit_disciple':
      return {
        step,
        scene: 'sect',
        placement: 'bottom-left',
        title: '前院招收',
        body: '前院待选中有三位散修。免费招入首位土系前排弟子，与已有三人凑成 4 人小队。',
        selector: '[data-ui-id="courtyard.pool-list"]',
      };
    case 'sect_inspect_disciple':
      if (ctx.selectedDiscipleId) {
        return {
          step,
          scene: 'sect',
          placement: 'sect-top',
          title: '弟子详情',
          body: '这里能看到弟子的灵根与属性、出战技能及站位要求，以及 3 个法宝槽。看明白了便去准备出征。',
          action: { label: '看好了，准备出征', kind: 'advanceClosePanel' },
        };
      }
      return {
        step,
        scene: 'sect',
        placement: 'sect-top',
        title: '查看弟子',
        body: '点击任意弟子头像，查看其灵根、属性、出战技能站位与法宝槽。',
        selector: '.sect-roster-rail, .courtyard-pool-grid',
      };
    case 'sect_go_expedition':
      return {
        step,
        scene: 'sect',
        placement: 'sect-top',
        title: '秘境出征',
        body: '4 人小队已齐。点击底部正中「秘境出征」，前往战前整备。',
        selector: '[data-ui-id="sect.expedition-cta"]',
      };
    case 'prep_bounty_and_slots':
      return {
        step,
        scene: 'expedition_prep',
        placement: 'top-center',
        title: '悬赏与站位',
        body: '序章固定锁定「诛灭终敌」悬赏（正式秘境开放全部三选一：以战养战 / 斩首强敌 / 诛灭终敌）。1–4 号位中 1–2 号为前排、3–4 号为后排；编入 4 人后点击「战前准备」。',
        selector: '.prep-bounty-list',
      };
    case 'shop_supplies':
      return {
        step,
        scene: 'expedition_shop',
        placement: 'bottom-left',
        title: '战前补给',
        body: `干粮每 ${FOOD_CHECK_INTERVAL} 个新节点消耗一次，破障珠每颗降 ${WARD_ORB_MIASMA_REDUCTION} 迷障，丹药可应急回复。可按需选购，也可直接点击「秘境出征」进入序章试炼。`,
        selector: '.shop-shelf-panel',
      };
    case 'map_overview':
      return {
        step,
        scene: 'expedition_map',
        placement: 'page-top',
        title: '序章舆图',
        body: '序章是一条单线：古匣开宝物与法宝，秘境宝肆可购法宝，山石歇处疗伤清障，试炼首领一战即凯旋。留意顶部迷障刻度。',
        action: { label: '开始探索', kind: 'advance' },
      };
    case 'map_visit_chest':
      return {
        step,
        scene: 'expedition_map',
        placement: 'page-top',
        title: '开启古匣',
        body: '点击「古匣」节点开启秘匣，稳妥启箱或深探秘匣任选其一。',
        selector: '[data-node-id="tut_chest"]',
      };
    case 'map_visit_shop': {
      const atShop = ctx.currentNodeId === 'tut_shop';
      return {
        step,
        scene: 'expedition_map',
        placement: 'page-top',
        title: '秘境宝肆',
        body: atShop
          ? '法宝可直接用灵石购入行囊，本趟不买也无妨。看完便可继续前往山石歇处。'
          : '前往「秘境宝肆」浏览法宝（购买可选）。',
        selector: '[data-node-id="tut_shop"]',
        action: atShop ? { label: '继续前往山石歇处', kind: 'advance' } : undefined,
      };
    }
    case 'map_visit_camp':
      return {
        step,
        scene: 'expedition_map',
        placement: 'page-top',
        title: '山石歇处休整',
        body: '前往「山石歇处」体验休整：疗伤、清障或砺剑三选一。',
        selector: '[data-node-id="tut_camp"]',
      };
    case 'map_visit_boss':
      return {
        step,
        scene: 'expedition_map',
        placement: 'page-top',
        title: '试炼首领',
        body: '点击「试炼首领」迎战妖兽，击败即凯旋回宗。',
        selector: '[data-node-id="tut_boss"]',
      };
    case 'combat_ap_and_skills':
      return {
        step,
        scene: 'combat',
        placement: 'combat-top',
        title: '灵气与灵技',
        body: `首回合 ${AP_INITIAL} 点灵气，每回合自动回复 ${AP_PER_ROUND} 点，上限 ${AP_MAX} 点。灵技按耗费从左到右由低到高排列，悬停可看伤害、效果与站位要求。`,
        selector: '.combat-skill-col',
        action: { label: '明白了，开始出招', kind: 'advance' },
      };
    case 'combat_cast_skill':
      return {
        step,
        scene: 'combat',
        placement: 'combat-hint',
        title: '出招',
        body: '点击下方亮起的灵技，再点舞台上的亮圈目标出招；灵气耗尽后按「结束回合（Space）」。击败全部敌妖即完成试炼。',
      };
    case 'sect_unlock_tour': {
      const index = Math.min(Math.max(ctx.unlockTourIndex, 0), UNLOCK_TOUR_ORDER.length - 1);
      const building = UNLOCK_TOUR_ORDER[index];
      const copy = UNLOCK_TOUR_COPY[building];
      return {
        step,
        scene: 'sect',
        placement: 'bottom-left',
        title: `新建筑 · ${copy.name}（${index + 1}/4）`,
        body: `${copy.name}：${copy.summary}`,
        selector: `[data-ui-id="sect.plaque-${building}"]`,
        action: {
          label: index < UNLOCK_TOUR_ORDER.length - 1 ? `下一座 (${index + 1}/4)` : '完成引导',
          kind: 'unlockTour',
        },
      };
    }
    default:
      return null;
  }
}

/**
 * 新手引导水墨浮层：目标朱砂脉冲高亮框 + 宣纸引导卡片。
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
  const selectedDiscipleId = useGameStore((state) => state.selectedDiscipleId);
  const currentNodeId = useGameStore((state) => state.save?.activeExpedition?.currentNodeId ?? null);
  const advanceTutorial = useGameStore((state) => state.advanceTutorial);
  const advanceUnlockTour = useGameStore((state) => state.advanceUnlockTour);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const openBuildingPanel = useGameStore((state) => state.openBuildingPanel);
  const skipTutorial = useGameStore((state) => state.skipTutorial);

  const tutorial = save?.tutorial;
  const step = tutorial?.step;
  const active = Boolean(save && isTutorialActive(save));
  const blocked =
    paused ||
    Boolean(confirm) ||
    Boolean(settlement) ||
    Boolean(pendingLoot) ||
    expeditionModalOpen ||
    glossaryOpen ||
    debugOpen;
  const coach = active && !blocked
    ? resolveCoach(step, {
        selectedDiscipleId,
        currentNodeId,
        unlockTourIndex: tutorial?.unlockTourIndex ?? 0,
      })
    : null;
  const visible = Boolean(coach && COACH_SCENE_ID[coach.scene] === scene);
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
  }, [selector, scene, selectedDiscipleId, currentNodeId, step]);

  if (!visible || !coach) return null;

  const handleAction = (): void => {
    if (!coach.action) return;
    if (coach.action.kind === 'unlockTour') {
      advanceUnlockTour();
      return;
    }
    if (coach.action.kind === 'advanceClosePanel') {
      advanceTutorial(coach.step);
      openDisciplePanel(null);
      openBuildingPanel(null);
      return;
    }
    advanceTutorial(coach.step);
  };

  const skipButton = (
    <button type="button" className="ink-btn is-sm" onClick={skipTutorial}>
      跳过引导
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
            <VermilionSealButton size="sm" onClick={handleAction}>
              {coach.action.label}
            </VermilionSealButton>
          </div>
        )}
      </div>
    </>
  );
}
