import type { CombatUnit, EngineResult, PositionSlot } from '../../core/types/common.types';
import { randomChance, randomInt } from '../../core/utils/rng';
import { getMonster, type MonsterDef } from '../../data/tables/monsters.table';
import { EnemyEntity } from './EnemyEntity';

export function buildEncounter(
  kind: 'normal' | 'elite',
  rngState: number,
): EngineResult<CombatUnit[]> {
  let rng = rngState;
  const composition: MonsterDef[] = [];

  if (kind === 'elite') {
    composition.push(
      getMonster('monster_stone_smash_ape'),
      getMonster('monster_rotten_wood_puppet'),
      getMonster('monster_crimson_tail_fox'),
      getMonster('monster_crimson_tail_fox'),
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

  const units = composition.slice(0, 4).map((monster, index) => new EnemyEntity(monster, (index + 1) as PositionSlot).toCombatUnit((index + 1) as PositionSlot));
  return { nextState: units, events: [], rngState: rng };
}
