import type { GameSave } from '../../core/types/save.types';
import { canEquipTreasure } from '../../core/utils/validator';
import { TREASURE_TIER_BY_ID, TREASURES } from '../../data/tables/treasures.table';
import { syncDisciplePanel } from '../stats/AttributeAggregator';

export interface EquipResult {
  nextSave: GameSave;
  ok: boolean;
  reason?: string;
}

export interface DismissResult {
  nextSave: GameSave;
  returnedTreasures: string[];
}

function cloneSave(save: GameSave): GameSave {
  return {
    ...save,
    buildings: { ...save.buildings },
    completedRunsByTier: { ...save.completedRunsByTier },
    disciples: Object.fromEntries(
      Object.entries(save.disciples).map(([id, disciple]) => [id, { ...disciple, treasureIds: disciple.treasureIds.slice() }]),
    ),
    recruitPool: save.recruitPool.slice(),
    inventoryTreasureIds: save.inventoryTreasureIds.slice(),
  };
}

export function equipTreasure(
  save: GameSave,
  discipleId: string,
  slotIndex: 0 | 1 | 2,
  treasureId: string | null,
): EquipResult {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, ok: false, reason: '弟子不存在' };
  if (treasureId !== null && !TREASURES[treasureId]) return { nextSave: save, ok: false, reason: '法宝不存在' };

  const checkSlots = disciple.treasureIds.map((id, idx) => (idx === slotIndex ? null : id));
  const check = canEquipTreasure(checkSlots, treasureId, treasureId ? TREASURE_TIER_BY_ID[treasureId] : undefined, TREASURE_TIER_BY_ID);
  if (!check.ok) return { nextSave: save, ok: false, reason: check.reason };

  if (treasureId !== null && !save.inventoryTreasureIds.includes(treasureId)) {
    return { nextSave: save, ok: false, reason: '宗门宝库中没有该法宝' };
  }

  const nextSave = cloneSave(save);
  const nextDisciple = nextSave.disciples[discipleId];
  const previous = nextDisciple.treasureIds[slotIndex];
  if (previous && !nextDisciple.treasureIds.some((id, index) => index !== slotIndex && id === previous)) {
    nextSave.inventoryTreasureIds.push(previous);
  }
  if (treasureId) {
    const removeIdx = nextSave.inventoryTreasureIds.indexOf(treasureId);
    if (removeIdx >= 0) {
      nextSave.inventoryTreasureIds.splice(removeIdx, 1);
    }
  }
  nextDisciple.treasureIds[slotIndex] = treasureId;
  nextSave.disciples[discipleId] = syncDisciplePanel(nextDisciple);
  return { nextSave, ok: true };
}

export function returnTreasuresToInventory(save: GameSave, discipleId: string): DismissResult {
  const disciple = save.disciples[discipleId];
  if (!disciple) return { nextSave: save, returnedTreasures: [] };
  const nextSave = cloneSave(save);
  const returned = disciple.treasureIds.filter((id): id is string => id !== null);
  nextSave.inventoryTreasureIds.push(...returned);
  nextSave.disciples[discipleId] = syncDisciplePanel({ ...nextSave.disciples[discipleId], treasureIds: [null, null, null] });
  return { nextSave, returnedTreasures: returned };
}
