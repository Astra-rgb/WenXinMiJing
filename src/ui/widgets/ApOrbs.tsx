export interface ApOrbsProps {
  ap: number;
  maxAp: number;
  pending?: number;
}

/** 行动点玉珠：纯 CSS 高对比朱砂/鎏金实心玉珠，预扣态跃动高光，已耗态极淡空心墨环 */
export function ApOrbs({ ap, maxAp, pending = 0 }: ApOrbsProps): JSX.Element {
  const total = Math.max(maxAp, ap, 1);

  return (
    <span className="ink-ap-row" aria-label={`AP ${ap}/${total}`}>
      {Array.from({ length: total }, (_, index) => {
        const spent = index >= ap;
        const flashing = pending > 0 && index >= ap - pending && index < ap;
        return (
          <span
            key={index}
            className={`ink-ap-orb${spent ? ' spent' : ''}${flashing ? ' flash' : ''}`}
            aria-hidden="true"
          />
        );
      })}
      <span className={`ink-ap-count${pending > 0 ? ' is-pending' : ''}`}>{ap}/{total}</span>
    </span>
  );
}
