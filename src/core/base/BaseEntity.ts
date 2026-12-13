import type { Faction, PositionSlot, StatusInstance } from '../types/common.types';

export abstract class BaseEntity {
  readonly id: string;
  faction: Faction;
  position: PositionSlot;
  statuses: StatusInstance[];

  protected constructor(id: string, faction: Faction, position: PositionSlot, statuses: StatusInstance[] = []) {
    this.id = id;
    this.faction = faction;
    this.position = position;
    this.statuses = statuses;
  }

  hasStatus(kind: StatusInstance['kind']): boolean {
    return this.statuses.some((status) => status.kind === kind);
  }

  addStatus(status: StatusInstance): void {
    const existing = this.statuses.find((item) => item.id === status.id);
    if (existing) {
      existing.remainingTurns = Math.max(existing.remainingTurns, status.remainingTurns);
      existing.potency = Math.max(existing.potency, status.potency);
      return;
    }
    this.statuses.push(status);
  }

  removeStatus(id: string): void {
    this.statuses = this.statuses.filter((status) => status.id !== id);
  }
}
