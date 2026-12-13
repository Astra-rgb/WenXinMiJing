import { BaseEntity } from '../../core/base/BaseEntity';
import { BASE_MONSTER_SPIRIT_ROOT } from '../../core/constants/combat.constants';
import type { CombatUnit, ComputedStats, PositionSlot } from '../../core/types/common.types';
import type { MonsterDef } from '../../data/tables/monsters.table';
import { calculateSpiritRoot } from '../stats/SpiritRootCalculator';

export function getMonsterStats(monster: MonsterDef): ComputedStats {
  return {
    maxHp: monster.hp,
    atk: monster.atk,
    critRate: monster.critRate,
    hitRate: monster.hitRate,
    evasion: monster.evasion,
    speed: monster.speed,
    resistances: { ...monster.resistances },
    deathDoorResist: 65,
    skillMultiplier: calculateSpiritRoot(BASE_MONSTER_SPIRIT_ROOT).skillMultiplier,
    daoHeartTakenMultiplier: 1,
    apBonus: 0,
    apMax: 0,
  };
}

export class EnemyEntity extends BaseEntity {
  readonly data: MonsterDef;

  constructor(data: MonsterDef, position: PositionSlot = 1) {
    super(data.id, 'enemy', position);
    this.data = data;
  }

  toCombatUnit(position: PositionSlot = this.position): CombatUnit {
    return {
      unitId: `enemy:${this.data.id}:${position}`,
      sourceId: this.data.id,
      faction: 'enemy',
      originalFaction: 'enemy',
      position,
      element: this.data.element,
      spiritRootValue: BASE_MONSTER_SPIRIT_ROOT,
      hp: this.data.hp,
      maxHp: this.data.hp,
      deathDoorResist: 65,
      shield: 0,
      isAtDeathsDoor: false,
      ap: 0,
      maxAp: 0,
      skillCooldowns: Object.fromEntries(this.data.skills.map((skill) => [skill.id, 0])),
      potionCooldowns: {},
      daoHeart: 0,
      lockedEnlightenmentId: null,
      hasTriggeredDustyChain: false,
      hasTriggeredBrokenChain: false,
      scarecrowUsedInRun: false,
      statuses: [],
    };
  }
}
