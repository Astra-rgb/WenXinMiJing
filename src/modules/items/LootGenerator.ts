import { RELIC_VALUES, RELIC_WEIGHTS } from '../../core/constants/economy.constants';
import { randomChance, randomInt, weightedPick } from '../../core/utils/rng';

export interface ChestLoot {
  relicId: string | null;
  spiritStones: number;
  ambush: boolean;
  daoHeartChange: number;
  rngState: number;
}

export interface LootOptions {
  ambushChance?: number;
  dropBonus?: number;
  daoHeartChange?: number;
}

export function generateChestLoot(rngState: number, options: LootOptions = {}): ChestLoot {
  let rng = rngState;
  const ambushRoll = randomChance(rng, options.ambushChance ?? 0.2);
  rng = ambushRoll.rngState;
  const dropRoll = randomChance(rng, Math.min(1, 0.65 + (options.dropBonus ?? 0)));
  rng = dropRoll.rngState;
  let relicId: string | null = null;
  if (dropRoll.value) {
    const picked = weightedPick(
      rng,
      Object.entries(RELIC_WEIGHTS).map(([value, weight]) => ({ value, weight })),
    );
    rng = picked.rngState;
    relicId = picked.value ?? null;
  }
  const stonesRoll = randomInt(rng, 60, 140);
  rng = stonesRoll.rngState;
  return {
    relicId,
    spiritStones: relicId ? stonesRoll.value + Math.round(RELIC_VALUES[relicId] * 0.2) : stonesRoll.value,
    ambush: ambushRoll.value,
    daoHeartChange: options.daoHeartChange ?? 10,
    rngState: rng,
  };
}
