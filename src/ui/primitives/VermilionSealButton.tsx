import type { CSSProperties, ReactNode } from 'react';
import { resolveAsset } from '../../data/manifests/assetRegistry';

export interface VermilionSealButtonProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  ghost?: boolean;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

/** 朱砂篆刻印章按钮：接入 UI-05 朱砂印章贴图与 UI-06 素绢次级底板 */
export function VermilionSealButton({
  children,
  onClick,
  disabled,
  ghost,
  title,
  className,
  style,
}: VermilionSealButtonProps): JSX.Element {
  const sealArt = !ghost ? resolveAsset('ui.btn_seal_vermilion').src : resolveAsset('ui.btn_silk_secondary').src;
  return (
    <button
      type="button"
      className={`ink-seal${ghost ? ' ink-seal-ghost' : ''}${sealArt ? ' has-art' : ''}${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={style}
    >
      <span className="ink-seal-text">{children}</span>
    </button>
  );
}
