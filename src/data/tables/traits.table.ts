export type TraitPolarity = 'positive' | 'negative';

export interface TraitModifiers {
  hpPct?: number;
  atkPct?: number;
  critRate?: number;
  hitRate?: number;
  evasion?: number;
  speedPct?: number;
  resistPct?: number;
  deathDoorResist?: number;
  daoHeartTakenDelta?: number;
  initialAp?: number;
  apMaxDelta?: number;
}

export interface TraitDef {
  id: string;
  name: string;
  polarity: TraitPolarity;
  tier: 1 | 2 | 3 | 4;
  modifiers: TraitModifiers;
  flags?: readonly string[];
}

export const TRAIT_LIST: readonly TraitDef[] = [
  { id: 'pos_001', name: '气血充沛', polarity: 'positive', tier: 1, modifiers: { hpPct: 0.05 } },
  { id: 'pos_009', name: '目明手快', polarity: 'positive', tier: 1, modifiers: { critRate: 4 } },
  { id: 'pos_030', name: '遇敌不惊', polarity: 'positive', tier: 1, modifiers: { daoHeartTakenDelta: -0.1 } },
  { id: 'pos_034', name: '清苦自守', polarity: 'positive', tier: 1, modifiers: {}, flags: ['food_immunity_chance'] },
  { id: 'pos_006', name: '杀伐果断', polarity: 'positive', tier: 2, modifiers: { atkPct: 0.1 } },
  { id: 'pos_014', name: '百步穿杨', polarity: 'positive', tier: 2, modifiers: { hitRate: 12 } },
  { id: 'pos_017', name: '身轻如燕', polarity: 'positive', tier: 2, modifiers: { speedPct: 0.12, evasion: 6 } },
  { id: 'pos_027', name: '灵气充盈', polarity: 'positive', tier: 2, modifiers: { initialAp: 1 } },
  { id: 'pos_041', name: '阵前无畏', polarity: 'positive', tier: 2, modifiers: {}, flags: ['frontline_resist_12'] },
  { id: 'pos_049', name: '妙手仁心', polarity: 'positive', tier: 2, modifiers: {}, flags: ['heal_bonus_18'] },
  { id: 'pos_025', name: '五行亲和', polarity: 'positive', tier: 3, modifiers: { resistPct: 0.18 } },
  { id: 'pos_046', name: '绝地反击', polarity: 'positive', tier: 3, modifiers: {}, flags: ['low_hp_atk_25'] },
  { id: 'pos_048', name: '浴血奋战', polarity: 'positive', tier: 3, modifiers: {}, flags: ['crit_heal_6'] },
  { id: 'pos_004', name: '不灭金身', polarity: 'positive', tier: 4, modifiers: { hpPct: 0.24, deathDoorResist: 15 } },
  { id: 'pos_012', name: '破妄之瞳', polarity: 'positive', tier: 4, modifiers: { critRate: 16 }, flags: ['crit_damage_25'] },

  { id: 'neg_001', name: '体弱多病', polarity: 'negative', tier: 1, modifiers: { hpPct: -0.05 } },
  { id: 'neg_013', name: '气机迟滞', polarity: 'negative', tier: 1, modifiers: { speedPct: -0.06 } },
  { id: 'neg_030', name: '疑神疑鬼', polarity: 'negative', tier: 1, modifiers: { daoHeartTakenDelta: 0.1 } },
  { id: 'neg_034', name: '口腹挑剔', polarity: 'negative', tier: 1, modifiers: {}, flags: ['food_extra_chance'] },
  { id: 'neg_tribulation_aftershock', name: '渡劫余悸', polarity: 'negative', tier: 1, modifiers: { daoHeartTakenDelta: 0.1 } },
  { id: 'neg_006', name: '畏战怯敌', polarity: 'negative', tier: 2, modifiers: { atkPct: -0.1 } },
  { id: 'neg_010', name: '急躁易怒', polarity: 'negative', tier: 2, modifiers: { speedPct: 0.08, hitRate: -12 } },
  { id: 'neg_027', name: '经脉淤塞', polarity: 'negative', tier: 2, modifiers: { initialAp: -1 } },
  { id: 'neg_041', name: '畏首畏尾', polarity: 'negative', tier: 2, modifiers: {}, flags: ['frontline_atk_minus_15'] },
  { id: 'neg_048', name: '独断专行', polarity: 'negative', tier: 2, modifiers: {}, flags: ['swap_extra_ap'] },
  { id: 'neg_049', name: '畏瘴心惊', polarity: 'negative', tier: 2, modifiers: {}, flags: ['miasma_dao_heart_plus_5'] },
  { id: 'neg_021', name: '灵脉漏泄', polarity: 'negative', tier: 3, modifiers: { resistPct: -0.18 }, flags: ['skill_damage_10'] },
  { id: 'neg_032', name: '道心不稳', polarity: 'negative', tier: 3, modifiers: { daoHeartTakenDelta: 0.35, critRate: 8 } },
  { id: 'neg_039', name: '财迷心窍', polarity: 'negative', tier: 3, modifiers: {}, flags: ['chest_dao_heart_15'] },
  { id: 'neg_033', name: '魔种深植', polarity: 'negative', tier: 4, modifiers: { daoHeartTakenDelta: 0.45 }, flags: ['entry_dao_heart_minus_30'] },
  { id: 'neg_050', name: '天煞孤星', polarity: 'negative', tier: 4, modifiers: {}, flags: ['death_extra_ally_dao_heart_30'] },
];

export const TRAITS: Record<string, TraitDef> = Object.fromEntries(TRAIT_LIST.map((trait) => [trait.id, trait]));

export function getTrait(id: string): TraitDef | undefined {
  return TRAITS[id];
}
