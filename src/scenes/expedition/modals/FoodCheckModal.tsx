import { FOOD_PER_DISCIPLE_PER_CHECK } from '../../../core/constants/economy.constants';
import { XuanPanel } from '../../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

export interface FoodCheckModalProps {
  starved: boolean;
  required: number;
  onClose: () => void;
}

/** 每 4 个新节点一次食物判定：吃饱回血回道心，断粮全队受罚 */
export function FoodCheckModal({ starved, required, onClose }: FoodCheckModalProps): JSX.Element {
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        <header className="ink-modal-head">
          <span>扎营分食</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body">
          <XuanPanel title={starved ? '断粮' : '分粮'}>
            <div className="ink-kv">
              <span>需求</span>
              <strong>每名存活弟子 {FOOD_PER_DISCIPLE_PER_CHECK} 份（共 {required} 份）</strong>
              <span>结果</span>
              <strong style={{ color: starved ? 'var(--state-danger)' : 'var(--state-success)' }}>
                {starved ? '断粮困顿：全队道心 -30、生命 -20%' : '粮草充沛：全队道心 +15、生命 +15%'}
              </strong>
            </div>
          </XuanPanel>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <VermilionSealButton onClick={onClose}>继续</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
