import { getTrait, type TraitDef } from '../../data/tables/traits.table';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { Tooltip } from '../primitives/Tooltip';

const MODIFIER_TEXT: Record<string, (value: number) => string> = {
  hpPct: (value) => `生命 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  atkPct: (value) => `攻击 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  critRate: (value) => `暴击 ${value > 0 ? '+' : ''}${value}%`,
  hitRate: (value) => `命中 ${value > 0 ? '+' : ''}${value}%`,
  evasion: (value) => `闪避 ${value > 0 ? '+' : ''}${value}%`,
  speedPct: (value) => `速度 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  resistPct: (value) => `五行抗性 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  deathDoorResist: (value) => `濒死抗性 +${value}%`,
  daoHeartTakenDelta: (value) => `道心扣减 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  initialAp: (value) => `开局 AP ${value > 0 ? '+' : ''}${value}`,
  apMaxDelta: (value) => `AP 上限 ${value > 0 ? '+' : ''}${value}`,
};

const FLAG_TEXT: Record<string, string> = {
  food_immunity_chance: '食物判定 30% 不消耗食物',
  food_extra_chance: '食物判定额外消耗 1 份',
  frontline_resist_12: '1 号位全抗 +12',
  frontline_atk_minus_15: '1 号位攻击 -15%',
  heal_bonus_18: '治疗量 +18%',
  low_hp_atk_25: '血量低于 35% 时攻击 +25%、暴击 +15%',
  crit_heal_6: '暴击时回复 6% 生命',
  crit_damage_25: '暴击伤害 +25%',
  swap_extra_ap: '换位额外消耗 1 AP',
  miasma_dao_heart_plus_5: '每节点道心额外 -5',
  skill_damage_10: '技能伤害 -10%',
  chest_dao_heart_15: '开箱道心 -15',
  entry_dao_heart_minus_30: '入场道心 -30',
  death_extra_ally_dao_heart_30: '阵亡时额外扣队友道心',
};

export function describeTrait(trait: TraitDef): string[] {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(trait.modifiers)) {
    const formatter = MODIFIER_TEXT[key];
    if (formatter && typeof value === 'number') lines.push(formatter(value));
  }
  for (const flag of trait.flags ?? []) {
    lines.push(FLAG_TEXT[flag] ?? flag);
  }
  return lines.length > 0 ? lines : ['无附加词条'];
}

export interface TraitBadgeProps {
  traitId: string;
  locked?: boolean;
  onClick?: () => void;
}

/** 性格标签：四阶纸纹色系 + UI-09 固化金印角标 */
export function TraitBadge({ traitId, locked, onClick }: TraitBadgeProps): JSX.Element | null {
  const trait = getTrait(traitId);
  if (!trait) return null;
  const sealSrc = locked ? resolveAsset('ui.trait_lock_seal').src : null;
  const className = `ink-trait t${trait.tier}${trait.polarity === 'negative' ? ' negative' : ''}${locked && !sealSrc ? ' locked-text' : ''}`;
  return (
    <Tooltip
      title={`${trait.name} · ${trait.polarity === 'positive' ? '正面' : '负面'} ${trait.tier} 阶${locked ? '（已固化）' : ''}`}
      content={describeTrait(trait).join('；')}
    >
      <span
        className={className}
        role={onClick ? 'button' : undefined}
        onClick={onClick}
        style={onClick ? { cursor: 'pointer' } : undefined}
      >
        <span>{trait.name}</span>
        {sealSrc && <img src={sealSrc} alt="固化" className="ink-trait-seal-img" draggable={false} />}
      </span>
    </Tooltip>
  );
}
