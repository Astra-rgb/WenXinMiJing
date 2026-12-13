import { useSyncExternalStore } from 'react';
import { vfxDirector } from './VfxDirector';
import { InkAssetImage } from '../ui/primitives/InkAssetImage';

export interface CutInPlayerProps {
  simple?: boolean;
}

/** 道心跨越阈值的 1.2 秒水墨 Cut-in；精简模式下只保留朱砂印 */
export function CutInPlayer({ simple }: CutInPlayerProps): JSX.Element | null {
  const snapshot = useSyncExternalStore(vfxDirector.subscribe, vfxDirector.getSnapshot, vfxDirector.getSnapshot);
  const cutIn = snapshot.cutIn;
  if (!cutIn) return null;
  if (simple) {
    return (
      <div className="ink-cutin" style={{ background: 'transparent' }} aria-hidden="true">
        <div className="ink-cutin-frame" style={{ width: 260, height: 120, display: 'grid', placeItems: 'center' }}>
          <span className="ink-cutin-seal" style={{ position: 'static', transform: 'rotate(-4deg)' }}>
            {cutIn.label}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="ink-cutin" aria-live="polite">
      <div className="ink-cutin-frame">
        <InkAssetImage assetKey={cutIn.assetKey} style={{ aspectRatio: '16 / 9' }} />
        <span className="ink-cutin-seal">{cutIn.label}</span>
        <div className="ink-row" style={{ padding: '8px 12px', justifyContent: 'space-between' }}>
          <span className="ink-strong">{cutIn.unitName}</span>
          <span className="ink-muted">道心剧变</span>
        </div>
      </div>
    </div>
  );
}
