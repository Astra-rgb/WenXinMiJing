import type { QualityTier } from '../types/common.types';
import type { GameSave } from '../types/save.types';

export interface EquipCheckResult {
  ok: boolean;
  reason?: string;
}

export function canEquipTreasure(
  equippedIds: readonly (string | null)[],
  candidateId: string | null,
  candidateTier: QualityTier | undefined,
  tierById: Readonly<Record<string, QualityTier>>,
): EquipCheckResult {
  if (candidateId === null) return { ok: true };
  if (equippedIds.includes(candidateId)) return { ok: false, reason: '同一弟子不可装备同名法宝' };
  if (candidateTier === 'tian') {
    const tianCount = equippedIds.filter(
      (id) => id !== null && id !== candidateId && tierById[id] === 'tian',
    ).length;
    if (tianCount >= 1) return { ok: false, reason: '每名弟子最多装备 1 件天级法宝' };
  }
  return { ok: true };
}

export function validateGameSave(save: GameSave): EquipCheckResult {
  if (save.schemaVersion !== 1) return { ok: false, reason: '存档版本不兼容' };
  if (save.spiritStones < 0) return { ok: false, reason: '灵石不能为负' };
  return { ok: true };
}
