import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { RELIC_VALUES } from '../../core/constants/economy.constants';
import { TIER_LABELS } from '../../core/constants/taxonomy.constants';
import type { AssetKey } from '../../core/types/asset.types';
import type { QualityTier } from '../../core/types/common.types';
import { ITEMS } from '../../data/tables/items.table';
import { TREASURES } from '../../data/tables/treasures.table';
import { describeTreasure } from '../../data/treasurePresenter';
import { getItemAssetKey, getTreasureAssetKey } from '../../data/manifests/assetRegistry';
import { resolveMaxSlots } from '../../modules/items/BackpackManager';
import { itemSlotLabel } from '../../store/selectors';
import type { PendingLootItem } from '../../store/slices/combat.slice';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { BackpackGrid } from '../../ui/widgets/BackpackGrid';

const isTestEnv = import.meta.env.MODE === 'test';
const CHEST_BURST_MS = 420;
const CHEST_BURST_SIMPLE_MS = 120;

interface LootMeta {
  name: string;
  iconKey: AssetKey | null;
  tierLabel: string;
  tier: QualityTier | null;
  detail: string;
}

function lootMetaOf(item: PendingLootItem): LootMeta {
  if (item.kind === 'treasure') {
    const treasure = TREASURES[item.itemId];
    if (treasure) {
      const presentation = describeTreasure(treasure);
      return {
        name: treasure.name,
        iconKey: getTreasureAssetKey(item.itemId),
        tierLabel: `法宝 · ${TIER_LABELS[treasure.tier]}`,
        tier: treasure.tier,
        detail: presentation.summary,
      };
    }
    return {
      name: item.itemId,
      iconKey: getTreasureAssetKey(item.itemId),
      tierLabel: '法宝',
      tier: null,
      detail: '特殊宗门法宝',
    };
  }
  const relic = ITEMS[item.itemId];
  const value = RELIC_VALUES[item.itemId] ?? relic?.refundValue ?? 0;
  return {
    name: relic?.name ?? item.itemId,
    iconKey: getItemAssetKey(item.itemId),
    tierLabel: '宝物',
    tier: null,
    detail: `返程估值 ${value} 灵石`,
  };
}

/** 朱砂主按钮与右上角 × 共用的「纳囊启程」确认：先自动领取全部待拾取，满包则阻断关闭并提示 */
export function confirmClosePendingLoot(): void {
  const state = useGameStore.getState();
  const hasPendingNow = state.pendingLoot?.items.some((item) => item.status === 'pending') ?? false;
  if (!hasPendingNow) {
    state.closePendingLoot();
    return;
  }
  state.claimAllPendingLoot();
  const after = useGameStore.getState();
  const stillPending = after.pendingLoot?.items.some((item) => item.status === 'pending') ?? false;
  if (!stillPending) after.closePendingLoot();
  else after.pushToast('行囊已满，请先丢弃旧物或手动舍弃多余战利品', 'warn');
}

/** 全局战利品拾取/丢弃弹窗：普通战掉落与宝箱交互开箱（闭箱点击→开箱灵光→弹性蹦出）统一在此承接 */
export function LootPickModal(): JSX.Element | null {
  const pending = useGameStore((state) => state.pendingLoot);
  const save = useGameStore((state) => state.save);
  const cutInSimple = useGameStore((state) => state.settings.cutInSimple);
  const claimPendingLoot = useGameStore((state) => state.claimPendingLoot);
  const discardPendingLoot = useGameStore((state) => state.discardPendingLoot);
  const claimAllPendingLoot = useGameStore((state) => state.claimAllPendingLoot);
  const discardSlot = useGameStore((state) => state.discardSlot);
  const requestConfirm = useGameStore((state) => state.requestConfirm);

  const [chestStage, setChestStage] = useState<'sealed' | 'opening' | 'revealed'>('revealed');
  const openTimerRef = useRef<number | null>(null);
  // 稳定批次键：同一宝箱批次内领取/丢弃不重置 chestStage（避免重复播放开箱动画）
  const pendingOpenId = pending ? (pending.openId ?? `${pending.source}:${pending.title}:${pending.spiritStones}`) : null;
  const pendingSource = pending?.source ?? null;

  useEffect(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (pendingSource === 'chest' && !isTestEnv) {
      setChestStage('sealed');
    } else {
      setChestStage('revealed');
    }
  }, [pendingOpenId, pendingSource]);

  useEffect(() => () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  if (!pending) return null;

  const isInteractiveChest = pending.source === 'chest' && !isTestEnv;

  const handleOpenChest = (): void => {
    if (chestStage !== 'sealed') return;
    setChestStage('opening');
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      setChestStage('revealed');
    }, cutInSimple ? CHEST_BURST_SIMPLE_MS : CHEST_BURST_MS);
  };

  if (isInteractiveChest && chestStage !== 'revealed') {
    return (
      <div className="ink-modal-mask loot-pick-mask">
        <div className="chest-interactive-stage">
          <button
            type="button"
            className={`chest-interactive-btn is-${chestStage}`}
            onClick={handleOpenChest}
            disabled={chestStage === 'opening'}
            aria-label="点击启封古匣"
          >
            <span className="chest-burst-glow" aria-hidden="true" />
            <span className="chest-art-closed">
              <InkAssetImage assetKey="ui.chest_closed" fit="contain" transparent hideLabel />
            </span>
            <span className="chest-tap-hint">
              {chestStage === 'opening' ? '古匣开启中…' : '点击启封古匣'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  const expedition = save?.activeExpedition ?? null;
  const backpack = expedition?.backpack ?? [];
  const maxSlots = expedition
    ? resolveMaxSlots(expedition.partyOrder.map((id) => save?.disciples[id]?.treasureIds ?? []))
    : 12;
  const hasPending = pending.items.some((item) => item.status === 'pending');
  const bagFull = hasPending && backpack.length >= maxSlots;
  const stepDaoHeartChange = typeof pending.stepDaoHeartChange === 'number' && pending.stepDaoHeartChange < 0
    ? pending.stepDaoHeartChange
    : null;
  const netDaoHeartChange = typeof pending.daoHeartChange === 'number'
    ? pending.daoHeartChange + (stepDaoHeartChange ?? 0)
    : null;

  const handleDiscardSlot = (slotIndex: number): void => {
    const slot = backpack[slotIndex];
    if (!slot) return;
    const risky = slot.kind === 'relic' || slot.kind === 'treasure';
    if (risky) {
      requestConfirm({
        title: '舍弃重宝',
        body: `确定丢弃 ${itemSlotLabel(slot)} 以腾出格位？此操作不可撤销。`,
        confirmLabel: '确认丢弃',
        cancelLabel: '保留',
        onConfirm: () => discardSlot(slotIndex),
      });
      return;
    }
    discardSlot(slotIndex);
  };

  return (
    <div className="ink-modal-mask loot-pick-mask">
      <div className={`ink-modal loot-pick-modal${isInteractiveChest ? ' is-chest-revealed' : ''}`}>
        <header className="ink-modal-head">
          <span>{pending.title}</span>
          <button type="button" className="ink-close" onClick={confirmClosePendingLoot} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body loot-pick-body">
          {isInteractiveChest && (
            <div className="chest-revealed-hero" aria-hidden="true">
              <span className="chest-burst-glow is-lingering" />
              <span className="chest-art-open">
                <InkAssetImage assetKey="ui.chest_open" fit="contain" transparent hideLabel />
              </span>
            </div>
          )}

          <div
            className={`loot-pick-reward-row${isInteractiveChest ? ' chest-loot-pop' : ''}`}
            style={isInteractiveChest ? ({ '--pop-delay': '40ms' } as CSSProperties) : undefined}
          >
            {pending.spiritStones > 0 && (
              <span className="loot-pick-reward">
                <InkAssetImage assetKey="icon.item.spirit_stone" size="xs" transparent hideLabel />
                灵石 <strong>+{pending.spiritStones}</strong>
              </span>
            )}
            {typeof pending.daoHeartChange === 'number' && (pending.daoHeartChange !== 0 || stepDaoHeartChange !== null) && (
              stepDaoHeartChange !== null && netDaoHeartChange !== null ? (
                <span className={`loot-pick-reward${netDaoHeartChange < 0 ? ' is-negative' : ''}`}>
                  古匣道心{' '}
                  <strong>
                    {pending.daoHeartChange > 0 ? '+' : ''}
                    {pending.daoHeartChange}
                  </strong>
                  （行路迷障 <strong>{stepDaoHeartChange}</strong>，净{' '}
                  <strong>
                    {netDaoHeartChange > 0 ? '+' : ''}
                    {netDaoHeartChange}
                  </strong>
                  ）
                </span>
              ) : (
                <span className={`loot-pick-reward${pending.daoHeartChange < 0 ? ' is-negative' : ''}`}>
                  全队道心{' '}
                  <strong>
                    {pending.daoHeartChange > 0 ? '+' : ''}
                    {pending.daoHeartChange}
                  </strong>
                </span>
              )
            )}
            {pending.ambush && <span className="loot-pick-ambush">匣中暗藏伏击，收好战利品后迎战</span>}
          </div>

          {pending.items.length > 0 && (
            <div className="loot-pick-list">
              {pending.items.map((item, idx) => {
                const meta = lootMetaOf(item);
                return (
                  <div
                    key={item.key}
                    className={`loot-pick-card is-${item.status}${isInteractiveChest ? ' chest-loot-pop' : ''}`}
                    style={isInteractiveChest ? ({ '--pop-delay': `${120 + idx * 90}ms` } as CSSProperties) : undefined}
                  >
                    <div className={`loot-pick-icon${meta.tier ? ` tier-${meta.tier}` : ''}`}>
                      {meta.iconKey && (
                        <InkAssetImage assetKey={meta.iconKey} fit="contain" transparent hideLabel className="loot-pick-icon-art" />
                      )}
                    </div>
                    <div className="loot-pick-info">
                      <div className="loot-pick-name-row">
                        <span className="loot-pick-name">{meta.name}</span>
                        <span className={`loot-pick-tier${meta.tier ? ` tier-${meta.tier}` : ''}`}>{meta.tierLabel}</span>
                      </div>
                      <div className="loot-pick-detail">{meta.detail}</div>
                    </div>
                    <div className="loot-pick-actions">
                      {item.status === 'pending' && (
                        <>
                          <VermilionSealButton size="sm" onClick={() => claimPendingLoot(item.key)}>
                            收入行囊
                          </VermilionSealButton>
                          <button
                            type="button"
                            className="ink-btn loot-pick-discard-btn"
                            onClick={() => discardPendingLoot(item.key)}
                          >
                            丢弃
                          </button>
                        </>
                      )}
                      {item.status === 'claimed' && <span className="loot-pick-stamp is-claimed">已收入行囊</span>}
                      {item.status === 'discarded' && <span className="loot-pick-stamp is-discarded">已丢弃</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {bagFull && (
            <div className="loot-pick-bag-strip">
              <div className="loot-pick-bag-head">
                <span>行囊已满（{backpack.length}/{maxSlots}）</span>
                <span className="ink-muted">点击丢弃旧物腾格</span>
              </div>
              <BackpackGrid
                slots={backpack}
                maxSlots={maxSlots}
                interactive
                onDiscard={handleDiscardSlot}
              />
            </div>
          )}

          <footer className="loot-pick-footer">
            <div className="loot-pick-footer-left">
              <span className="loot-pick-capacity">行囊 {backpack.length}/{maxSlots}</span>
              {pending.items.length > 0 && (
                <button type="button" className="ink-btn" onClick={claimAllPendingLoot} disabled={!hasPending}>
                  悉数纳囊
                </button>
              )}
            </div>
            <VermilionSealButton onClick={confirmClosePendingLoot}>
              {pending.ambush ? '迎战伏击' : '纳囊启程'}
            </VermilionSealButton>
          </footer>
        </div>
      </div>
    </div>
  );
}
