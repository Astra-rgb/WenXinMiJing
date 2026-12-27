import type { CombatEffectKind } from '../VfxDirector';
import type { StatusInstance } from '../../core/types/common.types';
import { SKILL_LIST } from '../../data/tables/skills.table';

export type BuffVisualVariant =
  | 'heal_wood'
  | 'heal_water'
  | 'shield_taunt'
  | 'shield_wood'
  | 'shield_earth'
  | 'surge_offense'
  | 'surge_spirit'
  | 'surge_crit'
  | 'dao_cleanse';

/** 根据支援效果类型、技能名与附带状态细分不同增益的视觉表现形式 */
export function resolveBuffVisualVariant(
  effectKind: CombatEffectKind,
  skillName?: string,
  statusKinds: readonly StatusInstance['kind'][] = [],
): BuffVisualVariant {
  if (effectKind === 'heal_lotus') {
    if (skillName === '甘霖咒' || skillName === '天河倒灌') return 'heal_water';
    return 'heal_wood';
  }
  if (effectKind === 'shield_ward') {
    if (skillName === '不动如山' || statusKinds.includes('taunt')) return 'shield_taunt';
    if (skillName === '树皮硬化') return 'shield_wood';
    return 'shield_earth';
  }
  if (effectKind === 'dao_bless') {
    return 'dao_cleanse';
  }
  if (
    skillName === '激流涌动'
    || skillName === '沧澜神谕'
  ) {
    return 'surge_spirit';
  }
  if (
    skillName === '锋芒毕露'
    || statusKinds.includes('pierce')
    || statusKinds.includes('atk_up')
  ) {
    return 'surge_offense';
  }
  if (statusKinds.includes('crit_up')) return 'surge_crit';
  return 'surge_offense';
}

export type SkillVfxTier = 'basic' | 'heavy' | 'ultimate';

export const VFX_TIER_SCALE: Record<SkillVfxTier, number> = {
  basic: 1.0,
  heavy: 1.18,
  ultimate: 1.32,
};

const SKILL_AP_BY_NAME: Record<string, number> = Object.fromEntries(
  SKILL_LIST.map((s) => [s.name, s.ap] as const),
);

const HEAVY_MONSTER_SKILLS = new Set(['裂地咆哮', '蛮力冲撞']);

/** 根据技能消耗或暴击判定视觉体量分级：1-2 灵气基础技紧凑凌厉，3-4 重击，5-6/暴击终结级 */
export function resolveSkillVfxTier(skillName?: string, isCrit?: boolean): SkillVfxTier {
  if (isCrit) return 'ultimate';
  if (skillName) {
    if (HEAVY_MONSTER_SKILLS.has(skillName)) return 'heavy';
    const ap = SKILL_AP_BY_NAME[skillName];
    if (ap !== undefined) {
      if (ap >= 5) return 'ultimate';
      if (ap >= 3) return 'heavy';
      return 'basic';
    }
  }
  return 'basic';
}

export type RibbonStyle =
  | 'sword_arc'
  | 'serpent_sweep'
  | 'wave_crest'
  | 'flame_whip'
  | 'quake_slam'
  | 'triple_claw'
  | 'none';

export type ParticleTheme =
  | 'metal_sparks'
  | 'bamboo_leaves'
  | 'water_spray'
  | 'fire_embers'
  | 'rock_shards'
  | 'dark_splatter'
  | 'lotus_motes'
  | 'gold_motes'
  | 'ward_motes'
  | 'hex_motes';

export type SkillArchetype =
  | 'metal_crescent'
  | 'metal_pierce'
  | 'metal_storm'
  | 'fire_fireball'
  | 'fire_meteor'
  | 'fire_inferno'
  | 'wood_vine'
  | 'wood_pollen'
  | 'water_ice'
  | 'water_wave'
  | 'earth_quake'
  | 'dark_claw'
  | 'dark_wail'
  | 'heal_lotus'
  | 'shield_ward'
  | 'dao_bless'
  | 'buff_surge'
  | 'evade_whoosh'
  | 'debuff_hex'
  | 'shield_break'
  | 'hit_burst'
  | 'crit_burst'
  | 'cast_aura'
  | 'impact_ring';

export interface InkEffectPreset {
  kind: CombatEffectKind;
  /** 主墨色（浓墨 / 松烟 / 玄墨） */
  inkHex: number;
  /** 矿彩辅色（石绿 / 花青 / 朱砂 / 赭石 / 紫檀） */
  mineralHex: number;
  /** 灵核高光色 */
  coreHex: number;
  /** 宣纸渗墨溶解边缘色 [r, g, b] in 0..1 */
  dissolveEdgeRgb: [number, number, number];
  ribbonStyle: RibbonStyle;
  particleTheme: ParticleTheme;
  /** 是否在目标脚下绘制旋转八卦/太极阵印 */
  groundBagua: boolean;
  /** 是否在命中瞬间展开墨纹冲击波环 */
  shockwave: boolean;
  /** 持续时长（ms） */
  durationMs: number;
  /** 开始宣纸噪点溶解的时间比例（0..1） */
  dissolveStartRatio: number;
}

export interface Point2D {
  x: number;
  y: number;
}

function hexToRgb01(hex: number): [number, number, number] {
  return [
    ((hex >> 16) & 0xff) / 255,
    ((hex >> 8) & 0xff) / 255,
    (hex & 0xff) / 255,
  ];
}

export const INK_EFFECT_PRESETS: Record<CombatEffectKind, InkEffectPreset> = {
  slash_metal: {
    kind: 'slash_metal',
    inkHex: 0x171a1e,
    mineralHex: 0x9aaec0,
    coreHex: 0xfff0c8,
    dissolveEdgeRgb: hexToRgb01(0x465460),
    ribbonStyle: 'sword_arc',
    particleTheme: 'metal_sparks',
    groundBagua: false,
    shockwave: true,
    durationMs: 880,
    dissolveStartRatio: 0.48,
  },
  vine_wood: {
    kind: 'vine_wood',
    inkHex: 0x182b1f,
    mineralHex: 0x2d6a46,
    coreHex: 0xcbe3ce,
    dissolveEdgeRgb: hexToRgb01(0x275038),
    ribbonStyle: 'serpent_sweep',
    particleTheme: 'bamboo_leaves',
    groundBagua: true,
    shockwave: false,
    durationMs: 920,
    dissolveStartRatio: 0.48,
  },
  tide_water: {
    kind: 'tide_water',
    inkHex: 0x162b3d,
    mineralHex: 0x3b7299,
    coreHex: 0xe6f4fa,
    dissolveEdgeRgb: hexToRgb01(0x254b66),
    ribbonStyle: 'wave_crest',
    particleTheme: 'water_spray',
    groundBagua: true,
    shockwave: true,
    durationMs: 900,
    dissolveStartRatio: 0.46,
  },
  flame_fire: {
    kind: 'flame_fire',
    inkHex: 0x261512,
    mineralHex: 0xd13e28,
    coreHex: 0xffd578,
    dissolveEdgeRgb: hexToRgb01(0xb33a2e),
    ribbonStyle: 'flame_whip',
    particleTheme: 'fire_embers',
    groundBagua: false,
    shockwave: true,
    durationMs: 940,
    dissolveStartRatio: 0.46,
  },
  quake_earth: {
    kind: 'quake_earth',
    inkHex: 0x1f1b16,
    mineralHex: 0x8c6738,
    coreHex: 0xe5ca8e,
    dissolveEdgeRgb: hexToRgb01(0x6b4f2d),
    ribbonStyle: 'quake_slam',
    particleTheme: 'rock_shards',
    groundBagua: false,
    shockwave: true,
    durationMs: 920,
    dissolveStartRatio: 0.48,
  },
  claw_dark: {
    kind: 'claw_dark',
    inkHex: 0x171119,
    mineralHex: 0x6e244c,
    coreHex: 0xd85c7e,
    dissolveEdgeRgb: hexToRgb01(0x4e2444),
    ribbonStyle: 'triple_claw',
    particleTheme: 'dark_splatter',
    groundBagua: false,
    shockwave: true,
    durationMs: 860,
    dissolveStartRatio: 0.46,
  },
  cast_aura: {
    kind: 'cast_aura',
    inkHex: 0x23352b,
    mineralHex: 0x5b8c6e,
    coreHex: 0xf4efe2,
    dissolveEdgeRgb: hexToRgb01(0x3b7a57),
    ribbonStyle: 'none',
    particleTheme: 'gold_motes',
    groundBagua: true,
    shockwave: false,
    durationMs: 720,
    dissolveStartRatio: 0.46,
  },
  impact_ring: {
    kind: 'impact_ring',
    inkHex: 0x24282c,
    mineralHex: 0xb33a2e,
    coreHex: 0xf4efe2,
    dissolveEdgeRgb: hexToRgb01(0x3a322c),
    ribbonStyle: 'none',
    particleTheme: 'dark_splatter',
    groundBagua: false,
    shockwave: true,
    durationMs: 620,
    dissolveStartRatio: 0.36,
  },
  evade_whoosh: {
    kind: 'evade_whoosh',
    inkHex: 0x28526e,
    mineralHex: 0x79a6c2,
    coreHex: 0xdce6ec,
    dissolveEdgeRgb: hexToRgb01(0x4e82a6),
    ribbonStyle: 'sword_arc',
    particleTheme: 'water_spray',
    groundBagua: false,
    shockwave: false,
    durationMs: 640,
    dissolveStartRatio: 0.38,
  },
  debuff_hex: {
    kind: 'debuff_hex',
    inkHex: 0x261522,
    mineralHex: 0x5c234d,
    coreHex: 0xd13e28,
    dissolveEdgeRgb: hexToRgb01(0x4e2444),
    ribbonStyle: 'none',
    particleTheme: 'hex_motes',
    groundBagua: true,
    shockwave: false,
    durationMs: 840,
    dissolveStartRatio: 0.46,
  },
  hit_burst: {
    kind: 'hit_burst',
    inkHex: 0x1b1e22,
    mineralHex: 0x5c5349,
    coreHex: 0xf4efe2,
    dissolveEdgeRgb: hexToRgb01(0x24282c),
    ribbonStyle: 'none',
    particleTheme: 'dark_splatter',
    groundBagua: false,
    shockwave: true,
    durationMs: 640,
    dissolveStartRatio: 0.38,
  },
  crit_burst: {
    kind: 'crit_burst',
    inkHex: 0x181515,
    mineralHex: 0xc23426,
    coreHex: 0xffe082,
    dissolveEdgeRgb: hexToRgb01(0xb33a2e),
    ribbonStyle: 'sword_arc',
    particleTheme: 'metal_sparks',
    groundBagua: false,
    shockwave: true,
    durationMs: 920,
    dissolveStartRatio: 0.45,
  },
  shield_break: {
    kind: 'shield_break',
    inkHex: 0x1f3545,
    mineralHex: 0x79a6c2,
    coreHex: 0xf4efe2,
    dissolveEdgeRgb: hexToRgb01(0x28526e),
    ribbonStyle: 'none',
    particleTheme: 'rock_shards',
    groundBagua: false,
    shockwave: true,
    durationMs: 680,
    dissolveStartRatio: 0.40,
  },
  heal_lotus: {
    kind: 'heal_lotus',
    inkHex: 0x224833,
    mineralHex: 0x5e9c74,
    coreHex: 0xf4efe2,
    dissolveEdgeRgb: hexToRgb01(0x2f6143),
    ribbonStyle: 'none',
    particleTheme: 'lotus_motes',
    groundBagua: true,
    shockwave: false,
    durationMs: 1020,
    dissolveStartRatio: 0.56,
  },
  shield_ward: {
    kind: 'shield_ward',
    inkHex: 0x203c50,
    mineralHex: 0x6296b8,
    coreHex: 0xdce6ec,
    dissolveEdgeRgb: hexToRgb01(0x28526e),
    ribbonStyle: 'none',
    particleTheme: 'ward_motes',
    groundBagua: true,
    shockwave: true,
    durationMs: 1020,
    dissolveStartRatio: 0.56,
  },
  dao_bless: {
    kind: 'dao_bless',
    inkHex: 0x5c4423,
    mineralHex: 0xc59b47,
    coreHex: 0xfaf6ed,
    dissolveEdgeRgb: hexToRgb01(0x9a7530),
    ribbonStyle: 'none',
    particleTheme: 'gold_motes',
    groundBagua: true,
    shockwave: false,
    durationMs: 1020,
    dissolveStartRatio: 0.56,
  },
  buff_surge: {
    kind: 'buff_surge',
    inkHex: 0x3b3022,
    mineralHex: 0xc59b47,
    coreHex: 0xf4efe2,
    dissolveEdgeRgb: hexToRgb01(0x7d5e36),
    ribbonStyle: 'none',
    particleTheme: 'gold_motes',
    groundBagua: true,
    shockwave: false,
    durationMs: 1000,
    dissolveStartRatio: 0.56,
  },
};

const SKILL_NAME_ARCHETYPE: Record<string, SkillArchetype> = {
  // 金系
  庚金剑气: 'metal_crescent',
  突进斩: 'metal_crescent',
  破甲锥: 'metal_pierce',
  飞剑穿云: 'metal_pierce',
  太白诛仙剑: 'metal_storm',
  // 火系（含妖狐火弹）
  火弹术: 'fire_fireball',
  狐火弹: 'fire_fireball',
  火雨流星: 'fire_meteor',
  烈焰横扫: 'fire_inferno',
  引火焚身: 'fire_inferno',
  火海蔓延: 'fire_inferno',
  焚天煮海: 'fire_inferno',
  // 木系（含腐木藤蔓）
  青藤鞭: 'wood_vine',
  荆棘缠绕: 'wood_vine',
  万木囚笼: 'wood_vine',
  藤蔓重击: 'wood_vine',
  迷魂花粉: 'wood_pollen',
  // 水系
  玄冰箭: 'water_ice',
  潮汐退避: 'water_wave',
  // 土系（含魔猿重击）
  崩山拳: 'earth_quake',
  地裂冲击: 'earth_quake',
  蛮力冲撞: 'earth_quake',
  狂猿捶胸: 'earth_quake',
  裂地咆哮: 'earth_quake',
  // 浊墨/妖兽
  鸦爪掠袭: 'dark_claw',
  炎牙撕咬: 'dark_claw',
  凄厉魔音: 'dark_wail',
};

const EFFECT_FALLBACK_ARCHETYPE: Record<CombatEffectKind, SkillArchetype> = {
  slash_metal: 'metal_crescent',
  vine_wood: 'wood_vine',
  tide_water: 'water_wave',
  flame_fire: 'fire_fireball',
  quake_earth: 'earth_quake',
  claw_dark: 'dark_claw',
  cast_aura: 'cast_aura',
  impact_ring: 'impact_ring',
  evade_whoosh: 'evade_whoosh',
  debuff_hex: 'debuff_hex',
  hit_burst: 'hit_burst',
  crit_burst: 'crit_burst',
  shield_break: 'shield_break',
  heal_lotus: 'heal_lotus',
  shield_ward: 'shield_ward',
  dao_bless: 'dao_bless',
  buff_surge: 'buff_surge',
};

/** 结合招式名与五行特效类型解析专属视觉编排原型（优先技能名，确保狐火弹等怪物元素技也走火系） */
export function resolveSkillArchetype(
  effectKind: CombatEffectKind,
  skillName?: string,
  targetCount = 1,
): SkillArchetype {
  if (skillName) {
    const mapped = SKILL_NAME_ARCHETYPE[skillName];
    if (mapped) return mapped;
  }
  if (effectKind === 'flame_fire' && targetCount > 1) return 'fire_inferno';
  return EFFECT_FALLBACK_ARCHETYPE[effectKind];
}

/** 采样二次贝塞尔弧线控制点，供 Pixi MeshRope 渲染可变宽水墨剑气/抛物轨迹 */
export function sampleQuadraticArc(from: Point2D, to: Point2D, bendPx: number, steps = 20): Point2D[] {
  const count = Math.max(2, steps);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (from.x + to.x) * 0.5 + nx * bendPx;
  const cy = (from.y + to.y) * 0.5 + ny * bendPx;
  const out: Point2D[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const inv = 1 - t;
    out.push({
      x: inv * inv * from.x + 2 * inv * t * cx + t * t * to.x,
      y: inv * inv * from.y + 2 * inv * t * cy + t * t * to.y,
    });
  }
  return out;
}

/** 采样 S 型游龙/藤蔓轨迹，供木/水/火系术法墨带使用 */
export function sampleSerpentArc(from: Point2D, to: Point2D, amplitudePx: number, steps = 24): Point2D[] {
  const count = Math.max(2, steps);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const out: Point2D[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.sin(t * Math.PI * 2.15) * amplitudePx * envelope;
    out.push({
      x: from.x + dx * t + nx * wave,
      y: from.y + dy * t + ny * wave,
    });
  }
  return out;
}

/** 计算宣纸渗墨溶解进度 [0..1] */
export function computeDissolveProgress(elapsedMs: number, durationMs: number, dissolveStartRatio: number): number {
  if (durationMs <= 0) return 1;
  const ratio = Math.min(1, Math.max(0, elapsedMs / durationMs));
  const start = Math.min(0.95, Math.max(0, dissolveStartRatio));
  if (ratio <= start) return 0;
  return (ratio - start) / (1 - start);
}
