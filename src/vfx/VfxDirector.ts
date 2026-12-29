import type { AssetKey } from '../core/types/asset.types';
import type { GameEvent } from '../core/events/GameEvents';
import type { EventBus } from '../core/events/EventBus';
import type { ElementType, StatusInstance } from '../core/types/common.types';
import { SKILL_LIST } from '../data/tables/skills.table';

export type FloatTone = 'damage' | 'heal' | 'dao' | 'crit' | 'shield' | 'info';
export type TransientPose = 'attack' | 'hit' | 'heal' | 'shield';
export type StageShake = 'light' | 'heavy';

export type CombatEffectKind =
  | 'slash_metal' | 'vine_wood' | 'tide_water' | 'flame_fire' | 'quake_earth' | 'claw_dark'
  | 'cast_aura' | 'impact_ring' | 'evade_whoosh' | 'debuff_hex'
  | 'hit_burst' | 'crit_burst' | 'shield_break'
  | 'heal_lotus' | 'shield_ward' | 'dao_bless' | 'buff_surge';

export interface UnitEffectInstance {
  id: number;
  unitId: string;
  kind: CombatEffectKind;
}

export interface UnitVfxMeta {
  name: string;
  element: ElementType | 'none';
  faction: 'player' | 'enemy';
  originalFaction: 'player' | 'enemy';
  sourceId: string;
  isHeartDemonProjection?: boolean;
}

export interface ActionClashTarget {
  unitId: string;
  name: string;
  faction: 'player' | 'enemy';
  artKey: AssetKey;
  valueText?: string;
  missed?: boolean;
  berserk?: boolean;
  debuffed?: boolean;
  isHeartDemonProjection?: boolean;
  statusKinds?: StatusInstance['kind'][];
  daoHeartText?: string;
  guardLabel?: string;
}

export interface ActionClashState {
  id: number;
  kind: 'attack' | 'support';
  attackerId: string;
  attackerName: string;
  attackerFaction: 'player' | 'enemy';
  attackerArtKey: AssetKey;
  attackerElement: ElementType | 'none';
  skillName: string;
  targetId?: string;
  targetName?: string;
  targetFaction?: 'player' | 'enemy';
  targetArtKey?: AssetKey;
  damageText?: string;
  isCrit?: boolean;
  supportText?: string;
  effectKind: CombatEffectKind;
  targets?: ActionClashTarget[];
  guardInterceptor?: ActionClashTarget;
  attackerBerserk?: boolean;
  targetBerserk?: boolean;
  attackerIsHeartDemonProjection?: boolean;
  targetIsHeartDemonProjection?: boolean;
  supportStatusKinds?: StatusInstance['kind'][];
}

export interface FloatingText {
  id: number;
  text: string;
  tone: FloatTone;
  unitId?: string;
  stackIndex: number;
}

export interface UnitBark {
  id: number;
  unitId: string;
  text: string;
  tone: 'heroic' | 'crisis' | 'corrupt' | 'evade';
}

export interface CutInState {
  id: number;
  unitId: string;
  unitName: string;
  kind: 'enlightened' | 'dusty' | 'broken';
  assetKey: AssetKey;
  bgAssetKey: AssetKey;
  label: string;
}

export interface VfxSnapshot {
  cutIn: CutInState | null;
  floats: FloatingText[];
  barks: UnitBark[];
  log: string[];
  unitPoses: Record<string, TransientPose>;
  stageShake: StageShake | null;
  clash: ActionClashState | null;
  unitEffects: UnitEffectInstance[];
}

export const CUT_IN_LIFETIME = 2800;
const FLOAT_LIFETIME = 1100;
const BARK_LIFETIME = 2100;
const POSE_DURATION: Record<TransientPose, number> = { attack: 720, hit: 620, heal: 640, shield: 640 };
const SHAKE_DURATION: Record<StageShake, number> = { light: 240, heavy: 340 };
const CLASH_ATTACK_DURATION = 1050;
const CLASH_CRIT_DURATION = 1300;
const CLASH_SUPPORT_DURATION = 1150;
const CLASH_SHIELD_DURATION = Math.round(CLASH_SUPPORT_DURATION * 0.8);
const GUARD_CLASH_LABEL = '护道替挡';
const GUARD_CLASH_SKILL_NAME = '通明 · 护道替挡';
const LOVE_TRIAL_TRANSFER_LABEL = '情劫牵丝';
const LOVE_TRIAL_TRANSFER_SKILL_NAME = '情劫牵丝 · 伤害转嫁';
const CLASH_LOVE_TRANSFER_DURATION = 820;
const HEART_DEMON_REBIRTH_LABEL = '心魔破灭';
const HEART_DEMON_REBIRTH_SKILL_NAME = '心魔破灭 · 道心重聚';
const MAX_LOG = 80;

const CUT_IN_BG_ASSETS: Record<CutInState['kind'], AssetKey> = {
  enlightened: 'scene.cutin_bg.enlightened',
  dusty: 'scene.cutin_bg.dusty',
  broken: 'scene.cutin_bg.broken',
};

const ELEMENT_EFFECT: Record<ElementType, CombatEffectKind> = {
  metal: 'slash_metal',
  wood: 'vine_wood',
  water: 'tide_water',
  fire: 'flame_fire',
  earth: 'quake_earth',
};

const ELEMENTS: ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];

const ALLY_SUPPORT_SKILL_NAMES = new Set(
  SKILL_LIST.filter((skill) => skill.targetKind === 'ally' || skill.targetKind === 'all_allies').map((skill) => skill.name),
);

const EVENT_TEXT: Partial<Record<GameEvent['type'], (event: GameEvent) => { text: string; tone: FloatTone; unitId?: string } | null>> = {
  DAMAGE: (event) => (event.value ? { text: event.label ? `${event.label} -${Math.round(event.value)}` : `-${Math.round(event.value)}`, tone: 'damage' } : null),
  HEAL: (event) => (event.value ? { text: `+${Math.round(event.value)}`, tone: 'heal' } : null),
  SHIELD_GAINED: (event) => (event.value ? { text: `盾 +${Math.round(event.value)}`, tone: 'shield' } : null),
  SHIELD_BREAK: () => ({ text: '破盾', tone: 'shield' }),
  CRIT: () => ({ text: '暴击', tone: 'crit' }),
  MISS: (event) => ({ text: '闪避', tone: 'info', unitId: event.targetId ?? event.unitId }),
  DAOHART_SHIFT: (event) => (event.value ? { text: `${event.label && event.label !== HEART_DEMON_REBIRTH_LABEL ? `${event.label} ` : ''}道心 ${event.value > 0 ? '+' : ''}${Math.round(event.value)}`, tone: 'dao' } : null),
  DEATH_DOOR: () => ({ text: '濒死', tone: 'dao' }),
  DEATH_DOOR_SAVE: (event) => ({ text: event.label || '稳住', tone: 'heal' }),
  DEATH: () => ({ text: '阵亡', tone: 'dao' }),
  STATUS_TICK: (event) => {
    if (event.label === 'burn') return event.value ? { text: `-${Math.round(event.value)}`, tone: 'damage' } : null;
    if (event.label === 'regen') return event.value ? { text: `+${Math.round(event.value)}`, tone: 'heal' } : null;
    if (event.label === 'stun') return { text: '眩晕', tone: 'info' };
    // 其余带中文提示的 label 原样透传（如「求道偏执·无法获盾」）
    return event.label ? { text: event.label, tone: 'info' } : null;
  },
  POSITION_SWAP: () => ({ text: '换位', tone: 'info' }),
  FORCED_MOVE: (event) => ({ text: event.label || '位移', tone: 'info' }),
  AP_SPENT: (event) => (event.label && event.value ? { text: `${event.label} -${Math.round(event.value)}灵气`, tone: 'dao' } : null),
  AP_GAINED: (event) => (event.label && event.label !== 'ap_gain' && event.label !== HEART_DEMON_REBIRTH_LABEL && event.value ? { text: `${event.label} +${Math.round(event.value)}灵气`, tone: 'heal' } : null),
  BERSERK_CLEARED: (event) => ({ text: event.label || '清醒', tone: 'heal' }),
  CORRUPTION_CHAIN: () => ({ text: '道心震荡', tone: 'dao' }),
  BERSERK_CHAIN: () => ({ text: '入魔连锁', tone: 'dao' }),
  FOOD_CHECK: (event) => ({ text: event.label === 'starved' ? '断粮' : '分粮', tone: event.label === 'starved' ? 'dao' : 'heal' }),
};

/** 正向状态 / 增益事件到中文角标的映射（供友方特写与攻击特写共用） */
const BUFF_LABELS: Record<string, string> = {
  regen: '回春',
  crit_up: '锐意',
  resist_up: '全抗↑',
  taunt: '嘲讽',
  guard: '护持',
  pierce: '破甲',
  cleanse: '净化',
  atk_up: '灵盛',
  hit_up: '凝神',
  evasion_up: '轻身',
  stun_resist: '抗晕',
  shield_thorns: '反震',
  next_damage_up: '蓄势',
};

/** 可作为 statusKinds 落入特写状态胶囊的正向状态（cleanse / ap_gain 仅保留在文案中） */
const STATUS_KIND_SET = new Set<string>([
  'regen', 'crit_up', 'resist_up', 'taunt', 'guard', 'pierce',
  'atk_up', 'hit_up', 'evasion_up', 'stun_resist', 'shield_thorns', 'next_damage_up',
]);

/** 负面状态事件到中文角标的映射（供 debuff_hex 特效与攻击特写标记） */
const DEBUFF_LABELS: Record<string, string> = {
  burn: '灼烧',
  slow: '迟缓',
  root: '定身',
  stun: '眩晕',
  resist_down: '破抗',
  atk_down: '灵衰',
  evasion_down: '沉滞',
  damage_taken_up: '易伤',
};

function isDebuffEvent(event: GameEvent): boolean {
  return event.type === 'STATUS_APPLIED' && Boolean(DEBUFF_LABELS[event.label ?? '']);
}

function isBuffEvent(event: GameEvent): boolean {
  if (event.type === 'STATUS_APPLIED') return Boolean(BUFF_LABELS[event.label ?? '']);
  if (event.type === 'AP_GAINED') return event.label === 'ap_gain';
  return false;
}

interface PendingBatch {
  cast?: GameEvent;
  potion?: GameEvent;
  damages: GameEvent[];
  misses: GameEvent[];
  shieldBreaks: GameEvent[];
  crit: boolean;
  heals: GameEvent[];
  shields: GameEvent[];
  daohartShifts: GameEvent[];
  buffs: GameEvent[];
  debuffs: GameEvent[];
  forcedMoves: GameEvent[];
  heartDemonRewards: GameEvent[];
  eventOrder: Map<GameEvent, number>;
  orderSeq: number;
}

function emptyBatch(): PendingBatch {
  return {
    damages: [], misses: [], shieldBreaks: [], crit: false,
    heals: [], shields: [], daohartShifts: [], buffs: [], debuffs: [], forcedMoves: [], heartDemonRewards: [],
    eventOrder: new Map(), orderSeq: 0,
  };
}

/** 单例演出调度：只做数据与计时，具体绘制交给 React 层 */
export class VfxDirector {
  private snapshot: VfxSnapshot = {
    cutIn: null, floats: [], barks: [], log: [], unitPoses: {}, stageShake: null, clash: null, unitEffects: [],
  };
  private readonly listeners = new Set<() => void>();
  private readonly poseTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private shakeTimer: ReturnType<typeof setTimeout> | null = null;
  private sequence = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private resolveUnitName: (unitId: string) => string = (unitId) => unitId;
  private resolveUnitElement: (unitId: string) => ElementType | undefined = () => undefined;
  private resolveUnitMeta: (unitId: string) => UnitVfxMeta | undefined = () => undefined;
  private speed = 1;
  private pendingBatch: PendingBatch = emptyBatch();
  private batchScheduled = false;
  private cutInQueue: Array<{ kind: CutInState['kind']; unitId: string; label?: string }> = [];
  private clashQueue: Array<{
    clash: Omit<ActionClashState, 'id'>;
    durationMs: number;
    onStart?: () => void;
  }> = [];

  setUnitNameResolver(resolver: (unitId: string) => string): void {
    this.resolveUnitName = resolver;
  }

  setUnitElementResolver(resolver: (unitId: string) => ElementType | undefined): void {
    this.resolveUnitElement = resolver;
  }

  setUnitMetaResolver(resolver: (unitId: string) => UnitVfxMeta | undefined): void {
    this.resolveUnitMeta = resolver;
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
    const stackIndex = unitId ? this.snapshot.floats.filter((item) => item.unitId === unitId).length % 4 : 0;
    this.patch({ floats: [...this.snapshot.floats.slice(-14), { id, text, tone, unitId, stackIndex }] });
    this.after(FLOAT_LIFETIME, () => {
      this.patch({ floats: this.snapshot.floats.filter((item) => item.id !== id) });
    });
  }

  pushBark(unitId: string, text: string, tone: UnitBark['tone']): void {
    const id = (this.sequence += 1);
    const rest = this.snapshot.barks.filter((item) => item.unitId !== unitId);
    this.patch({ barks: [...rest.slice(-5), { id, unitId, text, tone }] });
    this.after(BARK_LIFETIME, () => {
      this.patch({ barks: this.snapshot.barks.filter((item) => item.id !== id) });
    });
  }

  pushLog(line: string): void {
    const log = [...this.snapshot.log, line].slice(-MAX_LOG);
    this.patch({ log });
  }

  clearLog(): void {
    this.patch({ log: [] });
  }

  triggerPose(unitId: string, pose: TransientPose, durationMs?: number): void {
    const previous = this.poseTimers.get(unitId);
    if (previous) {
      clearTimeout(previous);
      this.timers.delete(previous);
      this.poseTimers.delete(unitId);
    }
    this.patch({ unitPoses: { ...this.snapshot.unitPoses, [unitId]: pose } });
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.poseTimers.delete(unitId);
      const rest = { ...this.snapshot.unitPoses };
      delete rest[unitId];
      this.patch({ unitPoses: rest });
    }, (durationMs ?? POSE_DURATION[pose]) / this.speed);
    this.timers.add(timer);
    this.poseTimers.set(unitId, timer);
  }

  private clearPose(unitId: string): void {
    const timer = this.poseTimers.get(unitId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(timer);
      this.poseTimers.delete(unitId);
    }
    if (this.snapshot.unitPoses[unitId]) {
      const rest = { ...this.snapshot.unitPoses };
      delete rest[unitId];
      this.patch({ unitPoses: rest });
    }
  }

  triggerShake(level: StageShake): void {
    if (this.shakeTimer) {
      clearTimeout(this.shakeTimer);
      this.timers.delete(this.shakeTimer);
    }
    this.patch({ stageShake: level });
    this.shakeTimer = setTimeout(() => {
      this.timers.delete(this.shakeTimer as ReturnType<typeof setTimeout>);
      this.shakeTimer = null;
      this.patch({ stageShake: null });
    }, SHAKE_DURATION[level] / this.speed);
    this.timers.add(this.shakeTimer);
  }

  triggerUnitEffect(unitId: string, kind: CombatEffectKind, durationMs?: number): void {
    const id = (this.sequence += 1);
    this.patch({ unitEffects: [...this.snapshot.unitEffects.slice(-24), { id, unitId, kind }] });
    this.after(durationMs ?? 720, () => {
      this.patch({ unitEffects: this.snapshot.unitEffects.filter((item) => item.id !== id) });
    });
  }

  showActionClash(clash: Omit<ActionClashState, 'id'>, durationMs?: number): void {
    this.enqueueActionClash(clash, durationMs);
  }

  enqueueActionClash(clash: Omit<ActionClashState, 'id'>, durationMs?: number, onStart?: () => void): void {
    const duration = durationMs ?? CLASH_ATTACK_DURATION;
    // cutIn 与 clash 严格串行互斥：CutIn 在播时先入队，待 CutIn 队列完全清空后自动接续
    if (this.snapshot.clash || this.snapshot.cutIn) {
      this.clashQueue.push({ clash, durationMs: duration, onStart });
      return;
    }
    this.showClashNow(clash, duration, onStart);
  }

  private showClashNow(clash: Omit<ActionClashState, 'id'>, durationMs: number, onStart?: () => void): void {
    const id = (this.sequence += 1);
    this.patch({ clash: { ...clash, id } });
    onStart?.();
    this.after(durationMs, () => {
      if (this.snapshot.clash?.id !== id) return;
      const next = this.clashQueue.shift();
      if (next) {
        this.showClashNow(next.clash, next.durationMs, next.onStart);
        return;
      }
      this.patch({ clash: null });
      // clash 队列清空后，才放行挂起的 CutIn 队列
      if (this.snapshot.cutIn === null && this.cutInQueue.length > 0) this.playNextCutIn();
    });
  }

  hasActiveClash(): boolean {
    return this.snapshot.clash !== null || this.clashQueue.length > 0;
  }

  private metaOf(unitId: string): UnitVfxMeta {
    const resolved = this.resolveUnitMeta(unitId);
    if (resolved) return resolved;
    const body = unitId.replace(/^(player|enemy):/, '').replace(/:\d+$/, '');
    const faction: 'player' | 'enemy' = unitId.startsWith('enemy:') ? 'enemy' : 'player';
    return { name: unitId, element: this.resolveUnitElement(unitId) ?? 'none', faction, originalFaction: faction, sourceId: body };
  }

  private elementOf(unitId: string, meta: UnitVfxMeta): ElementType {
    if (meta.element !== 'none') return meta.element;
    const resolved = this.resolveUnitElement(unitId);
    if (resolved) return resolved;
    const text = `${meta.sourceId} ${unitId}`;
    return ELEMENTS.find((element) => text.includes(element)) ?? 'metal';
  }

  private artKeyOf(unitId: string, meta: UnitVfxMeta, pose: 'attack' | 'hit' | 'idle'): AssetKey {
    if (meta.originalFaction === 'player' || meta.isHeartDemonProjection) {
      return `disciple.${this.elementOf(unitId, meta)}.${pose}` as AssetKey;
    }
    const monster = meta.sourceId.replace(/^monster_/, '').replace(/:\d+$/, '') || 'rotten_wood_puppet';
    return `monster.${monster}.${pose}` as AssetKey;
  }

  /** 护道替挡展示动画：护道者为攻方，受护同门与护道者同列 targets */
  private buildGuardClash(guardEvents: GameEvent[]): Omit<ActionClashState, 'id'> {
    const first = guardEvents[0];
    const guardId = String(first?.data?.guardUnitId ?? first?.targetId ?? '');
    const guardMeta = this.metaOf(guardId);
    const guardName = guardMeta.name === guardId ? this.resolveUnitName(guardId) : guardMeta.name;
    const order: string[] = [];
    const valueByUnit = new Map<string, number>();
    for (const event of guardEvents) {
      if (!event.unitId) continue;
      if (!valueByUnit.has(event.unitId)) {
        order.push(event.unitId);
        valueByUnit.set(event.unitId, 0);
      }
      valueByUnit.set(event.unitId, (valueByUnit.get(event.unitId) ?? 0) + (event.value ?? 0));
    }
    if (guardId && !valueByUnit.has(guardId)) order.push(guardId);
    const targets: ActionClashTarget[] = order.map((unitId) => {
      const meta = this.metaOf(unitId);
      const name = meta.name === unitId ? this.resolveUnitName(unitId) : meta.name;
      const isGuard = unitId === guardId;
      return {
        unitId,
        name,
        faction: meta.faction,
        artKey: this.artKeyOf(unitId, meta, 'idle'),
        valueText: isGuard ? '护道替挡' : `盾 +${Math.round(valueByUnit.get(unitId) ?? 0)}`,
        berserk: this.isBerserkMeta(meta) || undefined,
        isHeartDemonProjection: meta.isHeartDemonProjection || undefined,
      };
    });
    const total = guardEvents.reduce((sum, event) => sum + (event.value ?? 0), 0);
    const firstTarget = targets[0];
    const firstTargetMeta = firstTarget ? this.metaOf(firstTarget.unitId) : guardMeta;
    return {
      kind: 'support',
      attackerId: guardId,
      attackerName: guardName,
      attackerFaction: guardMeta.faction,
      attackerArtKey: this.artKeyOf(guardId, guardMeta, 'idle'),
      attackerElement: guardMeta.element,
      skillName: GUARD_CLASH_SKILL_NAME,
      targetId: firstTarget?.unitId ?? guardId,
      targetName: firstTarget?.name ?? guardName,
      targetFaction: firstTarget?.faction ?? guardMeta.faction,
      targetArtKey: firstTarget?.artKey ?? this.artKeyOf(guardId, guardMeta, 'idle'),
      supportText: `盾 +${Math.round(total)}`,
      effectKind: 'shield_ward',
      targets,
      attackerBerserk: this.isBerserkMeta(guardMeta) || undefined,
      targetBerserk: this.isBerserkMeta(firstTargetMeta) || undefined,
      attackerIsHeartDemonProjection: guardMeta.isHeartDemonProjection || undefined,
      targetIsHeartDemonProjection: firstTargetMeta.isHeartDemonProjection || undefined,
    };
  }

  /** 给盾展示动画：聚合本次所有获盾目标，逐目标展示 盾 +N */
  private buildShieldClash(
    shieldEvents: GameEvent[],
    skillName: string,
    attackerIdOverride?: string,
  ): Omit<ActionClashState, 'id'> {
    const order: string[] = [];
    const valueByUnit = new Map<string, number>();
    for (const event of shieldEvents) {
      if (!event.unitId) continue;
      if (!valueByUnit.has(event.unitId)) {
        order.push(event.unitId);
        valueByUnit.set(event.unitId, 0);
      }
      valueByUnit.set(event.unitId, (valueByUnit.get(event.unitId) ?? 0) + (event.value ?? 0));
    }
    const attackerId = attackerIdOverride ?? order[0] ?? '';
    const attackerMeta = this.metaOf(attackerId);
    const attackerName = attackerMeta.name === attackerId ? this.resolveUnitName(attackerId) : attackerMeta.name;
    const targets: ActionClashTarget[] = order.map((unitId) => {
      const meta = this.metaOf(unitId);
      const name = meta.name === unitId ? this.resolveUnitName(unitId) : meta.name;
      return {
        unitId,
        name,
        faction: meta.faction,
        artKey: this.artKeyOf(unitId, meta, 'idle'),
        valueText: `盾 +${Math.round(valueByUnit.get(unitId) ?? 0)}`,
        berserk: this.isBerserkMeta(meta) || undefined,
        isHeartDemonProjection: meta.isHeartDemonProjection || undefined,
      };
    });
    const total = shieldEvents.reduce((sum, event) => sum + (event.value ?? 0), 0);
    const firstTarget = targets[0];
    const firstTargetMeta = firstTarget ? this.metaOf(firstTarget.unitId) : attackerMeta;
    return {
      kind: 'support',
      attackerId,
      attackerName,
      attackerFaction: attackerMeta.faction,
      attackerArtKey: this.artKeyOf(attackerId, attackerMeta, 'idle'),
      attackerElement: attackerMeta.element,
      skillName,
      targetId: firstTarget?.unitId ?? attackerId,
      targetName: firstTarget?.name ?? attackerName,
      targetFaction: firstTarget?.faction ?? attackerMeta.faction,
      targetArtKey: firstTarget?.artKey ?? this.artKeyOf(attackerId, attackerMeta, 'idle'),
      supportText: `盾 +${Math.round(total)}`,
      effectKind: 'shield_ward',
      targets,
      attackerBerserk: this.isBerserkMeta(attackerMeta) || undefined,
      targetBerserk: this.isBerserkMeta(firstTargetMeta) || undefined,
      attackerIsHeartDemonProjection: attackerMeta.isHeartDemonProjection || undefined,
      targetIsHeartDemonProjection: firstTargetMeta.isHeartDemonProjection || undefined,
    };
  }

  /** 击杀心魔化身后的道心重聚展示动画：聚合 label 为「心魔破灭」的道心与灵气正收益 */
  private buildHeartDemonRebirthClash(rewards: GameEvent[]): Omit<ActionClashState, 'id'> | null {
    const ownerId = rewards.find((event) => Boolean(event.unitId))?.unitId;
    if (!ownerId) return null;
    let daoGain = 0;
    let apGain = 0;
    for (const event of rewards) {
      if (event.unitId !== ownerId) continue;
      if (event.type === 'DAOHART_SHIFT') daoGain += Math.max(0, event.value ?? 0);
      else if (event.type === 'AP_GAINED') apGain += Math.max(0, event.value ?? 0);
    }
    if (daoGain <= 0 && apGain <= 0) return null;
    const parts: string[] = [];
    if (daoGain > 0) parts.push(`道心 +${Math.round(daoGain)}`);
    if (apGain > 0) parts.push(`灵气 +${Math.round(apGain)}`);
    const summary = parts.join(' · ');
    const meta = this.metaOf(ownerId);
    const name = meta.name === ownerId ? this.resolveUnitName(ownerId) : meta.name;
    const artKey = this.artKeyOf(ownerId, meta, 'idle');
    const target: ActionClashTarget = {
      unitId: ownerId,
      name,
      faction: meta.faction,
      artKey,
      valueText: summary,
      berserk: this.isBerserkMeta(meta) || undefined,
      isHeartDemonProjection: meta.isHeartDemonProjection || undefined,
    };
    return {
      kind: 'support',
      attackerId: ownerId,
      attackerName: name,
      attackerFaction: meta.faction,
      attackerArtKey: artKey,
      attackerElement: meta.element,
      skillName: HEART_DEMON_REBIRTH_SKILL_NAME,
      targetId: ownerId,
      targetName: name,
      targetFaction: meta.faction,
      targetArtKey: artKey,
      supportText: summary,
      effectKind: 'dao_bless',
      targets: [target],
      attackerBerserk: this.isBerserkMeta(meta) || undefined,
      targetBerserk: this.isBerserkMeta(meta) || undefined,
      attackerIsHeartDemonProjection: meta.isHeartDemonProjection || undefined,
      targetIsHeartDemonProjection: meta.isHeartDemonProjection || undefined,
    };
  }

  /** 情劫牵丝第二镜：心魔化身将转嫁伤害施加到被波及的我方弟子 */
  private buildLoveTransferClash(
    transferDamages: GameEvent[],
    fallbackProjectionId?: string,
  ): Omit<ActionClashState, 'id'> | null {
    const first = transferDamages[0];
    if (!first) return null;
    const projectionId = String(
      first.targetId ?? first.data?.sourceProjectionId ?? fallbackProjectionId ?? '',
    );
    if (!projectionId) return null;
    const projectionMeta = this.metaOf(projectionId);
    const projectionName = projectionMeta.name === projectionId ? this.resolveUnitName(projectionId) : projectionMeta.name;
    const order: string[] = [];
    const valueByUnit = new Map<string, number>();
    for (const event of transferDamages) {
      if (!event.unitId) continue;
      if (!valueByUnit.has(event.unitId)) {
        order.push(event.unitId);
        valueByUnit.set(event.unitId, 0);
      }
      valueByUnit.set(event.unitId, (valueByUnit.get(event.unitId) ?? 0) + (event.value ?? 0));
    }
    if (order.length === 0) return null;
    const targets: ActionClashTarget[] = order.map((unitId) => {
      const meta = this.metaOf(unitId);
      const name = meta.name === unitId ? this.resolveUnitName(unitId) : meta.name;
      return {
        unitId,
        name,
        faction: meta.faction,
        artKey: this.artKeyOf(unitId, meta, 'hit'),
        valueText: `-${Math.round(valueByUnit.get(unitId) ?? 0)}`,
        berserk: this.isBerserkMeta(meta) || undefined,
        debuffed: true,
        isHeartDemonProjection: meta.isHeartDemonProjection || undefined,
      };
    });
    const firstTarget = targets[0];
    const targetMeta = firstTarget ? this.metaOf(firstTarget.unitId) : projectionMeta;
    return {
      kind: 'attack',
      attackerId: projectionId,
      attackerName: projectionName,
      attackerFaction: projectionMeta.faction,
      attackerArtKey: this.artKeyOf(projectionId, projectionMeta, 'attack'),
      attackerElement: projectionMeta.element,
      skillName: LOVE_TRIAL_TRANSFER_SKILL_NAME,
      targetId: firstTarget?.unitId,
      targetName: firstTarget?.name,
      targetFaction: firstTarget?.faction,
      targetArtKey: firstTarget?.artKey,
      damageText: firstTarget?.valueText,
      effectKind: 'claw_dark',
      targets,
      attackerBerserk: this.isBerserkMeta(projectionMeta) || undefined,
      targetBerserk: targetMeta ? this.isBerserkMeta(targetMeta) || undefined : undefined,
      attackerIsHeartDemonProjection: projectionMeta.isHeartDemonProjection || undefined,
      targetIsHeartDemonProjection: targetMeta?.isHeartDemonProjection || undefined,
    };
  }

  /** 将同帧事件批队列同步结算；dispatch 会自动在微任务中调用，单测可直接调用断言 */
  flushPendingBatch(): void {
    const batch = this.pendingBatch;
    this.pendingBatch = emptyBatch();
    this.batchScheduled = false;

    for (const event of batch.heals) {
      if (event.unitId) this.triggerUnitEffect(event.unitId, 'heal_lotus', 820);
    }
    for (const event of batch.shields) {
      if (!event.unitId) continue;
      this.triggerUnitEffect(event.unitId, 'shield_ward', 820);
      this.triggerPose(event.unitId, 'shield');
    }
    for (const event of batch.shieldBreaks) {
      if (event.unitId) this.triggerUnitEffect(event.unitId, 'shield_break', 680);
    }
    for (const event of batch.daohartShifts) {
      if (event.unitId && (event.value ?? 0) > 0 && event.label !== HEART_DEMON_REBIRTH_LABEL) {
        this.triggerUnitEffect(event.unitId, 'dao_bless', 780);
      }
    }

    const guardShieldEvents = batch.shields.filter(
      (event) => event.label === GUARD_CLASH_LABEL && (event.value ?? 0) > 0,
    );
    const guardShareDamages = batch.damages.filter((event) => event.label === GUARD_CLASH_LABEL);
    const loveTransferDamages = batch.damages.filter((event) => event.label === LOVE_TRIAL_TRANSFER_LABEL);
    const realDamages = batch.damages.filter(
      (event) => event.label !== GUARD_CLASH_LABEL && event.label !== LOVE_TRIAL_TRANSFER_LABEL,
    );
    const negativeDaoEvents = batch.daohartShifts.filter((event) => (event.value ?? 0) < 0);
    const hasGuardInterceptor = guardShareDamages.length > 0 || guardShieldEvents.length > 0;
    if (batch.cast?.unitId && (realDamages.length > 0 || batch.misses.length > 0 || hasGuardInterceptor || negativeDaoEvents.length > 0)) {
      const attackerId = batch.cast.unitId;
      const attackerMeta = this.metaOf(attackerId);
      const effectKind: CombatEffectKind = attackerMeta.originalFaction === 'enemy'
        ? 'claw_dark'
        : ELEMENT_EFFECT[this.elementOf(attackerId, attackerMeta)];
      const isCrit = batch.crit;
      const totalDamage = realDamages.reduce((sum, event) => sum + (event.value ?? 0), 0);
      const ordered = [...realDamages, ...batch.misses]
        .sort((a, b) => (batch.eventOrder.get(a) ?? 0) - (batch.eventOrder.get(b) ?? 0));
      const debuffIds = new Set(batch.debuffs.map((event) => event.unitId).filter((id): id is string => Boolean(id)));
      const daoLossByUnit = new Map<string, number>();
      for (const event of batch.daohartShifts) {
        if (event.unitId && (event.value ?? 0) < 0) {
          daoLossByUnit.set(event.unitId, (daoLossByUnit.get(event.unitId) ?? 0) + (event.value ?? 0));
        }
      }
      const targets: ActionClashTarget[] = [];
      const indexById = new Map<string, number>();
      for (const event of ordered) {
        const unitId = event.type === 'MISS' ? (event.targetId ?? event.unitId) : event.unitId;
        if (!unitId) continue;
        const meta = this.metaOf(unitId);
        const isMiss = event.type === 'MISS';
        const value = event.value ?? 0;
        const name = meta.name === unitId ? this.resolveUnitName(unitId) : meta.name;
        const daoLoss = daoLossByUnit.get(unitId) ?? 0;
        const daoHeartText = daoLoss < 0 ? `道心 ${Math.round(daoLoss)}` : undefined;
        const index = indexById.get(unitId);
        if (index === undefined) {
          indexById.set(unitId, targets.length);
          targets.push({
            unitId,
            name,
            faction: meta.faction,
            artKey: this.artKeyOf(unitId, meta, isMiss ? 'idle' : 'hit'),
            valueText: isMiss ? '闪避' : value > 0 ? `-${Math.round(value)}` : undefined,
            missed: isMiss ? true : undefined,
            berserk: this.isBerserkMeta(meta) || undefined,
            debuffed: debuffIds.has(unitId) || undefined,
            isHeartDemonProjection: meta.isHeartDemonProjection || undefined,
            daoHeartText,
          });
        } else {
          const existing = targets[index];
          if (isMiss) {
            existing.missed = true;
            if (!existing.valueText) existing.valueText = '闪避';
            existing.artKey = this.artKeyOf(unitId, meta, 'idle');
          } else if (value > 0) {
            const prev = existing.valueText?.startsWith('-') ? Math.abs(Number(existing.valueText.slice(1))) : 0;
            existing.valueText = `-${Math.round(prev + value)}`;
            existing.missed = undefined;
            existing.artKey = this.artKeyOf(unitId, meta, 'hit');
          }
          if (debuffIds.has(unitId)) existing.debuffed = true;
          if (daoHeartText) existing.daoHeartText = daoHeartText;
        }
      }
      // 纯道心侵蚀技（无 DAMAGE / MISS）：将受蚀目标补入 targets，避免落入「道心充盈」回退分支
      for (const [unitId, daoLoss] of daoLossByUnit.entries()) {
        if (daoLoss >= 0 || indexById.has(unitId) || unitId === attackerId) continue;
        const meta = this.metaOf(unitId);
        const name = meta.name === unitId ? this.resolveUnitName(unitId) : meta.name;
        indexById.set(unitId, targets.length);
        targets.push({
          unitId,
          name,
          faction: meta.faction,
          artKey: this.artKeyOf(unitId, meta, 'hit'),
          berserk: this.isBerserkMeta(meta) || undefined,
          debuffed: debuffIds.has(unitId) || undefined,
          isHeartDemonProjection: meta.isHeartDemonProjection || undefined,
          daoHeartText: `道心 ${Math.round(daoLoss)}`,
        });
        this.triggerUnitEffect(unitId, 'debuff_hex', 980);
      }
      // 通明护道三角色交锋：受护方固定为 targets[0]（hit 姿态），护道者进 guardInterceptor
      let guardInterceptor: ActionClashTarget | undefined;
      if (hasGuardInterceptor) {
        const guardEvent = guardShareDamages[0] ?? guardShieldEvents[0];
        const protectedId = String(
          guardEvent.data?.targetUnitId ?? guardEvent.unitId ?? '',
        );
        const guardId = String(
          guardEvent.data?.guardUnitId ?? guardEvent.targetId ?? '',
        );
        const protectedMeta = this.metaOf(protectedId);
        const protectedName = protectedMeta.name === protectedId
          ? this.resolveUnitName(protectedId)
          : protectedMeta.name;
        const protectedDamage = realDamages
          .filter((event) => event.unitId === protectedId)
          .reduce((sum, event) => sum + (event.value ?? 0), 0);
        const protectedShield = guardShieldEvents
          .filter((event) => event.unitId === protectedId)
          .reduce((sum, event) => sum + (event.value ?? 0), 0);
        const protectedDaoLoss = daoLossByUnit.get(protectedId) ?? 0;
        const existingIndex = indexById.get(protectedId);
        if (existingIndex !== undefined) targets.splice(existingIndex, 1);
        targets.unshift({
          unitId: protectedId,
          name: protectedName,
          faction: protectedMeta.faction,
          artKey: this.artKeyOf(protectedId, protectedMeta, 'hit'),
          valueText: protectedShield > 0
            ? `盾 +${Math.round(protectedShield)}`
            : protectedDamage > 0
              ? `-${Math.round(protectedDamage)}`
              : '护道免伤',
          berserk: this.isBerserkMeta(protectedMeta) || undefined,
          debuffed: debuffIds.has(protectedId) || undefined,
          isHeartDemonProjection: protectedMeta.isHeartDemonProjection || undefined,
          daoHeartText: protectedDaoLoss < 0 ? `道心 ${Math.round(protectedDaoLoss)}` : undefined,
        });
        const share = guardShareDamages.reduce((sum, event) => sum + (event.value ?? 0), 0);
        const guardMeta = this.metaOf(guardId);
        guardInterceptor = {
          unitId: guardId,
          name: guardMeta.name === guardId ? this.resolveUnitName(guardId) : guardMeta.name,
          faction: guardMeta.faction,
          artKey: this.artKeyOf(guardId, guardMeta, 'hit'),
          guardLabel: GUARD_CLASH_LABEL,
          valueText: share > 0 ? `-${Math.round(share)}` : '挡身护道',
          berserk: this.isBerserkMeta(guardMeta) || undefined,
          isHeartDemonProjection: guardMeta.isHeartDemonProjection || undefined,
        };
      }
      const first = targets[0];
      const targetMeta = first ? this.metaOf(first.unitId) : undefined;
      const castSkillName = batch.cast.label ?? '灵技';
      const attackClash: Omit<ActionClashState, 'id'> = {
        kind: 'attack',
        attackerId,
        attackerName: attackerMeta.name === attackerId ? this.resolveUnitName(attackerId) : attackerMeta.name,
        attackerFaction: attackerMeta.faction,
        attackerArtKey: this.artKeyOf(attackerId, attackerMeta, 'attack'),
        attackerElement: attackerMeta.element,
        skillName: guardInterceptor ? GUARD_CLASH_SKILL_NAME : castSkillName,
        targetId: first?.unitId,
        targetName: first?.name,
        targetFaction: first?.faction,
        targetArtKey: first?.artKey,
        damageText: totalDamage > 0 ? `-${Math.round(totalDamage)}` : batch.misses.length > 0 ? '闪避' : undefined,
        isCrit,
        effectKind,
        targets,
        guardInterceptor,
        attackerBerserk: this.isBerserkMeta(attackerMeta) || undefined,
        targetBerserk: targetMeta ? this.isBerserkMeta(targetMeta) || undefined : undefined,
        attackerIsHeartDemonProjection: attackerMeta.isHeartDemonProjection || undefined,
        targetIsHeartDemonProjection: targetMeta?.isHeartDemonProjection || undefined,
      };
      const attackDuration = isCrit ? CLASH_CRIT_DURATION : CLASH_ATTACK_DURATION;
      const plainShields = batch.shields.filter(
        (event) => event.label !== GUARD_CLASH_LABEL && (event.value ?? 0) > 0,
      );
      this.showActionClash(attackClash, attackDuration);
      if (plainShields.length > 0) {
        this.enqueueActionClash(
          this.buildShieldClash(plainShields, `${castSkillName} · 凝盾`, attackerId),
          CLASH_SHIELD_DURATION,
        );
      }
      if (loveTransferDamages.length > 0) {
        const fallbackProjectionId = realDamages.find((event) => {
          const meta = event.unitId ? this.metaOf(event.unitId) : undefined;
          return meta?.isHeartDemonProjection === true;
        })?.unitId;
        const loveClash = this.buildLoveTransferClash(loveTransferDamages, fallbackProjectionId);
        if (loveClash) {
          const affectedIds = (loveClash.targets ?? []).map((target) => target.unitId);
          this.enqueueActionClash(loveClash, CLASH_LOVE_TRANSFER_DURATION, () => {
            for (const unitId of affectedIds) {
              this.triggerUnitEffect(unitId, 'debuff_hex', 900);
              this.triggerUnitEffect(unitId, 'hit_burst', 900);
              this.triggerPose(unitId, 'hit');
            }
          });
        }
      }
      const rebirth = this.buildHeartDemonRebirthClash(batch.heartDemonRewards);
      if (rebirth) {
        const rebirthOwnerId = rebirth.attackerId;
        this.enqueueActionClash(rebirth, CLASH_SUPPORT_DURATION, () => {
          this.triggerUnitEffect(rebirthOwnerId, 'dao_bless', 780);
        });
      }
      this.triggerUnitEffect(attackerId, 'cast_aura', 920);
      for (const damage of realDamages) {
        if (!damage.unitId) continue;
        this.triggerUnitEffect(damage.unitId, effectKind, 1120);
        this.triggerUnitEffect(damage.unitId, 'impact_ring', 960);
        this.triggerUnitEffect(damage.unitId, isCrit ? 'crit_burst' : 'hit_burst', 1020);
      }
      for (const miss of batch.misses) {
        const targetId = miss.targetId ?? miss.unitId;
        if (targetId) this.triggerUnitEffect(targetId, 'evade_whoosh', 920);
      }
      for (const debuff of batch.debuffs) {
        if (debuff.unitId) this.triggerUnitEffect(debuff.unitId, 'debuff_hex', 980);
      }
      return;
    }

    for (const debuff of batch.debuffs) {
      if (debuff.unitId) this.triggerUnitEffect(debuff.unitId, 'debuff_hex', 980);
    }

    const source = batch.cast ?? batch.potion;
    const positiveDao = batch.daohartShifts.filter((event) => (event.value ?? 0) > 0);
    const supportSource = batch.heals[0]
      ?? batch.shields[0]
      ?? positiveDao[0]
      ?? batch.buffs[0];
    const hasSupport = batch.heals.length > 0
      || batch.shields.length > 0
      || positiveDao.length > 0
      || batch.buffs.length > 0;
    if (source?.unitId && batch.damages.length === 0 && hasSupport && supportSource) {
      const attackerId = source.unitId;
      const attackerMeta = this.metaOf(attackerId);
      const healValue = batch.heals.reduce((sum, event) => sum + (event.value ?? 0), 0);
      const shieldValue = batch.shields.reduce((sum, event) => sum + (event.value ?? 0), 0);
      const daoValue = batch.daohartShifts.reduce((sum, event) => sum + Math.max(0, event.value ?? 0), 0);
      const buffSummary: string[] = [];
      let anyApGain = false;
      for (const event of batch.buffs) {
        if (event.type === 'STATUS_APPLIED') {
          const label = BUFF_LABELS[event.label ?? ''];
          if (label && !buffSummary.includes(label)) buffSummary.push(label);
        } else if (event.type === 'AP_GAINED') {
          anyApGain = true;
        }
      }
      if (anyApGain) buffSummary.push('灵气 +1');
      const supportText = healValue > 0
        ? `+${Math.round(healValue)} 气血`
        : shieldValue > 0
          ? `盾 +${Math.round(shieldValue)}`
          : daoValue > 0
            ? `道心 +${Math.round(daoValue)}`
            : buffSummary.length > 0
              ? buffSummary.join(' · ')
              : batch.heals.length > 0
                ? '气血充盈'
                : batch.shields.length > 0
                  ? '护盾已满'
                  : '灵气充盈';
      const buffLabels = new Set(batch.buffs
        .filter((event) => event.type === 'STATUS_APPLIED')
        .map((event) => event.label ?? ''));
      const hasBuffLabel = (...labels: string[]): boolean => labels.some((label) => buffLabels.has(label));
      const effectKind: CombatEffectKind = batch.heals.length > 0 || hasBuffLabel('regen')
        ? 'heal_lotus'
        : batch.shields.length > 0 || hasBuffLabel('guard', 'taunt', 'resist_up', 'stun_resist', 'shield_thorns')
          ? 'shield_ward'
          : positiveDao.length > 0
            ? 'dao_bless'
            : 'buff_surge';
      const perUnit = new Map<string, {
        heal: number; shield: number; dao: number; buffs: string[]; ap: number;
        healApplied: boolean; shieldApplied: boolean; statusKinds: StatusInstance['kind'][];
      }>();
      const order: string[] = [];
      const supportEvents = [...batch.heals, ...batch.shields, ...positiveDao, ...batch.buffs]
        .sort((a, b) => (batch.eventOrder.get(a) ?? 0) - (batch.eventOrder.get(b) ?? 0));
      for (const event of supportEvents) {
        const unitId = event.unitId;
        if (!unitId) continue;
        let entry = perUnit.get(unitId);
        if (!entry) {
          entry = { heal: 0, shield: 0, dao: 0, buffs: [], ap: 0, healApplied: false, shieldApplied: false, statusKinds: [] };
          perUnit.set(unitId, entry);
          order.push(unitId);
        }
        const value = event.value ?? 0;
        if (event.type === 'HEAL') {
          entry.heal += value;
          entry.healApplied = true;
        } else if (event.type === 'SHIELD_GAINED') {
          entry.shield += value;
          entry.shieldApplied = true;
        } else if (event.type === 'DAOHART_SHIFT') entry.dao += Math.max(0, value);
        else if (event.type === 'STATUS_APPLIED') {
          const rawLabel = event.label ?? '';
          const label = BUFF_LABELS[rawLabel];
          if (label && !entry.buffs.includes(label)) entry.buffs.push(label);
          if (STATUS_KIND_SET.has(rawLabel)) {
            const kind = rawLabel as StatusInstance['kind'];
            if (!entry.statusKinds.includes(kind)) entry.statusKinds.push(kind);
          }
        } else if (event.type === 'AP_GAINED') {
          entry.ap += value;
        }
      }
      const targets: ActionClashTarget[] = order.map((unitId) => {
        const meta = this.metaOf(unitId);
        const entry = perUnit.get(unitId)!;
        const buffParts = [...entry.buffs, ...(entry.ap > 0 ? [`灵气 +${entry.ap}`] : [])].join(' · ');
        const valueText = entry.heal > 0
          ? `+${Math.round(entry.heal)} 气血`
          : entry.shield > 0
            ? `盾 +${Math.round(entry.shield)}`
            : entry.dao > 0
              ? `道心 +${Math.round(entry.dao)}`
              : buffParts
                || (entry.healApplied ? '气血充盈' : entry.shieldApplied ? '护盾已满' : undefined);
        return {
          unitId,
          name: meta.name === unitId ? this.resolveUnitName(unitId) : meta.name,
          faction: meta.faction,
          artKey: this.artKeyOf(unitId, meta, 'idle'),
          valueText,
          berserk: this.isBerserkMeta(meta) || undefined,
          isHeartDemonProjection: meta.isHeartDemonProjection || undefined,
          statusKinds: entry.statusKinds.length > 0 ? entry.statusKinds : undefined,
        };
      });
      const first = targets[0];
      const targetId = first?.unitId ?? supportSource.unitId ?? attackerId;
      const targetMeta = this.metaOf(targetId);
      const supportStatusKinds: StatusInstance['kind'][] = [];
      for (const target of targets) {
        for (const kind of target.statusKinds ?? []) {
          if (!supportStatusKinds.includes(kind)) supportStatusKinds.push(kind);
        }
      }
      this.showActionClash({
        kind: 'support',
        attackerId,
        attackerName: attackerMeta.name === attackerId ? this.resolveUnitName(attackerId) : attackerMeta.name,
        attackerFaction: attackerMeta.faction,
        attackerArtKey: this.artKeyOf(attackerId, attackerMeta, 'idle'),
        attackerElement: attackerMeta.element,
        skillName: source.label ?? (source.type === 'POTION_USED' ? '丹药援护' : '灵技'),
        targetId,
        targetName: first?.name ?? (targetMeta.name === targetId ? this.resolveUnitName(targetId) : targetMeta.name),
        targetFaction: first?.faction ?? targetMeta.faction,
        targetArtKey: first?.artKey ?? this.artKeyOf(targetId, targetMeta, 'idle'),
        supportText,
        effectKind,
        targets,
        attackerBerserk: this.isBerserkMeta(attackerMeta) || undefined,
        targetBerserk: this.isBerserkMeta(targetMeta) || undefined,
        attackerIsHeartDemonProjection: attackerMeta.isHeartDemonProjection || undefined,
        targetIsHeartDemonProjection: targetMeta.isHeartDemonProjection || undefined,
        supportStatusKinds: supportStatusKinds.length > 0 ? supportStatusKinds : undefined,
      }, CLASH_SUPPORT_DURATION);
      if (this.snapshot.unitPoses[attackerId] === 'attack') this.clearPose(attackerId);
      const buffUnitIds = new Set(batch.buffs.map((event) => event.unitId).filter((id): id is string => Boolean(id)));
      for (const unitId of buffUnitIds) {
        this.triggerUnitEffect(unitId, 'buff_surge', 980);
        if (effectKind !== 'buff_surge') this.triggerUnitEffect(unitId, effectKind, 1080);
        this.triggerPose(unitId, effectKind === 'shield_ward' ? 'shield' : 'heal');
      }
      return;
    }

    if (
      source?.unitId
      && batch.damages.length === 0
      && batch.misses.length === 0
      && !hasSupport
      && batch.debuffs.length === 0
      && (batch.forcedMoves.length > 0 || batch.potion !== undefined || batch.daohartShifts.some((event) => (event.value ?? 0) >= 0))
    ) {
      const attackerId = source.unitId;
      const attackerMeta = this.metaOf(attackerId);
      const targetId = batch.potion?.targetId ?? batch.forcedMoves[0]?.unitId ?? batch.daohartShifts[0]?.unitId ?? attackerId;
      const targetMeta = this.metaOf(targetId);
      const isMove = batch.forcedMoves.length > 0;
      const supportText = isMove ? '身法腾挪' : '道心充盈';
      const effectKind: CombatEffectKind = isMove ? 'evade_whoosh' : 'dao_bless';
      const targetName = targetMeta.name === targetId ? this.resolveUnitName(targetId) : targetMeta.name;
      const targetArtKey = this.artKeyOf(targetId, targetMeta, 'idle');
      this.showActionClash({
        kind: 'support',
        attackerId,
        attackerName: attackerMeta.name === attackerId ? this.resolveUnitName(attackerId) : attackerMeta.name,
        attackerFaction: attackerMeta.faction,
        attackerArtKey: this.artKeyOf(attackerId, attackerMeta, 'idle'),
        attackerElement: attackerMeta.element,
        skillName: source.label ?? (source.type === 'POTION_USED' ? '丹药援护' : '灵技'),
        targetId,
        targetName,
        targetFaction: targetMeta.faction,
        targetArtKey,
        supportText,
        effectKind,
        targets: [{
          unitId: targetId,
          name: targetName,
          faction: targetMeta.faction,
          artKey: targetArtKey,
          valueText: supportText,
          berserk: this.isBerserkMeta(targetMeta) || undefined,
          isHeartDemonProjection: targetMeta.isHeartDemonProjection || undefined,
        }],
        attackerBerserk: this.isBerserkMeta(attackerMeta) || undefined,
        targetBerserk: this.isBerserkMeta(targetMeta) || undefined,
        attackerIsHeartDemonProjection: attackerMeta.isHeartDemonProjection || undefined,
        targetIsHeartDemonProjection: targetMeta.isHeartDemonProjection || undefined,
      }, CLASH_SUPPORT_DURATION);
      if (this.snapshot.unitPoses[attackerId] === 'attack') this.clearPose(attackerId);
      this.triggerUnitEffect(targetId, effectKind, 920);
    }

    // 无 SKILL_CAST 的独立正值 SHIELD_GAINED：立即播放 support + shield_ward 展示动画
    const independentShields = batch.shields.filter((event) => (event.value ?? 0) > 0);
    if (
      independentShields.length > 0
      && !batch.cast
      && !batch.potion
      && batch.damages.length === 0
      && batch.misses.length === 0
      && batch.heals.length === 0
      && batch.debuffs.length === 0
      && batch.buffs.length === 0
      && batch.forcedMoves.length === 0
    ) {
      const isGuardShield = independentShields.some((event) => event.label === GUARD_CLASH_LABEL);
      const clash = isGuardShield
        ? this.buildGuardClash(independentShields)
        : this.buildShieldClash(
          independentShields,
          independentShields.find((event) => event.label)?.label ?? '凝盾护体',
        );
      this.showActionClash(clash, CLASH_SUPPORT_DURATION);
    }
  }

  hasActiveCutIn(): boolean {
    return this.snapshot.cutIn !== null || this.cutInQueue.length > 0;
  }

  private isBerserkMeta(meta: UnitVfxMeta): boolean {
    return meta.faction === 'enemy' && meta.originalFaction === 'player';
  }

  private enqueueCutIn(kind: CutInState['kind'], unitId: string, label?: string): void {
    const active = this.snapshot.cutIn;
    if (active && active.unitId === unitId && active.kind === kind) return;
    if (this.cutInQueue.some((item) => item.unitId === unitId && item.kind === kind)) return;
    if (!active && !this.snapshot.clash) {
      this.showCutInNow(kind, unitId, label);
      return;
    }
    // clash 在播 / 已有 CutIn 在播：挂起等待当前队列清空
    this.cutInQueue.push({ kind, unitId, label });
  }

  private playNextCutIn(): void {
    const next = this.cutInQueue.shift();
    if (!next) return;
    this.showCutInNow(next.kind, next.unitId, next.label);
  }

  private enqueueBatch(event: GameEvent): void {
    const batch = this.pendingBatch;
    const tracked = event.type === 'DAMAGE' || event.type === 'MISS'
      || event.type === 'HEAL' || event.type === 'SHIELD_GAINED' || event.type === 'DAOHART_SHIFT'
      || event.type === 'FORCED_MOVE'
      || isBuffEvent(event) || isDebuffEvent(event);
    if (tracked) batch.eventOrder.set(event, (batch.orderSeq += 1));
    if (event.type === 'SKILL_CAST') batch.cast = event;
    if (event.type === 'POTION_USED') batch.potion = event;
    if (event.type === 'DAMAGE') batch.damages.push(event);
    if (event.type === 'MISS') batch.misses.push(event);
    if (event.type === 'SHIELD_BREAK') batch.shieldBreaks.push(event);
    if (event.type === 'CRIT') batch.crit = true;
    if (event.type === 'HEAL') batch.heals.push(event);
    if (event.type === 'SHIELD_GAINED') batch.shields.push(event);
    if (event.type === 'DAOHART_SHIFT') batch.daohartShifts.push(event);
    if (event.type === 'FORCED_MOVE') batch.forcedMoves.push(event);
    if (event.label === HEART_DEMON_REBIRTH_LABEL
      && ((event.type === 'DAOHART_SHIFT' && (event.value ?? 0) > 0) || event.type === 'AP_GAINED')) {
      batch.heartDemonRewards.push(event);
    }
    if (isBuffEvent(event)) batch.buffs.push(event);
    if (isDebuffEvent(event)) batch.debuffs.push(event);
    if (this.batchScheduled) return;
    this.batchScheduled = true;
    queueMicrotask(() => this.flushPendingBatch());
  }

  resetTransient(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.poseTimers.clear();
    this.shakeTimer = null;
    this.pendingBatch = emptyBatch();
    this.batchScheduled = false;
    this.cutInQueue = [];
    this.clashQueue = [];
    this.patch({ cutIn: null, floats: [], barks: [], unitPoses: {}, stageShake: null, clash: null, unitEffects: [] });
  }

  showCutIn(kind: CutInState['kind'], unitId: string, label?: string): void {
    // clash 在播时挂起 CutIn，待 clash 队列完全清空后自动播放
    if (this.snapshot.clash) {
      if (this.cutInQueue.some((item) => item.unitId === unitId && item.kind === kind)) return;
      this.cutInQueue.push({ kind, unitId, label });
      return;
    }
    this.showCutInNow(kind, unitId, label);
  }

  private showCutInNow(kind: CutInState['kind'], unitId: string, label?: string): void {
    const id = (this.sequence += 1);
    const el = this.resolveUnitElement(unitId) ?? 'metal';
    this.patch({
      cutIn: {
        id,
        unitId,
        unitName: this.resolveUnitName(unitId),
        kind,
        assetKey: `disciple.${el}.cutin_${kind}` as AssetKey,
        bgAssetKey: CUT_IN_BG_ASSETS[kind],
        label: label ?? (kind === 'enlightened' ? '通明' : kind === 'dusty' ? '蒙尘' : '破碎'),
      },
    });
    this.after(CUT_IN_LIFETIME, () => {
      if (this.snapshot.cutIn?.id !== id) return;
      if (this.cutInQueue.length > 0) {
        this.playNextCutIn();
        return;
      }
      this.patch({ cutIn: null });
      // CutIn 队列完全清空后，才放行挂起的 clash 队列
      if (this.snapshot.clash === null && this.clashQueue.length > 0) {
        const nextClash = this.clashQueue.shift();
        if (nextClash) this.showClashNow(nextClash.clash, nextClash.durationMs, nextClash.onStart);
      }
    });
  }

  dispatch(event: GameEvent): void {
    if ((event.type === 'SKILL_CAST' || event.type === 'POTION_USED') && (this.pendingBatch.cast || this.pendingBatch.potion)) {
      this.flushPendingBatch();
    }
    const mapper = EVENT_TEXT[event.type];
    if (mapper) {
      const mapped = mapper(event);
      if (mapped) this.pushFloat(mapped.text, mapped.tone, mapped.unitId ?? event.unitId);
    }
    if (event.type === 'SKILL_CAST' && event.unitId && !ALLY_SUPPORT_SKILL_NAMES.has(event.label ?? '')) this.triggerPose(event.unitId, 'attack');
    if (event.type === 'DAMAGE' && event.unitId) {
      // 情劫转嫁伤害在带施法的主交锋中先不触碰被转嫁队友的 hit 姿态，留给第二镜 onStart 同步触发
      const deferredLoveTransfer = event.label === LOVE_TRIAL_TRANSFER_LABEL && Boolean(this.pendingBatch.cast);
      if (!deferredLoveTransfer) this.triggerPose(event.unitId, 'hit');
      this.triggerShake('light');
    }
    if (event.type === 'CRIT') {
      this.triggerShake('heavy');
      const actorId = this.pendingBatch.cast?.unitId ?? event.unitId;
      if (actorId && !actorId.startsWith('enemy:')) {
        const el = this.elementOf(actorId, this.metaOf(actorId));
        const critLine: Record<ElementType, string> = {
          metal: '剑出无回。',
          wood: '枯荣由我。',
          water: '沧澜倾覆。',
          fire: '离火焚天！',
          earth: '岳镇山河！',
        };
        this.pushBark(actorId, critLine[el], 'heroic');
      }
    }
    if (event.type === 'MISS') {
      const dodgerId = event.targetId ?? event.unitId;
      if (dodgerId && !dodgerId.startsWith('enemy:')) {
        this.pushBark(dodgerId, '身如游云。', 'evade');
      }
    }
    if (event.type === 'DEATH_DOOR' && event.unitId && !event.unitId.startsWith('enemy:')) {
      this.pushBark(event.unitId, '尚能一战……', 'crisis');
    }
    if (event.type === 'DEATH_DOOR_SAVE' && event.unitId && !event.unitId.startsWith('enemy:')) {
      this.pushBark(event.unitId, '岂可就此倒下！', 'heroic');
    }
    if (event.type === 'HEAL' && event.unitId) this.triggerPose(event.unitId, 'heal');
    if (event.type === 'SHIELD_GAINED' && event.unitId) this.triggerPose(event.unitId, 'shield');
    if (event.type === 'DAOHART_PHASE_SHIFT' && event.unitId) {
      const phase = String(event.label ?? '');
      const kind = phase === 'enlightened' || phase === 'dusty' || phase === 'broken' ? phase : 'dusty';
      this.enqueueCutIn(kind, event.unitId);
      if (kind === 'dusty') this.pushBark(event.unitId, '执念难抑……', 'corrupt');
      else if (kind === 'broken') this.pushBark(event.unitId, '心魔具现！', 'corrupt');
      else if (kind === 'enlightened') this.pushBark(event.unitId, '灵台清明！', 'heroic');
    }
    if (event.type === 'BERSERK_CONVERTED' && Array.isArray(event.data?.unitIds)) {
      // 心魔化身优先归属到本体（ownerUnitId），按本体去重，避免错播默认金系破碎图 / 重复特写
      const ownerUnitId = typeof event.data?.ownerUnitId === 'string' ? event.data.ownerUnitId : undefined;
      const targets = new Set<string>();
      for (const unitId of event.data.unitIds as string[]) {
        const resolved = ownerUnitId ?? unitId;
        if (resolved) targets.add(resolved);
      }
      for (const unitId of targets) this.enqueueCutIn('broken', unitId);
    }
    if (event.type === 'DAMAGE' && event.label === '情劫牵丝' && event.value) {
      this.pushLog(`${this.resolveUnitName(event.unitId ?? '')} · 情劫牵丝 -${Math.round(event.value)}`);
    }
    if (event.type === 'FORCED_MOVE' && event.label === '惊魂护身') {
      this.pushLog(`${this.resolveUnitName(event.unitId ?? '')} · 惊魂护身 后撤`);
    }
    if (event.type === 'AP_SPENT' && event.label && event.value) {
      this.pushLog(`${this.resolveUnitName(event.unitId ?? '')} · ${event.label} -${Math.round(event.value)}灵气`);
    }
    if (event.type === 'SKILL_CAST') this.pushLog(`${this.resolveUnitName(event.unitId ?? '')} · ${event.label ?? ''}`);
    if (event.type === 'ROUND_START' && event.value) this.pushLog(`第 ${event.value} 回合`);
    if (event.type === 'VICTORY') this.pushLog('战斗胜利');
    if (event.type === 'DEFEAT') this.pushLog('全队覆没');
    if (event.type === 'FLEE') this.pushLog('借雾遁走');
    if (event.type === 'CHEST_OPENED') this.pushLog(`开启古匣 +${event.value ?? 0} 灵石`);
    this.enqueueBatch(event);
    if ((event.type === 'TURN_END' || event.type === 'ROUND_START') && (this.pendingBatch.cast || this.pendingBatch.potion)) {
      this.flushPendingBatch();
    }
  }

  attach(bus: EventBus<GameEvent>): () => void {
    return this.attachAll(bus);
  }

  /** 逐个订阅 GameEvent 全集，返回解绑函数 */
  attachAll(bus: EventBus<GameEvent>): () => void {
    const types: GameEvent['type'][] = [
      'DAMAGE', 'HEAL', 'SHIELD_GAINED', 'SHIELD_BREAK', 'CRIT', 'MISS', 'DAOHART_SHIFT', 'DEATH_DOOR', 'DEATH_DOOR_SAVE', 'DEATH',
      'STATUS_TICK', 'POSITION_SWAP', 'FORCED_MOVE', 'BERSERK_CLEARED', 'CORRUPTION_CHAIN', 'BERSERK_CHAIN',
      'FOOD_CHECK', 'MIASMA_CHANGED', 'DAOHART_PHASE_SHIFT', 'BERSERK_CONVERTED', 'SKILL_CAST', 'POTION_USED',
      'STATUS_APPLIED', 'AP_GAINED', 'AP_SPENT',
      'ROUND_START', 'TURN_END', 'VICTORY', 'DEFEAT', 'FLEE', 'CHEST_OPENED', 'ENLIGHTENMENT_LOCKED',
    ];
    const disposers = types.map((type) => bus.on(type, (event) => this.dispatch(event)));
    return () => {
      for (const dispose of disposers) dispose();
    };
  }

  dispose(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.poseTimers.clear();
    this.shakeTimer = null;
    this.pendingBatch = emptyBatch();
    this.batchScheduled = false;
    this.cutInQueue = [];
    this.clashQueue = [];
    this.listeners.clear();
  }
}

export const vfxDirector = new VfxDirector();

/** 迷障影响舞台暗角的强度（0–1） */
export function miasmaInkStrength(miasma: number): number {
  return Math.min(1, Math.max(0.15, miasma / 100));
}
