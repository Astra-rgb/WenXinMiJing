export interface EnlightenmentDef {
  id: string;
  name: string;
  effect: string;
  flags: readonly string[];
}

export const ENLIGHTENMENT_LIST: readonly EnlightenmentDef[] = [
  { id: 'enlightenment_1', name: '剑心通明', effect: '暴击率 +15%，暴击伤害 +25%', flags: ['crit_15', 'crit_damage_25'] },
  { id: 'enlightenment_2', name: '灵台清明', effect: '每回合开始额外回复 1 点 AP', flags: ['turn_ap_1'] },
  { id: 'enlightenment_3', name: '道法自然', effect: '全五行抗性 +20%，受到道心扣减 -30%', flags: ['resist_20', 'dao_heart_taken_minus_30'] },
  { id: 'enlightenment_4', name: '气贯长虹', effect: '攻击 +20%，命中 +15%', flags: ['atk_20', 'hit_15'] },
  { id: 'enlightenment_5', name: '生生不息', effect: '每回合开始回复 8% 最大生命，受到治疗效果 +20%', flags: ['turn_heal_8', 'heal_bonus_20'] },
  { id: 'enlightenment_6', name: '踏雪无痕', effect: '速度 +25%、闪避 +15%，主动换位不消耗 AP', flags: ['speed_25', 'evasion_15', 'free_swap'] },
  { id: 'enlightenment_7', name: '玄门护体', effect: '开局获得 25% 最大生命护盾，免疫前 2 次强制位移', flags: ['start_shield_25', 'forced_move_immune_2'] },
  { id: 'enlightenment_8', name: '天人感应', effect: '技能 CD 上限 -1（最低 1），击杀额外回复 1 AP', flags: ['cd_minus_1', 'kill_ap_1'] },
];

export const ENLIGHTENMENTS: Record<string, EnlightenmentDef> = Object.fromEntries(
  ENLIGHTENMENT_LIST.map((entry) => [entry.id, entry]),
);

export function getEnlightenment(id: string): EnlightenmentDef | undefined {
  return ENLIGHTENMENTS[id];
}
