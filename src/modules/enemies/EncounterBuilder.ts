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
  outer: { hpMul: 1.0, eliteHpMul: 1.0, atkMul: 1.0, speedBonus: 0, resistBonus: 0, penetration: 0, hitBonus: 0, evasionBonus: 0, critBonus: 0, bossControlResist: 0 },
  deep: { hpMul: 1.75, eliteHpMul: 2.0, atkMul: 1.35, speedBonus: 1, resistBonus: 6, penetration: 8, hitBonus: 3, evasionBonus: 2, critBonus: 2, bossControlResist: 0.2 },
  abyss: { hpMul: 3.3, eliteHpMul: 3.8, atkMul: 1.85, speedBonus: 2, resistBonus: 14, penetration: 16, hitBonus: 6, evasionBonus: 4, critBonus: 4, bossControlResist: 0.35 },
  ancient: { hpMul: 5.4, eliteHpMul: 6.4, atkMul: 2.4, speedBonus: 3, resistBonus: 20, penetration: 24, hitBonus: 10, evasionBonus: 6, critBonus: 6, bossControlResist: 0.5 },
};

export function getEncounterScaling(tier: ExpeditionTier = 'outer'): TierEnemyScaling {
  return TIER_ENEMY_SCALING[tier];
}

export const MINIBOSS_LEADER_HP_MUL = 1.35;
export const MINIBOSS_LEADER_ATK_MUL = 1.15;
export const TUTORIAL_BOSS_HP_MULS = [0.75, 0.7, 0.7] as const;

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
  } else {
    const crowRoll = randomChance(rng, 0.5);
    rng = crowRoll.rngState;
    const puppetRoll = randomInt(rng, 1, 2);
    rng = puppetRoll.rngState;
    const puppetCount = puppetRoll.value;
    const crowCount = crowRoll.value ? 1 : 0;
    const foxCount = 4 - puppetCount - crowCount;
    for (let index = 0; index < puppetCount; index += 1) composition.push(getMonster('monster_rotten_wood_puppet'));
    for (let index = 0; index < foxCount; index += 1) composition.push(getMonster('monster_crimson_tail_fox'));
    if (crowCount === 1) composition.push(getMonster('monster_heart_corrupt_crow'));
  }

  const scaling = getEncounterScaling(tier);
  const units = composition.slice(0, 4).map((monster, index) => {
    const position = (index + 1) as PositionSlot;
    const unit = new EnemyEntity(monster, position).toCombatUnit(position);
    const hpMul = kind === 'tutorial_boss'
      ? (TUTORIAL_BOSS_HP_MULS[index] ?? 1)
      : (monster.elite ? scaling.eliteHpMul : scaling.hpMul) * (kind === 'miniboss' && index === 0 ? MINIBOSS_LEADER_HP_MUL : 1);
    const scaledHp = Math.round(monster.hp * hpMul);
    return { ...unit, hp: scaledHp, maxHp: scaledHp };
  });
  return { nextState: units, events: [], rngState: rng };
}
