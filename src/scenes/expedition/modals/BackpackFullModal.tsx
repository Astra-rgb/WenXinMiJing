import { useGameStore } from '../../../store/useGameStore';
import { RELIC_VALUES } from '../../../core/constants/economy.constants';
import { ITEMS } from '../../../data/tables/items.table';
import { TREASURES, TREASURE_SHOP_PRICES } from '../../../data/tables/treasures.table';
import { XuanPanel } from '../../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

export interface BackpackFullModalProps {
  itemId: string | null;
  overflow: number;
  onClose: () => void;
}

function valueOf(itemId: string): number {
  const item = ITEMS[itemId];
  if (item) return item.kind === 'relic' ? item.refundValue : Math.round(item.price * 0.4);
  const treasure = TREASURES[itemId];
  if (treasure) return TREASURE_SHOP_PRICES[treasure.tier];
  return RELIC_VALUES[itemId] ?? 0;
}

/** 行囊满格取舍：对比单格估值后丢弃，宝物/法宝需二次确认 */
export function BackpackFullModal({ itemId, overflow, onClose }: BackpackFullModalProps): JSX.Element {
  const save = useGameStore((state) => state.save);
  const discardSlot = useGameStore((state) => state.discardSlot);
  const requestConfirm = useGameStore((state) => state.requestConfirm);
  const backpack = save?.activeExpedition?.backpack ?? [];

  return (
    <div className="ink-modal-mask">
      <div className="ink-modal">
        <header className="ink-modal-head">
          <span>行囊已满</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body ink-col">
          <XuanPanel title="取舍">
            <div className="ink-muted">
              {itemId ? `${ITEMS[itemId]?.name ?? TREASURES[itemId]?.name ?? itemId} 还有 ${overflow} 件装不下。` : '行囊格数不足。'}
              请对比单格估值后丢弃低价值物品。
            </div>
          </XuanPanel>
          <div className="ink-row wrap" style={{ gap: 8 }}>
            {backpack.map((slot, index) => {
              const name = ITEMS[slot.itemId]?.name ?? TREASURES[slot.itemId]?.name ?? slot.itemId;
              const value = valueOf(slot.itemId) * slot.quantity;
              const risky = slot.kind === 'relic' || slot.kind === 'treasure';
              return (
                <button
                  key={`${slot.itemId}-${index}`}
                  type="button"
                  className="ink-btn"
                  onClick={() => {
                    if (risky) {
                      requestConfirm({
                        title: '丢弃高价值物品',
                        body: `确定丢弃 ${name} ×${slot.quantity}（估值 ${value} 灵石）？此操作不可撤销。`,
                        confirmLabel: '确认丢弃',
                        cancelLabel: '保留',
                        onConfirm: () => {
                          discardSlot(index);
                          onClose();
                        },
                      });
                      return;
                    }
                    discardSlot(index);
                    onClose();
                  }}
                >
                  {name} ×{slot.quantity} · 估值 {value}
                </button>
              );
            })}
            {backpack.length === 0 && <span className="ink-muted">行囊已空</span>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <VermilionSealButton ghost onClick={onClose}>
              暂不处理
            </VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
