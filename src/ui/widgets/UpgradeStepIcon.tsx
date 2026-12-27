import type { AssetKey } from '../../core/types/asset.types';
import { resolveAsset } from '../../data/manifests/assetRegistry';

export type UpgradeStepState = 'done' | 'next' | 'locked';

export interface UpgradeStepIconProps {
  state: UpgradeStepState;
}

const STATE_ASSET_KEY: Record<UpgradeStepState, AssetKey> = {
  done: 'ui.upgrade_done',
  next: 'ui.upgrade_next',
  locked: 'ui.upgrade_locked',
};

/** 升阶玉简状态图标：区分已升级 / 待升级 / 未解锁三种专属国风徽章 */
export function UpgradeStepIcon({ state }: UpgradeStepIconProps): JSX.Element {
  const src = resolveAsset(STATE_ASSET_KEY[state]).src;
  if (src) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        className={`ink-upgrade-icon is-${state}`}
        draggable={false}
      />
    );
  }

  if (state === 'done') {
    return (
      <svg viewBox="0 0 28 28" className="ink-upgrade-svg" aria-hidden="true">
        <circle cx="14" cy="14" r="10.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
        <path d="M9.5 14.3 L12.7 17.5 L18.8 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (state === 'next') {
    return (
      <svg viewBox="0 0 28 28" className="ink-upgrade-svg" aria-hidden="true">
        <circle cx="14" cy="14" r="10.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
        <path d="M9 15.5 L14 10 L19 15.5 M14 10.5 V19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 28 28" className="ink-upgrade-svg" aria-hidden="true">
      <rect x="7.5" y="13" width="13" height="9" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.5 13 V10 A3.5 3.5 0 0 1 17.5 10 V13" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
