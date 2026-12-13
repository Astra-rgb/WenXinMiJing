export type EventHandler<T> = (event: T) => void;

import type { GameEvent } from './GameEvents';

export class EventBus<TEvent extends { type: string }> {
  private readonly handlers = new Map<string, Set<EventHandler<never>>>();
  private readonly history: TEvent[] = [];

  on<TType extends TEvent['type']>(
    type: TType,
    handler: EventHandler<Extract<TEvent, { type: TType }>>,
  ): () => void {
    const key = String(type);
    if (!this.handlers.has(key)) this.handlers.set(key, new Set());
    const set = this.handlers.get(key)!;
    set.add(handler as EventHandler<never>);
    return () => set.delete(handler as EventHandler<never>);
  }

  once<TType extends TEvent['type']>(
    type: TType,
    handler: EventHandler<Extract<TEvent, { type: TType }>>,
  ): () => void {
    const dispose = this.on(type, ((event) => {
      dispose();
      handler(event);
    }) as EventHandler<Extract<TEvent, { type: TType }>>);
    return dispose;
  }

  emit(event: TEvent): void {
    this.history.push(event);
    const set = this.handlers.get(String(event.type));
    if (!set) return;
    for (const handler of Array.from(set)) {
      (handler as EventHandler<TEvent>)(event);
    }
  }

  emitAll(events: readonly TEvent[]): void {
    for (const event of events) this.emit(event);
  }

  getHistory(): readonly TEvent[] {
    return this.history.slice();
  }

  clearHistory(): void {
    this.history.length = 0;
  }

  createScope(): { on: EventBus<TEvent>['on']; once: EventBus<TEvent>['once']; dispose: () => void } {
    const disposers: (() => void)[] = [];
    return {
      on: ((type, handler) => {
        const dispose = this.on(type, handler);
        disposers.push(dispose);
        return dispose;
      }) as EventBus<TEvent>['on'],
      once: ((type, handler) => {
        const dispose = this.once(type, handler);
        disposers.push(dispose);
        return dispose;
      }) as EventBus<TEvent>['once'],
      dispose: () => {
        for (const dispose of disposers) dispose();
        disposers.length = 0;
      },
    };
  }
}

/** 全局游戏事件总线：驱动音频、VFX、Toast 与飘字 */
export const gameBus = new EventBus<GameEvent>();
