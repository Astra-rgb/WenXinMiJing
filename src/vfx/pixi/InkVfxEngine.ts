import { Application, Container, MeshRope, Point, Sprite, type Texture } from 'pixi.js';
import { getCurrentStageScale } from '../../ui/layout/viewportScale';
import type { ActionClashState, ActionClashTarget, CombatEffectKind } from '../VfxDirector';
import type { StatusInstance } from '../../core/types/common.types';
import { createInkDissolveFilter, type InkDissolveHandle } from './inkDissolveFilter';
import {
  INK_EFFECT_PRESETS,
  VFX_TIER_SCALE,
  computeDissolveProgress,
  resolveBuffVisualVariant,
  resolveSkillArchetype,
  resolveSkillVfxTier,
  sampleQuadraticArc,
  sampleSerpentArc,
  type InkEffectPreset,
  type Point2D,
  type SkillArchetype,
  type SkillVfxTier,
} from './inkPresets';
import { createInkTextureSet, loadGeminiVfxTextures, type InkTextureSet } from './inkTextures';

export interface TargetAnchor {
  target: ActionClashTarget;
  point: Point2D;
  footY: number;
}

interface ParticleBody {
  sprite: Sprite;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  rotSpeed: number;
  baseScale: number;
  stretchByVelocity: boolean;
  flutterAmp: number;
  flutterFreq: number;
  flutterPhase: number;
  fadeInRatio: number;
  maxAlpha: number;
  delayMs: number;
}

interface RingAnim {
  sprite: Sprite;
  startScaleX: number;
  startScaleY: number;
  endScaleX: number;
  endScaleY: number;
  rotSpeed: number;
  maxAlpha: number;
  delayMs: number;
  ringDurationMs: number;
}

interface RibbonAnim {
  rope: MeshRope;
  points: Point[];
  fullPath: Point2D[];
  drawMs: number;
  delayMs: number;
  maxAlpha: number;
}

type TweenAlphaMode = 'flash' | 'expoOut' | 'rise' | 'holdFade' | 'projectile';

interface SpriteTween {
  sprite: Sprite;
  delayMs: number;
  durationMs: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  startScaleX: number;
  startScaleY: number;
  endScaleX: number;
  endScaleY: number;
  startRot: number;
  endRot: number;
  maxAlpha: number;
  alphaMode: TweenAlphaMode;
  trailKind?: 'fire' | 'metal' | 'ice';
  trailAccumMs?: number;
}

interface ActiveInkEffect {
  container: Container;
  dissolve: InkDissolveHandle | null;
  dissolveStartRatio: number;
  elapsedMs: number;
  durationMs: number;
  ribbons: RibbonAnim[];
  particles: ParticleBody[];
  rings: RingAnim[];
  tweens: SpriteTween[];
}

export class InkVfxEngine {
  private app: Application | null = null;
  private textures: InkTextureSet | null = null;
  private root: Container | null = null;
  private activeEffects: ActiveInkEffect[] = [];
  private speed = 1;
  private disposed = false;

  async init(host: HTMLElement): Promise<boolean> {
    const app = new Application();
    const width = Math.max(320, host.clientWidth || 960);
    const height = Math.max(180, host.clientHeight || 420);

    const stageScale = getCurrentStageScale();
    const effectiveResolution = Math.max(1, Math.min((window.devicePixelRatio || 1) * stageScale, 2));

    const [gemini] = await Promise.all([
      loadGeminiVfxTextures(),
      app.init({
        width,
        height,
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: effectiveResolution,
        preference: 'webgl',
      }),
    ]);

    if (this.disposed) {
      for (const tex of Object.values(gemini)) tex?.destroy(true);
      app.destroy(true);
      return false;
    }

    this.app = app;
    this.textures = createInkTextureSet(gemini);
    this.root = new Container();
    app.stage.addChild(this.root);

    const canvas = app.canvas;
    canvas.style.pointerEvents = 'none';
    host.appendChild(canvas);

    app.ticker.add((ticker) => {
      this.step(ticker.deltaMS * this.speed);
    });
    return true;
  }

  setSpeed(speed: number): void {
    this.speed = Math.min(2, Math.max(0.5, speed));
  }

  resize(width: number, height: number): void {
    if (!this.app || this.disposed) return;
    if (width < 10 || height < 10) return;
    this.app.renderer.resize(width, height);
  }

  playClash(clash: ActionClashState, attackerAnchor: Point2D, targetAnchors: TargetAnchor[]): void {
    if (!this.root || !this.textures || this.disposed) return;

    if (clash.kind === 'support') {
      const supportArchetype = resolveSkillArchetype(clash.effectKind, clash.skillName, targetAnchors.length);
      for (let i = 0; i < targetAnchors.length; i += 1) {
        const entry = targetAnchors[i];
        this.spawnArchetypeEffect(supportArchetype, clash.effectKind, entry.point, entry.footY, undefined, {
          delayMs: i * 55,
          isCrit: false,
          facingRight: entry.target.faction === 'player',
          skillName: clash.skillName,
          statusKinds: entry.target.statusKinds ?? clash.supportStatusKinds,
        });
      }
      return;
    }

    const facingRight = clash.attackerFaction === 'player';
    const archetype = resolveSkillArchetype(clash.effectKind, clash.skillName, targetAnchors.length);

    for (let i = 0; i < targetAnchors.length; i += 1) {
      const entry = targetAnchors[i];
      if (entry.target.missed) {
        this.spawnArchetypeEffect('evade_whoosh', 'evade_whoosh', entry.point, entry.footY, undefined, {
          delayMs: i * 55,
          isCrit: false,
          facingRight: !facingRight,
        });
        continue;
      }

      const effectKind = clash.effectKind;
      this.spawnArchetypeEffect(archetype, effectKind, entry.point, entry.footY, attackerAnchor, {
        delayMs: i * 65,
        isCrit: Boolean(clash.isCrit),
        facingRight,
        skillName: clash.skillName,
      });

      if (entry.target.debuffed) {
        this.spawnArchetypeEffect('debuff_hex', 'debuff_hex', entry.point, entry.footY, undefined, {
          delayMs: i * 65 + 160,
          isCrit: false,
          facingRight: !facingRight,
        });
      }
    }
  }

  playUnitEffect(kind: CombatEffectKind, anchor: Point2D, footY: number, facingRight: boolean): void {
    if (!this.root || !this.textures || this.disposed) return;
    const archetype = resolveSkillArchetype(kind);
    this.spawnArchetypeEffect(archetype, kind, anchor, footY, undefined, {
      delayMs: 0,
      isCrit: kind === 'crit_burst',
      facingRight,
    });
  }

  private spawnArchetypeEffect(
    archetype: SkillArchetype,
    presetKind: CombatEffectKind,
    target: Point2D,
    footY: number,
    attacker: Point2D | undefined,
    opts: { delayMs: number; isCrit: boolean; facingRight: boolean; skillName?: string; statusKinds?: readonly StatusInstance['kind'][] },
  ): void {
    if (!this.root || !this.textures) return;
    const preset = INK_EFFECT_PRESETS[presetKind];
    const container = new Container();
    const dissolve = createInkDissolveFilter(preset.dissolveEdgeRgb);
    if (dissolve) {
      container.filters = [dissolve.filter];
    }

    const ribbons: RibbonAnim[] = [];
    const particles: ParticleBody[] = [];
    const rings: RingAnim[] = [];
    const tweens: SpriteTween[] = [];

    const dir = opts.facingRight ? 1 : -1;
    const origin = attacker ?? { x: target.x - dir * 165, y: target.y + 10 };
    const tier = resolveSkillVfxTier(opts.skillName, opts.isCrit);

    const ctx: ChoreographyCtx = { container, preset, origin, target, footY, dir, tier, opts, ribbons, particles, rings, tweens };

    switch (archetype) {
      case 'metal_crescent':
      case 'crit_burst':
        this.choreographMetalCrescent(ctx, archetype === 'crit_burst' || opts.isCrit);
        break;
      case 'metal_pierce':
        this.choreographMetalPierce(ctx);
        break;
      case 'metal_storm':
        this.choreographMetalStorm(ctx);
        break;
      case 'fire_fireball':
        this.choreographFireball(ctx);
        break;
      case 'fire_meteor':
        this.choreographFireMeteor(ctx);
        break;
      case 'fire_inferno':
        this.choreographFireInferno(ctx);
        break;
      case 'wood_vine':
        this.choreographWoodVine(ctx);
        break;
      case 'wood_pollen':
        this.choreographWoodPollen(ctx);
        break;
      case 'water_ice':
        this.choreographWaterIce(ctx);
        break;
      case 'water_wave':
        this.choreographWaterWave(ctx);
        break;
      case 'earth_quake':
        this.choreographEarthQuake(ctx);
        break;
      case 'dark_claw':
        this.choreographDarkClaw(ctx);
        break;
      case 'dark_wail':
        this.choreographDarkWail(ctx);
        break;
      case 'heal_lotus':
        this.choreographHealLotus(ctx);
        break;
      case 'shield_ward':
        this.choreographShieldWard(ctx);
        break;
      case 'buff_surge':
        this.choreographBuffSurge(ctx);
        break;
      case 'dao_bless':
        this.choreographDaoBless(ctx);
        break;
      default:
        this.choreographSupportOrUtility(ctx, archetype);
        break;
    }

    this.root.addChild(container);
    this.activeEffects.push({
      container,
      dissolve,
      dissolveStartRatio: preset.dissolveStartRatio,
      elapsedMs: -opts.delayMs,
      durationMs: opts.isCrit ? Math.round(preset.durationMs * 1.15) : preset.durationMs,
      ribbons,
      particles,
      rings,
      tweens,
    });
  }

  // =========================================================================
  // 1. 金系：月牙大剑芒 / 破甲飞剑 / 太白诛仙三连斩
  // =========================================================================
  private choreographMetalCrescent(ctx: ChoreographyCtx, isHeavy: boolean): void {
    const tex = this.textures!;
    const { container, origin, target, dir, opts, ribbons, particles, rings, tweens } = ctx;

    // 1) 起手剑尖蓄势星芒 (0-70ms)
    tweens.push({
      sprite: this.makeSprite(container, tex.sparkMote, 0xfff0c8, 'add'),
      delayMs: 0,
      durationMs: 110,
      startX: origin.x,
      startY: origin.y,
      endX: origin.x,
      endY: origin.y,
      startScaleX: 0.4,
      startScaleY: 0.4,
      endScaleX: 2.2,
      endScaleY: 2.2,
      startRot: 0,
      endRot: 0.6 * dir,
      maxAlpha: 0.95,
      alphaMode: 'flash',
    });

    // 2) 极速挥砍月牙大剑芒（优先采用 WebGemini 手绘宋明书法剑芒图）
    const slashTex = tex.gemini.metal_slash ?? tex.crescentSlash;
    const baseSlashScale = (tex.gemini.metal_slash ? 0.56 : 1.0) * (isHeavy ? 1.32 : 1.08);
    const slashSprite = this.makeSprite(container, slashTex, 0xffffff, 'normal');
    slashSprite.scale.x = dir;
    tweens.push({
      sprite: slashSprite,
      delayMs: 45,
      durationMs: 280,
      startX: (origin.x + target.x) * 0.5 - dir * 12,
      startY: target.y + 14,
      endX: target.x + dir * 20,
      endY: target.y - 10,
      startScaleX: dir * 0.42 * baseSlashScale,
      startScaleY: 0.42 * baseSlashScale,
      endScaleX: dir * 1.15 * baseSlashScale,
      endScaleY: 1.15 * baseSlashScale,
      startRot: -0.64 * dir,
      endRot: 0.24 * dir,
      maxAlpha: 0.98,
      alphaMode: 'expoOut',
    });

    // 3) 剑气水墨拖尾弧 (45-220ms)
    const arc = sampleQuadraticArc(
      { x: origin.x - dir * 10, y: origin.y + 34 },
      { x: target.x + dir * 54, y: target.y - 42 },
      -82 * dir,
      20,
    );
    this.addRope(container, ribbons, tex.dryBrushRibbon, arc, 0x171a1e, 'normal', 180, 45, 0.84);

    // 4) 命中高潮瞬闪断空斩痕 (105ms) + 爆墨星爆 + 冲击波
    this.addImpactFlashAndSplash(ctx, 105, -0.58 * dir, 0x171a1e, 0xfff0c8, isHeavy ? 1.32 : 1.05);

    if (isHeavy) {
      // 暴击交叉反斩
      const crossSlash = this.makeSprite(container, slashTex, 0xffffff, 'normal');
      const crossScale = tex.gemini.metal_slash ? 0.62 : 1.0;
      tweens.push({
        sprite: crossSlash,
        delayMs: 125,
        durationMs: 260,
        startX: target.x + dir * 14,
        startY: target.y - 14,
        endX: target.x - dir * 12,
        endY: target.y + 10,
        startScaleX: -dir * 0.64 * crossScale,
        startScaleY: 0.64 * crossScale,
        endScaleX: -dir * 1.24 * crossScale,
        endScaleY: 1.24 * crossScale,
        startRot: 0.62 * dir,
        endRot: -0.36 * dir,
        maxAlpha: 0.96,
        alphaMode: 'expoOut',
      });
      this.addSlashFlash(container, tweens, target, 145, 0.62 * dir, 1.2);
    }

    const metalRing = this.makeSprite(container, tex.rippleRing, isHeavy ? 0xc23426 : 0x171a1e, 'normal');
    metalRing.position.set(target.x, target.y);
    rings.push({
      sprite: metalRing,
      startScaleX: 0.16,
      startScaleY: 0.16,
      endScaleX: isHeavy ? 1.15 : 0.82,
      endScaleY: isHeavy ? 1.15 : 0.82,
      rotSpeed: 0.002 * dir,
      maxAlpha: 0.86,
      delayMs: 105,
      ringDurationMs: 520,
    });

    // 5) 44 粒飞溅浓墨与炽金火花（沿砍击切线向敌后喷射）
    this.emitSprayBurst(container, particles, target, dir, 105, isHeavy ? 52 : 40, {
      inkHex: 0x171a1e,
      sparkHex: opts.isCrit ? 0xffd578 : 0xfff0c8,
      mineralHex: 0x9aaec0,
      gravity: 0.00045,
    });
  }

  private choreographMetalPierce(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, origin, target, dir, tier, opts, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];
    const count = 2;
    for (let i = 0; i < count; i += 1) {
      const yOff = (i - 0.5) * 34;
      const sx = origin.x - dir * 18;
      const sy = origin.y + yOff * 0.4;
      const ex = target.x + dir * 72;
      const ey = target.y + yOff;
      const angle = Math.atan2(ey - sy, ex - sx);
      tweens.push({
        sprite: this.makeSprite(container, tex.flyingSword, 0xffffff, 'normal'),
        delayMs: i * 65,
        durationMs: 110,
        startX: sx,
        startY: sy,
        endX: ex,
        endY: ey,
        startScaleX: 0.9,
        startScaleY: 0.9,
        endScaleX: 1.12,
        endScaleY: 1.12,
        startRot: angle,
        endRot: angle,
        maxAlpha: 0.98,
        alphaMode: 'projectile',
        trailKind: 'metal',
      });
      this.addImpactFlashAndSplash(ctx, 95 + i * 65, angle, 0x171a1e, 0xfff0c8, 1.0);
    }

    // 补全手绘剑芒横穿斩痕，彻底消除飞剑技能的纯程序化单薄感
    if (tex.gemini.metal_slash) {
      const cleave = this.makeSprite(container, tex.gemini.metal_slash, 0xffffff, 'normal');
      tweens.push({
        sprite: cleave,
        delayMs: 85,
        durationMs: 360,
        startX: target.x - dir * 16,
        startY: target.y + 4,
        endX: target.x + dir * 16,
        endY: target.y - 4,
        startScaleX: dir * 0.34 * tierScale,
        startScaleY: 0.28 * tierScale,
        endScaleX: dir * 0.58 * tierScale,
        endScaleY: 0.46 * tierScale,
        startRot: -0.14 * dir,
        endRot: 0.08 * dir,
        maxAlpha: 0.94,
        alphaMode: 'expoOut',
      });
    }

    const pierceRing = this.makeSprite(container, tex.rippleRing, 0x171a1e, 'normal');
    pierceRing.position.set(target.x, target.y);
    rings.push({
      sprite: pierceRing,
      startScaleX: 0.14,
      startScaleY: 0.35,
      endScaleX: 0.78 * tierScale,
      endScaleY: 1.08 * tierScale,
      rotSpeed: 0,
      maxAlpha: 0.85,
      delayMs: 110,
      ringDurationMs: 480,
    });

    this.emitSprayBurst(container, particles, target, dir, 110, opts.isCrit ? 48 : 38, {
      inkHex: 0x171a1e,
      sparkHex: 0xfff0c8,
      mineralHex: 0x7d8f9c,
      gravity: 0.00038,
    });
  }

  private choreographMetalStorm(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, dir, particles, rings, tweens } = ctx;
    const angles = [-0.72 * dir, 0.62 * dir, -0.18 * dir];
    const stormTex = tex.gemini.metal_slash ?? tex.crescentSlash;
    const stormScale = tex.gemini.metal_slash ? 0.62 : 1.0;
    angles.forEach((ang, idx) => {
      const d = idx * 80;
      const flip = idx % 2 === 0 ? dir : -dir;
      tweens.push({
        sprite: this.makeSprite(container, stormTex, 0xffffff, 'normal'),
        delayMs: d,
        durationMs: 240,
        startX: target.x - flip * 24,
        startY: target.y + (idx - 1) * 18,
        endX: target.x + flip * 18,
        endY: target.y + (idx - 1) * 10,
        startScaleX: flip * 0.72 * stormScale,
        startScaleY: 0.72 * stormScale,
        endScaleX: flip * 1.38 * stormScale,
        endScaleY: 1.38 * stormScale,
        startRot: ang - 0.55 * flip,
        endRot: ang + 0.35 * flip,
        maxAlpha: 0.98,
        alphaMode: 'expoOut',
      });
      this.addImpactFlashAndSplash(ctx, d + 55, ang, 0x171a1e, 0xffe082, 1.15);
    });

    const stormRing = this.makeSprite(container, tex.rippleRing, 0xc23426, 'normal');
    stormRing.position.set(target.x, target.y);
    rings.push({
      sprite: stormRing,
      startScaleX: 0.18,
      startScaleY: 0.18,
      endScaleX: 1.25,
      endScaleY: 1.25,
      rotSpeed: 0.0024 * dir,
      maxAlpha: 0.9,
      delayMs: 140,
      ringDurationMs: 560,
    });

    this.emitSprayBurst(container, particles, target, dir, 120, 56, {
      inkHex: 0x171a1e,
      sparkHex: 0xffe082,
      mineralHex: 0xc23426,
      gravity: 0.00042,
    });
  }

  // =========================================================================
  // 2. 火系：火弹术（火球弹道+爆燃）/ 火雨流星 / 烈焰火海（火舌柱群+浓烟+火星）
  // =========================================================================
  private choreographFireball(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, origin, target, footY, dir, tier, particles, rings, tweens } = ctx;

    const burstTex = tex.gemini.fire_burst ?? tex.fireballCore;
    const burstScale = tex.gemini.fire_burst ? 0.18 : 0.82;

    // 1) 掌心聚火起手 (0-70ms)
    tweens.push({
      sprite: this.makeSprite(container, burstTex, 0xffffff, 'normal'),
      delayMs: 0,
      durationMs: 90,
      startX: origin.x,
      startY: origin.y,
      endX: origin.x,
      endY: origin.y,
      startScaleX: 0.22 * burstScale,
      startScaleY: 0.22 * burstScale,
      endScaleX: 0.56 * burstScale,
      endScaleY: 0.56 * burstScale,
      startRot: 0,
      endRot: 1.2 * dir,
      maxAlpha: 0.96,
      alphaMode: 'flash',
    });

    // 2) 高速火球弹道直击目标并沿途抛洒火星与黑烟 (10-105ms)，精准对齐 95ms 受击闪白帧
    tweens.push({
      sprite: this.makeSprite(container, burstTex, 0xffffff, 'normal'),
      delayMs: 10,
      durationMs: 95,
      startX: origin.x,
      startY: origin.y,
      endX: target.x,
      endY: target.y,
      startScaleX: 0.44 * burstScale,
      startScaleY: 0.44 * burstScale,
      endScaleX: 0.78 * burstScale,
      endScaleY: 0.78 * burstScale,
      startRot: 0,
      endRot: 3.4 * dir,
      maxAlpha: 1,
      alphaMode: 'projectile',
      trailKind: 'fire',
    });

    // 3) 命中爆燃高潮 (95ms)：按灵气分级缩放（1灵气火弹术紧凑凌厉，暴击/大招才开全幅火柱）
    const impactMs = 95;
    this.spawnFireExplosion(container, tex, tweens, particles, rings, target, footY, dir, impactMs, tier);
  }

  private choreographFireMeteor(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, tier, particles, rings, tweens } = ctx;
    for (let i = 0; i < 3; i += 1) {
      const d = i * 65;
      const sx = target.x - dir * (110 + i * 28);
      const sy = target.y - 210 - i * 18;
      const ex = target.x + (i - 1) * 32;
      const ey = target.y + (i - 1) * 10;
      tweens.push({
        sprite: this.makeSprite(container, tex.fireballCore, 0xffffff, 'normal'),
        delayMs: d,
        durationMs: 110,
        startX: sx,
        startY: sy,
        endX: ex,
        endY: ey,
        startScaleX: 0.5,
        startScaleY: 0.5,
        endScaleX: 0.8,
        endScaleY: 0.8,
        startRot: 0,
        endRot: 3.2 * dir,
        maxAlpha: 1,
        alphaMode: 'projectile',
        trailKind: 'fire',
      });
      this.spawnFireExplosion(container, tex, tweens, particles, rings, { x: ex, y: ey }, footY, dir, d + 100, i === 1 ? tier : 'basic');
    }
  }

  private choreographFireInferno(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, origin, target, footY, dir, tier, ribbons, particles, rings, tweens } = ctx;

    const sweep = sampleQuadraticArc(
      { x: origin.x, y: origin.y + 20 },
      { x: target.x + dir * 48, y: target.y - 24 },
      56 * dir,
      20,
    );
    this.addRope(container, ribbons, tex.dryBrushRibbon, sweep, 0xb33a2e, 'normal', 190, 20, 0.88);
    this.spawnFireExplosion(container, tex, tweens, particles, rings, target, footY, dir, 90, tier);
  }

  private spawnFireExplosion(
    container: Container,
    tex: InkTextureSet,
    tweens: SpriteTween[],
    particles: ParticleBody[],
    rings: RingAnim[],
    target: Point2D,
    footY: number,
    dir: number,
    impactMs: number,
    tier: SkillVfxTier,
  ): void {
    const burstEndScale = tier === 'ultimate' ? 0.68 : tier === 'heavy' ? 0.58 : 0.46;
    const scaleMul = tier === 'ultimate' ? 1.18 : tier === 'heavy' ? 1.06 : 0.9;

    // 1) WebGemini 宋明水墨爆燃火球主体（收束基础火弹体积，与五系量级齐平）
    if (tex.gemini.fire_burst) {
      tweens.push({
        sprite: this.makeSprite(container, tex.gemini.fire_burst, 0xffffff, 'normal'),
        delayMs: impactMs,
        durationMs: 420,
        startX: target.x,
        startY: target.y,
        endX: target.x,
        endY: target.y - 10,
        startScaleX: burstEndScale * 0.34,
        startScaleY: burstEndScale * 0.34,
        endScaleX: burstEndScale,
        endScaleY: burstEndScale,
        startRot: -0.22 * dir,
        endRot: 0.24 * dir,
        maxAlpha: 0.98,
        alphaMode: 'expoOut',
      });
    } else {
      tweens.push({
        sprite: this.makeSprite(container, tex.inkSplash, 0x261512, 'normal'),
        delayMs: impactMs,
        durationMs: 320,
        startX: target.x,
        startY: target.y,
        endX: target.x,
        endY: target.y,
        startScaleX: 0.25 * scaleMul,
        startScaleY: 0.25 * scaleMul,
        endScaleX: 1.0 * scaleMul,
        endScaleY: 1.0 * scaleMul,
        startRot: 0,
        endRot: 0.25 * dir,
        maxAlpha: 0.86,
        alphaMode: 'expoOut',
      });
    }

    // 炽金爆心闪光
    tweens.push({
      sprite: this.makeSprite(container, tex.fireballCore, 0xffffff, 'add'),
      delayMs: impactMs,
      durationMs: 180,
      startX: target.x,
      startY: target.y,
      endX: target.x,
      endY: target.y,
      startScaleX: 0.38 * scaleMul,
      startScaleY: 0.38 * scaleMul,
      endScaleX: 1.05 * scaleMul,
      endScaleY: 1.05 * scaleMul,
      startRot: 0,
      endRot: 0.8,
      maxAlpha: 0.72,
      alphaMode: 'flash',
    });

    // 升腾烈焰火舌：basic 1 道，heavy 2 道，ultimate 3 道
    const pillarCount = tier === 'ultimate' ? 3 : tier === 'heavy' ? 2 : 1;
    if (tex.gemini.fire_pillar) {
      for (let i = 0; i < pillarCount; i += 1) {
        const s = this.makeSprite(container, tex.gemini.fire_pillar, 0xffffff, 'normal');
        s.anchor.set(0.5, 0.92);
        const offsetX = pillarCount === 1 ? 0 : (i - (pillarCount - 1) / 2) * 40 * scaleMul;
        const hScale = (tier === 'ultimate' ? 0.50 : tier === 'heavy' ? 0.44 : 0.38);
        tweens.push({
          sprite: s,
          delayMs: impactMs + i * 32,
          durationMs: 410,
          startX: target.x + offsetX * 0.6,
          startY: footY - 8,
          endX: target.x + offsetX,
          endY: footY - 18,
          startScaleX: (i % 2 === 0 ? 1 : -1) * hScale * 0.82,
          startScaleY: hScale * 0.25,
          endScaleX: (i % 2 === 0 ? 1 : -1) * hScale * 1.08,
          endScaleY: hScale * 1.12,
          startRot: (i - (pillarCount - 1) / 2) * 0.08,
          endRot: (i - (pillarCount - 1) / 2) * 0.14,
          maxAlpha: 0.94,
          alphaMode: 'rise',
        });
      }
    } else {
      const tongueCount = tier === 'ultimate' ? 10 : 6;
      for (let i = 0; i < tongueCount; i += 1) {
        const jitterX = (Math.random() - 0.5) * 86 * scaleMul;
        const jitterY = (Math.random() - 0.5) * 44 * scaleMul;
        const s = this.makeSprite(container, tex.flameTongue, 0xffffff, 'normal');
        s.anchor.set(0.5, 0.9);
        const baseH = (0.48 + Math.random() * 0.46) * scaleMul;
        const tilt = (jitterX / 90) * 0.42 + (Math.random() - 0.5) * 0.28;
        tweens.push({
          sprite: s,
          delayMs: impactMs + (i % 4) * 24,
          durationMs: 360 + Math.random() * 120,
          startX: target.x + jitterX * 0.45,
          startY: footY - 18 + jitterY * 0.4,
          endX: target.x + jitterX,
          endY: footY - 40 + jitterY - Math.random() * 24,
          startScaleX: baseH * (i % 2 === 0 ? 0.5 : -0.5),
          startScaleY: 0.24 * baseH,
          endScaleX: baseH * (i % 2 === 0 ? 0.88 : -0.88),
          endScaleY: 1.15 * baseH,
          startRot: tilt * 0.5,
          endRot: tilt,
          maxAlpha: 0.94,
          alphaMode: 'rise',
        });
      }
    }

    const fireRing = this.makeSprite(container, tex.rippleRing, 0xd13e28, 'normal');
    fireRing.position.set(target.x, target.y);
    rings.push({
      sprite: fireRing,
      startScaleX: 0.16,
      startScaleY: 0.16,
      endScaleX: 0.94 * scaleMul,
      endScaleY: 0.94 * scaleMul,
      rotSpeed: 0.002 * dir,
      maxAlpha: 0.84,
      delayMs: impactMs,
      ringDurationMs: 480,
    });

    const emberCount = tier === 'ultimate' ? 32 : 22;
    for (let i = 0; i < emberCount; i += 1) {
      const isHot = i % 3 !== 0;
      const sprite = this.makeSprite(
        container,
        isHot ? tex.sparkStreak : tex.inkDrop,
        isHot ? (i % 2 === 0 ? 0xffd578 : 0xe85d2a) : 0x261512,
        isHot ? 'add' : 'normal',
      );
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const spd = 0.16 + Math.random() * 0.34;
      const baseScale = (isHot ? 0.36 + Math.random() * 0.38 : 0.24 + Math.random() * 0.22) * scaleMul;
      sprite.position.set(target.x + (Math.random() - 0.5) * 44, target.y + (Math.random() - 0.5) * 38);
      sprite.alpha = 0;
      particles.push({
        sprite,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.12,
        gravity: isHot ? -0.00024 : 0.00018,
        drag: 0.976,
        rotSpeed: (Math.random() - 0.5) * 0.01,
        baseScale,
        stretchByVelocity: isHot,
        flutterAmp: isHot ? 0.06 : 0,
        flutterFreq: 0.018,
        flutterPhase: Math.random() * Math.PI * 2,
        fadeInRatio: 0.12,
        maxAlpha: 0.95,
        delayMs: impactMs + i * 7,
      });
    }

    for (let i = 0; i < 5; i += 1) {
      const smoke = this.makeSprite(container, tex.inkSmoke, 0x2a1c19, 'normal');
      smoke.position.set(target.x + (Math.random() - 0.5) * 56, target.y + (Math.random() - 0.5) * 40);
      smoke.alpha = 0;
      particles.push({
        sprite: smoke,
        vx: (Math.random() - 0.5) * 0.08,
        vy: -0.08 - Math.random() * 0.1,
        gravity: -0.00005,
        drag: 0.99,
        rotSpeed: (Math.random() - 0.5) * 0.004,
        baseScale: (0.44 + Math.random() * 0.34) * scaleMul,
        stretchByVelocity: false,
        flutterAmp: 0,
        flutterFreq: 0,
        flutterPhase: 0,
        fadeInRatio: 0.2,
        maxAlpha: 0.54,
        delayMs: impactMs + 30 + i * 18,
      });
    }
  }

  // =========================================================================
  // 3. 木系：墨线刺藤抽击 + 狂卷墨竹叶 + 地面八卦阵印（彻底告别荧光绿）
  // =========================================================================
  private choreographWoodVine(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, origin, target, footY, dir, tier, opts, ribbons, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];

    // 1) WebGemini 手绘宋明荆棘竹叶双层狂抽（暗底提亮至 #e2faea，确保与火/金同量级）
    if (tex.gemini.wood_vine) {
      const ang = Math.atan2(target.y - origin.y, target.x - origin.x);
      tweens.push({
        sprite: this.makeSprite(container, tex.gemini.wood_vine, 0xe2faea, 'normal'),
        delayMs: 15,
        durationMs: 440,
        startX: (origin.x + target.x) * 0.5 - dir * 18,
        startY: (origin.y + target.y) * 0.5 + 8,
        endX: (origin.x + target.x) * 0.5 + dir * 26,
        endY: target.y - 6,
        startScaleX: dir * 0.26 * tierScale,
        startScaleY: 0.36 * tierScale,
        endScaleX: dir * 0.60 * tierScale,
        endScaleY: 0.62 * tierScale,
        startRot: ang - 0.14 * dir,
        endRot: ang + 0.06 * dir,
        maxAlpha: 0.98,
        alphaMode: 'expoOut',
      });
      tweens.push({
        sprite: this.makeSprite(container, tex.gemini.wood_vine, 0xc9f2d8, 'normal'),
        delayMs: 55,
        durationMs: 420,
        startX: target.x - dir * 32,
        startY: footY - 24,
        endX: target.x + dir * 12,
        endY: target.y - 26,
        startScaleX: dir * 0.22 * tierScale,
        startScaleY: -0.26 * tierScale,
        endScaleX: dir * 0.48 * tierScale,
        endScaleY: -0.48 * tierScale,
        startRot: -0.45 * dir,
        endRot: -0.18 * dir,
        maxAlpha: 0.9,
        alphaMode: 'expoOut',
      });
    } else {
      const vinePath1 = sampleSerpentArc(
        { x: origin.x, y: origin.y + 18 },
        { x: target.x + dir * 42, y: target.y - 24 },
        58 * dir,
        26,
      );
      this.addRope(container, ribbons, tex.barbedVine, vinePath1, 0xffffff, 'normal', 200, 0, 0.98);
    }

    // 2) 翡翠木灵瞬间破空闪击（暗底提亮核心打击点）
    this.addImpactFlashAndSplash(ctx, 95, -0.32 * dir, 0x244f35, 0xa8f5c4, 1.05 * tierScale);

    // 3) 地面旋转提亮八卦阵印
    const woodBaguaTex = tex.gemini.bagua_seal ?? tex.baguaRing;
    const baguaScale = tex.gemini.bagua_seal ? 0.48 : 1.0;
    const woodBagua = this.makeSprite(container, woodBaguaTex, tex.gemini.bagua_seal ? 0xd9f7df : 0x5eb87e, 'normal');
    woodBagua.position.set(target.x, footY - 12);
    rings.push({
      sprite: woodBagua,
      startScaleX: 0.56 * baguaScale,
      startScaleY: 0.19 * baguaScale,
      endScaleX: 1.02 * baguaScale,
      endScaleY: 0.34 * baguaScale,
      rotSpeed: 0.0018 * dir,
      maxAlpha: 0.96,
      delayMs: 25,
      ringDurationMs: 760,
    });

    // 4) 狂舞翠绿竹叶与松墨飞沫
    const count = opts.isCrit ? 48 : 38;
    for (let i = 0; i < count; i += 1) {
      const isInk = i % 4 === 0;
      const sprite = this.makeSprite(
        container,
        isInk ? tex.inkDrop : tex.bambooLeaf,
        isInk ? 0x1e3a28 : i % 2 === 0 ? 0x5eb87e : 0xbef0cc,
        'normal',
      );
      const angle = (Math.random() - 0.5) * 2.2 + (dir > 0 ? -0.25 : Math.PI + 0.25);
      const spd = 0.14 + Math.random() * 0.3;
      sprite.position.set(target.x + (Math.random() - 0.5) * 60, target.y + (Math.random() - 0.5) * 56);
      sprite.rotation = Math.random() * Math.PI * 2;
      sprite.alpha = 0;
      particles.push({
        sprite,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.08,
        gravity: 0.00018,
        drag: 0.982,
        rotSpeed: (Math.random() - 0.5) * 0.014,
        baseScale: isInk ? 0.28 + Math.random() * 0.22 : 0.4 + Math.random() * 0.36,
        stretchByVelocity: false,
        flutterAmp: isInk ? 0 : 0.08,
        flutterFreq: 0.014,
        flutterPhase: Math.random() * Math.PI * 2,
        fadeInRatio: 0.12,
        maxAlpha: 0.96,
        delayMs: 75 + i * 7,
      });
    }
  }

  private choreographWoodPollen(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, particles, rings } = ctx;
    const pollenBagua = this.makeSprite(container, tex.baguaRing, 0x4e2444, 'normal');
    pollenBagua.position.set(target.x, footY - 12);
    rings.push({
      sprite: pollenBagua,
      startScaleX: 0.5,
      startScaleY: 0.17,
      endScaleX: 0.94,
      endScaleY: 0.31,
      rotSpeed: -0.0018 * dir,
      maxAlpha: 0.84,
      delayMs: 0,
      ringDurationMs: 760,
    });
    for (let i = 0; i < 10; i += 1) {
      const smoke = this.makeSprite(container, tex.inkSmoke, i % 2 === 0 ? 0x3b7a57 : 0x6e244c, 'normal');
      smoke.position.set(target.x + (Math.random() - 0.5) * 80, target.y + (Math.random() - 0.5) * 60);
      smoke.alpha = 0;
      particles.push({
        sprite: smoke,
        vx: (Math.random() - 0.5) * 0.09,
        vy: -0.06 - Math.random() * 0.08,
        gravity: -0.00004,
        drag: 0.988,
        rotSpeed: (Math.random() - 0.5) * 0.005,
        baseScale: 0.45 + Math.random() * 0.38,
        stretchByVelocity: false,
        flutterAmp: 0.04,
        flutterFreq: 0.01,
        flutterPhase: Math.random() * Math.PI * 2,
        fadeInRatio: 0.18,
        maxAlpha: 0.56,
        delayMs: i * 24,
      });
    }
    this.emitMotes(container, particles, target, footY, 0x79a888, 0xd85c7e, 24, true);
  }

  // =========================================================================
  // 4. 水系：玄冰棱枪齐射 / 惊涛水墨浪涌
  // =========================================================================
  private choreographWaterIce(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, origin, target, dir, tier, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];
    for (let i = 0; i < 3; i += 1) {
      const yOff = (i - 1) * 28;
      const sx = origin.x - dir * 16;
      const sy = origin.y + yOff * 0.5 - 14;
      const ex = target.x + dir * 24;
      const ey = target.y + yOff;
      const angle = Math.atan2(ey - sy, ex - sx);
      tweens.push({
        sprite: this.makeSprite(container, tex.iceSpear, 0xffffff, 'normal'),
        delayMs: i * 50,
        durationMs: 105,
        startX: sx,
        startY: sy,
        endX: ex,
        endY: ey,
        startScaleX: 0.9,
        startScaleY: 0.9,
        endScaleX: 1.08,
        endScaleY: 1.08,
        startRot: angle,
        endRot: angle,
        maxAlpha: 0.98,
        alphaMode: 'projectile',
        trailKind: 'ice',
      });
      this.addImpactFlashAndSplash(ctx, 90 + i * 50, angle, 0x193245, 0xeefaff, 0.95);
    }

    // 命中瞬间引爆 WebGemini 手绘寒潮水墨爆裂，让玄冰箭与火弹术同量级
    if (tex.gemini.water_wave) {
      tweens.push({
        sprite: this.makeSprite(container, tex.gemini.water_wave, 0xd8f6ff, 'normal'),
        delayMs: 90,
        durationMs: 440,
        startX: target.x - dir * 16,
        startY: target.y + 8,
        endX: target.x + dir * 18,
        endY: target.y - 4,
        startScaleX: dir * 0.24 * tierScale,
        startScaleY: 0.24 * tierScale,
        endScaleX: dir * 0.56 * tierScale,
        endScaleY: 0.54 * tierScale,
        startRot: -0.18 * dir,
        endRot: 0.1 * dir,
        maxAlpha: 0.96,
        alphaMode: 'expoOut',
      });
    }

    const iceRing = this.makeSprite(container, tex.rippleRing, 0x7bc8f0, 'normal');
    iceRing.position.set(target.x, target.y);
    rings.push({
      sprite: iceRing,
      startScaleX: 0.18,
      startScaleY: 0.18,
      endScaleX: 1.02 * tierScale,
      endScaleY: 1.02 * tierScale,
      rotSpeed: 0.0018 * dir,
      maxAlpha: 0.88,
      delayMs: 95,
      ringDurationMs: 520,
    });

    this.emitSprayBurst(container, particles, target, dir, 95, 42, {
      inkHex: 0x193245,
      sparkHex: 0xeefaff,
      mineralHex: 0x6ec3f0,
      gravity: 0.00044,
    });
  }

  private choreographWaterWave(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, origin, target, footY, dir, tier, ribbons, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];

    if (tex.gemini.water_wave) {
      tweens.push({
        sprite: this.makeSprite(container, tex.gemini.water_wave, 0xe8f7ff, 'normal'),
        delayMs: 20,
        durationMs: 460,
        startX: (origin.x + target.x) * 0.5 - dir * 24,
        startY: target.y + 18,
        endX: target.x + dir * 20,
        endY: target.y + 2,
        startScaleX: dir * 0.28 * tierScale,
        startScaleY: 0.34 * tierScale,
        endScaleX: dir * 0.64 * tierScale,
        endScaleY: 0.62 * tierScale,
        startRot: -0.08 * dir,
        endRot: 0.06 * dir,
        maxAlpha: 0.98,
        alphaMode: 'expoOut',
      });
      tweens.push({
        sprite: this.makeSprite(container, tex.gemini.water_wave, 0xc4ebff, 'normal'),
        delayMs: 70,
        durationMs: 420,
        startX: target.x - dir * 24,
        startY: target.y + 26,
        endX: target.x + dir * 28,
        endY: target.y - 12,
        startScaleX: dir * 0.22 * tierScale,
        startScaleY: 0.26 * tierScale,
        endScaleX: dir * 0.48 * tierScale,
        endScaleY: 0.48 * tierScale,
        startRot: 0.14 * dir,
        endRot: -0.04 * dir,
        maxAlpha: 0.88,
        alphaMode: 'expoOut',
      });
    } else {
      const wave1 = sampleSerpentArc(
        { x: origin.x, y: origin.y + 26 },
        { x: target.x + dir * 48, y: target.y - 10 },
        52 * dir,
        26,
      );
      this.addRope(container, ribbons, tex.dryBrushRibbon, wave1, 0x193245, 'normal', 210, 0, 0.94);
      this.addRope(container, ribbons, tex.coreRibbon, wave1, 0xe6f4fa, 'add', 210, 15, 0.72);
    }

    this.addImpactFlashAndSplash(ctx, 100, -0.22 * dir, 0x28526e, 0xeefaff, 1.0 * tierScale);

    const waterBaguaTex = tex.gemini.bagua_seal ?? tex.baguaRing;
    const baguaScale = tex.gemini.bagua_seal ? 0.48 : 1.0;
    const waterBagua = this.makeSprite(container, waterBaguaTex, tex.gemini.bagua_seal ? 0xc8ebff : 0x5ea2cc, 'normal');
    waterBagua.position.set(target.x, footY - 12);
    rings.push({
      sprite: waterBagua,
      startScaleX: 0.52 * baguaScale,
      startScaleY: 0.17 * baguaScale,
      endScaleX: 0.98 * baguaScale,
      endScaleY: 0.32 * baguaScale,
      rotSpeed: 0.0016 * dir,
      maxAlpha: 0.92,
      delayMs: 40,
      ringDurationMs: 740,
    });

    this.emitSprayBurst(container, particles, { x: target.x, y: footY - 40 }, dir, 105, 44, {
      inkHex: 0x193245,
      sparkHex: 0xeefaff,
      mineralHex: 0x5ea2cc,
      gravity: 0.0005,
    });
  }

  // =========================================================================
  // 5. 土系：裂地岩柱喷涌 + 地面龟裂 + 斧劈碎石 + 滚滚烟尘
  // =========================================================================
  private choreographEarthQuake(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, tier, opts, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];

    // 1) WebGemini 宋明斧劈皴巨岩破土爆裂（放大至 0.62 * tierScale 与五系量级齐平）
    if (tex.gemini.earth_quake) {
      const quakeSprite = this.makeSprite(container, tex.gemini.earth_quake, 0xf7e7c8, 'normal');
      quakeSprite.anchor.set(0.5, 0.88);
      const qScale = 0.62 * tierScale;
      tweens.push({
        sprite: quakeSprite,
        delayMs: 55,
        durationMs: 580,
        startX: target.x,
        startY: footY + 6,
        endX: target.x,
        endY: footY - 4,
        startScaleX: qScale * 0.82,
        startScaleY: qScale * 0.14,
        endScaleX: qScale * 1.05,
        endScaleY: qScale * 1.12,
        startRot: 0,
        endRot: 0,
        maxAlpha: 0.98,
        alphaMode: 'holdFade',
      });
    } else {
      tweens.push({
        sprite: this.makeSprite(container, tex.groundCrack, 0xffffff, 'normal'),
        delayMs: 60,
        durationMs: 680,
        startX: target.x,
        startY: footY - 8,
        endX: target.x,
        endY: footY - 8,
        startScaleX: 0.35,
        startScaleY: 0.35,
        endScaleX: opts.isCrit ? 1.32 : 1.05,
        endScaleY: opts.isCrit ? 1.15 : 0.92,
        startRot: 0,
        endRot: 0,
        maxAlpha: 0.96,
        alphaMode: 'holdFade',
      });

      const spikeOffsets = [-46, -14, 18, 48];
      spikeOffsets.forEach((dx, i) => {
        const s = this.makeSprite(container, tex.rockSpike, 0xffffff, 'normal');
        s.anchor.set(0.5, 0.94);
        const hMul = i === 1 || i === 2 ? 1.08 : 0.82;
        tweens.push({
          sprite: s,
          delayMs: 75 + i * 26,
          durationMs: 560,
          startX: target.x + dx,
          startY: footY + 6,
          endX: target.x + dx,
          endY: footY - 6,
          startScaleX: 0.72 * hMul,
          startScaleY: 0.08,
          endScaleX: 0.95 * hMul,
          endScaleY: 1.12 * hMul,
          startRot: (i - 1.5) * 0.09,
          endRot: (i - 1.5) * 0.12,
          maxAlpha: 0.98,
          alphaMode: 'holdFade',
        });
      });
    }

    // 3) 地面震荡双环
    const earthRing = this.makeSprite(container, tex.rippleRing, 0x1f1b16, 'normal');
    earthRing.position.set(target.x, footY - 10);
    rings.push({
      sprite: earthRing,
      startScaleX: 0.25,
      startScaleY: 0.1,
      endScaleX: 1.18,
      endScaleY: 0.42,
      rotSpeed: 0.001 * dir,
      maxAlpha: 0.9,
      delayMs: 80,
      ringDurationMs: 540,
    });

    // 4) 32 块飞溅碎石 + 8 团黄土烟尘
    for (let i = 0; i < 32; i += 1) {
      const sprite = this.makeSprite(container, tex.rockShard, i % 3 === 0 ? 0x1f1b16 : 0x8c6738, 'normal');
      sprite.position.set(target.x + (Math.random() - 0.5) * 76, footY - 14);
      sprite.alpha = 0;
      particles.push({
        sprite,
        vx: (Math.random() - 0.5) * 0.36,
        vy: -0.26 - Math.random() * 0.28,
        gravity: 0.00088,
        drag: 0.984,
        rotSpeed: (Math.random() - 0.5) * 0.018,
        baseScale: 0.28 + Math.random() * 0.34,
        stretchByVelocity: false,
        flutterAmp: 0,
        flutterFreq: 0,
        flutterPhase: 0,
        fadeInRatio: 0.1,
        maxAlpha: 0.96,
        delayMs: 80 + i * 7,
      });
    }

    for (let i = 0; i < 8; i += 1) {
      const dust = this.makeSprite(container, tex.inkSmoke, 0x9c825c, 'normal');
      dust.position.set(target.x + (Math.random() - 0.5) * 90, footY - 18);
      dust.alpha = 0;
      particles.push({
        sprite: dust,
        vx: (Math.random() - 0.5) * 0.14,
        vy: -0.05 - Math.random() * 0.06,
        gravity: 0,
        drag: 0.988,
        rotSpeed: (Math.random() - 0.5) * 0.004,
        baseScale: 0.55 + Math.random() * 0.35,
        stretchByVelocity: false,
        flutterAmp: 0,
        flutterFreq: 0,
        flutterPhase: 0,
        fadeInRatio: 0.16,
        maxAlpha: 0.55,
        delayMs: 90 + i * 16,
      });
    }
  }

  // =========================================================================
  // 6. 浊墨/妖兽：三重裂爪 / 凄厉音波
  // =========================================================================
  private choreographDarkClaw(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, dir, tier, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];
    const clawTex = tex.gemini.dark_claw ?? tex.clawSlash;
    const clawScale = (tex.gemini.dark_claw ? 0.56 : 1.0) * tierScale;
    const claw = this.makeSprite(container, clawTex, 0xffffff, 'normal');
    tweens.push({
      sprite: claw,
      delayMs: 55,
      durationMs: 400,
      startX: target.x - dir * 16,
      startY: target.y - 12,
      endX: target.x + dir * 14,
      endY: target.y + 8,
      startScaleX: dir * 0.65 * clawScale,
      startScaleY: 0.65 * clawScale,
      endScaleX: dir * 1.06 * clawScale,
      endScaleY: 1.06 * clawScale,
      startRot: -0.18 * dir,
      endRot: 0.08 * dir,
      maxAlpha: 0.98,
      alphaMode: 'expoOut',
    });

    // 暗底猩红爪锋高光叠加，避免在暗角下隐没
    const clawGlow = this.makeSprite(container, tex.clawSlash, 0xe85a82, 'add');
    tweens.push({
      sprite: clawGlow,
      delayMs: 75,
      durationMs: 260,
      startX: target.x - dir * 10,
      startY: target.y - 8,
      endX: target.x + dir * 12,
      endY: target.y + 6,
      startScaleX: dir * 0.72 * tierScale,
      startScaleY: 0.72 * tierScale,
      endScaleX: dir * 1.04 * tierScale,
      endScaleY: 1.04 * tierScale,
      startRot: -0.18 * dir,
      endRot: 0.08 * dir,
      maxAlpha: 0.52,
      alphaMode: 'flash',
    });

    this.addImpactFlashAndSplash(ctx, 85, -0.45 * dir, 0x171119, 0xd85c7e, 1.04);

    const clawRing = this.makeSprite(container, tex.rippleRing, 0x6e244c, 'normal');
    clawRing.position.set(target.x, target.y);
    rings.push({
      sprite: clawRing,
      startScaleX: 0.16,
      startScaleY: 0.16,
      endScaleX: 0.9,
      endScaleY: 0.9,
      rotSpeed: 0.002 * dir,
      maxAlpha: 0.84,
      delayMs: 90,
      ringDurationMs: 480,
    });

    this.emitSprayBurst(container, particles, target, dir, 90, 36, {
      inkHex: 0x171119,
      sparkHex: 0xd85c7e,
      mineralHex: 0x6e244c,
      gravity: 0.00044,
    });
  }

  private choreographDarkWail(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, particles, rings } = ctx;
    for (let i = 0; i < 3; i += 1) {
      const wailRing = this.makeSprite(container, tex.rippleRing, i % 2 === 0 ? 0x171119 : 0x6e244c, 'normal');
      wailRing.position.set(target.x, target.y);
      rings.push({
        sprite: wailRing,
        startScaleX: 0.14,
        startScaleY: 0.14,
        endScaleX: 0.82 + i * 0.24,
        endScaleY: 0.82 + i * 0.24,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * 0.002 * dir,
        maxAlpha: 0.88,
        delayMs: i * 85,
        ringDurationMs: 560,
      });
    }
    this.emitMotes(container, particles, target, footY, 0x6e244c, 0xd85c7e, 26, true);
  }

  // =========================================================================
  // 7. 增益 / 治疗 / 护盾 / 道心清辉（WebGemini 手绘宋明水墨主贴图 + 细分表现）
  // =========================================================================
  private choreographHealLotus(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, tier, opts, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];
    const variant = resolveBuffVisualVariant('heal_lotus', opts.skillName, opts.statusKinds);
    const isWaterHeal = variant === 'heal_water';
    const sealTint = isWaterHeal ? 0x6cb8cf : 0x56a874;

    const baguaTex = tex.gemini.bagua_seal ?? tex.baguaRing;
    const baguaScale = tex.gemini.bagua_seal ? 0.34 : 1.0;
    const bagua = this.makeSprite(container, baguaTex, tex.gemini.bagua_seal ? 0xffffff : sealTint, 'normal');
    bagua.position.set(target.x, footY - 12);
    rings.push({
      sprite: bagua,
      startScaleX: 0.45 * baguaScale,
      startScaleY: 0.15 * baguaScale,
      endScaleX: 0.96 * baguaScale * tierScale,
      endScaleY: 0.32 * baguaScale * tierScale,
      rotSpeed: 0.0014 * dir,
      maxAlpha: 0.9,
      delayMs: 0,
      ringDurationMs: 820,
    });

    if (tex.gemini.buff_heal) {
      const lotus = this.makeSprite(container, tex.gemini.buff_heal, isWaterHeal ? 0xd9f7f2 : 0xffffff, 'normal');
      tweens.push({
        sprite: lotus,
        delayMs: 25,
        durationMs: 680,
        startX: target.x,
        startY: footY - 26,
        endX: target.x,
        endY: target.y + 4,
        startScaleX: 0.28 * tierScale,
        startScaleY: 0.28 * tierScale,
        endScaleX: 0.56 * tierScale,
        endScaleY: 0.56 * tierScale,
        startRot: -0.08 * dir,
        endRot: 0.06 * dir,
        maxAlpha: 0.98,
        alphaMode: 'expoOut',
      });
    }

    if ((opts.skillName === '枯木逢春' || opts.skillName === '天河倒灌') && tex.gemini.buff_dao) {
      const halo = this.makeSprite(container, tex.gemini.buff_dao, 0xfaf0d2, 'normal');
      tweens.push({
        sprite: halo,
        delayMs: 70,
        durationMs: 620,
        startX: target.x,
        startY: target.y - 6,
        endX: target.x,
        endY: target.y - 10,
        startScaleX: 0.24 * tierScale,
        startScaleY: 0.24 * tierScale,
        endScaleX: 0.50 * tierScale,
        endScaleY: 0.50 * tierScale,
        startRot: 0,
        endRot: 0.16 * dir,
        maxAlpha: 0.78,
        alphaMode: 'rise',
      });
    }

    this.emitMotes(
      container,
      particles,
      target,
      footY,
      isWaterHeal ? 0x62a8c9 : 0x52a86f,
      0xf4efc8,
      30,
      !isWaterHeal,
    );
  }

  private choreographShieldWard(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, tier, opts, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];
    const variant = resolveBuffVisualVariant('shield_ward', opts.skillName, opts.statusKinds);
    const tintHex = variant === 'shield_taunt' ? 0xf5d6b8 : variant === 'shield_wood' ? 0xc2e6c8 : 0xffffff;
    const rimHex = variant === 'shield_taunt' ? 0xe86b4a : variant === 'shield_wood' ? 0x6cb882 : 0xffd98a;

    const baguaTex = tex.gemini.bagua_seal ?? tex.baguaRing;
    const baguaScale = tex.gemini.bagua_seal ? 0.36 : 1.0;
    const bagua = this.makeSprite(container, baguaTex, tex.gemini.bagua_seal ? 0xffffff : rimHex, 'normal');
    bagua.position.set(target.x, footY - 10);
    rings.push({
      sprite: bagua,
      startScaleX: 0.48 * baguaScale,
      startScaleY: 0.16 * baguaScale,
      endScaleX: 1.0 * baguaScale * tierScale,
      endScaleY: 0.34 * baguaScale * tierScale,
      rotSpeed: -0.0016 * dir,
      maxAlpha: 0.92,
      delayMs: 0,
      ringDurationMs: 820,
    });

    if (tex.gemini.buff_shield) {
      const ward = this.makeSprite(container, tex.gemini.buff_shield, tintHex, 'normal');
      tweens.push({
        sprite: ward,
        delayMs: 20,
        durationMs: 640,
        startX: target.x,
        startY: target.y + 4,
        endX: target.x,
        endY: target.y - 2,
        startScaleX: 0.28 * tierScale,
        startScaleY: 0.28 * tierScale,
        endScaleX: 0.58 * tierScale,
        endScaleY: 0.58 * tierScale,
        startRot: -0.06 * dir,
        endRot: 0,
        maxAlpha: 0.98,
        alphaMode: 'holdFade',
      });
    }

    const pulseRing = this.makeSprite(container, tex.rippleRing, rimHex, 'add');
    pulseRing.position.set(target.x, target.y);
    rings.push({
      sprite: pulseRing,
      startScaleX: 0.28,
      startScaleY: 0.28,
      endScaleX: 0.96 * tierScale,
      endScaleY: 0.96 * tierScale,
      rotSpeed: 0.002 * dir,
      maxAlpha: 0.72,
      delayMs: 90,
      ringDurationMs: 560,
    });

    const outerRing = this.makeSprite(container, tex.rippleRing, 0x3b6785, 'normal');
    outerRing.position.set(target.x, target.y);
    rings.push({
      sprite: outerRing,
      startScaleX: 0.36,
      startScaleY: 0.36,
      endScaleX: 1.08 * tierScale,
      endScaleY: 1.08 * tierScale,
      rotSpeed: -0.0018 * dir,
      maxAlpha: 0.75,
      delayMs: 40,
      ringDurationMs: 680,
    });

    this.emitMotes(container, particles, target, footY, rimHex, 0xfaf6ed, 26, false);
  }

  private choreographBuffSurge(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, tier, opts, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];
    const variant = resolveBuffVisualVariant('buff_surge', opts.skillName, opts.statusKinds);
    const isSpirit = variant === 'surge_spirit';

    const baguaTex = tex.gemini.bagua_seal ?? tex.baguaRing;
    const baguaScale = tex.gemini.bagua_seal ? 0.34 : 1.0;
    const bagua = this.makeSprite(container, baguaTex, tex.gemini.bagua_seal ? 0xffffff : (isSpirit ? 0x62a8c9 : 0xd48a3b), 'normal');
    bagua.position.set(target.x, footY - 12);
    rings.push({
      sprite: bagua,
      startScaleX: 0.44 * baguaScale,
      startScaleY: 0.14 * baguaScale,
      endScaleX: 0.96 * baguaScale * tierScale,
      endScaleY: 0.32 * baguaScale * tierScale,
      rotSpeed: 0.0018 * dir,
      maxAlpha: 0.88,
      delayMs: 0,
      ringDurationMs: 760,
    });

    if (tex.gemini.buff_surge) {
      const surge = this.makeSprite(container, tex.gemini.buff_surge, isSpirit ? 0x9fe6ff : 0xffffff, 'normal');
      tweens.push({
        sprite: surge,
        delayMs: 15,
        durationMs: 660,
        startX: target.x,
        startY: footY - 18,
        endX: target.x,
        endY: target.y - 18,
        startScaleX: dir * 0.34 * tierScale,
        startScaleY: 0.22 * tierScale,
        endScaleX: dir * 0.56 * tierScale,
        endScaleY: 0.60 * tierScale,
        startRot: -0.1 * dir,
        endRot: 0.1 * dir,
        maxAlpha: 0.98,
        alphaMode: 'expoOut',
      });
    }

    if (isSpirit) {
      const spiritRing = this.makeSprite(container, tex.rippleRing, 0x7ad6f5, 'add');
      spiritRing.position.set(target.x, target.y);
      rings.push({
        sprite: spiritRing,
        startScaleX: 0.22,
        startScaleY: 0.22,
        endScaleX: 0.96 * tierScale,
        endScaleY: 0.96 * tierScale,
        rotSpeed: 0.0022 * dir,
        maxAlpha: 0.78,
        delayMs: 80,
        ringDurationMs: 600,
      });
      this.emitMotes(container, particles, target, footY, 0x7ad6f5, 0xfff5d4, 30, false);
      return;
    }

    // 攻势/暴击/破甲增益（锋芒毕露等）：竖向剑芒闪斩 + 向上迸发火星
    const flash = this.makeSprite(container, tex.slashCutFlash, 0xffe8a3, 'add');
    tweens.push({
      sprite: flash,
      delayMs: 110,
      durationMs: 180,
      startX: target.x,
      startY: target.y + 18,
      endX: target.x,
      endY: target.y - 26,
      startScaleX: 0.36 * tierScale,
      startScaleY: 0.65 * tierScale,
      endScaleX: 0.88 * tierScale,
      endScaleY: 1.05 * tierScale,
      startRot: -Math.PI / 2,
      endRot: -Math.PI / 2,
      maxAlpha: 0.92,
      alphaMode: 'flash',
    });

    for (let i = 0; i < 28; i += 1) {
      const isHot = i % 2 === 0;
      const sprite = this.makeSprite(
        container,
        tex.sparkStreak,
        isHot ? 0xffd578 : 0xe85d2a,
        'add',
      );
      sprite.position.set(target.x + (Math.random() - 0.5) * 86, footY - 14 - Math.random() * 44);
      sprite.alpha = 0;
      particles.push({
        sprite,
        vx: (Math.random() - 0.5) * 0.08,
        vy: -0.18 - Math.random() * 0.24,
        gravity: -0.00018,
        drag: 0.985,
        rotSpeed: 0,
        baseScale: (0.36 + Math.random() * 0.32) * tierScale,
        stretchByVelocity: true,
        flutterAmp: 0,
        flutterFreq: 0,
        flutterPhase: 0,
        fadeInRatio: 0.12,
        maxAlpha: 0.94,
        delayMs: 40 + i * 14,
      });
    }
  }

  private choreographDaoBless(ctx: ChoreographyCtx): void {
    const tex = this.textures!;
    const { container, target, footY, dir, tier, particles, rings, tweens } = ctx;
    const tierScale = VFX_TIER_SCALE[tier];

    const baguaTex = tex.gemini.bagua_seal ?? tex.baguaRing;
    const baguaScale = tex.gemini.bagua_seal ? 0.35 : 1.0;
    const bagua = this.makeSprite(container, baguaTex, tex.gemini.bagua_seal ? 0xffffff : 0xc59b47, 'normal');
    bagua.position.set(target.x, footY - 12);
    rings.push({
      sprite: bagua,
      startScaleX: 0.48 * baguaScale,
      startScaleY: 0.16 * baguaScale,
      endScaleX: 0.98 * baguaScale * tierScale,
      endScaleY: 0.33 * baguaScale * tierScale,
      rotSpeed: 0.0014 * dir,
      maxAlpha: 0.9,
      delayMs: 0,
      ringDurationMs: 820,
    });

    if (tex.gemini.buff_dao) {
      const daoHalo = this.makeSprite(container, tex.gemini.buff_dao, 0xffffff, 'normal');
      tweens.push({
        sprite: daoHalo,
        delayMs: 20,
        durationMs: 680,
        startX: target.x,
        startY: target.y - 4,
        endX: target.x,
        endY: target.y - 10,
        startScaleX: 0.24 * tierScale,
        startScaleY: 0.24 * tierScale,
        endScaleX: 0.58 * tierScale,
        endScaleY: 0.58 * tierScale,
        startRot: 0,
        endRot: 0.18 * dir,
        maxAlpha: 0.98,
        alphaMode: 'expoOut',
      });
    }

    tweens.push({
      sprite: this.makeSprite(container, tex.sparkMote, 0xfff3cc, 'add'),
      delayMs: 45,
      durationMs: 260,
      startX: target.x,
      startY: target.y - 8,
      endX: target.x,
      endY: target.y - 8,
      startScaleX: 0.8 * tierScale,
      startScaleY: 0.8 * tierScale,
      endScaleX: 3.2 * tierScale,
      endScaleY: 3.2 * tierScale,
      startRot: 0,
      endRot: 0.35,
      maxAlpha: 0.78,
      alphaMode: 'flash',
    });

    const daoRing = this.makeSprite(container, tex.rippleRing, 0xe8c474, 'add');
    daoRing.position.set(target.x, target.y - 6);
    rings.push({
      sprite: daoRing,
      startScaleX: 0.2,
      startScaleY: 0.2,
      endScaleX: 0.94 * tierScale,
      endScaleY: 0.94 * tierScale,
      rotSpeed: -0.0014 * dir,
      maxAlpha: 0.72,
      delayMs: 70,
      ringDurationMs: 620,
    });

    this.emitMotes(container, particles, target, footY, 0xc59b47, 0xfaf6ed, 28, false);
  }

  // =========================================================================
  // 8. 闪避 / 破盾 / 负面印记
  // =========================================================================
  private choreographSupportOrUtility(ctx: ChoreographyCtx, archetype: SkillArchetype): void {
    const tex = this.textures!;
    const { container, preset, target, footY, dir, particles, rings, tweens } = ctx;

    if (archetype === 'evade_whoosh') {
      const arc = sampleQuadraticArc(
        { x: target.x - dir * 70, y: target.y + 42 },
        { x: target.x + dir * 76, y: target.y - 46 },
        -48 * dir,
        18,
      );
      this.addRope(container, ctx.ribbons, tex.dryBrushRibbon, arc, 0x3b7299, 'normal', 190, 0, 0.84);
      this.emitSprayBurst(container, particles, target, dir, 40, 22, {
        inkHex: 0x28526e,
        sparkHex: 0xe6f4fa,
        mineralHex: 0x79a6c2,
        gravity: 0.00018,
      });
      return;
    }

    if (archetype === 'shield_break' || archetype === 'hit_burst' || archetype === 'impact_ring') {
      this.addImpactFlashAndSplash(ctx, 20, -0.4 * dir, preset.inkHex, preset.coreHex, 0.95);
      const hitRing = this.makeSprite(container, tex.rippleRing, preset.mineralHex, 'normal');
      hitRing.position.set(target.x, target.y);
      rings.push({
        sprite: hitRing,
        startScaleX: 0.16,
        startScaleY: 0.16,
        endScaleX: 0.92,
        endScaleY: 0.92,
        rotSpeed: 0.002 * dir,
        maxAlpha: 0.86,
        delayMs: 25,
        ringDurationMs: 480,
      });
      this.emitSprayBurst(container, particles, target, dir, 25, 26, {
        inkHex: preset.inkHex,
        sparkHex: preset.coreHex,
        mineralHex: preset.mineralHex,
        gravity: 0.00045,
      });
      return;
    }

    // 地面八卦/太极阵印 + 上升光尘/竹叶
    const supBaguaTex = tex.gemini.bagua_seal ?? tex.baguaRing;
    const supScale = tex.gemini.bagua_seal ? 0.34 : 1.0;
    const supBagua = this.makeSprite(container, supBaguaTex, tex.gemini.bagua_seal ? 0xffffff : preset.mineralHex, 'normal');
    supBagua.position.set(target.x, footY - 12);
    rings.push({
      sprite: supBagua,
      startScaleX: 0.5 * supScale,
      startScaleY: 0.16 * supScale,
      endScaleX: 0.94 * supScale,
      endScaleY: 0.31 * supScale,
      rotSpeed: 0.0016 * dir,
      maxAlpha: 0.92,
      delayMs: 0,
      ringDurationMs: 780,
    });

    if (preset.shockwave) {
      const supRing = this.makeSprite(container, tex.rippleRing, preset.mineralHex, 'normal');
      supRing.position.set(target.x, target.y);
      rings.push({
        sprite: supRing,
        startScaleX: 0.24,
        startScaleY: 0.24,
        endScaleX: 0.96,
        endScaleY: 0.96,
        rotSpeed: -0.0014 * dir,
        maxAlpha: 0.78,
        delayMs: 40,
        ringDurationMs: 640,
      });
    }

    if (archetype === 'debuff_hex') {
      tweens.push({
        sprite: this.makeSprite(container, tex.inkSplash, 0x4e2444, 'normal'),
        delayMs: 40,
        durationMs: 360,
        startX: target.x,
        startY: target.y,
        endX: target.x,
        endY: target.y,
        startScaleX: 0.2,
        startScaleY: 0.2,
        endScaleX: 0.78,
        endScaleY: 0.78,
        startRot: 0,
        endRot: -0.4,
        maxAlpha: 0.76,
        alphaMode: 'expoOut',
      });
    }

    this.emitMotes(
      container,
      particles,
      target,
      footY,
      preset.mineralHex,
      preset.coreHex,
      26,
      archetype === 'heal_lotus',
    );
  }

  // =========================================================================
  // 公共组合积木
  // =========================================================================
  private makeSprite(
    container: Container,
    texture: Texture,
    tint: number,
    blendMode: 'normal' | 'add',
  ): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.tint = tint;
    s.blendMode = blendMode;
    s.alpha = 0;
    container.addChild(s);
    return s;
  }

  private addRope(
    container: Container,
    out: RibbonAnim[],
    texture: Texture,
    path: Point2D[],
    tint: number,
    blendMode: 'normal' | 'add',
    drawMs: number,
    delayMs: number,
    maxAlpha: number,
  ): void {
    if (path.length < 2) return;
    const pts = path.map((p) => new Point(p.x, p.y));
    const rope = new MeshRope({ texture, points: pts, textureScale: 0 });
    rope.tint = tint;
    rope.blendMode = blendMode;
    rope.alpha = 0;
    container.addChild(rope);
    out.push({ rope, points: pts, fullPath: path, drawMs, delayMs, maxAlpha });
  }

  private addSlashFlash(
    container: Container,
    tweens: SpriteTween[],
    target: Point2D,
    delayMs: number,
    angle: number,
    scale: number,
  ): void {
    const flash = this.makeSprite(container, this.textures!.slashCutFlash, 0xfff8e0, 'add');
    tweens.push({
      sprite: flash,
      delayMs,
      durationMs: 135,
      startX: target.x,
      startY: target.y,
      endX: target.x,
      endY: target.y,
      startScaleX: 0.45 * scale,
      startScaleY: 0.7 * scale,
      endScaleX: 1.15 * scale,
      endScaleY: 1.35 * scale,
      startRot: angle,
      endRot: angle,
      maxAlpha: 0.96,
      alphaMode: 'flash',
    });
  }

  private addImpactFlashAndSplash(
    ctx: ChoreographyCtx,
    delayMs: number,
    angle: number,
    splashHex: number,
    flashHex: number,
    scaleMul: number,
  ): void {
    const tex = this.textures!;
    this.addSlashFlash(ctx.container, ctx.tweens, ctx.target, delayMs, angle, scaleMul);
    ctx.tweens.push({
      sprite: this.makeSprite(ctx.container, tex.inkSplash, splashHex, 'normal'),
      delayMs,
      durationMs: 320,
      startX: ctx.target.x,
      startY: ctx.target.y,
      endX: ctx.target.x,
      endY: ctx.target.y,
      startScaleX: 0.22 * scaleMul,
      startScaleY: 0.22 * scaleMul,
      endScaleX: 0.96 * scaleMul,
      endScaleY: 0.96 * scaleMul,
      startRot: angle,
      endRot: angle + 0.16,
      maxAlpha: 0.9,
      alphaMode: 'expoOut',
    });
    ctx.tweens.push({
      sprite: this.makeSprite(ctx.container, tex.sparkMote, flashHex, 'add'),
      delayMs,
      durationMs: 120,
      startX: ctx.target.x,
      startY: ctx.target.y,
      endX: ctx.target.x,
      endY: ctx.target.y,
      startScaleX: 0.8 * scaleMul,
      startScaleY: 0.8 * scaleMul,
      endScaleX: 3.4 * scaleMul,
      endScaleY: 3.4 * scaleMul,
      startRot: 0,
      endRot: 0.4,
      maxAlpha: 0.92,
      alphaMode: 'flash',
    });
  }

  private emitSprayBurst(
    container: Container,
    particles: ParticleBody[],
    center: Point2D,
    dir: number,
    delayMs: number,
    count: number,
    colors: { inkHex: number; sparkHex: number; mineralHex: number; gravity: number },
  ): void {
    const tex = this.textures!;
    for (let i = 0; i < count; i += 1) {
      const isInk = i % 3 === 0;
      const isSpark = i % 3 === 1;
      const sprite = this.makeSprite(
        container,
        isInk ? tex.inkDrop : isSpark ? tex.sparkStreak : tex.sparkMote,
        isInk ? colors.inkHex : isSpark ? colors.sparkHex : colors.mineralHex,
        isSpark ? 'add' : 'normal',
      );
      const angle = (Math.random() - 0.5) * 1.9 + (dir > 0 ? -0.18 : Math.PI + 0.18);
      const spd = 0.22 + Math.random() * 0.48;
      sprite.position.set(center.x + (Math.random() - 0.5) * 24, center.y + (Math.random() - 0.5) * 26);
      particles.push({
        sprite,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.05,
        gravity: colors.gravity,
        drag: 0.962,
        rotSpeed: (Math.random() - 0.5) * 0.012,
        baseScale: isInk ? 0.28 + Math.random() * 0.34 : 0.42 + Math.random() * 0.42,
        stretchByVelocity: true,
        flutterAmp: 0,
        flutterFreq: 0,
        flutterPhase: 0,
        fadeInRatio: 0.08,
        maxAlpha: 0.96,
        delayMs: delayMs + i * 4,
      });
    }
  }

  private emitMotes(
    container: Container,
    particles: ParticleBody[],
    target: Point2D,
    footY: number,
    mineralHex: number,
    coreHex: number,
    count: number,
    useLeaves: boolean,
  ): void {
    const tex = this.textures!;
    for (let i = 0; i < count; i += 1) {
      const isLeaf = useLeaves && i % 2 === 0;
      const sprite = this.makeSprite(
        container,
        isLeaf ? tex.bambooLeaf : tex.sparkMote,
        i % 3 === 0 ? coreHex : mineralHex,
        isLeaf ? 'normal' : 'add',
      );
      sprite.position.set(target.x + (Math.random() - 0.5) * 92, footY - 12 - Math.random() * 54);
      particles.push({
        sprite,
        vx: (Math.random() - 0.5) * 0.07,
        vy: -0.11 - Math.random() * 0.16,
        gravity: -0.00005,
        drag: 0.99,
        rotSpeed: (Math.random() - 0.5) * 0.01,
        baseScale: 0.38 + Math.random() * 0.32,
        stretchByVelocity: false,
        flutterAmp: isLeaf ? 0.06 : 0.02,
        flutterFreq: 0.014,
        flutterPhase: Math.random() * Math.PI * 2,
        fadeInRatio: 0.14,
        maxAlpha: 0.92,
        delayMs: i * 16,
      });
    }
  }

  private spawnTrailParticle(fx: ActiveInkEffect, x: number, y: number, kind: 'fire' | 'metal' | 'ice'): void {
    if (!this.textures) return;
    const tex = this.textures;
    if (kind === 'fire') {
      const isSmoke = Math.random() < 0.35;
      const sprite = this.makeSprite(
        fx.container,
        isSmoke ? tex.inkSmoke : tex.sparkStreak,
        isSmoke ? 0x261512 : Math.random() < 0.5 ? 0xffd578 : 0xe85d2a,
        isSmoke ? 'normal' : 'add',
      );
      sprite.position.set(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16);
      fx.particles.push({
        sprite,
        vx: (Math.random() - 0.5) * 0.1,
        vy: -0.08 - Math.random() * 0.12,
        gravity: isSmoke ? -0.00004 : -0.00016,
        drag: 0.975,
        rotSpeed: (Math.random() - 0.5) * 0.01,
        baseScale: isSmoke ? 0.28 + Math.random() * 0.18 : 0.34 + Math.random() * 0.24,
        stretchByVelocity: !isSmoke,
        flutterAmp: 0,
        flutterFreq: 0,
        flutterPhase: 0,
        fadeInRatio: 0.1,
        maxAlpha: isSmoke ? 0.52 : 0.94,
        delayMs: 0,
      });
      return;
    }

    const sprite = this.makeSprite(
      fx.container,
      tex.sparkMote,
      kind === 'ice' ? 0xe6f4fa : 0xfff0c8,
      'add',
    );
    sprite.position.set(x + (Math.random() - 0.5) * 12, y + (Math.random() - 0.5) * 12);
    fx.particles.push({
      sprite,
      vx: (Math.random() - 0.5) * 0.08,
      vy: (Math.random() - 0.5) * 0.08,
      gravity: 0.0001,
      drag: 0.96,
      rotSpeed: 0.01,
      baseScale: 0.34 + Math.random() * 0.22,
      stretchByVelocity: false,
      flutterAmp: 0,
      flutterFreq: 0,
      flutterPhase: 0,
      fadeInRatio: 0.08,
      maxAlpha: 0.88,
      delayMs: 0,
    });
  }

  private step(deltaMs: number): void {
    if (!this.root || this.activeEffects.length === 0) return;

    const dt = Math.min(48, Math.max(1, deltaMs));
    const survivors: ActiveInkEffect[] = [];

    for (const fx of this.activeEffects) {
      fx.elapsedMs += dt;
      if (fx.elapsedMs < 0) {
        survivors.push(fx);
        continue;
      }

      const t = Math.min(1, fx.elapsedMs / fx.durationMs);
      const dissolveProgress = computeDissolveProgress(fx.elapsedMs, fx.durationMs, fx.dissolveStartRatio);

      if (fx.dissolve) {
        fx.dissolve.setProgress(dissolveProgress);
        fx.container.alpha = t > 0.9 ? Math.max(0, (1 - t) / 0.1) : 1;
      } else {
        fx.container.alpha = 1 - dissolveProgress;
      }

      for (const tw of fx.tweens) {
        const te = fx.elapsedMs - tw.delayMs;
        if (te < 0 || te > tw.durationMs) {
          tw.sprite.alpha = 0;
          continue;
        }
        const p = Math.min(1, te / Math.max(1, tw.durationMs));
        const ease = tw.alphaMode === 'projectile' ? p : 1 - Math.pow(1 - p, 3);
        const x = tw.startX + (tw.endX - tw.startX) * ease;
        const y = tw.startY + (tw.endY - tw.startY) * ease;
        tw.sprite.position.set(x, y);
        tw.sprite.scale.set(
          tw.startScaleX + (tw.endScaleX - tw.startScaleX) * ease,
          tw.startScaleY + (tw.endScaleY - tw.startScaleY) * ease,
        );
        tw.sprite.rotation = tw.startRot + (tw.endRot - tw.startRot) * ease;

        if (tw.alphaMode === 'flash') {
          tw.sprite.alpha = p < 0.25 ? (p / 0.25) * tw.maxAlpha : tw.maxAlpha * (1 - (p - 0.25) / 0.75);
        } else if (tw.alphaMode === 'expoOut') {
          tw.sprite.alpha = p < 0.16 ? (p / 0.16) * tw.maxAlpha : tw.maxAlpha * (1 - (p - 0.16) * 0.55);
        } else if (tw.alphaMode === 'rise') {
          tw.sprite.alpha = p < 0.18 ? (p / 0.18) * tw.maxAlpha : tw.maxAlpha * (1 - (p - 0.18) / 0.82);
        } else if (tw.alphaMode === 'projectile') {
          tw.sprite.alpha = p > 0.88 ? tw.maxAlpha * ((1 - p) / 0.12) : tw.maxAlpha;
        } else {
          tw.sprite.alpha = p < 0.14 ? (p / 0.14) * tw.maxAlpha : tw.maxAlpha;
        }

        if (tw.trailKind) {
          tw.trailAccumMs = (tw.trailAccumMs ?? 0) + dt;
          while (tw.trailAccumMs >= 16) {
            tw.trailAccumMs -= 16;
            this.spawnTrailParticle(fx, x, y, tw.trailKind);
          }
        }
      }

      for (const ribbon of fx.ribbons) {
        const rElapsed = fx.elapsedMs - ribbon.delayMs;
        if (rElapsed < 0) {
          ribbon.rope.alpha = 0;
          continue;
        }
        const drawT = Math.min(1, rElapsed / Math.max(1, ribbon.drawMs));
        const eased = 1 - Math.pow(1 - drawT, 3);
        const maxIdx = ribbon.fullPath.length - 1;
        const headFloat = eased * maxIdx;
        for (let i = 0; i < ribbon.points.length; i += 1) {
          const clamped = Math.min(headFloat, i);
          const idx0 = Math.floor(clamped);
          const idx1 = Math.min(maxIdx, idx0 + 1);
          const frac = clamped - idx0;
          const p0 = ribbon.fullPath[idx0];
          const p1 = ribbon.fullPath[idx1];
          ribbon.points[i].set(p0.x + (p1.x - p0.x) * frac, p0.y + (p1.y - p0.y) * frac);
        }
        ribbon.rope.alpha = ribbon.maxAlpha;
      }

      for (const ring of fx.rings) {
        const ringElapsed = fx.elapsedMs - ring.delayMs;
        if (ringElapsed < 0) {
          ring.sprite.alpha = 0;
          continue;
        }
        const rt = Math.min(1, ringElapsed / Math.max(1, ring.ringDurationMs));
        const ease = 1 - Math.pow(1 - rt, 3);
        ring.sprite.scale.set(
          ring.startScaleX + (ring.endScaleX - ring.startScaleX) * ease,
          ring.startScaleY + (ring.endScaleY - ring.startScaleY) * ease,
        );
        ring.sprite.rotation += ring.rotSpeed * dt;
        ring.sprite.alpha = rt < 0.16 ? (rt / 0.16) * ring.maxAlpha : ring.maxAlpha * (1 - (rt - 0.16) / 0.84);
      }

      for (const p of fx.particles) {
        const pElapsed = fx.elapsedMs - p.delayMs;
        if (pElapsed < 0) {
          p.sprite.alpha = 0;
          continue;
        }
        const dragFactor = Math.pow(p.drag, dt / 16.67);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;
        const flutter = p.flutterAmp > 0 ? Math.sin(pElapsed * p.flutterFreq + p.flutterPhase) * p.flutterAmp : 0;
        p.sprite.x += (p.vx + flutter) * dt;
        p.sprite.y += p.vy * dt;
        if (p.stretchByVelocity) {
          const spd = Math.hypot(p.vx, p.vy);
          p.sprite.rotation = Math.atan2(p.vy, p.vx);
          p.sprite.scale.set(p.baseScale * (1 + Math.min(2.2, spd * 4.2)), p.baseScale * 0.85);
        } else {
          p.sprite.rotation += p.rotSpeed * dt;
        }
        const pt = Math.min(1, pElapsed / Math.max(1, fx.durationMs - p.delayMs));
        p.sprite.alpha =
          (pt < p.fadeInRatio ? pt / p.fadeInRatio : Math.max(0, 1 - (pt - p.fadeInRatio) / (1 - p.fadeInRatio)))
          * p.maxAlpha;
      }

      if (fx.elapsedMs >= fx.durationMs) {
        this.root.removeChild(fx.container);
        fx.container.destroy({ children: true, texture: false });
      } else {
        survivors.push(fx);
      }
    }

    this.activeEffects = survivors;
  }

  destroy(): void {
    this.disposed = true;
    for (const fx of this.activeEffects) {
      fx.container.destroy({ children: true, texture: false });
    }
    this.activeEffects = [];
    this.textures?.destroy();
    this.textures = null;
    if (this.app) {
      this.app.canvas?.remove();
      this.app.destroy(true, { children: true });
      this.app = null;
    }
    this.root = null;
  }
}

interface ChoreographyCtx {
  container: Container;
  preset: InkEffectPreset;
  origin: Point2D;
  target: Point2D;
  footY: number;
  dir: number;
  tier: SkillVfxTier;
  opts: { delayMs: number; isCrit: boolean; facingRight: boolean; skillName?: string; statusKinds?: readonly StatusInstance['kind'][] };
  ribbons: RibbonAnim[];
  particles: ParticleBody[];
  rings: RingAnim[];
  tweens: SpriteTween[];
}
