export abstract class BaseSystem<TState> {
  protected state: TState;

  protected constructor(initialState: TState) {
    this.state = initialState;
  }

  abstract init(state: TState): void;
  abstract reset(): void;
  abstract serialize(): TState;

  getState(): TState {
    return this.state;
  }
}
