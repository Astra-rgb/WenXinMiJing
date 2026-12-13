import type { AssetKey } from '../types/asset.types';

export abstract class BaseSceneController {
  protected readonly requiredAssets: readonly AssetKey[];

  protected constructor(requiredAssets: readonly AssetKey[] = []) {
    this.requiredAssets = requiredAssets;
  }

  abstract onEnter(): void;
  abstract onExit(): void;

  checkAssets(available: ReadonlySet<AssetKey>): boolean {
    return this.requiredAssets.every((key) => available.has(key));
  }

  setPaused(_paused: boolean): void {}
}
