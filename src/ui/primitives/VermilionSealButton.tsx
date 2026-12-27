import type { CSSProperties, ReactNode } from 'react';
import { resolveAsset } from '../../data/manifests/assetRegistry';

export interface VermilionSealButtonProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  ghost?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  title?: string;
  className?: string;
  style?: CSSProperties;
}

/** 朱砂篆刻印章按钮：5 语义矩阵（primary/secondary/danger）+ 3 尺寸，不传时保持既有外观 */
export function VermilionSealButton({
  children,
  onClick,
  disabled,
  ghost,
  variant,
  size,
  title,
  className,
  style,
}: VermilionSealButtonProps): JSX.Element {
  const resolvedVariant = variant ?? (ghost ? 'secondary' : 'primary');
  const resolvedSize = size ?? (resolvedVariant === 'primary' ? 'lg' : 'md');
  const sealArt = resolvedVariant === 'secondary'
    ? resolveAsset('ui.btn_silk_secondary').src
    : resolveAsset('ui.btn_seal_vermilion').src;
  const variantClass = resolvedVariant === 'secondary' ? ' ink-seal-ghost' : resolvedVariant === 'danger' ? ' ink-seal-danger' : '';
  const sizeClass = resolvedSize === 'sm' || resolvedSize === 'md' ? ` is-${resolvedSize}` : '';
  return (
    <button
      type="button"
      className={`ink-seal${variantClass}${sizeClass}${sealArt ? ' has-art' : ''}${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={style}
    >
      <span className="ink-seal-text">{children}</span>
    </button>
  );
}
