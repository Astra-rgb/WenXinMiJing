import { RELIC_VALUES } from '../../../core/constants/economy.constants';
import { ITEMS } from '../../../data/tables/items.table';
import { XuanPanel } from '../../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

export interface ChestModalProps {
  spiritStones: number;
  relicId: string | null;
  ambush: boolean;
  onClose: () => void;
}

/** 宝箱事件：灵石与宝物独立占格，伏击则直接进入战斗 */
export function ChestModal({ spiritStones, relicId, ambush, onClose }: ChestModalProps): JSX.Element {
  const relicName = relicId ? ITEMS[relicId]?.name ?? relicId : null;
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        <header className="ink-modal-head">
          <span>开启宝箱</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body">
          <XuanPanel title="所得">
            <div className="ink-kv">
              <span>灵石</span>
              <strong>+{spiritStones}</strong>
              <span>宝物</span>
              <strong>{relicName ? `${relicName}（估值 ${RELIC_VALUES[relicId ?? ''] ?? 0}）` : '空箱'}</strong>
              <span>队伍状态</span>
              <strong>道心 +10</strong>
            </div>
            {ambush && <div className="ink-muted" style={{ color: '#8f3229', marginTop: 8 }}>箱中藏有伏击，立刻接战。</div>}
          </XuanPanel>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <VermilionSealButton onClick={onClose}>{ambush ? '迎战' : '收下'}</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
