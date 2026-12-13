import type { AssetKey } from '../core/types/asset.types';
import type { GameEvent } from '../core/events/GameEvents';
import type { EventBus } from '../core/events/EventBus';

export type FloatTone = 'damage' | 'heal' | 'dao' | 'crit' | 'shield' | 'info';

export interface FloatingText {
  id: number;
  text: string;
  tone: FloatTone;
  unitId?: string;
}

export interface CutInState {
  id: number;
  unitId: string;
  unitName: string;
  kind: 'enlightened' | 'dusty' | 'broken';
  assetKey: AssetKey;
  label: string;
}

export interface VfxSnapshot {
  cutIn: CutInState | null;
  floats: FloatingText[];
  log: string[];
}

const CUT_IN_LIFETIME = 1200;
const FLOAT_LIFETIME = 1100;
const MAX_LOG = 80;

const CUT_IN_ASSETS: Record<CutInState['kind'], AssetKey> = {
  enlightened: 'disciple.metal.cutin_enlightened',
  dusty: 'disciple.metal.cutin_dusty',
  broken: 'disciple.metal.cutin_broken',
};

const EVENT_TEXT: Partial<Record<GameEvent['type'], (event: GameEvent) => { text: string; tone: FloatTone } | null>> = {
  DAMAGE: (event) => (event.value ? { text: `-${Math.round(event.value)}`, tone: 'damage' } : null),
  HEAL: (event) => (event.value ? { text: `+${Math.round(event.value)}`, tone: 'heal' } : null),
  SHIELD_GAINED: (event) => (event.value ? { text: `盾 +${Math.round(event.value)}`, tone: 'shield' } : null),
  CRIT: () => ({ text: '暴击', tone: 'crit' }),
  MISS: () => ({ text: '闪避', tone: 'info' }),
  DAOHART_SHIFT: (event) => (event.value ? { text: `道心 ${event.value > 0 ? '+' : ''}${Math.round(event.value)}`, tone: 'dao' } : null),
  DEATH_DOOR: () => ({ text: '濒死', tone: 'dao' }),
  DEATH: () => ({ text: '阵亡', tone: 'dao' }),
  FOOD_CHECK: (event) => ({ text: event.label === 'starved' ? '断粮' : '分粮', tone: event.label === 'starved' ? 'dao' : 'heal' }),
  MIASMA_CHANGED: (event) => (event.value !== undefined ? { text: `迷障 ${Math.round(event.value)}`, tone: 'info' } : null),
};

/** 单例演出调度：只做数据与计时，具体绘制交给 React 层 */
export class VfxDirector {
  private snapshot: VfxSnapshot = { cutIn: null, floats: [], log: [] };
  private readonly listeners = new Set<() => void>();
  private sequence = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private resolveUnitName: (unitId: string) => string = (unitId) => unitId;
  private speed = 1;

  setUnitNameResolver(resolver: (unitId: string) => string): void {
    this.resolveUnitName = resolver;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): VfxSnapshot => this.snapshot;

  private notify(): void {
    for (const listener of Array.from(this.listeners)) listener();
  }

  private patch(next: Partial<VfxSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...next };
    this.notify();
  }

  setSpeed(speed: number): void {
    this.speed = Math.min(2, Math.max(0.5, speed));
  }

  private after(ms: number, action: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      action();
    }, ms / this.speed);
    this.timers.add(timer);
  }

  pushFloat(text: string, tone: FloatTone, unitId?: string): void {
    const id = (this.sequence += 1);
    this.patch({ floats: [...this.snapshot.floats.slice(-14), { id, text, tone, unitId }] });
    this.after(FLOAT_LIFETIME, () => {
      this.patch({ floats: this.snapshot.floats.filter((item) => item.id !== id) });
    });
  }

  pushLog(line: string): void {
    const log = [...this.snapshot.log, line].slice(-MAX_LOG);
    this.patch({ log });
  }

  clearLog(): void {
    this.patch({ log: [] });
  }

  showCutIn(kind: CutInState['kind'], unitId: string, label?: string): void {
    const id = (this.sequence += 1);
    this.patch({
      cutIn: {
        id,
        unitId,
        unitName: this.resolveUnitName(unitId),
        kind,
        assetKey: CUT_IN_ASSETS[kind],
        label: label ?? (kind === 'enlightened' ? '通明' : kind === 'dusty' ? '蒙尘' : '破碎'),
      },
    });
    this.after(CUT_IN_LIFETIME, () => {
      if (this.snapshot.cutIn?.id === id) this.patch({ cutIn: null });
    });
  }

  dispatch(event: GameEvent): void {
    const mapper = EVENT_TEXT[event.type];
    if (mapper) {
      const mapped = mapper(event);
      if (mapped) this.pushFloat(mapped.text, mapped.tone, event.unitId);
    }
    if (event.type === 'DAOHART_PHASE_SHIFT' && event.unitId) {
      const phase = String(event.label ?? '');
      const kind = phase === 'enlightened' || phase === 'dusty' || phase === 'broken' ? phase : 'dusty';
      this.showCutIn(kind, event.unitId);
    }
    if (event.type === 'BERSERK_CONVERTED' && Array.isArray(event.data?.unitIds)) {
      for (const unitId of event.data.unitIds as string[]) this.showCutIn('broken', unitId);
    }
    if (event.type === 'SKILL_CAST') this.pushLog(`${this.resolveUnitName(event.unitId ?? '')} · ${event.label ?? ''}`);
    if (event.type === 'ROUND_START' && event.value) this.pushLog(`第 ${event.value} 大回合`);
    if (event.type === 'VICTORY') this.pushLog('战斗胜利');
    if (event.type === 'DEFEAT') this.pushLog('全队覆没');
    if (event.type === 'FLEE') this.pushLog('撤离战斗');
    if (event.type === 'CHEST_OPENED') this.pushLog(`开启宝箱 +${event.value ?? 0} 灵石`);
  }

  attach(bus: EventBus<GameEvent>): () => void {
    return this.attachAll(bus);
  }

  /** 逐个订阅 GameEvent 全集，返回解绑函数 */
  attachAll(bus: EventBus<GameEvent>): () => void {
    const types: GameEvent['type'][] = [
      'DAMAGE', 'HEAL', 'SHIELD_GAINED', 'CRIT', 'MISS', 'DAOHART_SHIFT', 'DEATH_DOOR', 'DEATH',
      'FOOD_CHECK', 'MIASMA_CHANGED', 'DAOHART_PHASE_SHIFT', 'BERSERK_CONVERTED', 'SKILL_CAST',
      'ROUND_START', 'VICTORY', 'DEFEAT', 'FLEE', 'CHEST_OPENED', 'ENLIGHTENMENT_LOCKED',
    ];
    const disposers = types.map((type) => bus.on(type, (event) => this.dispatch(event)));
    return () => {
      for (const dispose of disposers) dispose();
    };
  }

  dispose(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.listeners.clear();
  }
}

export const vfxDirector = new VfxDirector();

/** 迷障影响舞台暗角的强度（0–1） */
export function miasmaInkStrength(miasma: number): number {
  return Math.min(1, Math.max(0.15, miasma / 100));
}
