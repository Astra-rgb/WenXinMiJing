import type { CombatUnit, EncounterKind, EngineResult, ExpeditionTier, PositionSlot } from '../../core/types/common.types';
import { randomChance, randomInt } from '../../core/utils/rng';
import { getMonster, type MonsterDef } from '../../data/tables/monsters.table';
import { EnemyEntity } from './EnemyEntity';

export interface TierEnemyScaling {
  hpMul: number;
  eliteHpMul: number;
  atkMul: number;
  speedBonus: number;
  resistBonus: number;
  penetration: number;
  hitBonus: number;
  evasionBonus: number;
  critBonus: number;
  bossControlResist: number;
}

export const TIER_ENEMY_SCALING: Record<ExpeditionTier, TierEnemyScaling> = {
  outer: { hpMul: 0.52, eliteHpMul: 0.55, atkMul: 0.9, speedBonus: 0, resistBonus: 0, penetration: 0, hitBonus: 0, evasionBonus: 0, critBonus: 0, bossControlResist: 0 },
  deep: { hpMul: 0.92, eliteHpMul: 0.98, atkMul: 2.85, speedBonus: 1, resistBonus: 6, penetration: 12, hitBonus: 3, evasionBonus: 2, critBonus: 2, bossControlResist: 0.2 },
  abyss: { hpMul: 1.95, eliteHpMul: 2.1, atkMul: 3.55, speedBonus: 2, resistBonus: 14, penetration: 18, hitBonus: 6, evasionBonus: 4, critBonus: 4, bossControlResist: 0.35 },
  ancient: { hpMul: 3.0, eliteHpMul: 3.2, atkMul: 4.15, speedBonus: 3, resistBonus: 20, penetration: 24, hitBonus: 10, evasionBonus: 6, critBonus: 6, bossControlResist: 0.5 },
};

export function getEncounterScaling(tier: ExpeditionTier = 'outer'): TierEnemyScaling {
  return TIER_ENEMY_SCALING[tier];
}

export const MINIBOSS_LEADER_HP_MUL = 1.35;
export const MINIBOSS_LEADER_ATK_MUL = 1.15;
export const TUTORIAL_BOSS_HP_MULS = [0.75, 0.7, 0.7] as const;
/** 序章「封魔残章」三幕元婴先贤节奏下的固定敌人血量倍率 */
export const PROLOGUE_1_HP_MULS = [1.4, 1.5] as const;
export const PROLOGUE_3_HP_MULS = [1.8, 2.2] as const;
export const PROLOGUE_BOSS_HP_MULS = [2.2, 1.4] as const;
export const PROLOGUE_BOSS_DISPLAY_NAME = '无相天魔';

export function buildEncounter(
  kind: EncounterKind,
  rngState: number,
  tier: ExpeditionTier = 'outer',
): EngineResult<CombatUnit[]> {
  let rng = rngState;
  const composition: MonsterDef[] = [];

  // 心魔幻境全员心魔战：不生成怪物，由 CombatEngine 用全员执念投影构建敌方阵容
  if (kind === 'heart_demon_trial') {
    return { nextState: [], events: [], rngState: rng };
  }

  if (kind === 'elite') {
    composition.push(
      getMonster('monster_stone_smash_ape'),
      getMonster('monster_rotten_wood_puppet'),
      getMonster('monster_crimson_tail_fox'),
      getMonster('monster_crimson_tail_fox'),
    );
  } else if (kind === 'miniboss') {
    composition.push(
      getMonster('monster_rotten_wood_puppet'),
      getMonster('monster_rotten_wood_puppet'),
      getMonster('monster_crimson_tail_fox'),
      getMonster('monster_heart_corrupt_crow'),
    );
  } else if (kind === 'tutorial_boss') {
    composition.push(
      getMonster('monster_rotten_wood_puppet'),
      getMonster('monster_crimson_tail_fox'),
      getMonster('monster_heart_corrupt_crow'),
    );
  } else if (kind === 'prologue_1') {
    // 第 1 幕「初阵」：低血腐木傀儡 + 赤尾炎狐
    composition.push(
      getMonster('monster_rotten_wood_puppet'),
      getMonster('monster_crimson_tail_fox'),
    );
  } else if (kind === 'prologue_3') {
    // 第 3 幕「问心」：1 号位腐木傀儡重击 + 2 号位蚀心妖鸦先手蚀心
    composition.push(
      getMonster('monster_rotten_wood_puppet'),
      getMonster('monster_heart_corrupt_crow'),
    );
  } else if (kind === 'prologue_boss') {
    // 第 4 幕「封魔」：无相天魔·画影（暗墨紫剪影 + 专属名牌）+ 蚀心妖鸦
    composition.push(
      getMonster('monster_stone_smash_ape'),
      getMonster('monster_heart_corrupt_crow'),
    );
  } else {
    // 前期（外围）普通战 3 怪加快节奏；筑基及后续恢复满编 4 怪
    const enemyCount = tier === 'outer' ? 3 : 4;
    const crowRoll = randomChance(rng, 0.5);
    rng = crowRoll.rngState;
    const puppetRoll = randomInt(rng, 1, enemyCount === 3 ? 1 : 2);
    rng = puppetRoll.rngState;
    const puppetCount = puppetRoll.value;
    const crowCount = crowRoll.value ? 1 : 0;
    const foxCount = enemyCount - puppetCount - crowCount;
    for (let index = 0; index < puppetCount; index += 1) composition.push(getMonster('monster_rotten_wood_puppet'));
    for (let index = 0; index < foxCount; index += 1) composition.push(getMonster('monster_crimson_tail_fox'));
    if (crowCount === 1) composition.push(getMonster('monster_heart_corrupt_crow'));
  }

  const scaling = getEncounterScaling(tier);
  const prologueMuls: readonly number[] | null = kind === 'prologue_1'
    ? PROLOGUE_1_HP_MULS
    : kind === 'prologue_3'
      ? PROLOGUE_3_HP_MULS
      : kind === 'prologue_boss'
        ? PROLOGUE_BOSS_HP_MULS
        : null;
  const units = composition.slice(0, 4).map((monster, index) => {
    const position = (index + 1) as PositionSlot;
    const unit = new EnemyEntity(monster, position).toCombatUnit(position);
    const hpMul = prologueMuls
      ? (prologueMuls[index] ?? 1)
      : kind === 'tutorial_boss'
        ? (TUTORIAL_BOSS_HP_MULS[index] ?? 1)
        : (monster.elite ? scaling.eliteHpMul : scaling.hpMul) * (kind === 'miniboss' && index === 0 ? MINIBOSS_LEADER_HP_MUL : 1);
    const scaledHp = Math.round(monster.hp * hpMul);
    const overrides = kind === 'prologue_boss' && index === 0
      ? { displayNameOverride: PROLOGUE_BOSS_DISPLAY_NAME, isPrologueShadow: true }
      : {};
    return { ...unit, ...overrides, hp: scaledHp, maxHp: scaledHp };
  });
  return { nextState: units, events: [], rngState: rng };
}
