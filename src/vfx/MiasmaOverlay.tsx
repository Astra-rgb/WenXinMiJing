import type { CSSProperties } from 'react';
import { clamp } from '../core/utils/math';
import { getMiasmaTier, type MiasmaTier } from '../modules/expedition/MiasmaSystem';
import { useGameStore } from '../store/useGameStore';

export type MiasmaVariant = 'combat' | 'map';

export interface MiasmaOverlayProps {
  miasma: number;
  variant?: MiasmaVariant;
  className?: string;
}

export interface MiasmaAtmosphere {
  tierId: MiasmaTier['id'];
  moteCount: number;
  intensity: number;
}

const ATMOSPHERE_TABLE: Record<MiasmaTier['id'], MiasmaAtmosphere> = {
  clear: { tierId: 'clear', moteCount: 0, intensity: 0 },
  mist: { tierId: 'mist', moteCount: 0, intensity: 0.25 },
  dense: { tierId: 'dense', moteCount: 8, intensity: 0.55 },
  corrupt: { tierId: 'corrupt', moteCount: 14, intensity: 0.8 },
  abyssal: { tierId: 'abyssal', moteCount: 22, intensity: 1 },
};

const MOTE_TONES: Record<MiasmaTier['id'], readonly string[]> = {
  clear: [],
  mist: [],
  dense: ['cyan', 'violet'],
  corrupt: ['violet', 'cyan'],
  abyssal: ['violet', 'crimson', 'cyan'],
};

/** 解析迷障档位对应的氛围参数（纯函数，超出 0..100 安全钳制） */
export function resolveMiasmaAtmosphere(miasma: number): MiasmaAtmosphere {
  const tier = getMiasmaTier(clamp(miasma, 0, 100));
  return ATMOSPHERE_TABLE[tier.id];
}

/** 当前迷障档位的漂浮灵尘数量（纯函数） */
export function miasmaMoteCount(miasma: number): number {
  return resolveMiasmaAtmosphere(miasma).moteCount;
}

interface MoteSpec {
  id: number;
  tone: string;
  style: CSSProperties;
}

function buildMotes(tierId: MiasmaTier['id'], count: number): MoteSpec[] {
  if (count <= 0) return [];
  const tones = MOTE_TONES[tierId];
  const motes: MoteSpec[] = [];
  for (let index = 0; index < count; index += 1) {
    const tone = tones[(index * 5 + 1) % tones.length];
    const left = (index * 37 + 11) % 100;
    const top = 8 + ((index * 53 + 7) % 84);
    const size = 3 + ((index * 29 + 5) % 5);
    const delay = ((index * 41 + 13) % 90) / 10;
    const duration = 7 + ((index * 17 + 3) % 7);
    const drift = -26 + ((index * 31 + 9) % 53);
    const style = {
      left: `${left}%`,
      top: `${top}%`,
      width: `${size}px`,
      height: `${size}px`,
      '--mote-delay': `${delay}s`,
      '--mote-duration': `${duration}s`,
      '--mote-drift': `${drift}px`,
    } as CSSProperties;
    motes.push({ id: index, tone, style });
  }
  return motes;
}

/** 纯 CSS + 确定性漂浮灵尘的 5 档水墨迷障氛围层（仅作用于背景，不拦截交互） */
export function MiasmaOverlay({ miasma, variant = 'combat', className }: MiasmaOverlayProps): JSX.Element {
  const cutInSimple = useGameStore((state) => state.settings.cutInSimple);
  const atmosphere = resolveMiasmaAtmosphere(miasma);
  const motes = buildMotes(atmosphere.tierId, atmosphere.moteCount);
  const reduced = cutInSimple;
  const style = {
    '--miasma-strength': Math.min(1, Math.max(0.15, miasma / 100)),
    '--miasma-intensity': atmosphere.intensity,
  } as CSSProperties;

  return (
    <div
      className={`ink-miasma is-tier-${atmosphere.tierId} is-variant-${variant}${reduced ? ' is-reduced' : ''}${className ? ` ${className}` : ''}`}
      data-miasma-tier={atmosphere.tierId}
      style={style}
      aria-hidden="true"
    >
      <div className="ink-miasma-wash" />
      <div className="ink-miasma-mist" />
      <div className="ink-miasma-pulse" />
      {motes.length > 0 && (
        <div className="ink-miasma-motes">
          {motes.map((mote) => (
            <span key={mote.id} className={`ink-miasma-mote is-${mote.tone}`} style={mote.style} />
          ))}
        </div>
      )}
    </div>
  );
}
