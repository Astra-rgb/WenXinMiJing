import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import {
  formatObjectiveProgress,
  itemSlotLabel,
  expeditionMiasmaTier,
  spiritRootLabelOf,
} from '../../store/selectors';
import { gameBus } from '../../core/events/EventBus';
import type { Disciple, ElementType, GameEvent, MapNode } from '../../core/types/common.types';
import { resolveMaxSlots } from '../../modules/items/BackpackManager';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { buildExpeditionPreloadPlan } from '../../data/manifests/outer.manifest';
import { preloadAssetsInBackground, type BackgroundPreloadHandle } from '../../services/AssetLoader';
import { isMobileMemoryConstrained } from '../../ui/layout/viewportScale';
import { PROLOGUE_NODE_IDS } from '../../modules/expedition/MapGenerator';
import { formatRealmName } from '../../modules/disciples/RealmSystem';
import type { AssetKey } from '../../core/types/asset.types';
import { BrushProgressBar } from '../../ui/primitives/BrushProgressBar';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { BackpackGrid } from '../../ui/widgets/BackpackGrid';
import { DisciplePanel } from '../sect/DisciplePanel';
import { CampModal } from './modals/CampModal';
import { ShopModal } from './modals/ShopModal';
import { ChestModal } from './modals/ChestModal';
import { EventModal } from './modals/EventModal';
import { BountyCompleteModal } from './modals/BountyCompleteModal';
import { FoodCheckModal } from './modals/FoodCheckModal';
import { BackpackFullModal } from './modals/BackpackFullModal';
import { SCENE_IDS } from '../../core/constants/scene.constants';
import { MiasmaOverlay } from '../../vfx/MiasmaOverlay';
import { BgmControl } from '../../ui/widgets/BgmControl';

type SceneModal =
  | { kind: 'camp' }
  | { kind: 'shop' }
  | { kind: 'chest' }
  | { kind: 'food'; starved: boolean; required: number }
  | { kind: 'backpackFull'; itemId: string | null; overflow: number }
  | null;

const NODE_ICON: Record<MapNode['type'], string> = {
  start: '宗',
  battle: '战',
  miniboss: '煞',
  elite: '猿',
  chest: '宝',
  camp: '营',
  shop: '肆',
  event: '奇',
};

const PROLOGUE_NODE_LABEL: Record<string, string> = {
  [PROLOGUE_NODE_IDS.start]: '入画口',
  [PROLOGUE_NODE_IDS.battle1]: '初阵',
  [PROLOGUE_NODE_IDS.miasma]: '墨障',
  [PROLOGUE_NODE_IDS.daoheart]: '问心',
  [PROLOGUE_NODE_IDS.sealBoss]: '封魔',
};

const PROLOGUE_NODE_SEAL: Record<string, string> = {
  [PROLOGUE_NODE_IDS.start]: '宗',
  [PROLOGUE_NODE_IDS.battle1]: '初',
  [PROLOGUE_NODE_IDS.miasma]: '墨',
  [PROLOGUE_NODE_IDS.daoheart]: '问',
  [PROLOGUE_NODE_IDS.sealBoss]: '封',
};

const NODE_LABEL: Record<MapNode['type'], string> = {
  start: '入画口',
  battle: '妖袭',
  miniboss: '煞敌',
  elite: '镇境大妖·碎石魔猿',
  chest: '古匣',
  camp: '山石歇处',
  shop: '秘境宝肆',
  event: '奇遇',
};

type MapEdgeState = 'abandoned' | 'future' | 'traveled' | 'nextStep' | 'previewed';

/** 路线分层绘制优先级：高亮/可选路线后绘制，永不被淡线遮盖 */
const MAP_EDGE_RENDER_ORDER: Record<MapEdgeState, number> = {
  abandoned: 0,
  future: 1,
  traveled: 2,
  nextStep: 3,
  previewed: 4,
};

const MAP_EDGE_STYLE: Record<
  MapEdgeState,
  { stroke: string; strokeWidth: number; strokeDasharray?: string; markerEnd?: string; className?: string }
> = {
  abandoned: { stroke: 'rgba(92, 86, 78, 0.22)', strokeWidth: 1.2, strokeDasharray: '3 5' },
  future: { stroke: 'rgba(42, 36, 30, 0.72)', strokeWidth: 2.2, strokeDasharray: '7 4', className: 'ink-map-edge is-future' },
  traveled: { stroke: 'rgba(168, 48, 38, 0.88)', strokeWidth: 3.0 },
  nextStep: {
    stroke: 'rgba(186, 52, 40, 0.92)',
    strokeWidth: 2.8,
    strokeDasharray: '8 5',
    markerEnd: 'url(#ink-map-arrow-next)',
    className: 'ink-map-edge is-next-step',
  },
  previewed: {
    stroke: 'rgba(196, 54, 38, 0.98)',
    strokeWidth: 3.6,
    markerEnd: 'url(#ink-map-arrow-preview)',
  },
};

/** 秘境探索：迷雾舆图 + 悬停迷障预判 + 4 类节点事件 */
export function ExpeditionScene(): JSX.Element {
  const store = useGameStore();
  const save = useGameStore((state) => state.save);
  const moveToNode = useGameStore((state) => state.moveToNode);
  const useWardOrbNow = useGameStore((state) => state.useWardOrbNow);
  const swapRoster = useGameStore((state) => state.swapRoster);
  const discardSlot = useGameStore((state) => state.discardSlot);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const setPaused = useGameStore((state) => state.setPaused);
  const setScene = useGameStore((state) => state.setScene);
  const retreatToSect = useGameStore((state) => state.retreatToSect);
  const selectedDiscipleId = useGameStore((state) => state.selectedDiscipleId);
  const openDisciplePanel = useGameStore((state) => state.openDisciplePanel);
  const bountyPromptOpen = useGameStore((state) => state.bountyPromptOpen);
  const setExpeditionModalOpen = useGameStore((state) => state.setExpeditionModalOpen);
  const pendingLoot = useGameStore((state) => state.pendingLoot);
  const [modalQueue, setModalQueue] = useState<Exclude<SceneModal, null>[]>([]);
  const modal = modalQueue[0] ?? null;
  const hasBlockingModal = Boolean(modal) || bountyPromptOpen || Boolean(save?.activeExpedition?.activeEventId);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const dragSuppressRef = useRef(false);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState<{ key: string; fromId: string; toId: string; path: string }[]>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const expedition = save?.activeExpedition;

  // 弹窗（分粮/营地/商店/宝箱/悬赏）打开时通知引导浮层让路；离开秘境时复位
  useEffect(() => {
    setExpeditionModalOpen(hasBlockingModal);
  }, [hasBlockingModal, setExpeditionModalOpen]);

  useEffect(() => () => setExpeditionModalOpen(false), [setExpeditionModalOpen]);

  const preloadPartySig = expedition
    ? `${expedition.isTutorial ? 1 : 0}:${expedition.partyOrder
        .map((discipleId) => save?.disciples[discipleId]?.element ?? '')
        .join(',')}`
    : '';

  // 非移动端进入舆图后的 L1→L2 分级后台预热（不阻塞首屏，卸载即取消）
  useEffect(() => {
    if (!preloadPartySig) return;
    if (isMobileMemoryConstrained()) return;
    if (import.meta.env.MODE === 'test') return;
    const state = useGameStore.getState();
    const activeExpedition = state.save?.activeExpedition;
    if (!activeExpedition) return;
    const partyElements: ElementType[] = activeExpedition.partyOrder
      .map((discipleId) => state.save?.disciples[discipleId]?.element)
      .filter((element): element is ElementType => Boolean(element));
    const plan = buildExpeditionPreloadPlan(partyElements, { isTutorial: activeExpedition.isTutorial });
    const handles: BackgroundPreloadHandle[] = [];
    let disposed = false;
    const warmHandle = preloadAssetsInBackground(plan.warmCombat, { concurrency: 2, timeoutMs: 5000 });
    handles.push(warmHandle);
    void warmHandle.done.then(() => {
      if (disposed) return;
      handles.push(
        preloadAssetsInBackground(plan.idleExtras, { concurrency: 1, timeoutMs: 5000, idleDelayMs: 300 }),
      );
    });
    return () => {
      disposed = true;
      for (const handle of handles) handle.cancel();
    };
  }, [preloadPartySig]);

  /** 按 1600×900 舞台缩放倍率把 getBoundingClientRect 还原回逻辑像素坐标 */
  const measureEdges = useCallback(() => {
    const container = mapRef.current;
    if (!container || !expedition) {
      setEdges([]);
      return;
    }
    const baseRect = container.getBoundingClientRect();
    const scaleX = container.offsetWidth > 0 ? baseRect.width / container.offsetWidth : 1;
    const scaleY = container.offsetHeight > 0 ? baseRect.height / container.offsetHeight : 1;
    const posById = new Map<string, { x: number; y: number; w: number; h: number }>();
    container.querySelectorAll<HTMLElement>('[data-node-id]').forEach((el) => {
      const id = el.dataset.nodeId;
      if (!id) return;
      const r = el.getBoundingClientRect();
      posById.set(id, {
        x: (r.left - baseRect.left + r.width / 2) / scaleX,
        y: (r.top - baseRect.top + r.height / 2) / scaleY,
        w: r.width / scaleX,
        h: r.height / scaleY,
      });
    });
    const nextEdges: { key: string; fromId: string; toId: string; path: string }[] = [];
    for (const node of Object.values(expedition.nodes)) {
      const from = posById.get(node.id);
      if (!from) continue;
      for (const targetId of node.nextIds) {
        const to = posById.get(targetId);
        if (!to) continue;
        const forward = to.x > from.x + 8;
        // 端点内缩，避开节点边框与底部节点牌，箭头不再被覆盖
        const x1 = (forward ? from.x + from.w / 2 : from.x) + 4;
        const y1 = from.y;
        const x2 = (forward ? to.x - to.w / 2 : to.x) - 6;
        const y2 = to.y;
        const midX = (x1 + x2) / 2;
        const path = forward
          ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${midX.toFixed(1)} ${y1.toFixed(1)}, ${midX.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`
          : `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        nextEdges.push({ key: `${node.id}->${targetId}`, fromId: node.id, toId: targetId, path });
      }
    }
    setEdges(nextEdges);
  }, [expedition]);

  useLayoutEffect(() => {
    measureEdges();
    const container = mapRef.current;
    let rafId = 0;
    // 舞台缩放由父级 ViewportStage 在 resize 时更新，故延迟一帧再校准一次
    const onResize = (): void => {
      measureEdges();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        measureEdges();
      });
    };
    window.addEventListener('resize', onResize);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('resize', onResize);
    if (!container || typeof ResizeObserver === 'undefined') {
      return () => {
        window.removeEventListener('resize', onResize);
        visualViewport?.removeEventListener('resize', onResize);
        if (rafId) cancelAnimationFrame(rafId);
      };
    }
    const ro = new ResizeObserver(() => measureEdges());
    ro.observe(container);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      visualViewport?.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [measureEdges]);
  const { nextReachableSet, futureReachableSet, previewNodeSet, previewEdgeSet } = useMemo(() => {
    const empty = {
      nextReachableSet: new Set<string>(),
      futureReachableSet: new Set<string>(),
      previewNodeSet: new Set<string>(),
      previewEdgeSet: new Set<string>(),
    };
    if (!expedition) return empty;
    const nodes = expedition.nodes;
    const curId = expedition.currentNodeId;
    const cur = nodes[curId];
    if (!cur) return empty;

    const nextSet = new Set(cur.nextIds);
    const futureSet = new Set<string>();
    const q: string[] = [curId];
    while (q.length > 0) {
      const id = q.shift()!;
      if (futureSet.has(id)) continue;
      futureSet.add(id);
      for (const nextId of nodes[id]?.nextIds ?? []) q.push(nextId);
    }

    const pNodes = new Set<string>();
    const pEdges = new Set<string>();
    if (hoveredNodeId && hoveredNodeId !== curId && futureSet.has(hoveredNodeId)) {
      const revParents = new Map<string, string[]>();
      for (const id of futureSet) {
        for (const nextId of nodes[id]?.nextIds ?? []) {
          if (!futureSet.has(nextId)) continue;
          const list = revParents.get(nextId) ?? [];
          list.push(id);
          revParents.set(nextId, list);
        }
      }
      const toHover = new Set<string>();
      const rq = [hoveredNodeId];
      while (rq.length > 0) {
        const id = rq.shift()!;
        if (toHover.has(id)) continue;
        toHover.add(id);
        for (const pid of revParents.get(id) ?? []) rq.push(pid);
      }
      const fromHover = new Set<string>();
      const fq = [hoveredNodeId];
      while (fq.length > 0) {
        const id = fq.shift()!;
        if (fromHover.has(id)) continue;
        fromHover.add(id);
        for (const nid of nodes[id]?.nextIds ?? []) fq.push(nid);
      }
      for (const id of toHover) pNodes.add(id);
      for (const id of fromHover) pNodes.add(id);
      for (const id of pNodes) {
        for (const nid of nodes[id]?.nextIds ?? []) {
          if ((toHover.has(id) && toHover.has(nid)) || (fromHover.has(id) && fromHover.has(nid))) {
            pEdges.add(`${id}->${nid}`);
          }
        }
      }
    }

    return {
      nextReachableSet: nextSet,
      futureReachableSet: futureSet,
      previewNodeSet: pNodes,
      previewEdgeSet: pEdges,
    };
  }, [expedition, hoveredNodeId]);

  if (!save || !expedition) {
    return (
      <div className="wxmj-scene" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="ink-col ink-center">
          <div className="ink-title-sub">当前没有进行中的秘境</div>
          <VermilionSealButton onClick={() => setScene(SCENE_IDS.sect)}>返回宗门</VermilionSealButton>
        </div>
      </div>
    );
  }

  const tier = expeditionMiasmaTier(store);
  const currentNode = expedition.nodes[expedition.currentNodeId];
  const layers = Array.from(new Set(Object.values(expedition.nodes).map((node) => node.layer))).sort((a, b) => a - b);
  const backpack = expedition.backpack;
  const wardOrbCount = backpack
    .filter((slot) => slot.itemId === 'ward_orb')
    .reduce((sum, slot) => sum + slot.quantity, 0);
  const maxSlots = resolveMaxSlots(expedition.partyOrder.map((id) => save.disciples[id]?.treasureIds ?? []));
  const aliveEntries = expedition.partyOrder
    .map((discipleId, index) => ({ index, disciple: save.disciples[discipleId] as Disciple | undefined }))
    .filter((entry): entry is { index: number; disciple: Disciple } => entry.disciple !== undefined && entry.disciple.status !== 'dead');

  const handleMove = (node: MapNode): void => {
    if (node.id === expedition.currentNodeId) return;
    if (expedition.isPrologueFlashback && !node.unlocked) {
      if (currentNode?.nextIds.includes(node.id)) {
        useGameStore.getState().pushToast('请先使用「破障珠」震散墨障，再行前往', 'warn');
      }
      return;
    }
    // 杀戮尖塔式单向推进：只可前往当前节点直连的前方节点；未直连的前方节点点击可切换路线预览
    if (!currentNode?.nextIds.includes(node.id)) {
      if (futureReachableSet.has(node.id)) {
        setHoveredNodeId((prev) => (prev === node.id ? null : node.id));
      }
      return;
    }
    const commitMove = (): void => {
      const historyBefore = gameBus.getHistory().length;
      moveToNode(node.id);
      const events: GameEvent[] = gameBus.getHistory().slice(historyBefore);
      const foodEvent = events.find((event) => event.type === 'FOOD_CHECK');
      const overflowEvent = events.find((event) => event.type === 'ITEM_ADDED' && (event.data?.overflow as number) > 0);

      // FIFO 入队：先结算扎营分食（food 必须排在古匣/营地/宝肆之前，避免被压底），再节点交互弹窗，最后背包满提示
      // 宝箱改为二选一弹窗（稳妥启匣 / 深探秘匣），由全局 LootPickModal 承接后续拾取
      const enqueue: Exclude<SceneModal, null>[] = [];
      if (foodEvent) {
        enqueue.push({ kind: 'food', starved: foodEvent.label === 'starved', required: foodEvent.value ?? 0 });
      }
      if (node.type === 'camp') {
        const latestCamp = useGameStore.getState().save?.activeExpedition?.nodes[node.id];
        if (!latestCamp?.cleared) enqueue.push({ kind: 'camp' });
      } else if (node.type === 'shop') {
        enqueue.push({ kind: 'shop' });
      } else if (node.type === 'chest') {
        const latestChest = useGameStore.getState().save?.activeExpedition?.nodes[node.id];
        if (!latestChest?.cleared) enqueue.push({ kind: 'chest' });
      }
      if (overflowEvent) {
        enqueue.push({ kind: 'backpackFull', itemId: overflowEvent.label ?? null, overflow: (overflowEvent.data?.overflow as number) ?? 0 });
      }
      if (enqueue.length > 0) setModalQueue((queue) => [...queue, ...enqueue]);
    };
    commitMove();
  };

  const closeModal = (): void => {
    setModalQueue((queue) => queue.slice(1));
  };

  const mapBgSrc = resolveAsset('scene.expedition_map').src;
  const prologueFlashback = Boolean(expedition.isPrologueFlashback);
  const tutorialLinear = Boolean(expedition.isTutorial || expedition.isPrologueFlashback);

  return (
    <div className="wxmj-scene">
      {mapBgSrc && (
        <div className="wxmj-scene-bg is-art-soft">
          <InkAssetImage assetKey="scene.expedition_map" fit="cover" transparent hideLabel />
        </div>
      )}
      <div className="wxmj-scene-body">
        <div className="ink-topbar expedition-topbar">
          <span className="ink-topbar-title expedition-topbar-goal">
            {prologueFlashback
              ? '序章 · 封魔残章（三百年前）'
              : `目标：${formatObjectiveProgress(expedition)}${expedition.objectiveCompleted ? '（已达成）' : ''}`}
          </span>
          <div className="expedition-topbar-miasma">
            <Tooltip
              title={`迷障 ${expedition.miasma}/100 · ${tier.label}`}
              content={tier.effectText}
            >
              <span className={`ink-badge miasma${expedition.miasma >= 46 ? ' danger' : ''}`}>
                {resolveAsset('ui.mist_cloud_badge').src && (
                  <img src={resolveAsset('ui.mist_cloud_badge').src!} alt="" className="ink-mist-icon" draggable={false} />
                )}
                <span>迷障 {expedition.miasma}/100 · {tier.label}</span>
              </span>
            </Tooltip>
            <div style={{ width: 140 }}>
              <BrushProgressBar value={expedition.miasma} max={100} tone="miasma" height={8} />
            </div>
          </div>
          <div className="expedition-topbar-actions">
            <button
              type="button"
              className="ink-btn"
              onClick={useWardOrbNow}
              disabled={wardOrbCount <= 0}
              title="破障珠：迷障 -25"
            >
              破障珠(-25) ×{wardOrbCount}
            </button>
            {!prologueFlashback && (
              <button
                type="button"
                className="ink-btn"
                onClick={() =>
                  requestConfirm({
                    title: '返宗',
                    body: expedition.objectiveCompleted
                      ? '悬赏已达成：返宗不扣道心、保留 100% 经验与悬赏奖励（放弃镇境大妖通关奖励）。'
                      : '未达成悬赏：返宗全队道心 -50 且经验折损至 40%，按 40% 回收未用完补给。',
                    confirmLabel: '决意返宗',
                    cancelLabel: '继续探索',
                    onConfirm: retreatToSect,
                  })
                }
              >
                返宗
              </button>
            )}
            <button type="button" className="ink-btn" onClick={() => setPaused(true)}>
              设置
            </button>
            <BgmControl buttonClassName="ink-btn" popoverPlacement="bottom" />
          </div>
        </div>

        <div
          ref={mapRef}
          className={`ink-map${tutorialLinear ? ' is-tutorial-linear' : ''}`}
          data-miasma-tier={tier.id}
          style={mapBgSrc ? { backgroundImage: `url(${mapBgSrc})` } : undefined}
        >
          <div className="ink-map-scrim" />
          <MiasmaOverlay miasma={expedition.miasma} variant="map" />
          <svg
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1 }}
            aria-hidden="true"
          >
            <defs>
              <marker
                id="ink-map-arrow-next"
                markerWidth="7"
                markerHeight="7"
                refX="5"
                refY="3.5"
                orient="auto"
              >
                <path d="M 0.5 0.7 L 6.4 3.5 L 0.5 6.3 Z" fill="rgba(186, 52, 40, 0.92)" />
              </marker>
              <marker
                id="ink-map-arrow-preview"
                markerWidth="7"
                markerHeight="7"
                refX="5"
                refY="3.5"
                orient="auto"
              >
                <path d="M 0.5 0.7 L 6.4 3.5 L 0.5 6.3 Z" fill="rgba(196, 54, 38, 0.98)" />
              </marker>
            </defs>
            {edges
              .map((edge) => {
                const fromNode = expedition.nodes[edge.fromId];
                const toNode = expedition.nodes[edge.toId];
                const previewed = previewEdgeSet.has(edge.key);
                const traveled = Boolean(fromNode?.visited && toNode?.visited);
                const nextStep = edge.fromId === expedition.currentNodeId;
                const future = futureReachableSet.has(edge.fromId) && futureReachableSet.has(edge.toId);
                const state: MapEdgeState = previewed
                  ? 'previewed'
                  : traveled
                    ? 'traveled'
                    : nextStep
                      ? 'nextStep'
                      : future
                        ? 'future'
                        : 'abandoned';
                return { edge, state };
              })
              .sort((a, b) => MAP_EDGE_RENDER_ORDER[a.state] - MAP_EDGE_RENDER_ORDER[b.state])
              .map(({ edge, state }) => {
                const style = MAP_EDGE_STYLE[state];
                return (
                  <g key={edge.key}>
                    {state !== 'abandoned' && (
                      <path
                        className="ink-map-edge-casing"
                        d={edge.path}
                        fill="none"
                        stroke="rgba(250, 246, 237, 0.9)"
                        strokeWidth={style.strokeWidth + 3.2}
                        strokeLinecap="round"
                      />
                    )}
                    <path
                      className={style.className}
                      d={edge.path}
                      fill="none"
                      stroke={style.stroke}
                      strokeWidth={style.strokeWidth}
                      strokeDasharray={style.strokeDasharray}
                      strokeLinecap="round"
                      markerEnd={style.markerEnd}
                    />
                  </g>
                );
              })}
          </svg>
          {layers.map((layer) => {
            const layerNodes = Object.values(expedition.nodes)
              .filter((node) => node.layer === layer)
              .sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0));
            const isTerminal = layer === 0 || layer === 9;
            return (
              <div key={layer} className={`ink-map-layer${isTerminal ? ' is-terminal' : ''}`}>
                {layerNodes.map((node, idx) => {
                  const isCurrent = node.id === expedition.currentNodeId;
                  const isNext = !isCurrent && nextReachableSet.has(node.id) && (!prologueFlashback || node.unlocked);
                  const isFuture = !isCurrent && !isNext && futureReachableSet.has(node.id);
                  const isAbandoned = !isCurrent && !node.visited && !futureReachableSet.has(node.id);
                  const isPreviewed = previewNodeSet.has(node.id);
                  const className = [
                    'ink-node',
                    isCurrent ? 'current' : '',
                    node.visited && !isCurrent ? 'visited' : '',
                    isNext ? 'reachable' : '',
                    isFuture ? 'future' : '',
                    isAbandoned ? 'abandoned' : '',
                    isPreviewed ? 'previewed' : '',
                    node.type ? `is-${node.type}` : '',
                  ].filter(Boolean).join(' ');
                  const canPreview = isNext || isFuture;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-node-id={node.id}
                      className={className}
                      style={isTerminal || tutorialLinear ? undefined : { gridRow: (node.lane ?? idx) + 1 }}
                      onClick={() => handleMove(node)}
                      onMouseEnter={() => { if (canPreview) setHoveredNodeId(node.id); }}
                      onMouseLeave={() => { setHoveredNodeId((prev) => (prev === node.id ? null : prev)); }}
                      aria-disabled={!isNext}
                    >
                      <span className="ink-node-seal">
                        {prologueFlashback ? (PROLOGUE_NODE_SEAL[node.id] ?? NODE_ICON[node.type]) : NODE_ICON[node.type]}
                      </span>
                      <span className="ink-strong ink-small">
                        {prologueFlashback
                          ? (PROLOGUE_NODE_LABEL[node.id] ?? NODE_LABEL[node.type])
                          : tutorialLinear && node.type === 'elite'
                            ? '试炼首领'
                            : NODE_LABEL[node.type]}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="ink-row expedition-bottom-row">
          <div className="ink-grow">
            <div className="ink-panel">
              <header className="ink-panel-head">
                <span>出征小队（{aliveEntries.length}/4）</span>
              </header>
              <div className="ink-panel-body">
                <div className="ink-party-row">
                  {(() => {
                    const reversedAlive = [...aliveEntries].reverse();
                    return reversedAlive.map(({ index, disciple }, visualIdx) => {
                      const discipleId = expedition.partyOrder[index];
                      return (
                        <div
                          key={discipleId}
                          className={`ink-slot-card filled is-clickable${dragIndex === index ? ' active' : ''}`}
                          draggable
                          onDragStart={() => {
                            dragSuppressRef.current = true;
                            setDragIndex(index);
                          }}
                          onDragEnd={() => {
                            setDragIndex(null);
                            window.setTimeout(() => { dragSuppressRef.current = false; }, 0);
                          }}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            if (dragIndex !== null) swapRoster(dragIndex, index);
                            setDragIndex(null);
                          }}
                          onClick={() => {
                            if (dragSuppressRef.current) {
                              dragSuppressRef.current = false;
                              return;
                            }
                            openDisciplePanel(discipleId);
                          }}
                        >
                          <div className="ink-small">{index + 1} 号位</div>
                          <div className="ink-slot-thumb">
                            <InkAssetImage assetKey={`disciple.${disciple.element}.portrait` as AssetKey} fit="cover" hideLabel />
                          </div>
                          <div className="ink-strong ink-small">{disciple.name}</div>
                          <div className="ink-small ink-slot-line">{spiritRootLabelOf(disciple)}</div>
                          <div className="ink-small ink-slot-line ink-slot-realm">{formatRealmName(disciple.level)}</div>
                          <div className="ink-hpbar" style={{ height: 5 }}>
                            <span style={{ width: `${disciple.maxHp > 0 ? Math.max(0, Math.min(100, (disciple.hp / disciple.maxHp) * 100)) : 0}%` }} />
                          </div>
                          <div className="ink-small">
                            血 {disciple.hp}/{disciple.maxHp}
                          </div>
                          <div className="ink-small" style={{ color: disciple.daoHeart <= -100 ? 'var(--ink-cinnabar)' : 'var(--ink-text-muted)' }}>
                            道心 {disciple.daoHeart}
                          </div>
                          {reversedAlive.length > 1 && (
                            <div className="slot-reorder-row" style={{ marginTop: 2 }}>
                              <button
                                type="button"
                                className="slot-reorder-btn"
                                disabled={visualIdx === 0}
                                aria-label="左移站位"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  if (visualIdx > 0) swapRoster(index, reversedAlive[visualIdx - 1].index);
                                }}
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                className="slot-reorder-btn"
                                disabled={visualIdx === reversedAlive.length - 1}
                                aria-label="右移站位"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  if (visualIdx < reversedAlive.length - 1) swapRoster(index, reversedAlive[visualIdx + 1].index);
                                }}
                              >
                                →
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>
          </div>
          <div className="expedition-backpack-col">
            <div className="ink-panel ink-bag-panel">
              <header className="ink-panel-head">
                <span>行囊（{backpack.length} / {maxSlots}）</span>
              </header>
              <div className="ink-panel-body ink-bag-panel-body">
                <BackpackGrid
                  slots={backpack}
                  maxSlots={maxSlots}
                  interactive
                  onUseWardOrb={useWardOrbNow}
                  miasma={expedition.miasma}
                  onDiscard={(index) => {
                    const slot = backpack[index];
                    if (!slot) return;
                    if (prologueFlashback && slot.itemId === 'ward_orb') {
                      useGameStore.getState().pushToast('序章破障珠不可丢弃，点击即可清障', 'warn');
                      return;
                    }
                    const risky = slot.kind === 'relic' || slot.kind === 'treasure';
                    if (risky) {
                      requestConfirm({
                        title: '舍弃重宝',
                        body: `确定丢弃 ${itemSlotLabel(slot)}？此操作不可撤销。`,
                        confirmLabel: '确认丢弃',
                        cancelLabel: '保留',
                        onConfirm: () => discardSlot(index),
                      });
                      return;
                    }
                    discardSlot(index);
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {modal?.kind === 'camp' && <CampModal onClose={closeModal} />}
      {modal?.kind === 'shop' && <ShopModal onClose={closeModal} />}
      {modal?.kind === 'chest' && <ChestModal onClose={closeModal} />}
      {modal?.kind === 'food' && <FoodCheckModal starved={modal.starved} required={modal.required} onClose={closeModal} />}
      {modal?.kind === 'backpackFull' && (
        <BackpackFullModal itemId={modal.itemId} overflow={modal.overflow} onClose={closeModal} />
      )}
      {bountyPromptOpen && !pendingLoot && <BountyCompleteModal />}
      {/* 奇遇弹窗直接由 activeEventId 驱动（刷新可恢复），并与队列弹窗先后互斥 */}
      {expedition.activeEventId && !pendingLoot && !modal && !bountyPromptOpen && <EventModal />}
      {selectedDiscipleId && <DisciplePanel discipleId={selectedDiscipleId} />}
    </div>
  );
}
