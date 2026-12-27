import type { TreasureDef } from './tables/treasures.table';
import { TIER_LABELS } from '../core/constants/taxonomy.constants';

const MODIFIER_FORMATTERS: Record<string, (value: number) => string> = {
  hpPct: (value) => `生命 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  atkPct: (value) => `灵力 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  critRate: (value) => `暴击 ${value > 0 ? '+' : ''}${value}%`,
  hitRate: (value) => `命中 ${value > 0 ? '+' : ''}${value}%`,
  evasion: (value) => `闪避 ${value > 0 ? '+' : ''}${value}%`,
  speedPct: (value) => `速度 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  resistPct: (value) => `全抗 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  deathDoorResist: (value) => `濒死抗性 ${value > 0 ? '+' : ''}${value}%`,
  apBonus: (value) => `开局行动点 ${value > 0 ? '+' : ''}${value}`,
};

const FLAG_TEXT: Record<string, string> = {
  post_battle_dao_heart_15: '战后回复道心 +15',
  metal_pierce_20: '金系技能无视 20% 抗性',
  control_ap_refund: '控制命中后返还 1 行动点',
  heal_cleanse: '治疗时额外净化 1 个负面状态',
  burn_double_chance: '灼烧有概率额外叠加一层',
  taunt_immune_forced_move: '嘲讽期间免疫强制位移',
  scarecrow: '致命一击免死一次（替死消耗）',
  backpack_plus2: '秘境行囊上限 +2 格',
  regen_duration_plus1: '回春持续回合 +1',
  battle_start_shield_20: '开战获得 20% 最大生命护盾',
};

export interface TreasurePresentation {
  title: string;
  tierLabel: string;
  lines: string[];
  summary: string;
}

/** 法宝效果中文化展示器 */
export function describeTreasure(treasure: TreasureDef): TreasurePresentation {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(treasure.modifiers)) {
    if (typeof value !== 'number' || value === 0) continue;
    const fmt = MODIFIER_FORMATTERS[key];
    if (fmt) lines.push(fmt(value));
  }
  for (const flag of treasure.flags ?? []) {
    lines.push(FLAG_TEXT[flag] ?? '特殊宗门法宝效果');
  }
  if (lines.length === 0) {
    lines.push('无附加属性效果');
  }
  return {
    title: treasure.name,
    tierLabel: TIER_LABELS[treasure.tier],
    lines,
    summary: lines.join(' · '),
  };
}
