export interface InkCanvasLayerProps {
  opacity?: number;
  className?: string;
}

/** 纯程序水墨层：淡墨远山与飞白，作为场景底纹，不占用任何图片资源 */
export function InkCanvasLayer({ opacity = 0.5, className }: InkCanvasLayerProps): JSX.Element {
  return (
    <svg
      className={className}
      viewBox="0 0 640 360"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity }}
    >
      <defs>
        <linearGradient id="ink-wash-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7d8790" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#4b5158" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="ink-wash-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3c4147" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#252a2f" stopOpacity="0.26" />
        </linearGradient>
      </defs>
      <path d="M0 208 Q90 138 168 186 T330 158 T470 196 T640 150 V360 H0 Z" fill="url(#ink-wash-far)" />
      <path d="M0 268 Q120 208 214 254 T392 232 T560 262 T640 226 V360 H0 Z" fill="url(#ink-wash-near)" />
      <g stroke="#2c3136" strokeWidth="1" fill="none" opacity="0.28">
        <path d="M64 150 q18 -22 40 -6 q26 -18 46 4" />
        <path d="M418 132 q22 -26 48 -8 q26 -16 44 6" />
        <path d="M236 300 q28 -14 58 0 q26 -12 52 2" />
      </g>
    </svg>
  );
}
