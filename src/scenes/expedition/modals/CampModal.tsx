import { CAMP_DAO_HEART, CAMP_HEAL_RATIO } from '../../../core/constants/economy.constants';
import { XuanPanel } from '../../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../../ui/primitives/VermilionSealButton';

/** 营地：每处限用 1 次，全队回复 30% 生命与 +35 道心 */
export function CampModal({ onClose }: { onClose: () => void }): JSX.Element {
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        <header className="ink-modal-head">
          <span>荒野营地</span>
          <button type="button" className="ink-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="ink-modal-body">
          <XuanPanel title="休整">
            <div className="ink-kv">
              <span>生命</span>
              <strong>全队回复 {Math.round(CAMP_HEAL_RATIO * 100)}%</strong>
              <span>道心</span>
              <strong>全队 +{CAMP_DAO_HEART}</strong>
              <span>次数</span>
              <strong>每处营地限 1 次</strong>
            </div>
          </XuanPanel>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <VermilionSealButton onClick={onClose}>继续赶路</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
