import {
  CLEAR_MIASMA_CRIT_BONUS,
  CLEAR_MIASMA_HIT_BONUS,
  RESISTANCE_MAX,
  RESISTANCE_MIN,
  SHIELD_RATIO_CAP,
} from '../../core/constants/combat.constants';
import { ELEMENT_LABELS } from '../../core/constants/taxonomy.constants';
import type { CombatState, CombatUnit } from '../../core/types/common.types';
import { ENLIGHTENMENTS } from '../../data/tables/enlightenment.table';
import { getSkillAtLevel, SKILLS } from '../../data/tables/skills.table';
import { hasTreasureFlag } from '../../data/tables/treasures.table';
import { clamp } from '../../core/utils/math';
import { isEnlightenmentActive } from '../disciples/DaoHeartSystem';
import { computeSplitDamage, critChance, hitChance } from '../stats/CombatFormulas';
import { effectiveUnitStats } from './SkillExecutor';

export interface TargetSkillForecast {
  kind: 'attack' | 'support';
  hitRate?: number;
  critRate?: number;
  normalDamage?: number;
  critDamage?: number;
  healAmount?: number;
  shieldAmount?: number;
  tags: string[];
  resistNote?: string;
  lethal?: boolean;
  displacementTag?: string;
}

/** 战前实时演算施法者对指定目标的命中率、暴击率、伤害/回复与位移预报 */
export function forecastSkillAgainstTarget(
  state: CombatState,
  caster: CombatUnit,
  target: CombatUnit,
  skillId: string,
): TargetSkillForecast | null {
  const skill = SKILLS[skillId];
  if (!skill) return null;

  const level = state.skillLevelsByUnit[caster.unitId]?.[skillId] ?? 1;
  let effective = getSkillAtLevel(skill, level);
  const casterTraitFlags = state.stats[caster.unitId]?.traitFlags ?? [];
  const casterEnlightenmentFlags = isEnlightenmentActive(caster)
    ? (ENLIGHTENMENTS[caster.lockedEnlightenmentId ?? '']?.flags ?? [])
    : [];
  if (casterTraitFlags.includes('skill_damage_10')) {
    effective = { ...effective, power: effective.power * 0.9 };
  }
  const atkStats = effectiveUnitStats(state, caster);
  const defStats = effectiveUnitStats(state, target);

  const isAttack = skill.targetKind === 'enemy' || skill.targetKind === 'all_enemies' || skill.targetKind === 'enemies_in_slots';
  const tags: string[] = [];
  let displacementTag: string | undefined;

  if (skill.effects.includes('target_pull')) {
    displacementTag = '←拉1';
    tags.push(displacementTag);
  } else if (skill.effects.includes('target_push')) {
    displacementTag = '→推1';
    tags.push(displacementTag);
  }
  if (skill.effects.includes('self_advance')) tags.push('前压');
  if (skill.effects.includes('self_retreat')) tags.push('后撤');
  if (skill.effects.includes('burn')) tags.push('灼烧');
  if (skill.effects.includes('ignite')) tags.push('引爆灼烧');
  if (skill.effects.includes('resist_down')) tags.push('破抗');
  if (skill.effects.includes('atk_down')) tags.push('降攻');
  if (skill.effects.includes('damage_taken_up')) tags.push('易伤');

  const effectiveControlChance = clamp(effective.controlChance * (1 - clamp(defStats.controlResist ?? 0, 0, 0.9)), 0, 1);
  const ctrlPct = Math.round(effectiveControlChance * 100);
  if (skill.effects.includes('stun')) tags.push(`眩晕 ${ctrlPct}%`);
  if (skill.effects.includes('root')) tags.push(`定身 ${ctrlPct}%`);
  if (skill.effects.includes('slow')) tags.push(`迟缓 ${ctrlPct}%`);

  if (!isAttack) {
    const healMultiplier = casterTraitFlags.includes('heal_bonus_18') ? 1.18 : 1;
    const targetHealMultiplier = isEnlightenmentActive(target)
      && Boolean(ENLIGHTENMENTS[target.lockedEnlightenmentId ?? '']?.flags.includes('heal_bonus_20'))
      ? 1.2
      : 1;
    const healAmount = effective.healRatio > 0
      ? Math.max(1, Math.round(Math.round(atkStats.atk * effective.healRatio * atkStats.skillMultiplier * healMultiplier) * targetHealMultiplier))
      : undefined;
    const shieldAmount = effective.shieldRatio > 0
      ? Math.max(1, Math.min(Math.round(atkStats.atk * effective.shieldRatio * atkStats.skillMultiplier), Math.round(target.maxHp * SHIELD_RATIO_CAP)))
      : undefined;
    if (skill.effects.includes('regen')) tags.push('回春');
    if (skill.effects.includes('cleanse')) tags.push('净化');
    if (skill.effects.includes('crit_up')) tags.push('暴击↑');
    if (skill.effects.includes('resist_up')) tags.push('全抗↑');
    if (skill.effects.includes('taunt')) tags.push('嘲讽');
    if (skill.effects.includes('guard')) tags.push('护持');
    if (skill.effects.includes('pierce')) tags.push('破甲');
    if (skill.effects.includes('ap_gain')) tags.push('灵气+1');
    if (skill.effects.includes('dao_heart')) tags.push('道心+');

    return {
      kind: 'support',
      healAmount,
      shieldAmount,
      tags: tags.slice(0, 4),
      displacementTag,
    };
  }

  const clearMiasma = state.miasma <= 20;
  const hit = Math.round(hitChance(atkStats.hitRate, defStats.evasion, clearMiasma ? CLEAR_MIASMA_HIT_BONUS : 0));
  const critBonus = (skill.effects.includes('crit_bonus') ? 20 : 0) + (clearMiasma ? CLEAR_MIASMA_CRIT_BONUS : 0);
  const crit = Math.round(critChance(atkStats.critRate, critBonus));

  const nextDamageStatus = caster.statuses.find((s) => s.kind === 'next_damage_up');
  const nextDamageBonus = nextDamageStatus ? nextDamageStatus.potency / 100 : 0;
  const skillMultiplier = atkStats.skillMultiplier * (1 + nextDamageBonus);

  const pierceStatus = caster.statuses.find((s) => s.kind === 'pierce');
  const metalPierce = skill.element === 'metal'
    && (hasTreasureFlag(state.treasureByDisciple[caster.sourceId] ?? [], 'metal_pierce_20')
      || (state.stats[caster.unitId]?.treasureFlags ?? []).includes('metal_pierce_20'))
    ? 20
    : 0;
  const penetration = (pierceStatus?.potency ?? (skill.effects.includes('pierce') ? 35 : 0)) + metalPierce;
  const rawResist = defStats.resistances[skill.element];
  const takenUp = target.statuses.find((s) => s.kind === 'damage_taken_up')?.potency ?? 0;
  let critDamageBonus = 0;
  if (casterEnlightenmentFlags.includes('crit_damage_25')) critDamageBonus += 0.25;
  if (casterTraitFlags.includes('crit_damage_25')) critDamageBonus += 0.25;

  const normalResult = effective.power > 0
    ? computeSplitDamage({
        atk: atkStats.atk,
        power: effective.power,
        skillMultiplier,
        resistance: rawResist,
        penetration,
        crit: false,
        damageTakenUp: takenUp,
        critDamageBonus: 0,
      }, target.shield)
    : null;
  const critResult = effective.power > 0
    ? computeSplitDamage({
        atk: atkStats.atk,
        power: effective.power,
        skillMultiplier,
        resistance: rawResist,
        penetration,
        crit: true,
        damageTakenUp: takenUp,
        critDamageBonus,
      }, target.shield)
    : null;

  const normalDamage = normalResult ? normalResult.totalDamage : 0;
  const critDamage = critResult ? critResult.totalDamage : 0;

  const elLabel = ELEMENT_LABELS[skill.element];
  let resistNote: string | undefined;
  if (penetration > 0 && rawResist > 0) {
    resistNote = `破甲 -${penetration}%`;
  } else if (rawResist !== 0) {
    const pct = clamp(Math.round(rawResist), RESISTANCE_MIN, RESISTANCE_MAX);
    resistNote = pct > 0 ? `${elLabel}抗 ${pct}%` : `弱${elLabel} ${pct}%`;
  }

  const lethal = Boolean(normalResult && normalResult.totalDamage > 0 && target.faction === 'enemy' && normalResult.hpDamage >= target.hp && (target.shield <= 0 || normalResult.shieldBroken));

  return {
    kind: 'attack',
    hitRate: hit,
    critRate: crit,
    normalDamage,
    critDamage,
    tags: tags.slice(0, 4),
    resistNote,
    lethal,
    displacementTag,
  };
}
