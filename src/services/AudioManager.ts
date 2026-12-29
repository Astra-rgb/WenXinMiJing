import type { GameEvent } from '../core/events/GameEvents';
import type { EventBus } from '../core/events/EventBus';
import type { ElementType, EncounterKind } from '../core/types/common.types';
import type { SceneId } from '../core/constants/scene.constants';
import { SKILL_LIST } from '../data/tables/skills.table';
import { MONSTER_LIST } from '../data/tables/monsters.table';

export type SfxKind =
  | 'seal'
  | 'tap'
  | 'hit'
  | 'hit_metal'
  | 'hit_wood'
  | 'hit_water'
  | 'hit_fire'
  | 'hit_earth'
  | 'hit_dark'
  | 'crit'
  | 'evade'
  | 'swap'
  | 'heal'
  | 'shield'
  | 'dao_loss'
  | 'death_door'
  | 'death_door_save'
  | 'chest'
  | 'victory'
  | 'defeat'
  | 'tick'
  | 'cutin'
  | 'shield_break'
  | 'shield_absorb'
  | 'death'
  | 'potion'
  | 'buff'
  | 'debuff'
  | 'burn_tick'
  | 'forced_move'
  | 'berserk_clear'
  | 'chain_shock'
  | 'encounter'
  | 'flee'
  | 'round_start'
  | 'dao_gain'
  | 'cutin_enlightened'
  | 'cutin_dusty'
  | 'cutin_broken'
  | 'camp'
  | 'food_ok'
  | 'food_starve'
  | 'loot'
  | 'upgrade'
  | 'equip'
  | 'recruit'
  | 'trait_reveal'
  | 'ui_click'
  | 'ui_error';

export type BgmTrackId =
  | 'title_sect'
  | 'expedition'
  | 'expedition_deep'
  | 'combat_normal'
  | 'combat_boss';

/** 场景 / 遇敌类型 / 迷障 → 目标 BGM 轨（纯函数，供全局覆盖层驱动） */
export function resolveBgmTrack(params: {
  scene: SceneId;
  encounterKind?: EncounterKind | null;
  miasma?: number;
}): BgmTrackId | null {
  const { scene, encounterKind, miasma } = params;
  if (scene === 'boot' || scene === 'loading') return null;
  if (scene === 'expedition_map') return (miasma ?? 0) >= 46 ? 'expedition_deep' : 'expedition';
  if (scene === 'combat') return encounterKind === 'elite' ? 'combat_boss' : 'combat_normal';
  return 'title_sect';
}

type AudioContextCtor = new () => AudioContext;

const BGM_EXTENSIONS = ['mp3', 'ogg', 'wav'] as const;
const SFX_EXTENSIONS = ['ogg', 'mp3', 'wav'] as const;
const BGM_FADE_OUT_MS = 1000;
const BGM_FADE_IN_MS = 1100;
const SFX_THROTTLE_MS = 45;

/** 已实装 .ogg 音效键：首次解锁时静默预加载，避免首触回落合成音 */
export const PRELOAD_SFX_KINDS: readonly SfxKind[] = [
  'ui_click',
  'ui_error',
  'tap',
  'tick',
  'seal',
  'trait_reveal',
  'hit',
  'hit_metal',
  'hit_wood',
  'hit_earth',
  'hit_dark',
  'crit',
  'shield',
  'shield_absorb',
  'shield_break',
  'evade',
  'swap',
  'forced_move',
  'flee',
  'chest',
  'loot',
  'equip',
  'potion',
  'encounter',
  'round_start',
  'upgrade',
  'death',
];

const INSTALLED_SFX_SET = new Set<SfxKind>(PRELOAD_SFX_KINDS);
const INSTALLED_BGM_SET = new Set<BgmTrackId>(['title_sect', 'expedition', 'combat_normal', 'combat_boss']);

const BGM_FALLBACK: Partial<Record<BgmTrackId, BgmTrackId>> = {
  expedition_deep: 'expedition',
  combat_boss: 'combat_normal',
};

const isTestEnv = import.meta.env?.MODE === 'test';

function audioAssetUrl(relPath: string): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}${relPath.replace(/^\/+/, '')}`;
}

function isAudioContentType(ct: string): boolean {
  return ct.startsWith('audio/') || ct.includes('application/ogg');
}

function hasAudioMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // MP3 (ID3 or frame sync)
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
  // OGG (OggS)
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return true;
  // WAV (RIFF)
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  return false;
}

/**
 * 双模音频引擎：
 * - 文件优先：探测 `/assets/audio/sfx|bgm/<name>.(mp3|ogg|wav)`，命中真实音频则播放真实文件；
 * - WebAudio 兜底：文件缺失 / 加载中 / 无音频环境时回落到国风五音 + 滤波白噪合成音效；
 * - BGM 支持分场景淡入淡出、浏览器手势解锁与高阶轨缺失回退，全程静默降级不抛异常。
 */
class AudioManager {
  private context: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmVolume = 0.4;
  private bgmEnabled = true;
  private sfxVolume = 0.7;
  private disposed = false;

  private currentBgm: BgmTrackId | null = null;
  private currentBgmUrl: string | null = null;
  private bgmRequestSeq = 0;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmNeedsUnlock = false;
  private bgmFadeTimers = new Set<ReturnType<typeof setInterval>>();
  private bgmFadeInTimer: ReturnType<typeof setInterval> | null = null;
  private retiredBgm = new Set<HTMLAudioElement>();
  private bgmUrlCache = new Map<BgmTrackId, Promise<string | null>>();

  private sfxBuffers = new Map<SfxKind, AudioBuffer>();
  private sfxLoads = new Map<SfxKind, Promise<AudioBuffer | null>>();
  private sfxLastPlayed = new Map<SfxKind, number>();
  private sfxPreloaded = false;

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

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) return this.noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private canUseNetwork(): boolean {
    return !isTestEnv && typeof window !== 'undefined' && typeof fetch === 'function';
  }

  /** 静音并暂停当前 BGM 播放，但保留 currentBgm 与 bgmVolume 以便恢复 */
  private silenceBgm(): void {
    if (this.bgmFadeInTimer) {
      clearInterval(this.bgmFadeInTimer);
      this.bgmFadeTimers.delete(this.bgmFadeInTimer);
      this.bgmFadeInTimer = null;
    }
    const audio = this.bgmAudio;
    if (!audio) return;
    try {
      audio.muted = true;
      audio.pause();
    } catch {
      // 忽略音频元素状态异常
    }
  }

  /** 开启 BGM 时平滑恢复当前曲目（无现成音频元素则按当前曲目重新探测启动） */
  private resumeBgm(): void {
    if (this.disposed || !this.bgmEnabled || this.bgmVolume <= 0) return;
    const audio = this.bgmAudio;
    if (audio) {
      try {
        audio.muted = false;
        if (audio.paused) this.startBgmPlayback(audio);
      } catch {
        // 忽略音频元素状态异常
      }
      return;
    }
    const track = this.currentBgm;
    if (!track) return;
    this.bgmRequestSeq += 1;
    const requestId = this.bgmRequestSeq;
    this.bgmNeedsUnlock = false;
    if (!this.canUseNetwork() || typeof Audio === 'undefined') return;
    void this.startBgmForTrack(track, requestId);
  }

  setVolumes(next: { bgmEnabled?: boolean; bgmVolume?: number; sfxVolume?: number }): void {
    const prevBgm = this.bgmVolume;
    const wasEnabled = this.bgmEnabled;
    if (next.bgmEnabled !== undefined) this.bgmEnabled = Boolean(next.bgmEnabled);
    if (next.bgmVolume !== undefined) this.bgmVolume = Math.min(1, Math.max(0, next.bgmVolume));
    if (next.sfxVolume !== undefined) this.sfxVolume = Math.min(1, Math.max(0, next.sfxVolume));

    if (!this.bgmEnabled) {
      this.silenceBgm();
      return;
    }
    if (!wasEnabled) {
      this.resumeBgm();
      return;
    }
    const audio = this.bgmAudio;
    if (audio && next.bgmVolume !== undefined && Math.abs(this.bgmVolume - prevBgm) > 0.0001) {
      if (this.bgmFadeInTimer) {
        clearInterval(this.bgmFadeInTimer);
        this.bgmFadeTimers.delete(this.bgmFadeInTimer);
        this.bgmFadeInTimer = null;
      }
      try {
        audio.muted = this.bgmVolume <= 0;
        if (this.bgmVolume > 0) {
          audio.volume = this.bgmVolume;
          if (audio.paused && this.currentBgm) {
            this.startBgmPlayback(audio);
          }
        }
      } catch {
        // 忽略音频元素状态异常
      }
    }
  }

  getVolumes(): { bgmEnabled: boolean; bgmVolume: number; sfxVolume: number } {
    return { bgmEnabled: this.bgmEnabled, bgmVolume: this.bgmVolume, sfxVolume: this.sfxVolume };
  }

  getCurrentBgm(): BgmTrackId | null {
    return this.currentBgm;
  }

  /** 浏览器首次用户手势时唤醒 AudioContext，并续播因自动播放策略暂挂的 BGM */
  unlock(): void {
    if (this.disposed) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    this.preloadInstalledSfx();
    if (this.bgmEnabled && this.currentBgm && this.bgmAudio && (this.bgmNeedsUnlock || this.bgmAudio.paused)) {
      this.bgmNeedsUnlock = false;
      this.startBgmPlayback(this.bgmAudio);
    }
  }

  /** 首次解锁时后台并发预加载已实装 SFX 缓冲；测试/无音频环境静默跳过 */
  preloadInstalledSfx(): void {
    if (this.sfxPreloaded || !this.canUseNetwork()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.sfxPreloaded = true;
    for (const kind of PRELOAD_SFX_KINDS) {
      void this.loadSfxBuffer(kind, ctx);
    }
  }

  private async probeAudioUrl(relBasePath: string): Promise<string | null> {
    for (const ext of BGM_EXTENSIONS) {
      const url = audioAssetUrl(`${relBasePath}.${ext}`);
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
        if (res.ok && isAudioContentType(contentType)) return url;
        if (res.ok && contentType.includes('text/html')) continue;
        if (res.status === 404) continue;
        const rangeRes = await fetch(url, { headers: { Range: 'bytes=0-15' } });
        if (!rangeRes.ok && rangeRes.status !== 206) continue;
        const rangeCt = (rangeRes.headers.get('content-type') ?? '').toLowerCase();
        if (rangeCt.includes('text/html')) continue;
        const bytes = new Uint8Array(await rangeRes.arrayBuffer());
        if (isAudioContentType(rangeCt) || hasAudioMagicBytes(bytes)) return url;
      } catch {
        // 尝试下一种格式
      }
    }
    return null;
  }

  private async probeAudioArrayBuffer(relBasePath: string): Promise<ArrayBuffer | null> {
    for (const ext of SFX_EXTENSIONS) {
      try {
        const res = await fetch(audioAssetUrl(`${relBasePath}.${ext}`));
        if (!res.ok) continue;
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
        if (contentType.includes('text/html')) continue;
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength <= 0) continue;
        if (isAudioContentType(contentType) || hasAudioMagicBytes(new Uint8Array(buffer.slice(0, 16)))) {
          return buffer;
        }
      } catch {
        // 尝试下一种格式
      }
    }
    return null;
  }

  private resolveBgmUrl(track: BgmTrackId): Promise<string | null> {
    const cached = this.bgmUrlCache.get(track);
    if (cached) return cached;
    const pending = (async (): Promise<string | null> => {
      if (INSTALLED_BGM_SET.has(track)) {
        const own = await this.probeAudioUrl(`assets/audio/bgm/${track}`);
        if (own) return own;
      }
      const fallback = BGM_FALLBACK[track];
      if (fallback) return this.resolveBgmUrl(fallback);
      return null;
    })();
    this.bgmUrlCache.set(track, pending);
    return pending;
  }

  private releaseAudio(audio: HTMLAudioElement | null): void {
    if (!audio) return;
    try {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch {
      // 忽略释放异常
    }
  }

  private fadeAudioVolume(
    audio: HTMLAudioElement,
    from: number,
    to: number,
    durationMs: number,
    onDone?: () => void,
  ): ReturnType<typeof setInterval> {
    const startMs = Date.now();
    const safeDuration = Math.max(1, durationMs);
    const isFadeOut = to < from;
    const timer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - startMs) / safeDuration);
      const eased = isFadeOut
        ? 1 - (1 - progress) * (1 - progress)
        : Math.pow(progress, 1.6);
      try {
        audio.volume = Math.max(0, Math.min(1, from + (to - from) * eased));
      } catch {
        // 忽略音量设置异常
      }
      if (progress >= 1) {
        clearInterval(timer);
        this.bgmFadeTimers.delete(timer);
        if (this.bgmFadeInTimer === timer) this.bgmFadeInTimer = null;
        onDone?.();
      }
    }, 20);
    this.bgmFadeTimers.add(timer);
    return timer;
  }

  private fadeInActiveBgm(audio: HTMLAudioElement, targetVolume: number): void {
    if (this.bgmFadeInTimer) {
      clearInterval(this.bgmFadeInTimer);
      this.bgmFadeTimers.delete(this.bgmFadeInTimer);
      this.bgmFadeInTimer = null;
    }
    try {
      audio.volume = 0;
    } catch {
      // 忽略
    }
    this.bgmFadeInTimer = this.fadeAudioVolume(audio, 0, targetVolume, BGM_FADE_IN_MS, () => {
      if (this.bgmAudio === audio) this.bgmFadeInTimer = null;
    });
  }

  private startBgmPlayback(audio: HTMLAudioElement): void {
    try {
      const result = audio.play();
      if (result && typeof result.then === 'function') {
        result.then(() => {
          if (this.bgmAudio === audio && !this.disposed) {
            this.bgmNeedsUnlock = false;
            this.fadeInActiveBgm(audio, this.bgmVolume);
          }
        }).catch(() => {
          if (this.bgmAudio === audio) this.bgmNeedsUnlock = true;
        });
      } else {
        this.fadeInActiveBgm(audio, this.bgmVolume);
      }
    } catch {
      this.bgmNeedsUnlock = true;
    }
  }

  private retireBgmAudio(): void {
    if (this.bgmFadeInTimer) {
      clearInterval(this.bgmFadeInTimer);
      this.bgmFadeTimers.delete(this.bgmFadeInTimer);
      this.bgmFadeInTimer = null;
    }
    const audio = this.bgmAudio;
    this.bgmAudio = null;
    this.currentBgmUrl = null;
    this.bgmNeedsUnlock = false;
    if (audio) {
      this.retiredBgm.add(audio);
      let fromVolume = 0;
      try {
        fromVolume = audio.volume;
      } catch {
        fromVolume = 0;
      }
      this.fadeAudioVolume(audio, fromVolume, 0, BGM_FADE_OUT_MS, () => {
        this.retiredBgm.delete(audio);
        this.releaseAudio(audio);
      });
    }
  }

  private async startBgmForTrack(track: BgmTrackId, requestId: number): Promise<void> {
    const url = await this.resolveBgmUrl(track);
    if (this.disposed || requestId !== this.bgmRequestSeq || this.currentBgm !== track) return;
    if (!this.bgmEnabled) {
      this.retireBgmAudio();
      return;
    }
    if (!url || typeof Audio === 'undefined') {
      this.retireBgmAudio();
      return;
    }
    if (url === this.currentBgmUrl && this.bgmAudio) {
      if (this.bgmAudio.paused) this.startBgmPlayback(this.bgmAudio);
      return;
    }
    this.retireBgmAudio();
    let audio: HTMLAudioElement;
    try {
      audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      audio.muted = this.bgmVolume <= 0;
      audio.volume = 0;
      audio.addEventListener('error', () => {
        if (this.bgmAudio !== audio || this.disposed) return;
        const fallback = BGM_FALLBACK[track];
        this.retireBgmAudio();
        if (fallback) {
          this.currentBgm = fallback;
          void this.startBgmForTrack(fallback, this.bgmRequestSeq);
        }
      });
    } catch {
      return;
    }
    this.bgmAudio = audio;
    this.currentBgmUrl = url;
    this.startBgmPlayback(audio);
  }

  playBgm(track: BgmTrackId | null): void {
    if (this.disposed) return;
    if (this.currentBgm === track) return;
    this.currentBgm = track;
    this.bgmRequestSeq += 1;
    const requestId = this.bgmRequestSeq;
    if (!this.bgmEnabled) {
      // BGM 已关闭：仅记录当前曲目，不实际出声
      this.retireBgmAudio();
      return;
    }
    if (!track) {
      this.retireBgmAudio();
      return;
    }
    if (!this.canUseNetwork() || typeof Audio === 'undefined') {
      this.retireBgmAudio();
      return;
    }
    void this.startBgmForTrack(track, requestId);
  }

  private playTone(
    ctx: AudioContext,
    startOffset: number,
    type: OscillatorType,
    freq: number,
    duration: number,
    gainPeak: number,
    sweepTo?: number,
  ): void {
    const vol = this.sfxVolume * gainPeak;
    if (vol <= 0.001) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (sweepTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + Math.min(0.014, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private playNoise(
    ctx: AudioContext,
    startOffset: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    duration: number,
    gainPeak: number,
    sweepToFreq?: number,
  ): void {
    const vol = this.sfxVolume * gainPeak;
    if (vol <= 0.001) return;
    const now = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freq), now);
    if (sweepToFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, sweepToFreq), now + duration);
    }
    filter.Q.setValueAtTime(q, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + Math.min(0.01, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  private decodeAudioBuffer(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
    return new Promise<AudioBuffer>((resolve, reject) => {
      try {
        const result = ctx.decodeAudioData(data, resolve, reject);
        if (result && typeof result.then === 'function') {
          result.then(resolve, reject);
        }
      } catch (error) {
        reject(error);
      }
    });
  }

  private loadSfxBuffer(kind: SfxKind, ctx: AudioContext): Promise<AudioBuffer | null> {
    if (!INSTALLED_SFX_SET.has(kind)) return Promise.resolve(null);
    const existing = this.sfxLoads.get(kind);
    if (existing) return existing;
    const pending = (async (): Promise<AudioBuffer | null> => {
      const data = await this.probeAudioArrayBuffer(`assets/audio/sfx/${kind}`);
      if (!data) return null;
      try {
        const decoded = await this.decodeAudioBuffer(ctx, data);
        if (!this.disposed) this.sfxBuffers.set(kind, decoded);
        return decoded;
      } catch {
        return null;
      }
    })();
    this.sfxLoads.set(kind, pending);
    return pending;
  }

  private playSfxBuffer(ctx: AudioContext, buffer: AudioBuffer): boolean {
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = this.sfxVolume;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  play(kind: SfxKind): void {
    if (this.disposed) return;
    const now = Date.now();
    const last = this.sfxLastPlayed.get(kind) ?? 0;
    if (now - last < SFX_THROTTLE_MS) return;
    if (this.sfxVolume <= 0) return;
    this.sfxLastPlayed.set(kind, now);
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.canUseNetwork()) {
      const buffer = this.sfxBuffers.get(kind);
      if (buffer) {
        if (this.playSfxBuffer(ctx, buffer)) return;
      } else if (!this.sfxLoads.has(kind)) {
        void this.loadSfxBuffer(kind, ctx);
      }
    }
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

      switch (kind) {
        case 'tap':
          this.playNoise(ctx, 0, 'bandpass', 1100, 2.2, 0.055, 0.14);
          this.playTone(ctx, 0, 'triangle', 460, 0.07, 0.1, 320);
          break;
        case 'tick':
          this.playTone(ctx, 0, 'sine', 528, 0.06, 0.09, 440);
          break;
        case 'seal':
          this.playTone(ctx, 0, 'sine', 165, 0.34, 0.28, 72);
          this.playNoise(ctx, 0, 'lowpass', 580, 1.0, 0.16, 0.22);
          break;
        case 'hit':
          this.playTone(ctx, 0, 'sine', 128, 0.16, 0.32, 46);
          this.playNoise(ctx, 0, 'bandpass', 720, 1.4, 0.14, 0.26, 260);
          break;
        case 'hit_metal':
          this.playNoise(ctx, 0, 'highpass', 2200, 1.2, 0.18, 0.28, 4200);
          this.playTone(ctx, 0, 'triangle', 1046, 0.22, 0.14, 880);
          this.playTone(ctx, 0, 'sine', 135, 0.16, 0.28, 52);
          break;
        case 'hit_fire':
          this.playNoise(ctx, 0, 'lowpass', 920, 0.9, 0.28, 0.34, 240);
          this.playTone(ctx, 0, 'sine', 110, 0.24, 0.34, 42);
          this.playNoise(ctx, 0.04, 'bandpass', 2400, 2.0, 0.14, 0.16);
          break;
        case 'hit_wood':
          this.playNoise(ctx, 0, 'bandpass', 1450, 1.8, 0.14, 0.26, 650);
          this.playTone(ctx, 0.02, 'triangle', 240, 0.14, 0.24, 140);
          break;
        case 'hit_water':
          this.playNoise(ctx, 0, 'bandpass', 1800, 1.6, 0.22, 0.26, 480);
          this.playTone(ctx, 0.03, 'sine', 660, 0.16, 0.14, 440);
          break;
        case 'hit_earth':
          this.playTone(ctx, 0, 'sine', 92, 0.28, 0.42, 34);
          this.playNoise(ctx, 0, 'lowpass', 420, 1.2, 0.26, 0.34, 140);
          break;
        case 'hit_dark':
          this.playNoise(ctx, 0, 'bandpass', 1100, 2.4, 0.2, 0.28, 220);
          this.playTone(ctx, 0, 'sawtooth', 146, 0.18, 0.14, 68);
          break;
        case 'crit':
          // 古铜洪钟闷击 + 锋锐破空
          this.playTone(ctx, 0, 'sine', 112, 0.34, 0.42, 38);
          this.playTone(ctx, 0, 'triangle', 293.66, 0.38, 0.22);
          this.playTone(ctx, 0, 'sine', 440, 0.36, 0.16);
          this.playNoise(ctx, 0, 'highpass', 1800, 1.0, 0.22, 0.28, 3600);
          break;
        case 'evade':
        case 'swap':
        case 'forced_move':
          this.playNoise(ctx, 0, 'bandpass', 640, 1.4, 0.14, 0.2, 1600);
          break;
        case 'heal':
          // 五声羽调轻柔拨弦（D5 -> F5 -> A5）
          this.playTone(ctx, 0, 'sine', 587.33, 0.22, 0.16);
          this.playTone(ctx, 0.07, 'sine', 698.46, 0.24, 0.16);
          this.playTone(ctx, 0.14, 'sine', 880, 0.3, 0.18);
          break;
        case 'shield':
        case 'shield_absorb':
          this.playTone(ctx, 0, 'triangle', 220, 0.24, 0.2, 293.66);
          this.playTone(ctx, 0.04, 'sine', 440, 0.26, 0.14);
          break;
        case 'shield_break':
          this.playNoise(ctx, 0, 'highpass', 1500, 1.2, 0.2, 0.28, 520);
          this.playTone(ctx, 0, 'triangle', 620, 0.2, 0.2, 180);
          break;
        case 'dao_loss':
          // 弦断不协和音（心魔震荡）
          this.playTone(ctx, 0, 'triangle', 311.13, 0.24, 0.18, 277.18);
          this.playTone(ctx, 0, 'sine', 329.63, 0.24, 0.16, 293.66);
          break;
        case 'dao_gain':
          this.playTone(ctx, 0, 'sine', 523.25, 0.18, 0.16);
          this.playTone(ctx, 0.07, 'sine', 659.25, 0.2, 0.17);
          this.playTone(ctx, 0.14, 'sine', 783.99, 0.3, 0.2);
          break;
        case 'death_door':
          // 濒死双心跳重击
          this.playTone(ctx, 0, 'sine', 64, 0.16, 0.42, 42);
          this.playTone(ctx, 0.16, 'sine', 56, 0.22, 0.36, 36);
          break;
        case 'death_door_save':
          this.playTone(ctx, 0, 'triangle', 293.66, 0.2, 0.18);
          this.playTone(ctx, 0.09, 'sine', 440, 0.32, 0.22);
          break;
        case 'death':
          this.playTone(ctx, 0, 'sine', 196, 0.5, 0.3, 55);
          this.playNoise(ctx, 0, 'lowpass', 520, 1.1, 0.36, 0.24, 140);
          break;
        case 'potion':
          this.playTone(ctx, 0, 'sine', 493.88, 0.14, 0.14);
          this.playTone(ctx, 0.08, 'sine', 659.25, 0.24, 0.18);
          break;
        case 'buff':
          this.playTone(ctx, 0, 'triangle', 440, 0.16, 0.16);
          this.playTone(ctx, 0.07, 'triangle', 554.37, 0.18, 0.17);
          this.playTone(ctx, 0.14, 'triangle', 659.25, 0.24, 0.18);
          break;
        case 'debuff':
          this.playTone(ctx, 0, 'sawtooth', 392, 0.2, 0.12, 277.18);
          this.playNoise(ctx, 0, 'lowpass', 700, 1.0, 0.16, 0.14, 220);
          break;
        case 'burn_tick':
          this.playNoise(ctx, 0, 'bandpass', 1900, 1.6, 0.12, 0.2, 520);
          this.playTone(ctx, 0, 'sine', 132, 0.14, 0.18, 78);
          break;
        case 'berserk_clear':
          this.playTone(ctx, 0, 'sine', 330, 0.18, 0.16, 440);
          this.playTone(ctx, 0.09, 'sine', 660, 0.3, 0.2);
          break;
        case 'chain_shock':
          this.playTone(ctx, 0, 'triangle', 233.08, 0.2, 0.16, 196);
          this.playNoise(ctx, 0, 'bandpass', 980, 1.8, 0.18, 0.2, 240);
          break;
        case 'encounter':
          this.playTone(ctx, 0, 'sine', 98, 0.24, 0.32, 52);
          this.playNoise(ctx, 0, 'bandpass', 1200, 1.4, 0.14, 0.22, 360);
          this.playTone(ctx, 0.08, 'triangle', 293.66, 0.24, 0.16);
          break;
        case 'flee':
          this.playNoise(ctx, 0, 'bandpass', 520, 1.3, 0.2, 0.18, 2100);
          break;
        case 'round_start':
          this.playTone(ctx, 0, 'sine', 130.81, 0.36, 0.28, 65.41);
          this.playTone(ctx, 0.04, 'triangle', 261.63, 0.22, 0.12);
          break;
        case 'cutin_enlightened':
          this.playTone(ctx, 0, 'triangle', 523.25, 0.4, 0.24, 783.99);
          this.playTone(ctx, 0.05, 'sine', 1046.5, 0.36, 0.14);
          this.playNoise(ctx, 0, 'highpass', 2400, 1.0, 0.26, 0.14, 4200);
          break;
        case 'cutin_dusty':
          this.playTone(ctx, 0, 'triangle', 220, 0.44, 0.26, 174.61);
          this.playNoise(ctx, 0, 'bandpass', 760, 1.6, 0.3, 0.2, 240);
          break;
        case 'cutin_broken':
          this.playTone(ctx, 0, 'sawtooth', 146.83, 0.5, 0.22, 73.42);
          this.playNoise(ctx, 0, 'bandpass', 620, 2.0, 0.34, 0.24, 180);
          break;
        case 'camp':
          this.playTone(ctx, 0, 'triangle', 261.63, 0.24, 0.16);
          this.playTone(ctx, 0.1, 'triangle', 329.63, 0.3, 0.16);
          break;
        case 'food_ok':
          this.playTone(ctx, 0, 'sine', 392, 0.1, 0.12);
          this.playTone(ctx, 0.05, 'sine', 493.88, 0.16, 0.14);
          break;
        case 'food_starve':
          this.playTone(ctx, 0, 'sine', 146.83, 0.2, 0.22, 110);
          this.playTone(ctx, 0.1, 'sine', 130.81, 0.24, 0.2, 98);
          break;
        case 'loot':
          this.playTone(ctx, 0, 'sine', 659.25, 0.14, 0.16);
          this.playTone(ctx, 0.06, 'sine', 880, 0.16, 0.16);
          this.playTone(ctx, 0.12, 'sine', 1046.5, 0.24, 0.18);
          break;
        case 'upgrade':
          this.playTone(ctx, 0, 'triangle', 392, 0.16, 0.16);
          this.playTone(ctx, 0.07, 'triangle', 523.25, 0.16, 0.17);
          this.playTone(ctx, 0.14, 'triangle', 659.25, 0.2, 0.18);
          this.playTone(ctx, 0.21, 'triangle', 783.99, 0.28, 0.2);
          break;
        case 'equip':
          this.playNoise(ctx, 0, 'bandpass', 1600, 1.8, 0.1, 0.16, 800);
          this.playTone(ctx, 0, 'triangle', 440, 0.16, 0.14);
          break;
        case 'recruit':
          this.playTone(ctx, 0, 'sine', 440, 0.16, 0.16);
          this.playTone(ctx, 0.08, 'sine', 554.37, 0.18, 0.17);
          this.playTone(ctx, 0.16, 'triangle', 659.25, 0.28, 0.19);
          break;
        case 'trait_reveal':
          this.playTone(ctx, 0, 'sine', 196, 0.32, 0.24, 293.66);
          this.playNoise(ctx, 0, 'lowpass', 720, 1.2, 0.2, 0.18);
          break;
        case 'ui_click':
          this.playTone(ctx, 0, 'triangle', 720, 0.04, 0.1, 620);
          break;
        case 'ui_error':
          this.playTone(ctx, 0, 'sawtooth', 220, 0.1, 0.14, 196);
          this.playTone(ctx, 0.1, 'sawtooth', 185, 0.16, 0.14, 165);
          break;
        case 'chest':
          this.playTone(ctx, 0, 'sine', 523.25, 0.18, 0.18);
          this.playTone(ctx, 0.06, 'sine', 659.25, 0.2, 0.18);
          this.playTone(ctx, 0.12, 'sine', 783.99, 0.28, 0.2);
          break;
        case 'victory':
          this.playTone(ctx, 0, 'triangle', 392, 0.24, 0.2);
          this.playTone(ctx, 0.1, 'triangle', 440, 0.24, 0.2);
          this.playTone(ctx, 0.2, 'triangle', 587.33, 0.45, 0.24);
          break;
        case 'defeat':
          this.playTone(ctx, 0, 'sine', 220, 0.45, 0.28, 110);
          this.playTone(ctx, 0.18, 'triangle', 146.83, 0.55, 0.22, 98);
          break;
        case 'cutin':
          this.playTone(ctx, 0, 'triangle', 196, 0.46, 0.28, 293.66);
          this.playNoise(ctx, 0, 'bandpass', 900, 1.5, 0.28, 0.18, 360);
          break;
      }
    } catch {
      // 音频失败不影响游戏流程
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const timer of this.bgmFadeTimers) clearInterval(timer);
    this.bgmFadeTimers.clear();
    this.bgmFadeInTimer = null;
    for (const audio of this.retiredBgm) this.releaseAudio(audio);
    this.retiredBgm.clear();
    const activeAudio = this.bgmAudio;
    this.bgmAudio = null;
    this.currentBgmUrl = null;
    this.bgmNeedsUnlock = false;
    this.currentBgm = null;
    this.bgmRequestSeq += 1;
    this.releaseAudio(activeAudio);
    this.bgmUrlCache.clear();
    this.sfxBuffers.clear();
    this.sfxLoads.clear();
    this.sfxLastPlayed.clear();
    this.sfxPreloaded = false;
    const context = this.context;
    this.context = null;
    this.noiseBuffer = null;
    if (context) void context.close().catch(() => undefined);
  }
}

export const audioManager = new AudioManager();

const SKILL_ELEMENT_BY_NAME: Record<string, ElementType | 'none'> = Object.fromEntries([
  ...SKILL_LIST.map((s) => [s.name, s.element] as const),
  ...MONSTER_LIST.flatMap((m) => m.skills.map((s) => [s.name, s.element] as const)),
]);

const ELEMENT_HIT_SFX: Record<ElementType | 'none', SfxKind> = {
  metal: 'hit_metal',
  wood: 'hit_wood',
  water: 'hit_water',
  fire: 'hit_fire',
  earth: 'hit_earth',
  none: 'hit_dark',
};

const SIMPLE_EVENT_SFX: Partial<Record<GameEvent['type'], SfxKind>> = {
  CRIT: 'crit',
  MISS: 'evade',
  POSITION_SWAP: 'swap',
  HEAL: 'heal',
  SHIELD_GAINED: 'shield',
  SHIELD_ABSORB: 'shield_absorb',
  SHIELD_BREAK: 'shield_break',
  DEATH: 'death',
  POTION_USED: 'potion',
  FORCED_MOVE: 'forced_move',
  BERSERK_CLEARED: 'berserk_clear',
  CORRUPTION_CHAIN: 'chain_shock',
  BERSERK_CHAIN: 'chain_shock',
  ENCOUNTER: 'encounter',
  FLEE: 'flee',
  ROUND_START: 'round_start',
  CAMP_REST: 'camp',
  ITEM_ADDED: 'loot',
  TREASURE_RECOVERED: 'loot',
  BUILDING_UPGRADED: 'upgrade',
  SKILL_UPGRADED: 'upgrade',
  SPIRIT_ROOT_ROLLED: 'upgrade',
  EQUIP: 'equip',
  UNEQUIP: 'equip',
  RECRUIT: 'recruit',
  TRAIT_AWARDED: 'trait_reveal',
  DEATH_DOOR: 'death_door',
  DEATH_DOOR_SAVE: 'death_door_save',
  CHEST_OPENED: 'chest',
  VICTORY: 'victory',
  DEFEAT: 'defeat',
  NODE_UNLOCKED: 'tick',
  MIASMA_CHANGED: 'tick',
  SETTLEMENT: 'seal',
  OBJECTIVE_COMPLETED: 'seal',
};

const DEBUFF_STATUS_LABELS = new Set([
  'burn', 'slow', 'root', 'stun', 'resist_down', 'atk_down', 'evasion_down', 'damage_taken_up',
]);

/** 把 GameEvent 映射为五行国风音效，返回解绑函数 */
export function attachAudioToBus(bus: EventBus<GameEvent>): () => void {
  let lastCastElement: ElementType | 'none' = 'none';

  const disposers = Object.entries(SIMPLE_EVENT_SFX).map(([type, kind]) =>
    bus.on(type as GameEvent['type'], () => {
      audioManager.play(kind as SfxKind);
    }),
  );

  disposers.push(
    bus.on('SKILL_CAST', (event) => {
      const label = (event as GameEvent).label;
      if (label) lastCastElement = SKILL_ELEMENT_BY_NAME[label] ?? 'none';
    }),
  );

  disposers.push(
    bus.on('DAMAGE', () => {
      audioManager.play(ELEMENT_HIT_SFX[lastCastElement] ?? 'hit');
    }),
  );
  disposers.push(
    bus.on('DAOHART_SHIFT', (event) => {
      const value = (event as GameEvent).value ?? 0;
      if (value < 0) audioManager.play('dao_loss');
      else if (value > 0) audioManager.play('dao_gain');
    }),
  );
  disposers.push(
    bus.on('DAOHART_PHASE_SHIFT', (event) => {
      const label = (event as GameEvent).label ?? '';
      audioManager.play(
        label === 'enlightened'
          ? 'cutin_enlightened'
          : label === 'dusty'
            ? 'cutin_dusty'
            : label === 'broken'
              ? 'cutin_broken'
              : 'cutin',
      );
    }),
  );
  disposers.push(
    bus.on('ENLIGHTENMENT_LOCKED', () => {
      audioManager.play('cutin_enlightened');
    }),
  );
  disposers.push(
    bus.on('BERSERK_CONVERTED', () => {
      audioManager.play('cutin_broken');
    }),
  );
  disposers.push(
    bus.on('STATUS_APPLIED', (event) => {
      const label = (event as GameEvent).label ?? '';
      audioManager.play(DEBUFF_STATUS_LABELS.has(label) ? 'debuff' : 'buff');
    }),
  );
  disposers.push(
    bus.on('STATUS_TICK', (event) => {
      const label = (event as GameEvent).label ?? '';
      if (label === 'burn') audioManager.play('burn_tick');
      else if (label === 'regen') audioManager.play('heal');
      else if (label === 'stun') audioManager.play('debuff');
    }),
  );
  disposers.push(
    bus.on('FOOD_CHECK', (event) => {
      const label = (event as GameEvent).label ?? '';
      audioManager.play(label === 'starved' ? 'food_starve' : 'food_ok');
    }),
  );

  return () => {
    for (const dispose of disposers) dispose();
  };
}
