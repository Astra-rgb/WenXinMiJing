import type { Disciple, ExpeditionState, ExpeditionTier } from './common.types';

export interface GameSave {
  schemaVersion: 1;
  turnCount: number;
  spiritStones: number;
  completedRunsByTier: Record<ExpeditionTier, number>;
  buildings: Record<'meditation' | 'discipline' | 'forge' | 'library' | 'courtyard', number>;
  disciples: Record<string, Disciple>;
  recruitPool: Disciple[];
  inventoryTreasureIds: string[];
  activeExpedition: ExpeditionState | null;
  rngSeed: number;
}

export interface SaveMigration {
  from: number;
  to: number;
  migrate: (raw: unknown) => GameSave;
}
