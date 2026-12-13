import type { CombatUnit } from '../../core/types/common.types';
import { randomChance, randomPick } from '../../core/utils/rng';
import { MONSTERS } from '../../data/tables/monsters.table';
import { getDaoHeartPhase } from '../disciples/DaoHeartSystem';

export interface EnemyAction {
  unitId: string;
  skillId: string;
  targetUnitId: string;
}

export interface EnemyDecision {
  action: EnemyAction | null;
  rngState: number;
}

function living(units: CombatUnit[]): CombatUnit[] {
  return units.filter((unit) => unit.hp > 0);
}

export function chooseEnemyAction(
  unit: CombatUnit,
  allies: CombatUnit[],
  opponents: CombatUnit[],
  rngState: number,
): EnemyDecision {
  let rng = rngState;
  const phase = getDaoHeartPhase(unit.daoHeart);

  if (unit.faction === 'player' && phase === 'dusty') {
    const loseControl = randomChance(rng, 0.5);
    rng = loseControl.rngState;
    if (!loseControl.value) return { action: null, rngState: rng };
  }

  const monster = MONSTERS[unit.sourceId];
  if (!monster) {
    const skillId = Object.keys(unit.skillCooldowns)[0];
    const pool = living(opponents);
    const picked = randomPick(rng, pool);
    rng = picked.rngState;
    if (!skillId || !picked.value) return { action: null, rngState: rng };
    return { action: { unitId: unit.unitId, skillId, targetUnitId: picked.value.unitId }, rngState: rng };
  }
  const usable = monster.skills.filter(
    (skill) => (unit.skillCooldowns[skill.id] ?? 0) <= 0 && skill.castSlots.includes(unit.position),
  );
  if (usable.length === 0) return { action: null, rngState: rng };

  let selected = usable[0];
  const hide = usable.find((skill) => skill.id === 'monster_skill_fox_hide');
  const bark = usable.find((skill) => skill.id === 'monster_skill_bark_skin');
  const claw = usable.find((skill) => skill.id === 'monster_skill_claw');

  if (hide && unit.hp < unit.maxHp * 0.4) {
    selected = hide;
  } else if (bark && unit.position === 1 && unit.shield <= 0) {
    const roll = randomChance(rng, 0.55);
    rng = roll.rngState;
    if (roll.value) selected = bark;
  } else if (claw && unit.position === 1) {
    selected = claw;
  }

  const legalOpponents = living(opponents).filter((target) => selected.targetSlots.includes(target.position));
  const targetPool = legalOpponents.length > 0 ? legalOpponents : living(opponents);
  if (targetPool.length === 0) return { action: null, rngState: rng };

  const sorted = targetPool.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  const chosen = sorted[0] ?? targetPool[0];
  const targetRoll = randomPick(rng, sorted.slice(0, Math.min(2, sorted.length)));
  rng = targetRoll.rngState;
  const target = targetRoll.value ?? chosen;

  return {
    action: { unitId: unit.unitId, skillId: selected.id, targetUnitId: target.unitId },
    rngState: rng,
  };
}

export function enemyActors(units: CombatUnit[]): CombatUnit[] {
  return living(units).filter((unit) => unit.faction === 'enemy');
}

export function playerActors(units: CombatUnit[]): CombatUnit[] {
  return living(units).filter((unit) => unit.faction === 'player');
}
