import { BaseEntity } from '../../core/base/BaseEntity';
import { AP_INITIAL } from '../../core/constants/combat.constants';
import type { CombatUnit, Disciple, PositionSlot } from '../../core/types/common.types';
import { computeDiscipleStats } from '../stats/AttributeAggregator';
import { hasTreasureFlag } from '../../data/tables/treasures.table';

export const POTION_IDS = ['potion_heal', 'potion_clarity', 'potion_purge'] as const;

export class DiscipleEntity extends BaseEntity {
  readonly data: Disciple;

  constructor(data: Disciple, position: PositionSlot = 1) {
    super(data.id, 'player', position);
    this.data = data;
  }

  getStats() {
    const stats = computeDiscipleStats(this.data, { position: this.position, hpRatio: this.data.maxHp > 0 ? this.data.hp / this.data.maxHp : 1 });
    return {
      ...stats,
      maxHp: this.data.maxHp,
      atk: this.data.atk,
      critRate: this.data.critRate,
      hitRate: this.data.hitRate,
      evasion: this.data.evasion,
      speed: this.data.speed,
      deathDoorResist: this.data.deathDoorResist,
      hasScarecrow: hasTreasureFlag(this.data.treasureIds, 'scarecrow'),
      backpackBonus: this.data.treasureIds.includes('treasure_028') ? 2 : 0,
      treasureIds: this.data.treasureIds,
    };
  }

  toCombatUnit(position: PositionSlot = this.position): CombatUnit {
    const stats = this.getStats();
    return {
      unitId: `player:${this.data.id}`,
      sourceId: this.data.id,
      faction: 'player',
      originalFaction: 'player',
      position,
      element: this.data.element,
      spiritRootValue: this.data.spiritRootValue,
      hp: Math.max(0, Math.min(this.data.hp, stats.maxHp)),
      maxHp: stats.maxHp,
      deathDoorResist: stats.deathDoorResist,
      shield: 0,
      isAtDeathsDoor: this.data.hp <= 0,
      ap: AP_INITIAL + stats.apBonus,
      maxAp: stats.apMax,
      skillCooldowns: Object.fromEntries(this.data.equippedSkillIds.map((id) => [id, 0])),
      potionCooldowns: Object.fromEntries(POTION_IDS.map((id) => [id, 0])),
      daoHeart: this.data.daoHeart,
      lockedEnlightenmentId: null,
      hasTriggeredDustyChain: false,
      hasTriggeredBrokenChain: false,
      scarecrowUsedInRun: false,
      statuses: [],
    };
  }
}
