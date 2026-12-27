import { getTrait, type TraitDef } from '../../data/tables/traits.table';
import { resolveAsset } from '../../data/manifests/assetRegistry';
import { Tooltip } from '../primitives/Tooltip';

const MODIFIER_TEXT: Record<string, (value: number) => string> = {
  hpPct: (value) => `生命 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  atkPct: (value) => `灵力 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  critRate: (value) => `暴击 ${value > 0 ? '+' : ''}${value}%`,
  hitRate: (value) => `命中 ${value > 0 ? '+' : ''}${value}%`,
  evasion: (value) => `闪避 ${value > 0 ? '+' : ''}${value}%`,
  speedPct: (value) => `速度 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  resistPct: (value) => `五行抗性 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  deathDoorResist: (value) => `濒死抗性 +${value}%`,
  daoHeartTakenDelta: (value) => `道心扣减 ${value > 0 ? '+' : ''}${Math.round(value * 100)}%`,
  initialAp: (value) => `开局行动点 ${value > 0 ? '+' : ''}${value}`,
  apMaxDelta: (value) => `行动点上限 ${value > 0 ? '+' : ''}${value}`,
};

const FLAG_TEXT: Record<string, string> = {
  food_immunity_chance: '食物判定 30% 不消耗食物',
  food_extra_chance: '食物判定额外消耗 1 份',
  frontline_resist_12: '1 号位全抗 +12',
  frontline_atk_minus_15: '1 号位灵力 -15%',
  heal_bonus_18: '治疗量 +18%',
  low_hp_atk_25: '血量低于 35% 时灵力 +25%、暴击 +15%',
  crit_heal_6: '暴击时回复 6% 生命',
  crit_damage_25: '暴击伤害 +25%',
  swap_extra_ap: '换位额外消耗 1 行动点',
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

function isDoubleEdgedNegative(trait: TraitDef): boolean {
  if (trait.polarity !== 'negative') return false;
  const m = trait.modifiers;
  return (
    (m.speedPct ?? 0) > 0 ||
    (m.critRate ?? 0) > 0 ||
    (m.atkPct ?? 0) > 0 ||
    (m.hpPct ?? 0) > 0
  );
}

/** 性格标签：遵循统一四品阶视觉规范（黄/玄/地/天），去除了文字阶位角标 */
export function TraitBadge({ traitId, locked, onClick }: TraitBadgeProps): JSX.Element | null {
  const trait = getTrait(traitId);
  if (!trait) return null;
  const sealSrc = locked ? resolveAsset('ui.trait_lock_seal').src : null;
  const doubleEdge = isDoubleEdgedNegative(trait);
  const className = [
    'ink-trait',
    `t${trait.tier}`,
    trait.polarity === 'negative' ? 'negative' : '',
    doubleEdge ? 'is-double-edge' : '',
    locked ? 'is-locked' : '',
    locked && !sealSrc ? 'locked-text' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Tooltip
      title={`${trait.name} · ${trait.polarity === 'positive' ? '正面' : '负面'} ${trait.tier} 阶${doubleEdge ? '（双刃）' : ''}${locked ? '（已固化）' : ''}`}
      content={describeTrait(trait).join('；')}
    >
      <span
        className={className}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={onClick ? (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClick();
          }
        } : undefined}
        style={onClick ? { cursor: 'pointer' } : undefined}
      >
        <span className="ink-trait-pip" aria-hidden="true" />
        <span className="ink-trait-name">{trait.name}</span>
        {trait.tier === 3 && <span className="ink-tier-crest is-t3" aria-hidden="true">◆</span>}
        {trait.tier === 4 && <span className="ink-tier-crest is-t4" aria-hidden="true">✦</span>}
        {sealSrc && <img src={sealSrc} alt="固化" className="ink-trait-seal-img" draggable={false} />}
      </span>
    </Tooltip>
  );
}
