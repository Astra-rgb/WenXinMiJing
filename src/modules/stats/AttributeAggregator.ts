import {
  AP_MAX,
  DEATH_DOOR_RESIST_BASE,
  DEATH_DOOR_RESIST_MAX,
  ELEMENTS,
  RESISTANCE_MAX,
  RESISTANCE_MIN,
} from '../../core/constants/combat.constants';
import { clamp } from '../../core/utils/math';
import type {
  ComputedStats,
  Disciple,
  ElementType,
  LegacyWillRef,
  PositionSlot,
  StatusInstance,
} from '../../core/types/common.types';
import { getLegacyWillBonus } from '../sect/MemorialService';
import { calculateSpiritRoot } from './SpiritRootCalculator';
import { getTrait } from '../../data/tables/traits.table';
import { getTreasure } from '../../data/tables/treasures.table';

interface BasePanel {
  hp: number;
  atk: number;
  critRate: number;
  hitRate: number;
  evasion: number;
  speed: number;
  resistances: Record<ElementType, number>;
}

const BASE_PANELS: Record<ElementType, BasePanel> = {
  metal: { hp: 95, atk: 26, critRate: 12, hitRate: 92, evasion: 8, speed: 11, resistances: { metal: 20, wood: 5, water: 10, fire: 5, earth: 10 } },
  wood: { hp: 110, atk: 20, critRate: 8, hitRate: 92, evasion: 10, speed: 12, resistances: { metal: 5, wood: 20, water: 15, fire: 0, earth: 10 } },
  water: { hp: 98, atk: 21, critRate: 8, hitRate: 94, evasion: 14, speed: 13, resistances: { metal: 10, wood: 10, water: 20, fire: 10, earth: 0 } },
  fire: { hp: 92, atk: 25, critRate: 10, hitRate: 95, evasion: 8, speed: 11, resistances: { metal: 10, wood: 10, water: 0, fire: 20, earth: 10 } },
  earth: { hp: 130, atk: 19, critRate: 6, hitRate: 90, evasion: 5, speed: 8, resistances: { metal: 12, wood: 12, water: 12, fire: 12, earth: 25 } },
};

const FAVORED: Record<ElementType, ('hp' | 'atk' | 'speed' | 'evasion' | 'crit' | 'hit' | 'resist_all')[]> = {
  metal: ['atk', 'crit'],
  wood: ['hp', 'speed'],
  water: ['speed', 'evasion'],
  fire: ['atk', 'hit'],
  earth: ['hp', 'resist_all'],
};

export interface AggregateContext {
  position?: PositionSlot;
  hpRatio?: number;
  statuses?: StatusInstance[];
  extras?: Partial<ComputedStats>;
  /** 全宗门当前生效的唯一遗志印记（实时动态聚合，不写回存档） */
  activeLegacyWill?: LegacyWillRef | null;
}

export function computeDiscipleStats(disciple: Disciple, context: AggregateContext = {}): ComputedStats {
  const base = BASE_PANELS[disciple.element];
  const levelSteps = Math.max(0, disciple.level - 1);
  const spiritRoot = calculateSpiritRoot(disciple.spiritRootValue);
  const bonus = spiritRoot.attrBonusPct;
  let skillMultiplier = spiritRoot.skillMultiplier;
  const favored = FAVORED[disciple.element];

  let maxHp = base.hp * (1 + levelSteps * 0.1);
  let atk = base.atk * (1 + levelSteps * 0.1);
  let critRate = base.critRate + levelSteps;
  let hitRate = base.hitRate + levelSteps;
  let evasion = base.evasion;
  let speed = base.speed + levelSteps;
  const resistances = { ...base.resistances };

  const applyFavored = (key: (typeof favored)[number]) => {
    switch (key) {
      case 'hp': maxHp *= 1 + bonus / 100; break;
      case 'atk': atk *= 1 + bonus / 100; break;
      case 'speed': speed *= 1 + bonus / 100; break;
      case 'evasion': evasion += bonus; break;
      case 'crit': critRate += bonus; break;
      case 'hit': hitRate += bonus; break;
      case 'resist_all': for (const element of ELEMENTS) resistances[element] += bonus; break;
    }
  };
  favored.forEach(applyFavored);

  const spiritForgeSteps = clamp(disciple.spiritForgeTier ?? disciple.forgeTier, 0, 5);
  const hpForgeSteps = clamp(disciple.hpForgeTier ?? disciple.forgeTier, 0, 5);
  maxHp *= 1 + hpForgeSteps * 0.1;
  atk *= 1 + spiritForgeSteps * 0.1;

  let deathDoorResist = DEATH_DOOR_RESIST_BASE;
  let daoHeartTakenMultiplier = 1;
  let apBonus = 0;
  let apMax = AP_MAX;
  let healMultiplier = 1;

  const allTraits = [...disciple.positiveTraits, ...disciple.negativeTraits];
  const traitFlags = allTraits.flatMap((slot) => getTrait(slot.id)?.flags ?? []);
  const treasureFlags = disciple.treasureIds.flatMap((id) => (id ? (getTreasure(id)?.flags ?? []) : []));
  for (const slot of allTraits) {
    const trait = getTrait(slot.id);
    if (!trait) continue;
    const mod = trait.modifiers;
    if (mod.hpPct) maxHp *= 1 + mod.hpPct;
    if (mod.atkPct) atk *= 1 + mod.atkPct;
    if (mod.critRate) critRate += mod.critRate;
    if (mod.hitRate) hitRate += mod.hitRate;
    if (mod.evasion) evasion += mod.evasion;
    if (mod.speedPct) speed *= 1 + mod.speedPct;
    if (mod.resistPct) for (const element of ELEMENTS) resistances[element] += mod.resistPct * 100;
    if (mod.deathDoorResist) deathDoorResist += mod.deathDoorResist;
    if (mod.daoHeartTakenDelta) daoHeartTakenMultiplier += mod.daoHeartTakenDelta;
    if (mod.initialAp) apBonus += mod.initialAp;
    if (mod.apMaxDelta) apMax += mod.apMaxDelta;
  }

  for (const treasureId of disciple.treasureIds) {
    if (!treasureId) continue;
    const treasure = getTreasure(treasureId);
    if (!treasure) continue;
    const mod = treasure.modifiers;
    if (mod.hpPct) maxHp *= 1 + mod.hpPct;
    if (mod.atkPct) atk *= 1 + mod.atkPct;
    if (mod.critRate) critRate += mod.critRate;
    if (mod.hitRate) hitRate += mod.hitRate;
    if (mod.evasion) evasion += mod.evasion;
    if (mod.speedPct) speed *= 1 + mod.speedPct;
    if (mod.resistPct) for (const element of ELEMENTS) resistances[element] += mod.resistPct * 100;
    if (mod.deathDoorResist) deathDoorResist += mod.deathDoorResist;
    if (mod.apBonus) apBonus += mod.apBonus;
  }

  // 破境命格（问心雷劫觉醒，去重后逐项生效）
  for (const perkId of new Set(disciple.realmPerks ?? [])) {
    switch (perkId) {
      case 'perk_foundation_ap_max':
        apMax += 1;
        break;
      case 'perk_golden_core_dao_guard':
        daoHeartTakenMultiplier *= 0.85;
        break;
      case 'perk_nascent_soul_body':
        deathDoorResist += 12;
        break;
      default:
        break;
    }
  }

  // 全宗门唯一遗志印记：实时按五行 × 生前等级梯度叠加（切换不写回存档）
  if (context.activeLegacyWill) {
    const willBonus = getLegacyWillBonus(context.activeLegacyWill);
    if (willBonus.hpPct) maxHp *= 1 + willBonus.hpPct;
    if (willBonus.atkPct) atk *= 1 + willBonus.atkPct;
    if (willBonus.critRate) critRate += willBonus.critRate;
    if (willBonus.hitRate) hitRate += willBonus.hitRate;
    if (willBonus.evasion) evasion += willBonus.evasion;
    if (willBonus.speed) speed += willBonus.speed;
    if (willBonus.resistPct) for (const element of ELEMENTS) resistances[element] += willBonus.resistPct * 100;
    if (willBonus.deathDoorResist) deathDoorResist += willBonus.deathDoorResist;
    if (willBonus.healPct) healMultiplier *= 1 + willBonus.healPct;
    if (willBonus.skillDamagePct) skillMultiplier *= 1 + willBonus.skillDamagePct;
  }

  if (context.position === 1 && traitFlags.includes('frontline_resist_12')) {
    for (const element of ELEMENTS) resistances[element] += 12;
  }
  if (context.position === 1 && traitFlags.includes('frontline_atk_minus_15')) {
    atk *= 0.85;
  }
  if (context.hpRatio !== undefined && context.hpRatio < 0.35 && traitFlags.includes('low_hp_atk_25')) {
    atk *= 1.25;
    critRate += 15;
  }

  const stats: ComputedStats = {
    maxHp: Math.round(maxHp),
    atk: Math.round(atk * 100) / 100,
    critRate: critRate,
    hitRate: hitRate,
    evasion: evasion,
    speed: Math.round(speed * 100) / 100,
    resistances: Object.fromEntries(
      ELEMENTS.map((element) => [element, clamp(resistances[element], RESISTANCE_MIN, RESISTANCE_MAX)]),
    ) as Record<ElementType, number>,
    deathDoorResist: clamp(deathDoorResist, 0, DEATH_DOOR_RESIST_MAX),
    skillMultiplier,
    daoHeartTakenMultiplier: Math.max(0, daoHeartTakenMultiplier),
    apBonus,
    apMax,
    healMultiplier,
    traitFlags,
    treasureFlags,
  };

  return applyStatuses(stats, context.statuses ?? []);
}

/**
 * 将聚合后的面板属性同步写回弟子存档；装备/性格/强化/结算变更均经此统一口径。
 * 不传动态战内 position/hpRatio，确保存档面板与无上下文聚合格式完全一致。
 */
export function syncDisciplePanel(
  disciple: Disciple,
  options?: { healByMaxHpDelta?: boolean; fullHeal?: boolean },
): Disciple {
  const stats = computeDiscipleStats(disciple);
  const hp = options?.fullHeal
    ? stats.maxHp
    : options?.healByMaxHpDelta
      ? Math.min(stats.maxHp, disciple.hp + Math.max(0, stats.maxHp - disciple.maxHp))
      : Math.min(stats.maxHp, disciple.hp);
  return {
    ...disciple,
    maxHp: stats.maxHp,
    hp,
    atk: stats.atk,
    critRate: stats.critRate,
    hitRate: stats.hitRate,
    evasion: stats.evasion,
    speed: stats.speed,
    resistances: { ...stats.resistances },
    deathDoorResist: stats.deathDoorResist,
  };
}

export function applyStatuses(stats: ComputedStats, statuses: readonly StatusInstance[]): ComputedStats {
  const next: ComputedStats = {
    ...stats,
    resistances: { ...stats.resistances },
  };
  for (const status of statuses) {
    const amount = status.potency;
    switch (status.kind) {
      case 'resist_up':
      case 'resist_down': {
        const delta = status.kind === 'resist_down' ? -amount : amount;
        const targets = status.element ? [status.element] : ELEMENTS;
        for (const element of targets) {
          next.resistances[element] = clamp(next.resistances[element] + delta, RESISTANCE_MIN, RESISTANCE_MAX);
        }
        break;
      }
      case 'atk_up': next.atk *= 1 + amount / 100; break;
      case 'atk_down': next.atk *= 1 - amount / 100; break;
      case 'hit_up': next.hitRate += amount; break;
      case 'crit_up': next.critRate += amount; break;
      case 'evasion_up': next.evasion += amount; break;
      case 'evasion_down': next.evasion -= amount; break;
      case 'slow': next.speed *= 1 - amount / 100; break;
      default: break;
    }
  }
  return next;
}
