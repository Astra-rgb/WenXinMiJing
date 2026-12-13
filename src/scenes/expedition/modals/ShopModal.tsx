import { useGameStore } from '../../../store/useGameStore';
import { TREASURE_LIST, TREASURE_SHOP_PRICES } from '../../../data/tables/treasures.table';
import { TIER_LABELS } from '../../../core/constants/taxonomy.constants';
import { XuanPanel } from '../../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

/** 秘境商店：可用宗门总灵石 + 本趟已获灵石购买法宝，直接入行囊 */
export function ShopModal({ onClose }: { onClose: () => void }): JSX.Element {
  const save = useGameStore((state) => state.save);
  const buyTreasure = useGameStore((state) => state.buyTreasure);
  const expedition = save?.activeExpedition;
  const budget = (save?.spiritStones ?? 0) + (expedition?.earnedSpiritStones ?? 0);

  return (
    <div className="ink-modal-mask">
      <div className="ink-modal">
        <header className="ink-modal-head">
          <span>秘境商店</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body ink-col">
          <XuanPanel title="可用灵石">
            <div className="ink-kv">
              <span>宗门</span>
              <strong>{(save?.spiritStones ?? 0).toLocaleString()}</strong>
              <span>本趟已获</span>
              <strong>{expedition?.earnedSpiritStones ?? 0}</strong>
              <span>合计</span>
              <strong>{budget.toLocaleString()}</strong>
            </div>
          </XuanPanel>
          <div className="ink-row wrap" style={{ gap: 8 }}>
            {TREASURE_LIST.map((treasure) => {
              const price = TREASURE_SHOP_PRICES[treasure.tier];
              return (
                <button
                  key={treasure.id}
                  type="button"
                  className="ink-btn"
                  disabled={budget < price}
                  onClick={() => buyTreasure(treasure.id)}
                  title={`${treasure.name} · ${TIER_LABELS[treasure.tier]}`}
                >
                  {treasure.name} · {TIER_LABELS[treasure.tier]} · {price}
                </button>
              );
            })}
          </div>
          <div className="ink-muted">行囊满格时需先丢弃物品；法宝入行囊后返程前不可装备。</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <VermilionSealButton onClick={onClose}>离开商店</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
