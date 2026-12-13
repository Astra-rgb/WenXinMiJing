import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import {
  OBJECTIVE_TEXT,
  foodCheckCountdown,
  itemSlotLabel,
  nextMiasmaTierPreview,
  expeditionMiasmaTier,
  spiritRootLabelOf,
} from '../../store/selectors';
import { gameBus } from '../../core/events/EventBus';
import type { GameEvent, MapNode } from '../../core/types/common.types';
import { MIASMA_PER_NEW_NODE } from '../../core/constants/economy.constants';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { BrushProgressBar } from '../../ui/primitives/BrushProgressBar';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { Tooltip } from '../../ui/primitives/Tooltip';
import { BackpackGrid } from '../../ui/widgets/BackpackGrid';
import { ChestModal } from './modals/ChestModal';
import { CampModal } from './modals/CampModal';
import { ShopModal } from './modals/ShopModal';
import { FoodCheckModal } from './modals/FoodCheckModal';
import { BackpackFullModal } from './modals/BackpackFullModal';
import { SCENE_IDS } from '../../core/constants/scene.constants';

type SceneModal =
  | { kind: 'chest'; spiritStones: number; relicId: string | null; ambush: boolean }
  | { kind: 'camp' }
  | { kind: 'shop' }
  | { kind: 'food'; starved: boolean; required: number }
  | { kind: 'backpackFull'; itemId: string | null; overflow: number }
  | null;

const NODE_ICON: Record<MapNode['type'], string> = {
  start: '宗',
  battle: '⚔',
  elite: '猿',
  chest: '📦',
  camp: '营',
  shop: '店',
};

const NODE_LABEL: Record<MapNode['type'], string> = {
  start: '入山口',
  battle: '战斗',
  elite: '精英·碎石魔猿',
  chest: '宝箱',
  camp: '营地',
  shop: '秘境商店',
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
  const [modal, setModal] = useState<SceneModal>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const expedition = save?.activeExpedition;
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
  const foodCountdown = foodCheckCountdown(store);
  const backpack = expedition.backpack;

  const handleMove = (node: MapNode): void => {
    if (node.visited) return;
    if (!currentNode?.nextIds.includes(node.id) && !node.unlocked) return;
    const historyBefore = gameBus.getHistory().length;
    moveToNode(node.id);
    const events: GameEvent[] = gameBus.getHistory().slice(historyBefore);
    const chestEvent = events.find((event) => event.type === 'CHEST_OPENED');
    const foodEvent = events.find((event) => event.type === 'FOOD_CHECK');
    const overflowEvent = events.find((event) => event.type === 'ITEM_ADDED' && (event.data?.overflow as number) > 0);

    if (node.type === 'chest' && chestEvent) {
      setModal({
        kind: 'chest',
        spiritStones: chestEvent.value ?? 0,
        relicId: (chestEvent.data?.relicId as string | null) ?? null,
        ambush: events.some((event) => event.type === 'ENCOUNTER'),
      });
    } else if (node.type === 'camp') {
      setModal({ kind: 'camp' });
    } else if (node.type === 'shop') {
      setModal({ kind: 'shop' });
    }
    if (foodEvent) {
      setModal({ kind: 'food', starved: foodEvent.label === 'starved', required: foodEvent.value ?? 0 });
    }
    if (overflowEvent) {
      setModal({ kind: 'backpackFull', itemId: overflowEvent.label ?? null, overflow: (overflowEvent.data?.overflow as number) ?? 0 });
    }
  };

  return (
    <div className="wxmj-scene">
      <div className="wxmj-scene-body">
        <div className="ink-topbar">
          <span className="ink-topbar-title">
            目标：{OBJECTIVE_TEXT[expedition.objectiveType]}
            {expedition.objectiveCompleted ? '（已达成）' : ''}
          </span>
          <span className="ink-topbar-spacer" />
          <div className="ink-row" style={{ gap: 8 }}>
            <Tooltip
              title={`迷障 ${expedition.miasma}/100 · ${tier.label}`}
              content={
                <>
                  <div>{tier.effectText}</div>
                  <div style={{ marginTop: 4 }}>
                    下一档阈值：{nextMiasmaTierPreview(expedition.miasma).threshold}，新增节点 +{MIASMA_PER_NEW_NODE}
                  </div>
                  <div>距下次干粮判定 {foodCountdown} 步</div>
                </>
              }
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
            <button type="button" className="ink-btn" onClick={useWardOrbNow} title="破障珠：迷障 -25">
              破障珠(-25) ×{backpack.filter((slot) => slot.itemId === 'ward_orb').reduce((sum, slot) => sum + slot.quantity, 0)}
            </button>
          </div>
          <button
            type="button"
            className="ink-btn"
            onClick={() =>
              requestConfirm({
                title: '撤回宗门',
                body: '撤回将按 40% 回收未用完补给并推进 1 轮，已探进度保留至返程结算。',
                confirmLabel: '确认撤回',
                cancelLabel: '继续探索',
                onConfirm: retreatToSect,
              })
            }
          >
            撤回
          </button>
          <button type="button" className="ink-btn" onClick={() => setPaused(true)}>
            设置
          </button>
        </div>

        <div className="ink-map">
          {layers.map((layer) => (
            <div key={layer} className="ink-map-layer">
              {Object.values(expedition.nodes)
                .filter((node) => node.layer === layer)
                .map((node) => {
                  const isCurrent = node.id === expedition.currentNodeId;
                  const reachable = !node.visited && (currentNode?.nextIds.includes(node.id) || node.unlocked);
                  const visible = node.visited || isCurrent || reachable;
                  const className = `ink-node${isCurrent ? ' current' : ''}${node.visited && !isCurrent ? ' visited' : ''}${reachable ? ' reachable' : ''}${!visible ? ' fog' : ''}`;
                  const content = (
                    <>
                      <span className="ink-node-type">{visible ? NODE_ICON[node.type] : '？'}</span>
                      <span>{visible ? NODE_LABEL[node.type] : '墨雾'}</span>
                      <span className="ink-small">{node.id}</span>
                    </>
                  );
                  if (!visible) {
                    return (
                      <span key={node.id} className={className}>
                        {content}
                      </span>
                    );
                  }
                  return (
                    <Tooltip
                      key={node.id}
                      placement="top"
                      title={NODE_LABEL[node.type]}
                      content={
                        reachable
                          ? `踏入后迷障 +${MIASMA_PER_NEW_NODE} → ${nextMiasmaTierPreview(expedition.miasma).tier.label}；距下次干粮判定 ${foodCountdown} 步`
                          : node.cleared
                            ? '已清理'
                            : '已探路径'
                      }
                    >
                      <button type="button" className={className} onClick={() => handleMove(node)} disabled={!reachable}>
                        {content}
                      </button>
                    </Tooltip>
                  );
                })}
            </div>
          ))}
          <div className="ink-muted" style={{ textAlign: 'center' }}>
            局部战争迷雾：仅显已访节点与相邻可踏节点，悬停可预判迷障与粮食
          </div>
        </div>

        <div className="ink-row" style={{ alignItems: 'flex-start', gap: 14 }}>
          <div className="ink-grow">
            <div className="ink-panel">
              <header className="ink-panel-head">
                <span>{expedition.partyOrder.length} 人小队（拖拽调换 1–4 站位）</span>
              </header>
              <div className="ink-panel-body">
                <div className="ink-party-row">
                  {expedition.partyOrder.map((discipleId, index) => {
                    const disciple = save.disciples[discipleId];
                    if (!disciple) return null;
                    return (
                      <div
                        key={discipleId}
                        className={`ink-slot-card filled${dragIndex === index ? ' active' : ''}`}
                        draggable
                        onDragStart={() => setDragIndex(index)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          if (dragIndex !== null) swapRoster(dragIndex, index);
                          setDragIndex(null);
                        }}
                      >
                        <div className="ink-small">{4 - index} 号位</div>
                        <div className="ink-strong">{disciple.name}</div>
                        <div className="ink-small">
                          {spiritRootLabelOf(disciple)} · Lv.{disciple.level}
                        </div>
                        <div className="ink-small">
                          血 {disciple.hp}/{disciple.maxHp}
                        </div>
                        <div className="ink-small" style={{ color: disciple.daoHeart <= -100 ? '#8f3229' : '#8a8478' }}>
                          道心 {disciple.daoHeart}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          <div className="ink-grow">
            <div className="ink-panel">
              <header className="ink-panel-head">
                <span>行囊（{backpack.length} / 12 格）</span>
                <span className="ink-panel-sub">点击丢弃</span>
              </header>
              <div className="ink-panel-body">
                <BackpackGrid
                  slots={backpack}
                  maxSlots={12}
                  onDiscard={(index) => {
                    const slot = backpack[index];
                    if (!slot) return;
                    const risky = slot.kind === 'relic' || slot.kind === 'treasure';
                    if (risky) {
                      requestConfirm({
                        title: '丢弃高价值物品',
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
                <div className="ink-muted" style={{ marginTop: 6 }}>
                  宝物与法宝各自独立占格；满格时需先取舍（估值见悬停）。
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {modal?.kind === 'chest' && (
        <ChestModal spiritStones={modal.spiritStones} relicId={modal.relicId} ambush={modal.ambush} onClose={() => setModal(null)} />
      )}
      {modal?.kind === 'camp' && <CampModal onClose={() => setModal(null)} />}
      {modal?.kind === 'shop' && <ShopModal onClose={() => setModal(null)} />}
      {modal?.kind === 'food' && <FoodCheckModal starved={modal.starved} required={modal.required} onClose={() => setModal(null)} />}
      {modal?.kind === 'backpackFull' && (
        <BackpackFullModal itemId={modal.itemId} overflow={modal.overflow} onClose={() => setModal(null)} />
      )}
    </div>
  );
}
