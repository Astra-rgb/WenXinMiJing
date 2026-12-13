import { resolveAsset } from '../../data/manifests/assetRegistry';

export interface ApOrbsProps {
  ap: number;
  maxAp: number;
  pending?: number;
}

/** 水墨 AP 灵气圆珠：接入 UI-04 充盈玉珠与空心墨环珠，预扣为朱砂脉冲 */
export function ApOrbs({ ap, maxAp, pending = 0 }: ApOrbsProps): JSX.Element {
  const total = Math.max(maxAp, ap, 1);
  const filledSrc = resolveAsset('ui.ap_bead_filled').src;
  const emptySrc = resolveAsset('ui.ap_bead_empty').src;

  return (
    <span className="ink-ap-row" aria-label={`AP ${ap}/${total}`}>
      {Array.from({ length: total }, (_, index) => {
        const spent = index >= ap;
        const flashing = pending > 0 && index >= ap - pending && index < ap;
        const src = spent ? emptySrc : filledSrc;
        return src ? (
          <span key={index} className={`ink-ap-bead${spent ? ' spent' : ''}${flashing ? ' flash' : ''}`}>
            <img src={src} alt="" draggable={false} />
          </span>
        ) : (
          <span key={index} className={`ink-ap-orb${spent ? ' spent' : ''}${flashing ? ' flash' : ''}`} />
        );
      })}
    </span>
  );
}
