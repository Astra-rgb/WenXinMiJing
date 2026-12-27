import type { StatusInstance } from '../../core/types/common.types';

export const STATUS_ICON_KINDS: readonly StatusInstance['kind'][] = [
  'burn',
  'regen',
  'slow',
  'root',
  'stun',
  'stun_resist',
  'resist_down',
  'resist_up',
  'atk_down',
  'atk_up',
  'hit_up',
  'crit_up',
  'evasion_up',
  'evasion_down',
  'damage_taken_up',
  'taunt',
  'guard',
  'pierce',
  'shield_thorns',
  'next_damage_up',
];

export const STATUS_LABELS: Record<StatusInstance['kind'], string> = {
  burn: '灼烧',
  regen: '回春',
  slow: '迟缓',
  root: '定身',
  stun: '眩晕',
  stun_resist: '抗晕',
  resist_down: '破抗',
  resist_up: '御抗',
  atk_down: '灵衰',
  atk_up: '灵盛',
  hit_up: '命中↑',
  crit_up: '暴击↑',
  evasion_up: '身法↑',
  evasion_down: '身法↓',
  damage_taken_up: '易伤',
  taunt: '嘲讽',
  guard: '护持',
  pierce: '破甲',
  shield_thorns: '盾刺',
  next_damage_up: '蓄势',
};

export const STATUS_IS_BUFF: Record<StatusInstance['kind'], boolean> = {
  burn: false,
  regen: true,
  slow: false,
  root: false,
  stun: false,
  stun_resist: true,
  resist_down: false,
  resist_up: true,
  atk_down: false,
  atk_up: true,
  hit_up: true,
  crit_up: true,
  evasion_up: true,
  evasion_down: false,
  damage_taken_up: false,
  taunt: true,
  guard: true,
  pierce: true,
  shield_thorns: true,
  next_damage_up: true,
};

export const STATUS_DESC: Record<StatusInstance['kind'], string> = {
  burn: '灼烧：每回合结束时受到火焰持续伤害',
  regen: '回春：每回合结束时回复气血',
  slow: '迟缓：速度降低，行动顺序后移',
  root: '定身：无法移动换位，仍可行动',
  stun: '眩晕：本次行动被跳过',
  stun_resist: '抗晕：短时间内大幅提高对眩晕的抗性',
  resist_down: '破抗：五行抗性降低，受到对应属性伤害提高',
  resist_up: '御抗：五行抗性提高，受到对应属性伤害降低',
  atk_down: '灵衰：灵力降低，造成的伤害下降',
  atk_up: '灵盛：灵力提高，造成的伤害上升',
  hit_up: '命中↑：攻击命中率提高',
  crit_up: '暴击↑：暴击率提高',
  evasion_up: '身法↑：闪避率提高',
  evasion_down: '身法↓：闪避率降低',
  damage_taken_up: '易伤：受到的所有伤害提高',
  taunt: '嘲讽：迫使敌人优先攻击自身',
  guard: '护持：进入防御姿态，减免即将受到的伤害',
  pierce: '破甲：攻击可无视部分防御与护盾',
  shield_thorns: '盾刺：拥有护盾时反弹部分受到的伤害',
  next_damage_up: '蓄势：下一次攻击伤害大幅提高',
};

const pct = (potency: number): string => `${Math.round(Math.abs(potency) * 100)}%`;

/** 生成状态印章悬停富文本：展示状态全名、增益/减益属性、真实数值效果与剩余回合 */
export function formatStatusTooltip(status: StatusInstance): { title: string; detail: string } {
  const label = STATUS_LABELS[status.kind];
  const isBuff = STATUS_IS_BUFF[status.kind];
  const tag = isBuff ? '增益' : '减益';
  const turns = `剩余 ${status.remainingTurns} 回合`;
  const val = Math.round(Math.abs(status.potency));

  let effect = '';
  switch (status.kind) {
    case 'burn':
      effect = `每回合造成 ${Math.max(1, val)} 点灼烧伤害`;
      break;
    case 'regen':
      effect = `每回合回复 ${Math.max(1, val)} 点气血`;
      break;
    case 'slow':
      effect = `速度降低 ${Math.max(1, val)} 点`;
      break;
    case 'root':
      effect = '无法换位或被位移，仍可施法';
      break;
    case 'stun':
      effect = '无法行动，跳过本回合';
      break;
    case 'stun_resist':
      effect = '大幅提升对眩晕控制的抗性';
      break;
    case 'resist_down':
      effect = `全五行抗性降低 ${Math.max(1, val)}%`;
      break;
    case 'resist_up':
      effect = `全五行抗性提高 ${Math.max(1, val)}%`;
      break;
    case 'atk_down':
      effect = `灵力降低 ${pct(status.potency || 0.15)}`;
      break;
    case 'atk_up':
      effect = `灵力提高 ${pct(status.potency || 0.15)}`;
      break;
    case 'hit_up':
      effect = `命中率提高 ${Math.max(1, val)}%`;
      break;
    case 'crit_up':
      effect = `暴击率提高 ${Math.max(1, val)}%`;
      break;
    case 'evasion_up':
      effect = `闪避率提高 ${Math.max(1, val)}%`;
      break;
    case 'evasion_down':
      effect = `闪避率降低 ${Math.max(1, val)}%`;
      break;
    case 'damage_taken_up':
      effect = `受到伤害提高 ${pct(status.potency || 0.15)}`;
      break;
    case 'taunt':
      effect = '吸引敌方单体优先攻击自身';
      break;
    case 'guard':
      effect = `受到伤害减免 ${pct(status.potency || 0.25)}`;
      break;
    case 'pierce':
      effect = '攻击穿透部分护盾与抗性';
      break;
    case 'shield_thorns':
      effect = `持盾受击时反弹 ${pct(status.potency || 0.3)} 伤害`;
      break;
    case 'next_damage_up':
      effect = `下次攻击伤害提高 ${pct(status.potency || 0.35)}`;
      break;
  }

  return {
    title: `${label} · ${tag}`,
    detail: `${effect}（${turns}）`,
  };
}

export interface StatusIconProps {
  kind: StatusInstance['kind'];
  size?: number;
}

const ICON_CONTENT: Record<StatusInstance['kind'], JSX.Element> = {
  burn: (
    <>
      <path d="M8.2 1.6C10.8 3.9 12.2 6.2 12 9a4 4 0 0 1-8 0c0-1.6.7-2.9 1.6-3.9.2 1.2.9 1.8 1.6 1.9-.5-2.1 0-3.9 1-5.4Z" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M8 8.6c1 1 1.6 1.8 1.6 2.9a1.6 1.6 0 0 1-3.2 0c0-1.1.6-1.9 1.6-2.9Z" fill="currentColor" />
    </>
  ),
  regen: (
    <>
      <path d="M8 14.2V6.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M8 8.5C4.8 8.4 2.6 6.4 2.3 3.2c3.2.2 5.4 2.2 5.7 5.3Z" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
      <path d="M8 9.6c3.2-.1 5.4-2.1 5.7-5.3-3.2.2-5.4 2.2-5.7 5.3Z" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
    </>
  ),
  slow: (
    <>
      <path d="M4.2 2.4h7.6M4.2 13.6h7.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M5 2.6c0 2.6 3 4 3 5.4s-3 2.8-3 5.4h6c0-2.6-3-4-3-5.4s3-2.8 3-5.4Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
    </>
  ),
  root: (
    <>
      <path d="M2.6 3.5c2.2 1.2 4.2 1.2 5.4 0 1.2 1.2 3.2 1.2 5.4 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <path d="M8 3.6v10M5.2 6.8l2.8 2.6 2.8-2.6M4.4 10.6L8 13.6l3.6-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  stun: (
    <>
      <ellipse cx="8" cy="5.6" rx="5.2" ry="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeDasharray="3.2 1.8" />
      <path d="M8 9.2l1.1 2.2 2.4.3-1.8 1.6.5 2.3-2.2-1.2-2.2 1.2.5-2.3-1.8-1.6 2.4-.3Z" fill="currentColor" fillOpacity="0.32" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" />
    </>
  ),
  stun_resist: (
    <>
      <path d="M8 1.8L12.8 3.6v4.1c0 2.9-2 5.1-4.8 6.4-2.8-1.3-4.8-3.5-4.8-6.4V3.6Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
      <circle cx="8" cy="7.6" r="2.2" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.2" />
    </>
  ),
  resist_down: (
    <>
      <path d="M8 1.8L12.8 3.6v4.1c0 2.9-2 5.1-4.8 6.4-2.8-1.3-4.8-3.5-4.8-6.4V3.6Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M8 4.8v5.6M5.8 8.2L8 10.6l2.2-2.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  resist_up: (
    <>
      <path d="M8 1.8L12.8 3.6v4.1c0 2.9-2 5.1-4.8 6.4-2.8-1.3-4.8-3.5-4.8-6.4V3.6Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M8 10.6V5M5.8 7.2L8 4.8l2.2 2.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  atk_down: (
    <>
      <path d="M8 2.4v9.2M5.2 8.8L8 11.8l2.8-3" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M4.2 13.8h7.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </>
  ),
  atk_up: (
    <>
      <path d="M8 13.6V4.4M5.2 7.2L8 4.2l2.8 3" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M4.2 2.2h7.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </>
  ),
  hit_up: (
    <>
      <circle cx="8" cy="8" r="4.5" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" />
      <path d="M8 1.8v2.6M8 11.6v2.6M1.8 8h2.6M11.6 8h2.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </>
  ),
  crit_up: (
    <>
      <path d="M2.6 13.4L13.4 2.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M9.6 2.6h3.8v3.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="5.2" cy="5.2" r="1.1" fill="currentColor" />
    </>
  ),
  evasion_up: (
    <>
      <path d="M2.2 5.4c2.4-1.6 4.4-1.6 6.2 0s3.8 1.6 5.4.2M2.2 9.4c2.4-1.6 4.4-1.6 6.2 0s3.8 1.6 5.4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <path d="M11.4 11.8l2.4-2.2-1 2.8Z" fill="currentColor" />
    </>
  ),
  evasion_down: (
    <>
      <path d="M2.2 4.8c2.4-1.5 4.4-1.5 6.2 0s3.8 1.5 5.4.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" fill="none" />
      <path d="M8 7.6v5.8M5.4 10.8L8 13.6l2.6-2.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  damage_taken_up: (
    <>
      <path d="M3.2 3.2L12.8 12.8M12.8 3.2L3.2 12.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="8" cy="8" r="5.6" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.15" strokeDasharray="3 2" />
    </>
  ),
  taunt: (
    <>
      <path d="M2.4 2.8h11.2v7.2H8l-3 3.2V10H2.4Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M8 4.4v2.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="8.7" r="0.85" fill="currentColor" />
    </>
  ),
  guard: (
    <>
      <path d="M8 1.8L13.2 3.6v4.1c0 3-2.1 5.3-5.2 6.6-3.1-1.3-5.2-3.6-5.2-6.6V3.6Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M5.4 8l2 2 3.4-3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  pierce: (
    <>
      <path d="M2.4 13.6L13.2 2.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M9.4 2.8h3.8v3.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M4.2 5.2l4.6 4.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="2 1.8" />
    </>
  ),
  shield_thorns: (
    <>
      <path d="M8 3.6L12 5v3.2c0 2.4-1.6 4.2-4 5.2-2.4-1-4-2.8-4-5.2V5Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M8 1.2v2.4M2.4 3.4l1.8 1.4M13.6 3.4l-1.8 1.4M8 14.8v-1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </>
  ),
  next_damage_up: (
    <>
      <path d="M4.4 11.8L8 8.2l3.6 3.6M4.4 7.6L8 4l3.6 3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
};

/** 宋明古印风格状态 SVG 图标：统一继承外层增益/减益印章配色 */
export function StatusIcon({ kind, size = 14 }: StatusIconProps): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={`ink-status-icon is-${kind}`}
      aria-hidden="true"
      focusable="false"
    >
      {ICON_CONTENT[kind]}
    </svg>
  );
}
