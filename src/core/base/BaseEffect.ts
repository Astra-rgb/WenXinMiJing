export interface EffectContext {
  [key: string]: unknown;
}

export abstract class BaseEffect {
  readonly id: string;

  protected constructor(id: string) {
    this.id = id;
  }

  onTurnStart(_context: EffectContext): void {}
  onBeforeDamage(_context: EffectContext): void {}
  onHit(_context: EffectContext): void {}
  onKill(_context: EffectContext): void {}
  onOpenChest(_context: EffectContext): void {}
}
