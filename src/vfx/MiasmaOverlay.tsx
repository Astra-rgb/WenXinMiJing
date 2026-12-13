import type { CSSProperties } from 'react';
import { miasmaInkStrength } from './VfxDirector';

export interface MiasmaOverlayProps {
  miasma: number;
  className?: string;
}

/** 四周随迷障动态浸润的焦墨暗角框景 */
export function MiasmaOverlay({ miasma, className }: MiasmaOverlayProps): JSX.Element {
  const style = { '--miasma-strength': miasmaInkStrength(miasma) } as CSSProperties;
  return <div className={`ink-miasma${className ? ` ${className}` : ''}`} style={style} aria-hidden="true" />;
}
