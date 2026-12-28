import { useGameStore } from '../../store/useGameStore';
import { XuanPanel } from '../../ui/primitives/XuanPanel';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { InkAssetImage } from '../../ui/primitives/InkAssetImage';

/** 统一二次确认：外门置业、遁走、撤回、丢弃高价值物品、新开宗门覆盖存档 */
export function ConfirmDialog(): JSX.Element | null {
  const confirm = useGameStore((state) => state.confirm);
  const resolveConfirm = useGameStore((state) => state.resolveConfirm);
  if (!confirm) return null;
  return (
    <div className="ink-modal-mask">
      <div className="ink-modal narrow">
        {confirm.bannerKey ? (
          <div className="settlement-banner">
            <InkAssetImage assetKey={confirm.bannerKey} fit="cover" transparent hideLabel />
            <div className="settlement-banner-title">
              <span className="settlement-banner-main">{confirm.title}</span>
            </div>
            <button type="button" className="ink-close settlement-banner-close" onClick={() => resolveConfirm(false)} aria-label="取消">
              ×
            </button>
          </div>
        ) : (
          <header className="ink-modal-head">
            <span>{confirm.title}</span>
            <button type="button" className="ink-close" onClick={() => resolveConfirm(false)} aria-label="取消">
              ×
            </button>
          </header>
        )}
        <div className="ink-modal-body">
          <XuanPanel>
            <div className="ink-muted" style={{ lineHeight: 1.8 }}>{confirm.body}</div>
          </XuanPanel>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            <button type="button" className="ink-btn" onClick={() => resolveConfirm(false)}>
              {confirm.cancelLabel}
            </button>
            <VermilionSealButton onClick={() => resolveConfirm(true)}>{confirm.confirmLabel}</VermilionSealButton>
          </div>
        </div>
      </div>
    </div>
  );
}
