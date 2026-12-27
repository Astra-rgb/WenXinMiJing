import { ELEMENT_LABELS } from '../core/constants/taxonomy.constants';
import { getSkillAtLevel, type SkillDef, type SkillEffectTag, type SkillTargetKind } from './tables/skills.table';

export const SKILL_TARGET_KIND_LABELS: Record<SkillTargetKind, string> = {
  enemy: '敌方单体',
  ally: '友方单体',
  self: '自身',
  all_enemies: '敌方全体',
  all_allies: '我方全体',
  enemies_in_slots: '敌方多目标',
};

export interface SkillCasterContext {
  atk: number;
  skillMultiplier?: number;
}

export interface SkillPresentation {
  ap: number;
  cd: number;
  cdText: string;
  cdCompact: string;
  positionText: string;
  targetLabel: string;
  primaryMetrics: string[];
  extraEffects: string[];
  compactSummary: string;
  fullLines: string[];
}

function toNonNegInt(value: number): number {
  return Math.max(0, Math.round(value));
}

/** 技能基础冷却文案 */
export function formatSkillCd(cd: number, _compact = false): string {
  const safeCd = Math.max(1, Math.round(cd));
  return `冷却 ${safeCd}`;
}

/** 战斗中实时剩余冷却文案 */
export function formatLiveCooldown(cooldown: number, _compact = false): string {
  const safe = Math.max(0, Math.round(cooldown));
  if (safe <= 0) return '';
  return `冷却 ${safe}`;
}

/** 施法站位与目标站位文字描述 */
export function formatSkillPositions(skill: SkillDef): string {
  const castText = `${skill.castSlots.join('/')}号位`;
  if (skill.targetKind === 'self') return `施法 ${castText} → 自身`;
  if (skill.targetKind === 'all_allies') return `施法 ${castText} → 我方全体`;
  if (skill.targetKind === 'all_enemies') return `施法 ${castText} → 敌方全体`;
  if (skill.targetKind === 'enemies_in_slots') return `施法 ${castText} → 敌方 ${skill.targetSlots.join('/')}号位（群攻）`;
  const targetPrefix = skill.targetKind === 'ally' ? '友方' : '敌方';
  return `施法 ${castText} → ${targetPrefix} ${skill.targetSlots.join('/')}号位`;
}

function formatRatioMetric(
  label: string,
  ratio: number,
  caster?: SkillCasterContext,
  suffix = '',
): string {
  const pct = toNonNegInt(ratio * 100);
  if (caster && caster.atk > 0) {
    const est = Math.max(1, Math.round(caster.atk * ratio * (caster.skillMultiplier ?? 1)));
    return `${label} ${pct}% 灵力（约 ${est}）${suffix}`;
  }
  return `${label} ${pct}% 灵力${suffix}`;
}

function formatCompactRatioMetric(label: string, ratio: number, caster?: SkillCasterContext): string {
  const pct = toNonNegInt(ratio * 100);
  if (caster && caster.atk > 0) {
    const est = Math.max(1, Math.round(caster.atk * ratio * (caster.skillMultiplier ?? 1)));
    return `${label}${pct}%(~${est})`;
  }
  return `${label}${pct}%`;
}

function formatExtraTag(
  tag: SkillEffectTag,
  skill: SkillDef,
  controlChance: number,
  compact: boolean,
): string | null {
  const elLabel = ELEMENT_LABELS[skill.element];
  const chanceFull = controlChance > 0 ? `，${toNonNegInt(controlChance * 100)}%概率` : '';
  const chanceCompact = controlChance > 0 ? `${toNonNegInt(controlChance * 100)}%` : '';

  switch (tag) {
    case 'damage':
    case 'heal':
    case 'shield':
    case 'regen':
    case 'burn':
      return null;
    case 'resist_down':
      return compact ? `${elLabel}抗-25` : `目标${elLabel}抗 -25（2回合）`;
    case 'resist_up':
      return compact ? '全抗+15' : '全抗 +15（2回合）';
    case 'atk_down':
      return compact ? '灵力-25%' : '目标灵力 -25%（2回合）';
    case 'damage_taken_up':
      return compact ? '易伤+15%' : '目标易伤 +15%（2回合）';
    case 'crit_up': {
      const val = skill.id === 'skill_metal_4' ? 30 : 20;
      return compact ? `暴击+${val}%` : `暴击 +${val}%（2回合）`;
    }
    case 'crit_bonus':
      return compact ? '本击暴击+20%' : '本击暴击 +20%';
    case 'pierce':
      if (skill.id === 'skill_metal_4') {
        return compact ? '穿刺暴击+40%' : '穿刺增益 +40% 暴击（2回合）';
      }
      return compact ? '无视35%抗' : '无视 35% 抗性';
    case 'kill_ap':
      return compact ? '击杀+2行动点' : '击杀回 +2 行动点';
    case 'ap_gain':
      return compact ? '友方+1行动点' : '其余友方回 +1 行动点';
    case 'dao_heart':
      return compact ? '道心+15' : '道心 +15';
    case 'cleanse':
      return compact ? '净化负面' : '净化负面状态';
    case 'taunt':
      return compact ? '嘲讽2回' : '嘲讽（2回合）';
    case 'guard':
      return compact ? '守护2回' : '守护援护（2回合）';
    case 'slow':
      return compact ? `减速-20${chanceCompact ? `(${chanceCompact})` : ''}` : `减速 -20（2回合${chanceFull}）`;
    case 'root':
      return compact ? `定身${chanceCompact ? `(${chanceCompact})` : ''}` : `定身禁换位（2回合${chanceFull}）`;
    case 'stun':
      return compact ? `眩晕${chanceCompact ? `(${chanceCompact})` : ''}` : `眩晕（1回合${chanceFull}）`;
    case 'ignite':
      return compact ? '引火强化' : '引火强化';
    case 'self_advance':
      return compact ? '前进1格' : '自身前进 1 格';
    case 'self_retreat':
      return compact ? '后撤1格' : '自身后撤 1 格';
    case 'target_pull':
      return compact ? '拉近1格' : '拉近目标 1 格';
    case 'target_push':
      return compact ? '击退1格' : '击退目标 1 格';
  }
}

/** 技能效果、数值与站位展示的单一事实源 */
export function describeSkillEffects(
  skill: SkillDef,
  level: number,
  caster?: SkillCasterContext,
): SkillPresentation {
  const effective = getSkillAtLevel(skill, level);
  const elLabel = ELEMENT_LABELS[skill.element];
  const targetLabel = SKILL_TARGET_KIND_LABELS[skill.targetKind];
  const positionText = formatSkillPositions(skill);

  const primaryMetrics: string[] = [];
  const compactParts: string[] = [];

  if (effective.power > 0) {
    primaryMetrics.push(formatRatioMetric('伤害', effective.power, caster, `（${elLabel}系）`));
    compactParts.push(formatCompactRatioMetric('伤', effective.power, caster));
  }
  if (effective.healRatio > 0) {
    primaryMetrics.push(formatRatioMetric('治疗', effective.healRatio, caster));
    compactParts.push(formatCompactRatioMetric('治', effective.healRatio, caster));
  }
  if (effective.shieldRatio > 0) {
    primaryMetrics.push(formatRatioMetric('护盾', effective.shieldRatio, caster));
    compactParts.push(formatCompactRatioMetric('盾', effective.shieldRatio, caster));
  }
  if (effective.regenRatio > 0) {
    const pct = toNonNegInt(effective.regenRatio * 100);
    const est = caster && caster.atk > 0 ? Math.max(1, Math.round(caster.atk * effective.regenRatio * (caster.skillMultiplier ?? 1))) : null;
    primaryMetrics.push(`回春 3 回合，每回合回血 ${pct}% 灵力${est !== null ? `（约 ${est}）` : ''}`);
    compactParts.push(est !== null ? `回春${pct}%(~${est})/回` : `回春${pct}%/回`);
  }
  if (effective.burnRatio > 0) {
    const pct = toNonNegInt(effective.burnRatio * 100);
    const est = caster && caster.atk > 0 ? Math.max(1, Math.round(caster.atk * effective.burnRatio * (caster.skillMultiplier ?? 1))) : null;
    primaryMetrics.push(`灼烧 2 回合，每回合伤 ${pct}% 灵力${est !== null ? `（约 ${est}）` : ''}`);
    compactParts.push(est !== null ? `灼烧${pct}%(~${est})/回` : `灼烧${pct}%/回`);
  }

  const extraEffects: string[] = [];
  const compactExtras: string[] = [];
  for (const tag of skill.effects) {
    const full = formatExtraTag(tag, skill, effective.controlChance, false);
    if (full) extraEffects.push(full);
    const short = formatExtraTag(tag, skill, effective.controlChance, true);
    if (short) compactExtras.push(short);
  }

  const fullLines: string[] = [...primaryMetrics];
  if (extraEffects.length > 0) {
    fullLines.push(`效果：${extraEffects.join('、')}`);
  }

  const compactSummary = [...compactParts, ...compactExtras].join(' · ');

  return {
    ap: toNonNegInt(effective.ap),
    cd: Math.max(1, toNonNegInt(effective.cd)),
    cdText: formatSkillCd(effective.cd, false),
    cdCompact: formatSkillCd(effective.cd, true),
    positionText,
    targetLabel,
    primaryMetrics,
    extraEffects,
    compactSummary: compactSummary || targetLabel,
    fullLines,
  };
}
