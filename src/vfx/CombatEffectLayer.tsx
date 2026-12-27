import type { CombatEffectKind, UnitEffectInstance } from './VfxDirector';

export interface CombatEffectLayerProps {
  effects: readonly UnitEffectInstance[];
  /** 附加类名 */
  className?: string;
}

type EffectRenderer = () => JSX.Element;

const FRAME = '0 0 200 200';

/** 全局共享宣纸毛笔渗墨滤镜（仅在 CombatScene 挂载一次，确保多目标群攻 60fps 零卡顿） */
export function InkVfxFilterDefs(): JSX.Element {
  return (
    <svg width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }} aria-hidden="true">
      <defs>
        <filter id="wxmj-ink-brush" x="-18%" y="-18%" width="136%" height="136%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="4.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="wxmj-ink-wash" x="-22%" y="-22%" width="144%" height="144%">
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="6.5" xChannelSelector="R" yChannelSelector="G" result="disp" />
          <feGaussianBlur in="disp" stdDeviation="1.4" />
        </filter>
      </defs>
    </svg>
  );
}

const EFFECT_RENDERERS: Record<CombatEffectKind, EffectRenderer> = {
  slash_metal: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <path d="M22 172 Q86 64 186 28 Q134 94 74 184 Z" fill="#7D8F9C" fillOpacity="0.22" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path className="combat-vfx-sweep" d="M18 164 Q78 58 184 26" fill="none" stroke="#24282C" strokeWidth="5.5" strokeLinecap="round" opacity="0.72" />
        <path className="combat-vfx-sweep" d="M24 160 Q82 60 182 32" fill="none" stroke="#DCE6EC" strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />
        <path className="combat-vfx-sweep" d="M38 172 Q96 80 176 52" fill="none" stroke="#7D8F9C" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="24 10 8 10" opacity="0.68" />
        <circle cx="166" cy="42" r="2.8" fill="#24282C" fillOpacity="0.65" />
        <circle cx="176" cy="58" r="2" fill="#7D8F9C" fillOpacity="0.72" />
        <circle cx="44" cy="150" r="2" fill="#24282C" fillOpacity="0.52" />
      </g>
    </svg>
  ),
  vine_wood: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <path d="M20 178 C56 124 88 94 176 46 C140 108 98 148 34 182 Z" fill="#79A888" fillOpacity="0.18" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path className="combat-vfx-sweep" d="M18 176 C48 136 36 100 78 76 C112 56 136 94 182 40" fill="none" stroke="#2F6143" strokeWidth="4.4" strokeLinecap="round" opacity="0.76" />
        <path className="combat-vfx-sweep" d="M30 184 C68 156 78 120 116 110 C146 104 158 130 186 112" fill="none" stroke="#4D7E5E" strokeWidth="2.8" strokeLinecap="round" opacity="0.64" />
        <path d="M54 128 Q68 110 88 118 Q72 134 54 128 Z" fill="#2F6143" fillOpacity="0.34" />
        <path d="M100 92 Q114 74 134 82 Q118 98 100 92 Z" fill="#79A888" fillOpacity="0.36" />
        <path d="M140 128 Q154 114 170 122 Q156 134 140 128 Z" fill="#2F6143" fillOpacity="0.3" />
        <circle cx="164" cy="58" r="2.4" fill="#2F6143" fillOpacity="0.66" />
        <circle cx="48" cy="158" r="1.8" fill="#79A888" fillOpacity="0.7" />
      </g>
    </svg>
  ),
  tide_water: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <path d="M10 156 Q48 112 86 142 T156 130 T192 118 L192 164 Q148 184 102 170 T10 174 Z" fill="#79A6C2" fillOpacity="0.22" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path className="combat-vfx-sweep" d="M12 136 Q46 92 80 124 T146 112 T190 98" fill="none" stroke="#28526E" strokeWidth="4.6" strokeLinecap="round" opacity="0.72" />
        <path className="combat-vfx-sweep" d="M16 134 Q48 96 80 126 T146 114 T188 102" fill="none" stroke="#DCE6EC" strokeWidth="1.6" strokeLinecap="round" opacity="0.82" />
        <path className="combat-vfx-sweep" d="M20 154 Q54 116 88 142 T158 128 T190 120" fill="none" stroke="#79A6C2" strokeWidth="2.6" strokeLinecap="round" opacity="0.62" />
        <circle cx="64" cy="86" r="2.8" fill="#79A6C2" fillOpacity="0.64" />
        <circle cx="120" cy="72" r="2.1" fill="#DCE6EC" fillOpacity="0.76" />
        <circle cx="160" cy="64" r="2.4" fill="#28526E" fillOpacity="0.58" />
      </g>
    </svg>
  ),
  flame_fire: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <path d="M100 184 C52 158 52 116 82 84 C78 104 92 112 100 90 C112 54 136 46 130 20 C168 54 174 110 150 148 C138 170 120 180 100 184 Z" fill="#D96C45" fillOpacity="0.24" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path className="combat-vfx-sweep" d="M100 178 C64 154 68 120 90 94 C100 124 130 120 122 72 C148 100 144 148 118 170" fill="none" stroke="#B33A2E" strokeWidth="4.4" strokeLinecap="round" opacity="0.74" />
        <path className="combat-vfx-sweep" d="M100 168 C78 150 80 128 96 110 C102 132 122 130 116 96" fill="none" stroke="#F4EFE2" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="20 8" opacity="0.78" />
        <circle cx="58" cy="64" r="2.4" fill="#C59B47" fillOpacity="0.74" />
        <circle cx="150" cy="48" r="2.8" fill="#D96C45" fillOpacity="0.72" />
        <circle cx="166" cy="96" r="2" fill="#B33A2E" fillOpacity="0.65" />
      </g>
    </svg>
  ),
  quake_earth: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <path d="M14 176 L50 118 L84 158 L112 92 L146 146 L176 108 L190 176 Z" fill="#B89868" fillOpacity="0.2" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path className="combat-vfx-sweep" d="M10 184 L54 124 L86 162 L112 94 L144 148 L176 114 L192 184" fill="none" stroke="#7D5E36" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.74" />
        <path d="M112 94 L108 60 M62 130 L50 102 M154 122 L166 94" stroke="#24282C" strokeWidth="2.2" strokeLinecap="round" opacity="0.62" />
        <circle cx="34" cy="76" r="2.4" fill="#7D5E36" fillOpacity="0.64" />
        <circle cx="172" cy="48" r="2.6" fill="#B89868" fillOpacity="0.68" />
        <circle cx="146" cy="66" r="1.8" fill="#24282C" fillOpacity="0.54" />
      </g>
    </svg>
  ),
  claw_dark: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <path d="M24 40 Q92 88 174 140 M18 80 Q86 120 164 168 M40 20 Q104 60 186 108" fill="none" stroke="#4E2444" strokeWidth="13" strokeLinecap="round" opacity="0.28" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path className="combat-vfx-sweep" d="M26 40 Q92 88 174 140 M18 80 Q86 120 164 168 M40 20 Q104 60 186 108" fill="none" stroke="#24282C" strokeWidth="5.2" strokeLinecap="round" opacity="0.82" />
        <path className="combat-vfx-sweep" d="M28 42 Q92 88 172 138 M20 80 Q86 120 162 166 M42 22 Q104 60 184 106" fill="none" stroke="#8C486E" strokeWidth="2.2" strokeLinecap="round" opacity="0.78" />
        <circle cx="174" cy="156" r="3" fill="#4E2444" fillOpacity="0.72" />
        <circle cx="50" cy="126" r="2.4" fill="#24282C" fillOpacity="0.62" />
      </g>
    </svg>
  ),
  cast_aura: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <ellipse cx="100" cy="158" rx="60" ry="16" fill="#79A888" fillOpacity="0.16" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <ellipse cx="100" cy="156" rx="54" ry="14" fill="none" stroke="#2F6143" strokeWidth="2.2" strokeDasharray="24 12 8 10" opacity="0.54" />
        <path className="combat-vfx-sweep" d="M58 146 C42 112 78 98 92 70 C98 58 104 46 100 28" fill="none" stroke="#2F6143" strokeWidth="2.8" strokeLinecap="round" opacity="0.56" />
        <path className="combat-vfx-sweep" d="M144 146 C160 110 124 96 110 68 C104 56 98 46 102 28" fill="none" stroke="#79A888" strokeWidth="2.4" strokeLinecap="round" opacity="0.52" />
        <circle cx="70" cy="86" r="2.2" fill="#F4EFE2" fillOpacity="0.75" />
        <circle cx="134" cy="76" r="2" fill="#79A888" fillOpacity="0.68" />
        <circle cx="100" cy="46" r="2.4" fill="#F4EFE2" fillOpacity="0.8" />
      </g>
    </svg>
  ),
  impact_ring: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <circle cx="100" cy="100" r="46" fill="#B33A2E" fillOpacity="0.16" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path d="M36 68 C58 34 114 26 154 54 C178 72 178 128 146 156 C110 182 54 170 34 134 C22 112 24 86 36 68" fill="none" stroke="#24282C" strokeWidth="4.2" strokeDasharray="36 14 18 12" strokeLinecap="round" opacity="0.68" />
        <path d="M54 84 C68 58 108 52 134 72 C152 88 150 124 128 140 C102 156 66 148 52 122" fill="none" stroke="#B33A2E" strokeWidth="2.8" strokeDasharray="28 10" strokeLinecap="round" opacity="0.74" />
        <path d="M100 32 L100 58 M100 142 L100 168 M32 100 L58 100 M142 100 L168 100" stroke="#F4EFE2" strokeWidth="2.2" strokeLinecap="round" opacity="0.78" />
      </g>
    </svg>
  ),
  evade_whoosh: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <path d="M22 162 C62 108 112 74 180 44" fill="none" stroke="#79A6C2" strokeWidth="10" strokeLinecap="round" opacity="0.24" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path className="combat-vfx-sweep" d="M22 162 C62 108 112 74 180 44" fill="none" stroke="#28526E" strokeWidth="4.2" strokeLinecap="round" opacity="0.72" />
        <path className="combat-vfx-sweep" d="M30 172 C72 122 124 90 188 64" fill="none" stroke="#DCE6EC" strokeWidth="2.2" strokeLinecap="round" opacity="0.82" />
        <path d="M58 154 C88 128 116 112 146 98" fill="none" stroke="#79A6C2" strokeWidth="1.8" strokeDasharray="16 10" strokeLinecap="round" opacity="0.68" />
      </g>
    </svg>
  ),
  debuff_hex: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <circle cx="100" cy="100" r="62" fill="#4E2444" fillOpacity="0.18" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path d="M44 74 C60 36 124 30 154 64 C174 88 168 142 134 162 C98 182 48 164 36 126 C30 106 34 88 44 74" fill="none" stroke="#4E2444" strokeWidth="4.4" strokeDasharray="28 12 12 10" strokeLinecap="round" opacity="0.78" />
        <path d="M68 60 L132 140 M132 60 L68 140" stroke="#24282C" strokeWidth="3.6" strokeLinecap="round" opacity="0.7" />
        <path d="M74 66 L126 134 M126 66 L74 134" stroke="#B33A2E" strokeWidth="1.6" strokeLinecap="round" opacity="0.68" />
        <circle cx="100" cy="100" r="14" fill="#4E2444" fillOpacity="0.28" stroke="#24282C" strokeWidth="2.2" />
      </g>
    </svg>
  ),
  hit_burst: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <circle cx="100" cy="100" r="34" fill="#24282C" fillOpacity="0.22" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path d="M62 84 C74 56 116 54 136 78 C150 96 144 130 118 140 C92 150 62 134 58 104" fill="none" stroke="#24282C" strokeWidth="4.6" strokeDasharray="24 10" strokeLinecap="round" opacity="0.82" />
        <path d="M100 26 L100 54 M100 146 L100 174 M26 100 L54 100 M146 100 L174 100 M48 48 L68 68 M132 132 L152 152 M152 48 L132 68 M68 132 L48 152" stroke="#24282C" strokeWidth="4" strokeLinecap="round" opacity="0.76" />
        <circle cx="100" cy="100" r="10" fill="#F4EFE2" fillOpacity="0.85" />
      </g>
    </svg>
  ),
  crit_burst: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <circle cx="100" cy="100" r="56" fill="#B33A2E" fillOpacity="0.26" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path d="M38 66 C60 30 120 26 156 58 C182 82 178 136 142 162 C104 186 50 170 32 130" fill="none" stroke="#B33A2E" strokeWidth="5.2" strokeDasharray="34 12 16 10" strokeLinecap="round" opacity="0.84" />
        <path d="M24 156 L176 44 M46 42 L154 158" stroke="#24282C" strokeWidth="5" strokeLinecap="round" opacity="0.82" />
        <path d="M26 154 L174 46 M48 44 L152 156" stroke="#F4EFE2" strokeWidth="2" strokeLinecap="round" opacity="0.88" />
        <circle cx="100" cy="100" r="14" fill="#C59B47" fillOpacity="0.62" />
        <circle cx="38" cy="48" r="4" fill="#B33A2E" fillOpacity="0.74" />
        <circle cx="164" cy="152" r="4.5" fill="#B33A2E" fillOpacity="0.74" />
      </g>
    </svg>
  ),
  shield_break: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <circle cx="100" cy="100" r="52" fill="#28526E" fillOpacity="0.18" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path d="M100 28 C134 38 150 56 148 96 C146 130 124 156 100 172 C76 156 54 130 52 96 C50 56 66 38 100 28" fill="none" stroke="#28526E" strokeWidth="4.4" strokeDasharray="28 14" strokeLinecap="round" opacity="0.78" />
        <path d="M98 34 L88 86 L112 104 L94 164" fill="none" stroke="#24282C" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M100 36 L90 86 L112 104 L96 160" fill="none" stroke="#DCE6EC" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  ),
  heal_lotus: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <ellipse cx="100" cy="116" rx="54" ry="42" fill="#79A888" fillOpacity="0.2" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <g className="combat-vfx-lotus">
          <path d="M100 154 C84 122 86 82 100 54 C114 82 116 122 100 154 Z" fill="#79A888" fillOpacity="0.34" stroke="#2F6143" strokeWidth="2.6" />
          <path d="M100 152 C74 132 62 102 72 74 C92 88 100 114 100 152 Z" fill="#2F6143" fillOpacity="0.24" stroke="#2F6143" strokeWidth="2.4" />
          <path d="M100 152 C126 132 138 102 128 74 C108 88 100 114 100 152 Z" fill="#2F6143" fillOpacity="0.24" stroke="#2F6143" strokeWidth="2.4" />
          <path d="M100 154 C64 148 44 120 44 94 C70 102 90 124 100 154 Z" fill="#79A888" fillOpacity="0.24" stroke="#2F6143" strokeWidth="2.2" />
          <path d="M100 154 C136 148 156 120 156 94 C130 102 110 124 100 154 Z" fill="#79A888" fillOpacity="0.24" stroke="#2F6143" strokeWidth="2.2" />
        </g>
        <circle cx="56" cy="146" r="3.4" fill="#79A888" fillOpacity="0.7" className="combat-vfx-mote" />
        <circle cx="144" cy="138" r="3" fill="#F4EFE2" fillOpacity="0.8" className="combat-vfx-mote combat-vfx-mote-b" />
        <circle cx="100" cy="48" r="3.2" fill="#79A888" fillOpacity="0.75" className="combat-vfx-mote combat-vfx-mote-c" />
      </g>
    </svg>
  ),
  shield_ward: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <circle cx="100" cy="100" r="58" fill="#79A6C2" fillOpacity="0.16" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <g className="combat-vfx-halo">
          <path d="M40 72 C58 34 114 26 152 54 C178 74 178 130 146 158 C110 184 52 170 34 132 C24 110 28 88 40 72" fill="none" stroke="#28526E" strokeWidth="4.4" strokeDasharray="34 12 14 10" strokeLinecap="round" opacity="0.78" />
          <path d="M58 84 C72 58 110 52 134 72 C152 88 150 124 128 142 C102 158 66 148 54 120" fill="none" stroke="#DCE6EC" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        </g>
      </g>
    </svg>
  ),
  dao_bless: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <circle cx="100" cy="100" r="64" fill="#C59B47" fillOpacity="0.18" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <path d="M42 74 C60 36 118 30 152 58 C176 80 174 134 142 158 C106 182 52 168 36 130" fill="none" stroke="#C59B47" strokeWidth="4.2" strokeDasharray="24 10 10 10" strokeLinecap="round" opacity="0.8" />
        <path d="M100 32 V168 M32 100 H168" stroke="#7D5E36" strokeWidth="2.4" strokeDasharray="18 14" strokeLinecap="round" opacity="0.6" />
        <circle cx="100" cy="100" r="18" fill="#F4EFE2" fillOpacity="0.56" stroke="#C59B47" strokeWidth="2.2" />
      </g>
    </svg>
  ),
  buff_surge: () => (
    <svg viewBox={FRAME} className="combat-vfx-svg" aria-hidden="true">
      <g className="combat-vfx-ink combat-vfx-wash" filter="url(#wxmj-ink-wash)">
        <ellipse cx="100" cy="154" rx="64" ry="20" fill="#C59B47" fillOpacity="0.18" />
      </g>
      <g className="combat-vfx-ink" filter="url(#wxmj-ink-brush)">
        <ellipse cx="100" cy="154" rx="58" ry="18" fill="none" stroke="#7D5E36" strokeWidth="3.2" strokeDasharray="26 12" opacity="0.72" />
        <path className="combat-vfx-sweep" d="M48 148 C38 108 82 94 72 58 C64 38 90 30 96 18" fill="none" stroke="#C59B47" strokeWidth="3.6" strokeLinecap="round" opacity="0.78" />
        <path className="combat-vfx-sweep" d="M152 146 C164 104 120 92 130 56 C138 36 110 28 104 18" fill="none" stroke="#2F6143" strokeWidth="3.2" strokeLinecap="round" opacity="0.72" />
        <circle cx="64" cy="78" r="3" fill="#C59B47" fillOpacity="0.76" className="combat-vfx-mote" />
        <circle cx="136" cy="70" r="2.8" fill="#79A888" fillOpacity="0.76" className="combat-vfx-mote combat-vfx-mote-b" />
        <circle cx="100" cy="42" r="3.4" fill="#F4EFE2" fillOpacity="0.82" className="combat-vfx-mote combat-vfx-mote-c" />
      </g>
    </svg>
  ),
};

/** 宣纸毛笔渗墨水墨实战特效层：与宋明工笔水墨淡彩立绘统一画风 */
export function CombatEffectLayer({ effects, className }: CombatEffectLayerProps): JSX.Element | null {
  if (effects.length === 0) return null;
  return (
    <span className={`combat-effect-layer${className ? ` ${className}` : ''}`} aria-hidden="true">
      {effects.map((effect) => (
        <span key={effect.id} className={`combat-vfx combat-vfx-${effect.kind}`}>
          {EFFECT_RENDERERS[effect.kind]()}
        </span>
      ))}
    </span>
  );
}
