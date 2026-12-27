import type { ElementType } from '../../core/types/common.types';

export type StatIconKind = 'hp' | 'atk' | 'crit' | 'hit' | 'evasion' | 'speed' | 'deathDoorResist';

const ELEMENT_STROKE: Record<ElementType, string> = {
  metal: '#7c5c16',
  wood: '#2f5d36',
  water: '#234f6b',
  fire: '#9e3b32',
  earth: '#5c4229',
};

/** 五行古风双色矢量徽标 */
export function ElementIcon({ element, size = 16 }: { element: ElementType; size?: number }): JSX.Element {
  const color = ELEMENT_STROKE[element];
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={`ink-attr-svg el-${element}`}
      aria-hidden="true"
    >
      {element === 'metal' ? (
        <>
          <polygon
            points="10,2.6 15.6,7.8 14,16.2 10,17.8 6,16.2 4.4,7.8"
            fill={color}
            fillOpacity="0.2"
            stroke={color}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M10 2.6 V17.8 M4.6 8.2 H15.4 M7 7.6 L10 17.4 L13 7.6"
            fill="none"
            stroke={color}
            strokeOpacity="0.72"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
        </>
      ) : element === 'wood' ? (
        <>
          <path
            d="M4.5 15.5 C6.5 9.5 10.5 6 15.8 4.2 C15.2 9.8 11.8 13.8 5.8 14.5"
            fill={color}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M4.5 15.5 L12.5 7.5" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : element === 'water' ? (
        <>
          <path
            d="M10 3.2 C12.8 6.8 14.8 9.4 14.8 12.2 A4.8 4.8 0 0 1 5.2 12.2 C5.2 9.4 7.2 6.8 10 3.2 Z"
            fill={color}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path d="M7.5 12.6 Q10 14.5 12.5 12.6" fill="none" stroke={color} strokeWidth="1.3" strokeLinecap="round" />
        </>
      ) : element === 'fire' ? (
        <path
          d="M10.5 3 C13.2 6 15 8.8 15 11.8 A5 5 0 0 1 5 11.8 C5 9.2 6.6 7.2 8.2 5.4 C8.2 7.5 9.4 8.2 10 7.2 C10.4 6 10.4 4.5 10.5 3 Z"
          fill={color}
          fillOpacity="0.2"
          stroke={color}
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <path
            d="M3.2 15.2 L8 6.5 L11.5 11.8 L14 8.2 L16.8 15.2 Z"
            fill={color}
            fillOpacity="0.2"
            stroke={color}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path d="M3 15.5 H17" stroke={color} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

const STAT_STROKE: Record<StatIconKind, string> = {
  hp: '#a63a31',
  atk: '#8a5a24',
  crit: '#b33a2e',
  hit: '#2b5b7a',
  evasion: '#346b5a',
  speed: '#466a82',
  deathDoorResist: '#7a5b2b',
};

/** 弟子基础属性矢量双色小图标 */
export function StatIcon({ kind, size = 16 }: { kind: StatIconKind; size?: number }): JSX.Element {
  const color = STAT_STROKE[kind];
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={`ink-attr-svg is-stat-${kind}`}
      aria-hidden="true"
    >
      {kind === 'hp' ? (
        <path
          d="M10 16.2 C5.2 12.8 3.2 10 3.2 7.2 A3.6 3.6 0 0 1 10 5.5 A3.6 3.6 0 0 1 16.8 7.2 C16.8 10 14.8 12.8 10 16.2 Z"
          fill={color}
          fillOpacity="0.18"
          stroke={color}
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
      ) : kind === 'atk' ? (
        <>
          <path
            d="M4 16 L15.5 4.5 M16 16 L4.5 4.5"
            fill="none"
            stroke={color}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M5 12.2 L7.8 15 M12.2 15 L15 12.2"
            fill="none"
            stroke={color}
            strokeWidth="1.55"
            strokeLinecap="round"
          />
          <circle cx="10" cy="10" r="1.4" fill={color} fillOpacity="0.45" />
        </>
      ) : kind === 'crit' ? (
        <>
          <path
            d="M10 2.8 L12 7.8 L17.2 10 L12 12.2 L10 17.2 L8 12.2 L2.8 10 L8 7.8 Z"
            fill={color}
            fillOpacity="0.2"
            stroke={color}
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <circle cx="10" cy="10" r="1.4" fill={color} />
        </>
      ) : kind === 'hit' ? (
        <>
          <circle cx="10" cy="10" r="6.4" fill={color} fillOpacity="0.1" stroke={color} strokeWidth="1.45" />
          <circle cx="10" cy="10" r="2.6" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="1.35" />
          <path d="M10 2 V5 M10 15 V18 M2 10 H5 M15 10 H18" stroke={color} strokeWidth="1.35" strokeLinecap="round" />
        </>
      ) : kind === 'evasion' ? (
        <>
          <path
            d="M3.5 8 H12.8 A2.2 2.2 0 1 0 10.6 5.8"
            fill="none"
            stroke={color}
            strokeWidth="1.55"
            strokeLinecap="round"
          />
          <path
            d="M4 11.8 H14.5 A2 2 0 1 1 12.5 13.8"
            fill="none"
            stroke={color}
            strokeWidth="1.55"
            strokeLinecap="round"
          />
          <path d="M5 15 H10" fill="none" stroke={color} strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" />
        </>
      ) : kind === 'speed' ? (
        <>
          <path
            d="M4.5 5.5 L9.5 10 L4.5 14.5 M10.2 5.5 L15.5 10 L10.2 14.5"
            fill="none"
            stroke={color}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <path
            d="M10 3.2 L15.8 5.6 V10.2 C15.8 13.8 13 16.1 10 17.2 C7 16.1 4.2 13.8 4.2 10.2 V5.6 Z"
            fill={color}
            fillOpacity="0.16"
            stroke={color}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M10 7.2 V13 M7.2 10 H12.8" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
