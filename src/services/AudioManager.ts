import type { GameEvent } from '../core/events/GameEvents';
import type { EventBus } from '../core/events/EventBus';

export type SfxKind =
  | 'seal'
  | 'tap'
  | 'hit'
  | 'crit'
  | 'heal'
  | 'shield'
  | 'chest'
  | 'victory'
  | 'defeat'
  | 'tick'
  | 'cutin';

interface SfxProfile {
  type: OscillatorType;
  frequency: number;
  duration: number;
  gain: number;
  sweepTo?: number;
}

const PROFILES: Record<SfxKind, SfxProfile> = {
  seal: { type: 'triangle', frequency: 196, duration: 0.32, gain: 0.5, sweepTo: 98 },
  tap: { type: 'sine', frequency: 420, duration: 0.09, gain: 0.16 },
  hit: { type: 'square', frequency: 140, duration: 0.13, gain: 0.22, sweepTo: 70 },
  crit: { type: 'sawtooth', frequency: 320, duration: 0.22, gain: 0.26, sweepTo: 120 },
  heal: { type: 'sine', frequency: 520, duration: 0.26, gain: 0.2, sweepTo: 780 },
  shield: { type: 'triangle', frequency: 260, duration: 0.2, gain: 0.18, sweepTo: 400 },
  chest: { type: 'sine', frequency: 660, duration: 0.3, gain: 0.24, sweepTo: 990 },
  victory: { type: 'triangle', frequency: 392, duration: 0.6, gain: 0.3, sweepTo: 784 },
  defeat: { type: 'sine', frequency: 196, duration: 0.7, gain: 0.3, sweepTo: 65 },
  tick: { type: 'sine', frequency: 300, duration: 0.06, gain: 0.1 },
  cutin: { type: 'triangle', frequency: 150, duration: 0.5, gain: 0.34, sweepTo: 300 },
};

type AudioContextCtor = new () => AudioContext;

/**
 * 极简水墨音效：全部由 WebAudio 振荡器合成，不依赖任何音频资源文件。
 * 仅在浏览器存在 AudioContext 时生效，SSR / 测试环境自动降级为静默。
 */
class AudioManager {
  private context: AudioContext | null = null;
  private bgmVolume = 0.4;
  private sfxVolume = 0.7;
  private disposed = false;

  private ctor(): AudioContextCtor | null {
    const scope = globalThis as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
    return scope.AudioContext ?? scope.webkitAudioContext ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.context) return this.context;
    const Ctor = this.ctor();
    if (!Ctor) return null;
    try {
      this.context = new Ctor();
    } catch {
      this.context = null;
    }
    return this.context;
  }

  setVolumes(next: { bgmVolume?: number; sfxVolume?: number }): void {
    if (next.bgmVolume !== undefined) this.bgmVolume = Math.min(1, Math.max(0, next.bgmVolume));
    if (next.sfxVolume !== undefined) this.sfxVolume = Math.min(1, Math.max(0, next.sfxVolume));
  }

  getVolumes(): { bgmVolume: number; sfxVolume: number } {
    return { bgmVolume: this.bgmVolume, sfxVolume: this.sfxVolume };
  }

  play(kind: SfxKind): void {
    const profile = PROFILES[kind];
    if (!profile) return;
    const context = this.ensureContext();
    if (!context) return;
    const volume = this.sfxVolume * profile.gain;
    if (volume <= 0) return;
    try {
      if (context.state === 'suspended') void context.resume();
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = profile.type;
      oscillator.frequency.setValueAtTime(profile.frequency, now);
      if (profile.sweepTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, profile.sweepTo), now + profile.duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + profile.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + profile.duration + 0.02);
    } catch {
      // 音频失败不影响游戏流程
    }
  }

  dispose(): void {
    this.disposed = true;
    const context = this.context;
    this.context = null;
    if (context) void context.close().catch(() => undefined);
  }
}

export const audioManager = new AudioManager();

const EVENT_SFX: Partial<Record<GameEvent['type'], SfxKind>> = {
  SKILL_CAST: 'tap',
  DAMAGE: 'hit',
  CRIT: 'crit',
  HEAL: 'heal',
  SHIELD_GAINED: 'shield',
  CHEST_OPENED: 'chest',
  VICTORY: 'victory',
  DEFEAT: 'defeat',
  DAOHART_PHASE_SHIFT: 'cutin',
  BERSERK_CONVERTED: 'cutin',
  ENLIGHTENMENT_LOCKED: 'cutin',
  NODE_UNLOCKED: 'tick',
  MIASMA_CHANGED: 'tick',
  SETTLEMENT: 'seal',
  OBJECTIVE_COMPLETED: 'seal',
};

/** 把 GameEvent 映射为音效，返回解绑函数 */
export function attachAudioToBus(bus: EventBus<GameEvent>): () => void {
  const disposers = Object.entries(EVENT_SFX).map(([type, kind]) =>
    bus.on(type as GameEvent['type'], () => audioManager.play(kind as SfxKind)),
  );
  return () => {
    for (const dispose of disposers) dispose();
  };
}
