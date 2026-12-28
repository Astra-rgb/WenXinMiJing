import { BaseEntity } from '../../core/base/BaseEntity';
import { AP_INITIAL } from '../../core/constants/combat.constants';
import type { CombatUnit, Disciple, LegacyWillRef, PositionSlot } from '../../core/types/common.types';
import { computeDiscipleStats } from '../stats/AttributeAggregator';
import { hasTreasureFlag } from '../../data/tables/treasures.table';
import { resolveDiscipleObsession } from '../../data/tables/obsessions.table';

export const POTION_IDS = ['potion_heal', 'potion_clarity', 'potion_purge'] as const;

export class DiscipleEntity extends BaseEntity {
  readonly data: Disciple;
  readonly activeLegacyWill: LegacyWillRef | null;

  constructor(data: Disciple, position: PositionSlot = 1, activeLegacyWill: LegacyWillRef | null = null) {
    super(data.id, 'player', position);
    this.data = data;
    this.activeLegacyWill = activeLegacyWill;
  }

  getStats() {
    if (this.activeLegacyWill) {
      // 遗志印记实时动态聚合：不依赖旧存档面板自愈分支，确保全宗唯一遗志稳定生效
      const willStats = computeDiscipleStats(this.data, { activeLegacyWill: this.activeLegacyWill });
      return {
        ...willStats,
        hasScarecrow: hasTreasureFlag(this.data.treasureIds, 'scarecrow'),
        backpackBonus: this.data.treasureIds.includes('treasure_028') ? 2 : 0,
        treasureIds: this.data.treasureIds,
      };
    }
    const stats = computeDiscipleStats(this.data);
    const bare = computeDiscipleStats({
      ...this.data,
      treasureIds: [null, null, null],
      positiveTraits: [],
      negativeTraits: [],
    });
    const merged = { ...stats };
    const panelKeys = ['maxHp', 'atk', 'critRate', 'hitRate', 'evasion', 'speed', 'deathDoorResist'] as const;
    for (const key of panelKeys) {
      // 旧存档或未同步面板的弟子仍停在裸值，自愈到聚合结果；已同步或单测手工 mock 的值原样保留
      merged[key] = stats[key] !== bare[key] && Math.abs(this.data[key] - bare[key]) < 0.05
        ? stats[key]
        : this.data[key];
    }
    return {
      ...merged,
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
      obsessionId: resolveDiscipleObsession(this.data),
      isHeartDemonProjection: false,
      hasSpawnedHeartDemon: false,
      autonomousTriggersLeft: 2,
    };
  }
}

/** 将弟子快照转为战内单位，透传当前宗门唯一遗志印记参与实时属性聚合 */
export function createCombatUnitFromDisciple(
  disciple: Disciple,
  position: PositionSlot = 1,
  activeLegacyWill: LegacyWillRef | null = null,
): CombatUnit {
  return new DiscipleEntity(disciple, position, activeLegacyWill).toCombatUnit(position);
}
