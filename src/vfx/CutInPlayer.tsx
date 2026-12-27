import { useSyncExternalStore } from 'react';
import { vfxDirector } from './VfxDirector';
import { InkAssetImage } from '../ui/primitives/InkAssetImage';

export interface CutInPlayerProps {
  simple?: boolean;
}

const CUT_IN_SUBTITLES: Record<'enlightened' | 'dusty' | 'broken', string> = {
  enlightened: '道心通明 · 灵台澄澈',
  dusty: '道心蒙尘 · 心魔侵蚀',
  broken: '道心魔化 · 堕入敌阵',
};

/** 道心跨越阈值的 2.8 秒全幅水墨 Cut-in；精简模式下只保留朱砂印 */
export function CutInPlayer({ simple }: CutInPlayerProps): JSX.Element | null {
  const snapshot = useSyncExternalStore(vfxDirector.subscribe, vfxDirector.getSnapshot, vfxDirector.getSnapshot);
  const cutIn = snapshot.cutIn;
  if (!cutIn) return null;
  if (simple) {
    return (
      <div key={cutIn.id} className="ink-cutin" style={{ background: 'transparent' }} aria-hidden="true">
        <div className="ink-cutin-frame" style={{ width: 260, height: 120, display: 'grid', placeItems: 'center' }}>
          <span className="ink-cutin-seal" style={{ position: 'static', transform: 'rotate(-4deg)' }}>
            {cutIn.label}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div key={cutIn.id} className="ink-cutin" aria-live="polite">
      <div className={`ink-cutin-frame is-${cutIn.kind}`}>
        <InkAssetImage assetKey={cutIn.bgAssetKey} fit="cover" transparent hideLabel className="ink-cutin-bg" />
        <InkAssetImage assetKey={cutIn.assetKey} fit="contain" transparent hideLabel className="ink-cutin-char" />
        <div className="ink-cutin-banner">
          <span className="ink-cutin-title">{cutIn.label}</span>
          <span className="ink-cutin-name">{cutIn.unitName}</span>
          <span className="ink-cutin-subtitle">{CUT_IN_SUBTITLES[cutIn.kind]}</span>
        </div>
        <span className="ink-cutin-seal">{cutIn.label}</span>
      </div>
    </div>
  );
}
