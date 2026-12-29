import { afterEach, describe, expect, it, vi } from 'vitest';
import { OUTER_MANIFEST } from '../../src/data/manifests/outer.manifest';
import { IMPLEMENTED_ASSET_KEYS } from '../../src/data/manifests/assetRegistry';
import { VfxDirector } from '../../src/vfx/VfxDirector';
import { executeMonsterSkill, executePotion, executeSkill, monsterSkillById } from '../../src/modules/combat/SkillExecutor';
import { stepSingleEnemyTurn } from '../../src/modules/combat/CombatEngine';
import { STATUS_DESC, STATUS_ICON_KINDS, StatusIcon } from '../../src/ui/primitives/StatusIcon';
import { EventBus } from '../../src/core/events/EventBus';
import type { CombatState, CombatUnit, ComputedStats, ElementType, GameEvent } from '../../src/core/types/common.types';
import { miasmaMoteCount, resolveMiasmaAtmosphere } from '../../src/vfx/MiasmaOverlay';
import {
  INK_EFFECT_PRESETS,
  computeDissolveProgress,
  resolveBuffVisualVariant,
  resolveSkillArchetype,
  resolveSkillVfxTier,
  sampleQuadraticArc,
  sampleSerpentArc,
} from '../../src/vfx/pixi/inkPresets';
import type { CombatEffectKind } from '../../src/vfx/VfxDirector';

const directors: VfxDirector[] = [];

function createDirector(): VfxDirector {
  const director = new VfxDirector();
  directors.push(director);
  return director;
}

afterEach(() => {
  while (directors.length > 0) directors.pop()?.dispose();
});

describe('SPEC-011：VfxDirector 演出调度与战斗资产预加载', () => {
  it('按弟子真实五行动态解析 Cut-in 人物立绘与三态背景', () => {
    const director = createDirector();
    const elements: ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];
    const kinds = ['enlightened', 'dusty', 'broken'] as const;
    director.setUnitElementResolver((unitId) => elements.find((element) => unitId.startsWith(`player:${element}`)));
    for (const element of elements) {
      for (const kind of kinds) {
        director.showCutIn(kind, `player:${element}`);
        const cutIn = director.getSnapshot().cutIn!;
        expect(cutIn.assetKey).toBe(`disciple.${element}.cutin_${kind}`);
        expect(cutIn.bgAssetKey).toBe(`scene.cutin_bg.${kind}`);
        expect(IMPLEMENTED_ASSET_KEYS).toContain(cutIn.assetKey);
        expect(IMPLEMENTED_ASSET_KEYS).toContain(cutIn.bgAssetKey);
      }
    }
    director.setUnitElementResolver(() => undefined);
    director.showCutIn('broken', 'enemy:monster_rotten_wood_puppet:1');
    expect(director.getSnapshot().cutIn!.assetKey).toBe('disciple.metal.cutin_broken');
    director.resetTransient();
    expect(director.getSnapshot().cutIn).toBeNull();
  });

  it('事件联动触发攻击/受击/治疗/护盾瞬态姿态与轻/重震屏', () => {
    const director = createDirector();
    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:wood', label: '青木诀' });
    expect(director.getSnapshot().unitPoses['player:wood']).toBe('attack');
    director.dispatch({ type: 'DAMAGE', unitId: 'enemy:monster:1', value: 24 });
    expect(director.getSnapshot().unitPoses['enemy:monster:1']).toBe('hit');
    expect(director.getSnapshot().stageShake).toBe('light');
    director.dispatch({ type: 'CRIT', unitId: 'enemy:monster:1' });
    expect(director.getSnapshot().stageShake).toBe('heavy');
    director.dispatch({ type: 'HEAL', unitId: 'player:wood', value: 18 });
    expect(director.getSnapshot().unitPoses['player:wood']).toBe('heal');
    director.dispatch({ type: 'SHIELD_GAINED', unitId: 'player:wood', value: 12 });
    expect(director.getSnapshot().unitPoses['player:wood']).toBe('shield');
    director.resetTransient();
    expect(director.getSnapshot().unitPoses).toEqual({});
    expect(director.getSnapshot().stageShake).toBeNull();
  });

  it('MISS 飘字锚定 targetId，同宿主连续飘字具有错峰 stackIndex', () => {
    const director = createDirector();
    director.dispatch({ type: 'MISS', unitId: 'player:metal', targetId: 'enemy:fox:1' });
    const miss = director.getSnapshot().floats.find((item) => item.text === '闪避');
    expect(miss?.unitId).toBe('enemy:fox:1');
    director.dispatch({ type: 'DAMAGE', unitId: 'enemy:fox:1', value: 10 });
    director.dispatch({ type: 'DAMAGE', unitId: 'enemy:fox:1', value: 12 });
    const anchored = director.getSnapshot().floats.filter((item) => item.unitId === 'enemy:fox:1');
    expect(anchored.map((item) => item.stackIndex)).toEqual([0, 1, 2]);
  });

  it('补齐 SHIELD_BREAK / STATUS_TICK / FORCED_MOVE / DEATH_DOOR_SAVE 等事件飘字', () => {
    const director = createDirector();
    const cases = [
      { event: { type: 'SHIELD_BREAK' as const, unitId: 'p1' }, text: '破盾', tone: 'shield' },
      { event: { type: 'STATUS_TICK' as const, unitId: 'p1', label: 'burn', value: 9 }, text: '-9', tone: 'damage' },
      { event: { type: 'STATUS_TICK' as const, unitId: 'p1', label: 'regen', value: 7 }, text: '+7', tone: 'heal' },
      { event: { type: 'STATUS_TICK' as const, unitId: 'p1', label: 'stun' }, text: '眩晕', tone: 'info' },
      { event: { type: 'STATUS_TICK' as const, unitId: 'p1', label: '求道偏执·无法获盾' }, text: '求道偏执·无法获盾', tone: 'info' },
      { event: { type: 'FORCED_MOVE' as const, unitId: 'p1' }, text: '位移', tone: 'info' },
      { event: { type: 'POSITION_SWAP' as const, unitId: 'p1' }, text: '换位', tone: 'info' },
      { event: { type: 'DEATH_DOOR_SAVE' as const, unitId: 'p1', label: '回魂' }, text: '回魂', tone: 'heal' },
      { event: { type: 'BERSERK_CLEARED' as const, unitId: 'p1' }, text: '清醒', tone: 'heal' },
      { event: { type: 'CORRUPTION_CHAIN' as const, unitId: 'p1' }, text: '道心震荡', tone: 'dao' },
      { event: { type: 'BERSERK_CHAIN' as const, unitId: 'p1' }, text: '入魔连锁', tone: 'dao' },
    ];
    for (const { event, text, tone } of cases) {
      director.dispatch(event);
      const float = director.getSnapshot().floats.find((item) => item.text === text);
      expect(float).toBeDefined();
      expect(float!.tone).toBe(tone);
    }
  });

  it('OUTER_MANIFEST 覆盖 5 弟子全战斗姿态与 4 怪物三态，且全部为已实装 Key', () => {
    const elements: ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];
    const poses = ['idle', 'attack', 'hit', 'deaths_door', 'dead'] as const;
    const monsters = ['rotten_wood_puppet', 'heart_corrupt_crow', 'crimson_tail_fox', 'stone_smash_ape'] as const;
    for (const element of elements) {
      for (const pose of poses) {
        const key = `disciple.${element}.${pose}` as const;
        expect(OUTER_MANIFEST).toContain(key);
        expect(IMPLEMENTED_ASSET_KEYS).toContain(key);
      }
    }
    for (const monster of monsters) {
      for (const pose of ['idle', 'attack', 'hit'] as const) {
        const key = `monster.${monster}.${pose}` as const;
        expect(OUTER_MANIFEST).toContain(key);
        expect(IMPLEMENTED_ASSET_KEYS).toContain(key);
      }
    }
    for (const key of OUTER_MANIFEST) expect(IMPLEMENTED_ASSET_KEYS).toContain(key);
  });
});

describe('SPEC-013：双人出招/受击特写与水墨攻防回复特效', () => {
  it('攻击对决特写取 _attack/_hit 资产并按五行触发攻击与受击双特效', () => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => unitId === 'player:wood'
      ? { name: '青木弟子', element: 'wood', faction: 'player', originalFaction: 'player', sourceId: 'd_wood' }
      : { name: '腐木傀儡', element: 'none', faction: 'enemy', originalFaction: 'enemy', sourceId: 'monster_rotten_wood_puppet' });

    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:wood', label: '青木诀' });
    director.dispatch({ type: 'CRIT', unitId: 'enemy:monster_rotten_wood_puppet:1' });
    director.dispatch({ type: 'DAMAGE', unitId: 'enemy:monster_rotten_wood_puppet:1', value: 32 });
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('attack');
    expect(clash.attackerName).toBe('青木弟子');
    expect(clash.targetName).toBe('腐木傀儡');
    expect(clash.attackerArtKey).toBe('disciple.wood.attack');
    expect(clash.targetArtKey).toBe('monster.rotten_wood_puppet.hit');
    expect(clash.effectKind).toBe('vine_wood');
    expect(clash.damageText).toBe('-32');
    expect(clash.isCrit).toBe(true);
    expect(IMPLEMENTED_ASSET_KEYS).toContain(clash.attackerArtKey);
    expect(IMPLEMENTED_ASSET_KEYS).toContain(clash.targetArtKey!);

    const targetEffects = director.getSnapshot().unitEffects
      .filter((item) => item.unitId === 'enemy:monster_rotten_wood_puppet:1')
      .map((item) => item.kind);
    expect(targetEffects).toEqual(['vine_wood', 'impact_ring', 'crit_burst']);

    director.resetTransient();
    expect(director.getSnapshot().clash).toBeNull();
    expect(director.getSnapshot().unitEffects).toEqual([]);
  });

  it('友方援护特写触发莲纹/护盾/道心清辉特效并优先展示回复数值', () => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => ({
      name: unitId === 'player:water' ? '水灵' : '金锋',
      element: unitId === 'player:water' ? 'water' : 'metal',
      faction: 'player',
      originalFaction: 'player',
      sourceId: unitId,
    }));

    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:water', label: '清泉诀' });
    director.dispatch({ type: 'HEAL', unitId: 'player:metal', value: 18 });
    director.dispatch({ type: 'SHIELD_GAINED', unitId: 'player:metal', value: 12 });
    director.dispatch({ type: 'DAOHART_SHIFT', unitId: 'player:metal', value: 10 });
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('清泉诀');
    expect(clash.supportText).toBe('+18 气血');
    expect(clash.effectKind).toBe('heal_lotus');
    expect(clash.targetArtKey).toBe('disciple.metal.idle');
    const kinds = director.getSnapshot().unitEffects.map((item) => item.kind);
    expect(kinds).toEqual(['heal_lotus', 'shield_ward', 'dao_bless']);

    director.resetTransient();
    director.dispatch({ type: 'POTION_USED', unitId: 'player:metal', targetId: 'player:water', label: '护心丹' });
    director.dispatch({ type: 'SHIELD_GAINED', unitId: 'player:water', value: 15 });
    director.flushPendingBatch();
    const shieldClash = director.getSnapshot().clash!;
    expect(shieldClash.kind).toBe('support');
    expect(shieldClash.supportText).toBe('盾 +15');
    expect(shieldClash.effectKind).toBe('shield_ward');
  });

  it('破盾瞬间触发 shield_break，负向道心变化不触发清辉', () => {
    const director = createDirector();
    director.dispatch({ type: 'SHIELD_BREAK', unitId: 'enemy:monster:1' });
    director.dispatch({ type: 'DAOHART_SHIFT', unitId: 'player:fire', value: -20 });
    director.flushPendingBatch();
    expect(director.getSnapshot().unitEffects).toEqual([
      { id: expect.any(Number), unitId: 'enemy:monster:1', kind: 'shield_break' },
    ]);
    expect(director.getSnapshot().clash).toBeNull();

    director.dispatch({ type: 'DAOHART_SHIFT', unitId: 'player:fire', value: 15 });
    director.flushPendingBatch();
    expect(director.getSnapshot().unitEffects.map((item) => item.kind)).toContain('dao_bless');
  });

  it('dispatch 同帧事件自动入微任务批队列结算特写', async () => {
    const director = createDirector();
    director.setUnitMetaResolver(() => ({
      name: '赤炎弟子', element: 'fire', faction: 'player', originalFaction: 'player', sourceId: 'd_fire',
    }));
    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:fire', label: '离火诀' });
    director.dispatch({ type: 'DAMAGE', unitId: 'enemy:monster:1', value: 24 });
    expect(director.getSnapshot().clash).toBeNull();
    await Promise.resolve();
    expect(director.getSnapshot().clash?.effectKind).toBe('flame_fire');
    expect(director.getSnapshot().clash?.damageText).toBe('-24');
  });
});

describe('SPEC-016：AOE 全受击单位同屏特写', () => {
  const mkStats = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
    maxHp: 500, atk: 30, critRate: 0, hitRate: 100, evasion: 0, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7,
    ...overrides,
  });

  const mkUnit = (unitId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit => ({
    unitId, sourceId: unitId, faction, originalFaction: faction, position,
    element: 'fire', spiritRootValue: 50, hp: 500, maxHp: 500, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {},
    daoHeart: 0, lockedEnlightenmentId: null, hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false, scarecrowUsedInRun: false, statuses: [], ...overrides,
  });

  const mkState = (units: CombatUnit[], stats: Record<string, ComputedStats> = {}): CombatState => ({
    units, round: 1, activeUnitId: units[0]?.unitId ?? null, turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0, outcome: 'ongoing', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
    stats: Object.fromEntries(units.map((unit) => [unit.unitId, stats[unit.unitId] ?? mkStats()])),
    treasureByDisciple: {}, skillLevelsByUnit: {},
  });

  const monsterNames: Record<string, string> = {
    rotten_wood_puppet: '腐木傀儡',
    heart_corrupt_crow: '蚀心鸦',
    crimson_tail_fox: '赤尾狐',
    stone_smash_ape: '碎石魔猿',
  };

  const setupDirector = (): VfxDirector => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => {
      const body = unitId.replace(/^(player|enemy):/, '').replace(/:\d+$/, '');
      if (unitId.startsWith('enemy:')) {
        return { name: monsterNames[body] ?? body, element: 'none', faction: 'enemy', originalFaction: 'enemy', sourceId: body };
      }
      return { name: `弟子_${body}`, element: body as ElementType, faction: 'player', originalFaction: 'player', sourceId: body };
    });
    return director;
  };

  it('4 敌 AOE 焚天煮海生成 4 个 clash.targets，各自携带独立伤害与受击立绘', () => {
    const director = setupDirector();
    const caster = mkUnit('player:fire', 'player', 3, { element: 'fire' });
    const enemyIds = [
      'enemy:monster_rotten_wood_puppet:1',
      'enemy:monster_heart_corrupt_crow:2',
      'enemy:monster_crimson_tail_fox:3',
      'enemy:monster_stone_smash_ape:4',
    ];
    const enemies = enemyIds.map((id, index) => mkUnit(id, 'enemy', (index + 1) as 1 | 2 | 3 | 4));
    const result = executeSkill(mkState([caster, ...enemies]), caster.unitId, 'skill_fire_6', [], 11);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('attack');
    expect(clash.skillName).toBe('焚天煮海');
    expect(clash.targets).toHaveLength(4);
    expect(clash.targetId).toBe(clash.targets![0].unitId);
    expect(clash.targetName).toBe(clash.targets![0].name);
    expect(clash.targetArtKey).toBe(clash.targets![0].artKey);
    expect(clash.targets!.map((target) => target.unitId)).toEqual(enemyIds);
    for (const target of clash.targets!) {
      expect(target.valueText).toMatch(/^-\d+$/);
      expect(target.artKey).toBe(`monster.${target.unitId.replace(/^enemy:monster_/, '').replace(/:\d+$/, '')}.hit`);
      expect(IMPLEMENTED_ASSET_KEYS).toContain(target.artKey);
      expect(target.missed).toBeUndefined();
    }
    const total = clash.targets!.reduce((sum, target) => sum + Math.abs(Number(target.valueText!.slice(1))), 0);
    expect(clash.damageText).toBe(`-${total}`);
  });

  it('混合命中+闪避 AOE 同时展示受击与 missed: true 单位，全部闪避时 damageText 为闪避', () => {
    const director = setupDirector();
    const caster = mkUnit('player:fire', 'player', 1, { element: 'fire' });
    const e1 = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1);
    const e2 = mkUnit('enemy:monster_crimson_tail_fox:2', 'enemy', 2);
    const mixedStats = {
      [e1.unitId]: mkStats({ evasion: 100 }),
      [e2.unitId]: mkStats({ evasion: 0 }),
    };
    const mixed = executeSkill(mkState([caster, e1, e2], mixedStats), caster.unitId, 'skill_fire_2', [], 2);
    for (const event of mixed.events) director.dispatch(event);
    director.flushPendingBatch();
    const targets = director.getSnapshot().clash!.targets!;
    expect(targets).toHaveLength(2);
    expect(targets.find((target) => target.unitId === e1.unitId)).toMatchObject({
      missed: true, valueText: '闪避', artKey: 'monster.rotten_wood_puppet.idle',
    });
    expect(targets.find((target) => target.unitId === e2.unitId)?.valueText).toMatch(/^-\d+$/);
    expect(targets.find((target) => target.unitId === e2.unitId)?.missed).toBeUndefined();

    director.resetTransient();
    const allMissStats = {
      [e1.unitId]: mkStats({ evasion: 100 }),
      [e2.unitId]: mkStats({ evasion: 100 }),
    };
    const allMiss = executeSkill(mkState([caster, e1, e2], allMissStats), caster.unitId, 'skill_fire_2', [], 2);
    for (const event of allMiss.events) director.dispatch(event);
    director.flushPendingBatch();
    const missClash = director.getSnapshot().clash!;
    expect(missClash.damageText).toBe('闪避');
    expect(missClash.targets).toHaveLength(2);
    expect(missClash.targets!.every((target) => target.missed === true && target.valueText === '闪避')).toBe(true);
  });

  it('4 友群体治疗天河倒灌生成 4 个受援 clash.targets 并各自携带回复值', () => {
    const director = setupDirector();
    const allies = ([1, 2, 3, 4] as const).map((position) =>
      mkUnit(`player:${(['metal', 'wood', 'water', 'earth'] as ElementType[])[position - 1]}`, 'player', position, {
        element: (['metal', 'wood', 'water', 'earth'] as ElementType[])[position - 1], hp: 200,
      }),
    );
    const result = executeSkill(mkState([...allies, mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1)]), allies[2].unitId, 'skill_water_6', [], 14);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('天河倒灌');
    expect(clash.targets).toHaveLength(4);
    expect(clash.targets!.map((target) => target.unitId)).toEqual(allies.map((unit) => unit.unitId));
    for (const target of clash.targets!) {
      expect(target.valueText).toMatch(/^\+\d+ 气血$/);
      expect(target.artKey).toBe(`disciple.${target.unitId.replace('player:', '')}.idle`);
      expect(IMPLEMENTED_ASSET_KEYS).toContain(target.artKey);
    }
    expect(clash.targetId).toBe(clash.targets![0].unitId);
    expect(clash.targetArtKey).toBe(clash.targets![0].artKey);
  });
});

describe('SPEC-019：友方纯增益技能专属特写与增益角标', () => {
  const mkStats = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
    maxHp: 500, atk: 30, critRate: 0, hitRate: 100, evasion: 0, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7,
    ...overrides,
  });

  const mkUnit = (unitId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit => ({
    unitId, sourceId: unitId, faction, originalFaction: faction, position,
    element: 'fire', spiritRootValue: 50, hp: 500, maxHp: 500, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {},
    daoHeart: 0, lockedEnlightenmentId: null, hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false, scarecrowUsedInRun: false, statuses: [], ...overrides,
  });

  const mkState = (units: CombatUnit[]): CombatState => ({
    units, round: 1, activeUnitId: units[0]?.unitId ?? null, turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0, outcome: 'ongoing', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
    stats: Object.fromEntries(units.map((unit) => [unit.unitId, mkStats()])),
    treasureByDisciple: {}, skillLevelsByUnit: {},
  });

  const monsterNames: Record<string, string> = {
    rotten_wood_puppet: '腐木傀儡',
    heart_corrupt_crow: '蚀心妖鸦',
    crimson_tail_fox: '赤尾炎狐',
    stone_smash_ape: '碎石魔猿',
  };

  const setupDirector = (): VfxDirector => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => {
      const body = unitId.replace(/^(player|enemy):/, '').replace(/:\d+$/, '');
      if (unitId.startsWith('enemy:')) {
        return { name: monsterNames[body] ?? body, element: 'none', faction: 'enemy', originalFaction: 'enemy', sourceId: body };
      }
      return { name: `弟子_${body}`, element: body as ElementType, faction: 'player', originalFaction: 'player', sourceId: body };
    });
    return director;
  };

  it('激流涌动（纯 crit_up 单体友方增益）触发 kind: support 并以受增益友方为 target', () => {
    const director = setupDirector();
    const ally = mkUnit('player:metal', 'player', 1, { element: 'metal' });
    const caster = mkUnit('player:water', 'player', 3, { element: 'water' });
    const result = executeSkill(mkState([ally, caster]), caster.unitId, 'skill_water_3', [ally.unitId], 3);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('激流涌动');
    expect(clash.attackerId).toBe(caster.unitId);
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].unitId).toBe(ally.unitId);
    expect(clash.targets![0].valueText).toBe('锐意');
    expect(clash.targets![0].artKey).toBe('disciple.metal.idle');
    expect(clash.targetId).toBe(ally.unitId);
    expect(clash.targetArtKey).toBe('disciple.metal.idle');
    expect(clash.supportText).toBe('锐意');
  });

  it('枯木逢春（全体 regen + cleanse）生成 4 个受增益 targets，被净化单位角标含净化', () => {
    const director = setupDirector();
    const allies = ([1, 2, 3, 4] as const).map((position) => {
      const element = (['wood', 'metal', 'water', 'earth'] as ElementType[])[position - 1];
      return mkUnit(`player:${element}`, 'player', position, { element });
    });
    allies[1] = {
      ...allies[1],
      statuses: [{ id: 'burn:player:metal:x', kind: 'burn', remainingTurns: 2, potency: 8 }],
    };
    const result = executeSkill(mkState(allies), allies[0].unitId, 'skill_wood_5', [], 6);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('枯木逢春');
    expect(clash.targets).toHaveLength(4);
    expect(clash.targets!.map((target) => target.unitId)).toEqual(allies.map((unit) => unit.unitId));
    expect(clash.targets![0].valueText).toBe('回春');
    expect(clash.targets![1].valueText).toContain('回春');
    expect(clash.targets![1].valueText).toContain('净化');
    expect(clash.targets![2].valueText).toBe('回春');
    expect(clash.targets![3].valueText).toBe('回春');
    expect(clash.supportText).toContain('回春');
    expect(clash.supportText).toContain('净化');
    for (const target of clash.targets!) {
      expect(target.artKey).toBe(`disciple.${target.unitId.replace('player:', '')}.idle`);
    }
  });

  it('沧澜神谕（全体 crit_up + 灵气 +1）为施术者与队友分别生成增益角标', () => {
    const director = setupDirector();
    const allies = ([1, 2, 3, 4] as const).map((position) => {
      const element = (['metal', 'wood', 'fire', 'water'] as ElementType[])[position - 1];
      return mkUnit(`player:${element}`, 'player', position, { element });
    });
    const caster = allies[3];
    const result = executeSkill(mkState(allies), caster.unitId, 'skill_water_5', [], 8);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('沧澜神谕');
    expect(clash.targets).toHaveLength(4);
    const byId = new Map(clash.targets!.map((target) => [target.unitId, target]));
    expect(byId.get(caster.unitId)!.valueText).toBe('锐意');
    for (const ally of allies.slice(0, 3)) {
      expect(byId.get(ally.unitId)!.valueText).toBe('锐意 · 灵气 +1');
    }
    expect(clash.supportText).toBe('锐意 · 灵气 +1');
  });

  it('敌方「古皮凝甲」自我护盾进入 support 时仅生成该受增益敌方为 target', () => {
    const director = setupDirector();
    const enemy = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const player = mkUnit('player:metal', 'player', 1, { element: 'metal' });
    const skill = monsterSkillById('monster_rotten_wood_puppet', 'monster_skill_bark_skin')!;
    const result = executeMonsterSkill(mkState([enemy, player]), enemy.unitId, skill, enemy.unitId, 4);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('古皮凝甲');
    expect(clash.attackerId).toBe(enemy.unitId);
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].unitId).toBe(enemy.unitId);
    expect(clash.targets![0].artKey).toBe('monster.rotten_wood_puppet.idle');
    expect(clash.targets![0].valueText).toMatch(/^盾 \+\d+$/);
    expect(clash.supportText).toBe(clash.targets![0].valueText);
    expect(clash.effectKind).toBe('shield_ward');
  });

  it('净厄丹（purge 丹药）触发 support 特写并展示净化角标', () => {
    const director = setupDirector();
    const target = mkUnit('player:metal', 'player', 1, {
      element: 'metal',
      statuses: [{ id: 'burn:player:metal:x', kind: 'burn', remainingTurns: 2, potency: 8 }],
    });
    const caster = mkUnit('player:water', 'player', 2, { element: 'water' });
    const result = executePotion(mkState([target, caster]), caster.unitId, 'potion_purge', target.unitId, 5);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('净厄丹');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].unitId).toBe(target.unitId);
    expect(clash.targets![0].valueText).toBe('净化');
  });
});
describe('SPEC-020：道心三态全幅特写与魔化特写标记', () => {
  it('showCutIn 三态默认标签为 通明 / 蒙尘 / 破碎', () => {
    const director = createDirector();
    director.showCutIn('enlightened', 'player:metal');
    expect(director.getSnapshot().cutIn?.label).toBe('通明');
    director.showCutIn('dusty', 'player:wood');
    expect(director.getSnapshot().cutIn?.label).toBe('蒙尘');
    director.showCutIn('broken', 'player:fire');
    expect(director.getSnapshot().cutIn?.label).toBe('破碎');
  });

  it('队列按 (unitId, kind) 去重，魔化阶段+转阵营不重复，不同单位/阶段依次播放', () => {
    vi.useFakeTimers();
    try {
      const director = createDirector();
      director.dispatch({ type: 'DAOHART_PHASE_SHIFT', unitId: 'player:metal', label: 'broken' });
      director.dispatch({ type: 'BERSERK_CONVERTED', data: { unitIds: ['player:metal'] } });
      expect(director.getSnapshot().cutIn?.kind).toBe('broken');
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:metal');
      expect(director.getSnapshot().cutIn?.label).toBe('破碎');
      expect(director.hasActiveCutIn()).toBe(true);

      director.dispatch({ type: 'DAOHART_PHASE_SHIFT', unitId: 'player:wood', label: 'dusty' });
      director.dispatch({ type: 'DAOHART_PHASE_SHIFT', unitId: 'player:fire', label: 'enlightened' });
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:metal');

      vi.advanceTimersByTime(2200);
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:metal');
      vi.advanceTimersByTime(600);
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:wood');
      expect(director.getSnapshot().cutIn?.kind).toBe('dusty');
      expect(director.getSnapshot().cutIn?.label).toBe('蒙尘');

      vi.advanceTimersByTime(2800);
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:fire');
      expect(director.getSnapshot().cutIn?.label).toBe('通明');

      vi.advanceTimersByTime(2800);
      expect(director.getSnapshot().cutIn).toBeNull();
      expect(director.hasActiveCutIn()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('魔化弟子出招与受击时 ActionClashState 正确标记 attackerBerserk / targetBerserk', () => {
    const director = createDirector();
    const metaOf = (unitId: string) => {
      if (unitId === 'enemy:d_fire:1') {
        return { name: '魔化赤炎弟子', element: 'fire' as ElementType, faction: 'enemy' as const, originalFaction: 'player' as const, sourceId: 'd_fire' };
      }
      if (unitId === 'player:p1') {
        return { name: '金锋弟子', element: 'metal' as ElementType, faction: 'player' as const, originalFaction: 'player' as const, sourceId: 'd_metal' };
      }
      return { name: '魔化赤炎弟子', element: 'fire' as ElementType, faction: 'enemy' as const, originalFaction: 'player' as const, sourceId: 'd_fire' };
    };
    director.setUnitMetaResolver(metaOf);

    // 魔化弟子作为攻方
    director.dispatch({ type: 'SKILL_CAST', unitId: 'enemy:d_fire:1', label: '赤焰诀' });
    director.dispatch({ type: 'DAMAGE', unitId: 'player:p1', value: 18 });
    director.flushPendingBatch();
    const attackClash = director.getSnapshot().clash!;
    expect(attackClash.kind).toBe('attack');
    expect(attackClash.attackerBerserk).toBe(true);
    expect(attackClash.targetBerserk).toBeUndefined();
    expect(attackClash.attackerArtKey).toBe('disciple.fire.attack');
    expect(attackClash.targets?.[0].berserk).toBeUndefined();

    // 魔化弟子作为受击方
    director.resetTransient();
    director.setUnitMetaResolver(metaOf);
    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:p1', label: '庚金剑气' });
    director.dispatch({ type: 'DAMAGE', unitId: 'enemy:d_fire:1', value: 21 });
    director.flushPendingBatch();
    const hitClash = director.getSnapshot().clash!;
    expect(hitClash.kind).toBe('attack');
    expect(hitClash.attackerBerserk).toBeUndefined();
    expect(hitClash.targetBerserk).toBe(true);
    expect(hitClash.targets?.[0].unitId).toBe('enemy:d_fire:1');
    expect(hitClash.targets?.[0].berserk).toBe(true);
  });
});


describe('SPEC-021：延长攻击特写、丰富攻受特效与状态图标', () => {
  const mkStats = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
    maxHp: 500, atk: 30, critRate: 0, hitRate: 100, evasion: 0, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7,
    ...overrides,
  });

  const mkUnit = (unitId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit => ({
    unitId, sourceId: unitId, faction, originalFaction: faction, position,
    element: 'wood', spiritRootValue: 50, hp: 500, maxHp: 500, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {},
    daoHeart: 0, lockedEnlightenmentId: null, hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false, scarecrowUsedInRun: false, statuses: [], ...overrides,
  });

  const mkState = (units: CombatUnit[], stats: Record<string, ComputedStats> = {}): CombatState => ({
    units, round: 1, activeUnitId: units[0]?.unitId ?? null, turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0, outcome: 'ongoing', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
    stats: Object.fromEntries(units.map((unit) => [unit.unitId, stats[unit.unitId] ?? mkStats()])),
    treasureByDisciple: {}, skillLevelsByUnit: {},
  });

  const setupDirector = (): VfxDirector => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => {
      if (unitId.startsWith('enemy:')) {
        return { name: '腐木傀儡', element: 'none', faction: 'enemy', originalFaction: 'enemy', sourceId: 'monster_rotten_wood_puppet' };
      }
      return { name: '青木弟子', element: 'wood', faction: 'player', originalFaction: 'player', sourceId: 'd_wood' };
    });
    return director;
  };

  it('攻击特写联动 cast_aura（攻击方）、impact_ring + hit_burst（命中）、evade_whoosh（闪避）与 debuff_hex（负面状态）', () => {
    const director = setupDirector();
    const attacker = 'player:wood';
    const hitTarget = 'enemy:monster_rotten_wood_puppet:1';
    const missTarget = 'enemy:monster_rotten_wood_puppet:2';
    director.dispatch({ type: 'SKILL_CAST', unitId: attacker, label: '青藤鞭' });
    director.dispatch({ type: 'DAMAGE', unitId: hitTarget, value: 22 });
    director.dispatch({ type: 'STATUS_APPLIED', unitId: hitTarget, label: 'slow' });
    director.dispatch({ type: 'MISS', unitId: attacker, targetId: missTarget });
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('attack');
    const effectsOf = (unitId: string) => director.getSnapshot().unitEffects
      .filter((item) => item.unitId === unitId)
      .map((item) => item.kind);
    expect(effectsOf(attacker)).toEqual(['cast_aura']);
    expect(effectsOf(hitTarget)).toEqual(['vine_wood', 'impact_ring', 'hit_burst', 'debuff_hex']);
    expect(effectsOf(missTarget)).toEqual(['evade_whoosh']);

    const hitEntry = clash.targets!.find((target) => target.unitId === hitTarget)!;
    const missEntry = clash.targets!.find((target) => target.unitId === missTarget)!;
    expect(hitEntry.debuffed).toBe(true);
    expect(hitEntry.missed).toBeUndefined();
    expect(missEntry.missed).toBe(true);
    expect(missEntry.debuffed).toBeUndefined();
  });

  it('暴击命中时联动 crit_burst；附带灼烧/易伤的技能仍走 attack 分支并标记 debuffed', () => {
    const director = setupDirector();
    const caster = mkUnit('player:fire', 'player', 2, { element: 'fire' });
    const enemy = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1);
    const result = executeSkill(
      mkState([caster, enemy], { [enemy.unitId]: mkStats({ evasion: 0 }) }),
      caster.unitId,
      'skill_fire_1',
      [enemy.unitId],
      1,
    );
    expect(result.events.some((event) => event.type === 'STATUS_APPLIED' && event.label === 'burn' && event.unitId === enemy.unitId)).toBe(true);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('attack');
    expect(clash.targets![0].debuffed).toBe(true);
    const targetKinds = director.getSnapshot().unitEffects
      .filter((item) => item.unitId === enemy.unitId)
      .map((item) => item.kind);
    expect(targetKinds).toContain('impact_ring');
    expect(targetKinds).toContain(clash.isCrit ? 'crit_burst' : 'hit_burst');
    expect(targetKinds).toContain('debuff_hex');
  });

  it('无伤害纯负面控制技不误判为友方增益特写，仅触发目标 debuff_hex', () => {
    const director = setupDirector();
    const target = 'enemy:monster_rotten_wood_puppet:1';
    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:wood', label: '定身符' });
    director.dispatch({ type: 'STATUS_APPLIED', unitId: target, label: 'root' });
    director.flushPendingBatch();

    expect(director.getSnapshot().clash).toBeNull();
    expect(director.getSnapshot().unitEffects.map((item) => `${item.unitId}:${item.kind}`)).toEqual([`${target}:debuff_hex`]);
  });

  it('攻击特写持续 1050ms（暴击 1300ms），援护特写 950ms', () => {
    vi.useFakeTimers();
    try {
      const attackDirector = setupDirector();
      attackDirector.dispatch({ type: 'SKILL_CAST', unitId: 'player:wood', label: '青藤鞭' });
      attackDirector.dispatch({ type: 'DAMAGE', unitId: 'enemy:monster_rotten_wood_puppet:1', value: 12 });
      attackDirector.flushPendingBatch();
      expect(attackDirector.getSnapshot().clash).not.toBeNull();
      vi.advanceTimersByTime(1000);
      expect(attackDirector.getSnapshot().clash).not.toBeNull();
      vi.advanceTimersByTime(60);
      expect(attackDirector.getSnapshot().clash).toBeNull();

      const critDirector = setupDirector();
      critDirector.dispatch({ type: 'SKILL_CAST', unitId: 'player:wood', label: '青藤鞭' });
      critDirector.dispatch({ type: 'CRIT', unitId: 'player:wood' });
      critDirector.dispatch({ type: 'DAMAGE', unitId: 'enemy:monster_rotten_wood_puppet:1', value: 24 });
      critDirector.flushPendingBatch();
      expect(critDirector.getSnapshot().clash?.isCrit).toBe(true);
      vi.advanceTimersByTime(1250);
      expect(critDirector.getSnapshot().clash).not.toBeNull();
      vi.advanceTimersByTime(60);
      expect(critDirector.getSnapshot().clash).toBeNull();

      const supportDirector = setupDirector();
      supportDirector.dispatch({ type: 'SKILL_CAST', unitId: 'player:wood', label: '回春术' });
      supportDirector.dispatch({ type: 'HEAL', unitId: 'player:wood', value: 15 });
      supportDirector.flushPendingBatch();
      expect(supportDirector.getSnapshot().clash).not.toBeNull();
      vi.advanceTimersByTime(1100);
      expect(supportDirector.getSnapshot().clash).not.toBeNull();
      vi.advanceTimersByTime(60);
      expect(supportDirector.getSnapshot().clash).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('敌方攻击命中玩家弟子造成掉血与掉道心时，target 记录 valueText 与 daoHeartText', () => {
    const director = setupDirector();
    director.dispatch({ type: 'SKILL_CAST', unitId: 'enemy:monster_rotten_wood_puppet:1', label: '浊爪蚀心' });
    director.dispatch({ type: 'DAMAGE', unitId: 'player:wood', value: 18 });
    director.dispatch({ type: 'DAOHART_SHIFT', unitId: 'player:wood', value: -12 });
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('attack');
    expect(clash.targets?.[0].unitId).toBe('player:wood');
    expect(clash.targets?.[0].valueText).toBe('-18');
    expect(clash.targets?.[0].daoHeartText).toBe('道心 -12');
  });

  it('STATUS_ICON_KINDS 与 STATUS_DESC 完整覆盖全部 20 种 StatusInstance.kind，无缺失键', () => {
    const allKinds = [
      'burn', 'regen', 'slow', 'root', 'stun', 'stun_resist', 'resist_down', 'resist_up',
      'atk_down', 'atk_up', 'hit_up', 'crit_up', 'evasion_up', 'evasion_down',
      'damage_taken_up', 'taunt', 'guard', 'pierce', 'shield_thorns', 'next_damage_up',
    ] as const;
    expect(allKinds).toHaveLength(20);
    expect(STATUS_ICON_KINDS).toHaveLength(20);
    expect(new Set(STATUS_ICON_KINDS).size).toBe(20);
    for (const kind of allKinds) {
      expect(STATUS_ICON_KINDS).toContain(kind);
      expect(typeof STATUS_DESC[kind]).toBe('string');
      expect(STATUS_DESC[kind].length).toBeGreaterThan(0);
      const icon = StatusIcon({ kind, size: 14 });
      expect(icon.props.viewBox).toBe('0 0 16 16');
      expect(icon.props.width).toBe(14);
      expect(icon.props.height).toBe(14);
    }
    expect(Object.keys(STATUS_DESC)).toHaveLength(20);
  });
});

describe('SPEC-022：自身/友方增益专属特写、buff_surge 增幅特效与状态图标胶囊', () => {
  const mkStats = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
    maxHp: 500, atk: 30, critRate: 0, hitRate: 100, evasion: 0, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7,
    ...overrides,
  });

  const mkUnit = (unitId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit => ({
    unitId, sourceId: unitId, faction, originalFaction: faction, position,
    element: 'metal', spiritRootValue: 50, hp: 500, maxHp: 500, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {},
    daoHeart: 0, lockedEnlightenmentId: null, hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false, scarecrowUsedInRun: false, statuses: [], ...overrides,
  });

  const mkState = (units: CombatUnit[]): CombatState => ({
    units, round: 1, activeUnitId: units[0]?.unitId ?? null, turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0, outcome: 'ongoing', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
    stats: Object.fromEntries(units.map((unit) => [unit.unitId, mkStats()])),
    treasureByDisciple: {}, skillLevelsByUnit: {},
  });

  const setupDirector = (): VfxDirector => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => {
      const body = unitId.replace(/^(player|enemy):/, '').replace(/:\d+$/, '');
      return { name: `弟子_${body}`, element: body as ElementType, faction: 'player', originalFaction: 'player', sourceId: body };
    });
    return director;
  };

  it('锋芒毕露（自身 crit_up + pierce）触发 support/buff_surge 特写、状态胶囊与舞台 buff_surge 特效姿态', () => {
    const director = setupDirector();
    const caster = mkUnit('player:metal', 'player', 1, { element: 'metal' });
    const result = executeSkill(mkState([caster]), caster.unitId, 'skill_metal_4', [], 5);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('锋芒毕露');
    expect(clash.effectKind).toBe('buff_surge');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].statusKinds).toEqual(['crit_up', 'pierce']);
    expect(clash.supportStatusKinds).toEqual(['crit_up', 'pierce']);
    const effects = director.getSnapshot().unitEffects;
    expect(effects.some((item) => item.unitId === caster.unitId && item.kind === 'buff_surge')).toBe(true);
    expect(director.getSnapshot().unitPoses[caster.unitId]).toBe('heal');
  });

  it('回春术（友方 regen）触发 support/heal_lotus 特写并携带 regen 状态', () => {
    const director = setupDirector();
    const caster = mkUnit('player:wood', 'player', 2, { element: 'wood' });
    const ally = mkUnit('player:water', 'player', 1, { element: 'water', hp: 300 });
    const result = executeSkill(mkState([ally, caster]), caster.unitId, 'skill_wood_2', [ally.unitId], 2);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('回春术');
    expect(clash.effectKind).toBe('heal_lotus');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].unitId).toBe(ally.unitId);
    expect(clash.targets![0].statusKinds).toContain('regen');
    expect(director.getSnapshot().unitEffects
      .filter((item) => item.unitId === ally.unitId)
      .map((item) => item.kind)).toEqual(expect.arrayContaining(['buff_surge', 'heal_lotus']));
  });

  it('不动如山（自身 taunt + resist_up，已移除护盾）仍触发 shield_ward 并保留状态列表', () => {
    const director = setupDirector();
    const caster = mkUnit('player:earth', 'player', 1, { element: 'earth' });
    const result = executeSkill(mkState([caster]), caster.unitId, 'skill_earth_2', [], 4);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('不动如山');
    expect(clash.effectKind).toBe('shield_ward');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].valueText).not.toMatch(/^盾 \+\d+$/);
    expect(clash.targets![0].statusKinds).toHaveLength(2);
    expect(clash.targets![0].statusKinds).toEqual(expect.arrayContaining(['taunt', 'resist_up']));
    expect(clash.supportText).not.toMatch(/^盾 \+\d+$/);
    expect(clash.supportText).toContain('嘲讽');
    expect(clash.supportText).toContain('全抗↑');
    expect(director.getSnapshot().unitPoses[caster.unitId]).toBe('shield');
  });

  it('铜墙铁壁（self_advance + guard + shield）保留 盾 +N 数值与 guard 状态展示', () => {
    const director = setupDirector();
    const caster = mkUnit('player:earth', 'player', 1, { element: 'earth' });
    const result = executeSkill(mkState([caster]), caster.unitId, 'skill_earth_5', [], 5);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('铜墙铁壁');
    expect(clash.effectKind).toBe('shield_ward');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].valueText).toMatch(/^盾 \+\d+$/);
    expect(clash.targets![0].statusKinds).toContain('guard');
    expect(clash.supportText).toMatch(/^盾 \+\d+$/);
  });

  it('沧澜神谕（全队 crit_up + 灵气）触发多目标 support，全部存活友方均携带 crit_up 状态', () => {
    const director = setupDirector();
    const elements: ElementType[] = ['metal', 'wood', 'fire', 'water'];
    const allies = elements.map((element, index) =>
      mkUnit(`player:${element}`, 'player', (index + 1) as 1 | 2 | 3 | 4, { element }));
    const caster = allies[3];
    const result = executeSkill(mkState(allies), caster.unitId, 'skill_water_5', [], 8);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('沧澜神谕');
    expect(clash.effectKind).toBe('buff_surge');
    expect(clash.targets).toHaveLength(4);
    for (const ally of allies) {
      const entry = clash.targets!.find((target) => target.unitId === ally.unitId)!;
      expect(entry.statusKinds).toEqual(['crit_up']);
    }
    expect(clash.supportStatusKinds).toEqual(['crit_up']);
  });

  it('援护特写持续 1150ms：1100ms 仍存活，1160ms 后清除', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      director.dispatch({ type: 'SKILL_CAST', unitId: 'player:metal', label: '锋芒毕露' });
      director.dispatch({ type: 'STATUS_APPLIED', unitId: 'player:metal', label: 'crit_up' });
      director.dispatch({ type: 'STATUS_APPLIED', unitId: 'player:metal', label: 'pierce' });
      director.flushPendingBatch();
      expect(director.getSnapshot().clash).not.toBeNull();
      vi.advanceTimersByTime(1100);
      expect(director.getSnapshot().clash).not.toBeNull();
      vi.advanceTimersByTime(60);
      expect(director.getSnapshot().clash).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('SPEC-031：迷障 5 档氛围解析与漂浮灵尘', () => {
  it('5 档边界点返回精确 tierId / intensity / moteCount', () => {
    const cases: { miasma: number; tierId: string; intensity: number; moteCount: number }[] = [
      { miasma: 0, tierId: 'clear', intensity: 0, moteCount: 0 },
      { miasma: 20, tierId: 'clear', intensity: 0, moteCount: 0 },
      { miasma: 21, tierId: 'mist', intensity: 0.25, moteCount: 0 },
      { miasma: 45, tierId: 'mist', intensity: 0.25, moteCount: 0 },
      { miasma: 46, tierId: 'dense', intensity: 0.55, moteCount: 8 },
      { miasma: 70, tierId: 'dense', intensity: 0.55, moteCount: 8 },
      { miasma: 71, tierId: 'corrupt', intensity: 0.8, moteCount: 14 },
      { miasma: 90, tierId: 'corrupt', intensity: 0.8, moteCount: 14 },
      { miasma: 91, tierId: 'abyssal', intensity: 1, moteCount: 22 },
      { miasma: 100, tierId: 'abyssal', intensity: 1, moteCount: 22 },
    ];
    let prevIntensity = -1;
    let prevMotes = -1;
    for (const item of cases) {
      const atmosphere = resolveMiasmaAtmosphere(item.miasma);
      expect(atmosphere.tierId).toBe(item.tierId);
      expect(atmosphere.intensity).toBe(item.intensity);
      expect(atmosphere.moteCount).toBe(item.moteCount);
      expect(miasmaMoteCount(item.miasma)).toBe(item.moteCount);
      expect(atmosphere.intensity).toBeGreaterThanOrEqual(prevIntensity);
      expect(atmosphere.moteCount).toBeGreaterThanOrEqual(prevMotes);
      prevIntensity = atmosphere.intensity;
      prevMotes = atmosphere.moteCount;
    }
  });

  it('越界迷障值安全钳制到边界档位', () => {
    expect(resolveMiasmaAtmosphere(-50)).toEqual({ tierId: 'clear', moteCount: 0, intensity: 0 });
    expect(resolveMiasmaAtmosphere(999)).toEqual({ tierId: 'abyssal', moteCount: 22, intensity: 1 });
  });
});

describe('PixiJS 水墨特效预设与轨迹采样', () => {
  const allKinds: CombatEffectKind[] = [
    'slash_metal', 'vine_wood', 'tide_water', 'flame_fire', 'quake_earth', 'claw_dark',
    'cast_aura', 'impact_ring', 'evade_whoosh', 'debuff_hex',
    'hit_burst', 'crit_burst', 'shield_break',
    'heal_lotus', 'shield_ward', 'dao_bless', 'buff_surge',
  ];

  it('INK_EFFECT_PRESETS 完整覆盖全部 17 种 CombatEffectKind 且色彩与时长合法', () => {
    expect(Object.keys(INK_EFFECT_PRESETS)).toHaveLength(17);
    for (const kind of allKinds) {
      const preset = INK_EFFECT_PRESETS[kind];
      expect(preset).toBeDefined();
      expect(preset.kind).toBe(kind);
      expect(preset.durationMs).toBeGreaterThanOrEqual(500);
      expect(preset.dissolveStartRatio).toBeGreaterThan(0.2);
      expect(preset.dissolveStartRatio).toBeLessThan(0.9);
      expect(preset.dissolveEdgeRgb).toHaveLength(3);
      for (const ch of preset.dissolveEdgeRgb) {
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(1);
      }
    }
  });

  it('sampleQuadraticArc 与 sampleSerpentArc 生成首尾对齐的平滑轨迹点', () => {
    const from = { x: 100, y: 200 };
    const to = { x: 400, y: 180 };
    const arc = sampleQuadraticArc(from, to, -80, 16);
    expect(arc).toHaveLength(16);
    expect(arc[0]).toEqual(from);
    expect(arc[arc.length - 1].x).toBeCloseTo(to.x, 4);
    expect(arc[arc.length - 1].y).toBeCloseTo(to.y, 4);
    expect(arc[8].y).toBeLessThan(190);

    const serpent = sampleSerpentArc(from, to, 50, 20);
    expect(serpent).toHaveLength(20);
    expect(serpent[0].x).toBeCloseTo(from.x, 4);
    expect(serpent[serpent.length - 1].x).toBeCloseTo(to.x, 4);
  });

  it('computeDissolveProgress 在溶解起点前为 0，随后单调升至 1', () => {
    expect(computeDissolveProgress(100, 1000, 0.4)).toBe(0);
    expect(computeDissolveProgress(400, 1000, 0.4)).toBe(0);
    expect(computeDissolveProgress(700, 1000, 0.4)).toBeCloseTo(0.5, 4);
    expect(computeDissolveProgress(1200, 1000, 0.4)).toBe(1);
  });

  it('resolveSkillArchetype 按技能名与五行精确分派专属视觉编排（含狐火弹等怪物元素技）', () => {
    expect(resolveSkillArchetype('slash_metal', '庚金剑气')).toBe('metal_crescent');
    expect(resolveSkillArchetype('slash_metal', '飞剑穿云')).toBe('metal_pierce');
    expect(resolveSkillArchetype('slash_metal', '太白诛仙剑')).toBe('metal_storm');
    expect(resolveSkillArchetype('flame_fire', '赤焰诀')).toBe('fire_fireball');
    expect(resolveSkillArchetype('claw_dark', '狐火弹')).toBe('fire_fireball');
    expect(resolveSkillArchetype('flame_fire', '火雨流星')).toBe('fire_meteor');
    expect(resolveSkillArchetype('flame_fire', '焚天煮海', 4)).toBe('fire_inferno');
    expect(resolveSkillArchetype('vine_wood', '青藤鞭')).toBe('wood_vine');
    expect(resolveSkillArchetype('vine_wood', '迷魂花粉')).toBe('wood_pollen');
    expect(resolveSkillArchetype('tide_water', '玄冰箭')).toBe('water_ice');
    expect(resolveSkillArchetype('tide_water', '踏浪回身')).toBe('water_wave');
    expect(resolveSkillArchetype('quake_earth', '裂地崩')).toBe('earth_quake');
    expect(resolveSkillArchetype('claw_dark', '凄厉魔音')).toBe('dark_wail');
  });

  it('resolveSkillVfxTier 按灵气与暴击划分 basic / heavy / ultimate 三档体量', () => {
    expect(resolveSkillVfxTier('赤焰诀')).toBe('basic');
    expect(resolveSkillVfxTier('青藤鞭')).toBe('basic');
    expect(resolveSkillVfxTier('玄冰箭')).toBe('basic');
    expect(resolveSkillVfxTier('烈焰横扫')).toBe('heavy');
    expect(resolveSkillVfxTier('荆棘缠绕')).toBe('heavy');
    expect(resolveSkillVfxTier('裂地咆哮')).toBe('heavy');
    expect(resolveSkillVfxTier('焚天煮海')).toBe('ultimate');
    expect(resolveSkillVfxTier('太白诛仙剑')).toBe('ultimate');
    expect(resolveSkillVfxTier('赤焰诀', true)).toBe('ultimate');
  });

  it('resolveBuffVisualVariant 区分回春/甘霖、不动如山/树皮/厚土、锋芒/激流及道心清辉', () => {
    expect(resolveBuffVisualVariant('heal_lotus', '回春术', ['regen'])).toBe('heal_wood');
    expect(resolveBuffVisualVariant('heal_lotus', '甘霖咒', [])).toBe('heal_water');
    expect(resolveBuffVisualVariant('shield_ward', '不动如山', ['taunt', 'resist_up'])).toBe('shield_taunt');
    expect(resolveBuffVisualVariant('shield_ward', '古皮凝甲', [])).toBe('shield_wood');
    expect(resolveBuffVisualVariant('shield_ward', '厚土护体', [])).toBe('shield_earth');
    expect(resolveBuffVisualVariant('buff_surge', '锋芒毕露', ['crit_up', 'pierce'])).toBe('surge_offense');
    expect(resolveBuffVisualVariant('buff_surge', '激流涌动', ['crit_up'])).toBe('surge_spirit');
    expect(resolveBuffVisualVariant('buff_surge', '沧澜神谕', ['crit_up'])).toBe('surge_spirit');
    expect(resolveBuffVisualVariant('dao_bless', '净厄丹', [])).toBe('dao_cleanse');
  });
});

describe('施法特写防丢帧回归：濒死致死、纯位移/满道心丹药与跨回合隔离', () => {
  const mkStats = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
    maxHp: 500, atk: 30, critRate: 0, hitRate: 100, evasion: 0, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 0, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7,
    ...overrides,
  });

  const mkUnit = (unitId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit => ({
    unitId, sourceId: unitId, faction, originalFaction: faction, position,
    element: 'metal', spiritRootValue: 50, hp: 500, maxHp: 500, deathDoorResist: 0,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {},
    daoHeart: 0, lockedEnlightenmentId: null, hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false, scarecrowUsedInRun: false, statuses: [], ...overrides,
  });

  const mkState = (units: CombatUnit[]): CombatState => ({
    units, round: 1, activeUnitId: units[0]?.unitId ?? null, turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0, outcome: 'ongoing', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
    stats: Object.fromEntries(units.map((unit) => [unit.unitId, mkStats()])),
    treasureByDisciple: {}, skillLevelsByUnit: {},
  });

  const setupDirector = (): VfxDirector => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => {
      const body = unitId.replace(/^(player|enemy):/, '').replace(/:\d+$/, '');
      if (unitId.startsWith('enemy:')) {
        return { name: body, element: 'none', faction: 'enemy', originalFaction: 'enemy', sourceId: body };
      }
      return { name: `弟子_${body}`, element: body as ElementType, faction: 'player', originalFaction: 'player', sourceId: body };
    });
    return director;
  };

  it('击杀濒死门上的我方弟子仍发射 DAMAGE 事件并触发 attack 特写', () => {
    const director = setupDirector();
    const victim = mkUnit('player:metal', 'player', 1, {
      hp: 0, isAtDeathsDoor: true, deathDoorResist: 0,
    });
    const enemy = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1, {
      sourceId: 'monster_rotten_wood_puppet',
    });
    const skill = monsterSkillById('monster_rotten_wood_puppet', 'monster_skill_vine_slam')!;
    const result = executeMonsterSkill(mkState([victim, enemy]), enemy.unitId, skill, victim.unitId, 11);
    expect(result.events.some((event) => event.type === 'DEATH' && event.unitId === victim.unitId)).toBe(true);
    expect(result.events.some((event) => event.type === 'DAMAGE' && event.unitId === victim.unitId)).toBe(true);

    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();
    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('attack');
    expect(clash.attackerId).toBe(enemy.unitId);
    expect(clash.targets?.[0].unitId).toBe(victim.unitId);
  });

  it('灵狐隐遁（纯位移自保技）触发兜底 support 特写与 evade_whoosh', () => {
    const director = setupDirector();
    const fox = mkUnit('enemy:monster_crimson_tail_fox:1', 'enemy', 1, { sourceId: 'monster_crimson_tail_fox' });
    const ally = mkUnit('enemy:monster_rotten_wood_puppet:2', 'enemy', 2, { sourceId: 'monster_rotten_wood_puppet' });
    const player = mkUnit('player:metal', 'player', 1);
    const skill = monsterSkillById('monster_crimson_tail_fox', 'monster_skill_fox_hide')!;
    const result = executeMonsterSkill(mkState([fox, ally, player]), fox.unitId, skill, player.unitId, 3);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('灵狐隐遁');
    expect(clash.effectKind).toBe('evade_whoosh');
    expect(clash.targets?.[0].valueText).toBe('身法腾挪');
  });

  it('满道心弟子服用清心丹（DAOHART_SHIFT value=0）仍触发 support 特写与 dao_bless', () => {
    const director = setupDirector();
    const target = mkUnit('player:metal', 'player', 1, { daoHeart: 100 });
    const caster = mkUnit('player:water', 'player', 2, { element: 'water' });
    const result = executePotion(mkState([target, caster]), caster.unitId, 'potion_clarity', target.unitId, 5);
    for (const event of result.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('清心丹');
    expect(clash.effectKind).toBe('dao_bless');
    expect(clash.targets?.[0].unitId).toBe(target.unitId);
  });

  it('stepSingleEnemyTurn 敌方施放古皮凝甲时，不与下一行动者的回合初治疗混批，且保留 resist_up 状态', () => {
    const director = setupDirector();
    const enemy = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1, {
      sourceId: 'monster_rotten_wood_puppet',
      skillCooldowns: { monster_skill_vine_slam: 1, monster_skill_bark_skin: 0 },
    });
    const player = mkUnit('player:wood', 'player', 1, {
      element: 'wood',
      hp: 300,
      daoHeart: 120,
      lockedEnlightenmentId: 'enlightenment_2',
    });
    const state = {
      ...mkState([enemy, player]),
      activeUnitId: enemy.unitId,
      turnOrder: [enemy.unitId, player.unitId],
      turnIndex: 0,
    };
    const stepped = stepSingleEnemyTurn(state, 9);
    for (const event of stepped.events) director.dispatch(event);
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('古皮凝甲');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].unitId).toBe(enemy.unitId);
    expect(clash.targets![0].statusKinds).toContain('resist_up');
  });

  it('友方治疗/增益技能不在原地触发 attack 姿态，攻击技能仍正常触发', () => {
    const supportCases: Array<{ skillId: string; casterId: string; element: ElementType }> = [
      { skillId: 'skill_water_2', casterId: 'player:water', element: 'water' },
      { skillId: 'skill_wood_2', casterId: 'player:wood', element: 'wood' },
      { skillId: 'skill_water_3', casterId: 'player:water', element: 'water' },
      { skillId: 'skill_earth_3', casterId: 'player:earth', element: 'earth' },
    ];
    for (const { skillId, casterId, element } of supportCases) {
      const director = setupDirector();
      const caster = mkUnit(casterId, 'player', 2, { element });
      const ally = mkUnit('player:metal', 'player', 1, { element: 'metal', hp: 200 });
      const result = executeSkill(mkState([ally, caster]), caster.unitId, skillId, [ally.unitId], 7);
      for (const event of result.events) director.dispatch(event);
      expect(director.getSnapshot().unitPoses[caster.unitId]).not.toBe('attack');
      director.flushPendingBatch();
      expect(director.getSnapshot().unitPoses[caster.unitId]).not.toBe('attack');
      const clash = director.getSnapshot().clash!;
      expect(clash.kind).toBe('support');
      expect(clash.targets?.some((target) => target.unitId === ally.unitId)).toBe(true);
    }

    const attackDirector = setupDirector();
    const attacker = mkUnit('player:metal', 'player', 1, { element: 'metal' });
    const enemy = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
    const attackResult = executeSkill(mkState([attacker, enemy]), attacker.unitId, 'skill_metal_1', [enemy.unitId], 7);
    for (const event of attackResult.events) attackDirector.dispatch(event);
    expect(attackDirector.getSnapshot().unitPoses[attacker.unitId]).toBe('attack');
    attackDirector.flushPendingBatch();
    expect(attackDirector.getSnapshot().unitPoses[attacker.unitId]).toBe('attack');
  });
});

describe('SPEC-059：心魔投影 VFX 资产 Key 合法性回归与迷障浮字收口', () => {
  const ELEMENTS: ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];

  function setupProjectionDirector(): VfxDirector {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => {
      const match = /^enemy:projection-(metal|wood|water|fire|earth):\d+$/.exec(unitId);
      if (!match) return undefined;
      const element = match[1] as ElementType;
      return {
        name: `心魔投影·${element}`,
        element,
        faction: 'enemy',
        originalFaction: 'player',
        sourceId: `projection-${element}`,
        isHeartDemonProjection: true,
      };
    });
    return director;
  }

  it('心魔投影攻击/受击/施法 artKey 必以 disciple. 开头且全部在 ASSET_REGISTRY 已注册', () => {
    const director = setupProjectionDirector();
    for (const element of ELEMENTS) {
      for (const pose of ['attack', 'hit', 'idle'] as const) {
        expect(IMPLEMENTED_ASSET_KEYS).toContain(`disciple.${element}.${pose}`);
      }
      director.resetTransient();
      const attackerId = `enemy:projection-${element}:1`;
      const targetId = `enemy:projection-${element}:2`;
      director.dispatch({ type: 'SKILL_CAST', unitId: attackerId, label: '心魔侵扰' });
      director.dispatch({ type: 'DAMAGE', unitId: targetId, value: 12 });
      director.flushPendingBatch();

      const clash = director.getSnapshot().clash!;
      expect(clash.kind).toBe('attack');
      expect(clash.attackerIsHeartDemonProjection).toBe(true);
      expect(clash.targetIsHeartDemonProjection).toBe(true);
      expect(clash.attackerArtKey).toBe(`disciple.${element}.attack`);
      expect(clash.targetArtKey).toBe(`disciple.${element}.hit`);
      expect(clash.attackerArtKey.startsWith('disciple.')).toBe(true);
      expect(clash.targetArtKey?.startsWith('disciple.')).toBe(true);
      expect(IMPLEMENTED_ASSET_KEYS).toContain(clash.attackerArtKey);
      expect(IMPLEMENTED_ASSET_KEYS).toContain(clash.targetArtKey);
      expect(clash.targets?.[0]?.isHeartDemonProjection).toBe(true);
      expect(clash.targets?.[0]?.artKey).toBe(`disciple.${element}.hit`);
    }
  });

  it('心魔投影闪避（未命中）回退 idle 姿态同样使用 disciple.<五行>.idle', () => {
    const director = setupProjectionDirector();
    director.dispatch({ type: 'SKILL_CAST', unitId: 'player:metal', label: '金刃诀' });
    director.dispatch({ type: 'MISS', unitId: 'player:metal', targetId: 'enemy:projection-fire:1' });
    director.flushPendingBatch();
    const clash = director.getSnapshot().clash!;
    expect(clash.targetId).toBe('enemy:projection-fire:1');
    expect(clash.targetArtKey).toBe('disciple.fire.idle');
    expect(IMPLEMENTED_ASSET_KEYS).toContain(clash.targetArtKey);
  });

  it('MIASMA_CHANGED 不再推入全屏中心浮字层，避免跨弹窗水印与进战残影', () => {
    const director = createDirector();
    director.dispatch({ type: 'MIASMA_CHANGED', value: 42 });
    director.dispatch({ type: 'DAMAGE', unitId: 'enemy:monster_rotten_wood_puppet:1', value: 8 });
    expect(director.getSnapshot().floats.some((item) => item.text.startsWith('迷障'))).toBe(false);
    expect(director.getSnapshot().floats.some((item) => item.text === '-8')).toBe(true);
  });
});

describe('SPEC-063：通明护道替挡与给盾展示动画补齐', () => {
  const mkStats = (overrides: Partial<ComputedStats> = {}): ComputedStats => ({
    maxHp: 500, atk: 30, critRate: 0, hitRate: 100, evasion: 0, speed: 10,
    resistances: { metal: 0, wood: 0, water: 0, fire: 0, earth: 0 },
    deathDoorResist: 65, skillMultiplier: 1, daoHeartTakenMultiplier: 1, apBonus: 0, apMax: 7,
    ...overrides,
  });

  const mkUnit = (unitId: string, faction: 'player' | 'enemy', position: 1 | 2 | 3 | 4, overrides: Partial<CombatUnit> = {}): CombatUnit => ({
    unitId, sourceId: unitId, faction, originalFaction: faction, position,
    element: 'earth', spiritRootValue: 50, hp: 500, maxHp: 500, deathDoorResist: 65,
    shield: 0, isAtDeathsDoor: false, ap: 7, maxAp: 7, skillCooldowns: {}, potionCooldowns: {},
    daoHeart: 0, lockedEnlightenmentId: null, hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false, scarecrowUsedInRun: false, statuses: [], ...overrides,
  });

  const mkState = (units: CombatUnit[]): CombatState => ({
    units, round: 1, activeUnitId: units[0]?.unitId ?? null, turnOrder: units.map((unit) => unit.unitId),
    turnIndex: 0, outcome: 'ongoing', encounterKind: 'normal', miasma: 0, droppedTreasureIds: [],
    stats: Object.fromEntries(units.map((unit) => [unit.unitId, mkStats()])),
    treasureByDisciple: {}, skillLevelsByUnit: {},
  });

  const setupDirector = (): VfxDirector => {
    const director = createDirector();
    director.setUnitMetaResolver((unitId) => {
      if (unitId === 'player:metal') {
        return { name: '谢无尘', element: 'metal', faction: 'player', originalFaction: 'player', sourceId: 'prologue_xie_wuchen' };
      }
      if (unitId === 'player:earth') {
        return { name: '沈青崖', element: 'earth', faction: 'player', originalFaction: 'player', sourceId: 'prologue_ancestor_disciple' };
      }
      if (unitId.startsWith('enemy:heart_demon')) {
        return {
          name: '心魔·情劫', element: 'earth', faction: 'enemy', originalFaction: 'enemy',
          sourceId: 'prologue_ancestor_disciple', isHeartDemonProjection: true,
        };
      }
      if (unitId.startsWith('enemy:')) {
        return { name: '腐木傀儡', element: 'none', faction: 'enemy', originalFaction: 'enemy', sourceId: 'monster_rotten_wood_puppet' };
      }
      return undefined;
    });
    return director;
  };

  it('同批敌方攻击 +「护道替挡」无盾 DAMAGE：三角色 attack 交锋，受护方显示「护道免伤」、护道者显示 -N', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      director.dispatch({ type: 'SKILL_CAST', unitId: 'enemy:monster_rotten_wood_puppet:1', label: '藤蔓重击' });
      director.dispatch({
        type: 'DAMAGE',
        unitId: 'player:metal',
        targetId: 'player:earth',
        value: 50,
        label: '护道替挡',
        data: {
          guardUnitId: 'player:metal',
          targetUnitId: 'player:earth',
          absorbedDamage: 50,
          shieldAbsorbed: 0,
          hpLoss: 50,
        },
      });
      director.flushPendingBatch();

      const clash = director.getSnapshot().clash!;
      expect(clash.kind).toBe('attack');
      expect(clash.skillName).toBe('通明 · 护道替挡');
      expect(clash.attackerId).toBe('enemy:monster_rotten_wood_puppet:1');
      expect(clash.attackerArtKey).toBe('monster.rotten_wood_puppet.attack');
      expect(clash.targetId).toBe('player:earth');
      expect(clash.targets).toHaveLength(1);
      expect(clash.targets![0].unitId).toBe('player:earth');
      expect(clash.targets![0].artKey).toBe('disciple.earth.hit');
      expect(clash.targets![0].valueText).toBe('护道免伤');
      expect(clash.targets!.some((target) => target.unitId === 'player:metal')).toBe(false);
      expect(clash.guardInterceptor).toBeTruthy();
      expect(clash.guardInterceptor!.unitId).toBe('player:metal');
      expect(clash.guardInterceptor!.name).toBe('谢无尘');
      expect(clash.guardInterceptor!.artKey).toBe('disciple.metal.hit');
      expect(clash.guardInterceptor!.guardLabel).toBe('护道替挡');
      expect(clash.guardInterceptor!.valueText).toBe('-50');
      expect(director.hasActiveClash()).toBe(true);
      expect(director.getSnapshot().unitEffects
        .some((item) => item.unitId === 'player:earth' && item.kind === 'shield_ward')).toBe(false);

      vi.advanceTimersByTime(1040);
      expect(director.getSnapshot().clash?.skillName).toBe('通明 · 护道替挡');
      vi.advanceTimersByTime(20);
      expect(director.getSnapshot().clash).toBeNull();
      expect(director.hasActiveClash()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('护道完全吸收（无受护方 DAMAGE）：仍构造受护方 targets[0]（hit 姿态 + 盾 +N），护道者不重复进 targets', () => {
    const director = setupDirector();
    director.dispatch({ type: 'SKILL_CAST', unitId: 'enemy:monster_rotten_wood_puppet:1', label: '藤蔓重击' });
    director.dispatch({
      type: 'SHIELD_GAINED',
      unitId: 'player:earth',
      targetId: 'player:metal',
      value: 54,
      label: '护道替挡',
      data: { guardUnitId: 'player:metal', targetUnitId: 'player:earth', sharedDamage: 0 },
    });
    director.flushPendingBatch();
    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('attack');
    expect(clash.skillName).toBe('通明 · 护道替挡');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].unitId).toBe('player:earth');
    expect(clash.targets![0].artKey).toBe('disciple.earth.hit');
    expect(clash.targets![0].valueText).toBe('盾 +54');
    expect(clash.guardInterceptor!.unitId).toBe('player:metal');
    expect(clash.guardInterceptor!.artKey).toBe('disciple.metal.hit');
    expect(clash.guardInterceptor!.valueText).toBe('挡身护道');
    expect(clash.targets!.some((target) => target.unitId === 'player:metal')).toBe(false);
  });

  it('崩山拳（攻击 + 给盾）：先播攻击对决，队列结束后顺接播放 崩山拳 · 凝盾 shield_ward 展示动画', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      const caster = mkUnit('player:earth', 'player', 2, { element: 'earth' });
      const enemy = mkUnit('enemy:monster_rotten_wood_puppet:1', 'enemy', 1, { sourceId: 'monster_rotten_wood_puppet' });
      const result = executeSkill(mkState([caster, enemy]), caster.unitId, 'skill_earth_1', [enemy.unitId], 5);
      expect(result.events.some((event) => event.type === 'SHIELD_GAINED' && event.unitId === caster.unitId)).toBe(true);
      for (const event of result.events) director.dispatch(event);
      director.flushPendingBatch();

      const attackClash = director.getSnapshot().clash!;
      expect(attackClash.kind).toBe('attack');
      expect(attackClash.skillName).toBe('崩山拳');
      expect(attackClash.effectKind).toBe('quake_earth');
      expect(director.hasActiveClash()).toBe(true);

      vi.advanceTimersByTime(1040);
      expect(director.getSnapshot().clash?.kind).toBe('attack');
      vi.advanceTimersByTime(20);
      const shieldClash = director.getSnapshot().clash!;
      expect(shieldClash.kind).toBe('support');
      expect(shieldClash.skillName).toBe('崩山拳 · 凝盾');
      expect(shieldClash.effectKind).toBe('shield_ward');
      expect(shieldClash.targets!.some((target) => target.unitId === caster.unitId)).toBe(true);
      expect(shieldClash.targets!.find((target) => target.unitId === caster.unitId)!.valueText).toMatch(/^盾 \+\d+$/);
      expect(director.hasActiveClash()).toBe(true);

      vi.advanceTimersByTime(900);
      expect(director.getSnapshot().clash?.skillName).toBe('崩山拳 · 凝盾');
      vi.advanceTimersByTime(60);
      expect(director.getSnapshot().clash).toBeNull();
      expect(director.hasActiveClash()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('无 SKILL_CAST 的独立给盾事件播放 support/shield_ward 展示动画；护盾已满（value<=0）不弹空动画', () => {
    const director = setupDirector();
    director.dispatch({ type: 'SHIELD_GAINED', unitId: 'player:metal', value: 25, label: '畏死' });
    director.flushPendingBatch();
    const clash = director.getSnapshot().clash!;
    expect(clash.kind).toBe('support');
    expect(clash.skillName).toBe('畏死');
    expect(clash.effectKind).toBe('shield_ward');
    expect(clash.targets).toHaveLength(1);
    expect(clash.targets![0].unitId).toBe('player:metal');
    expect(clash.targets![0].valueText).toBe('盾 +25');
    expect(clash.supportText).toBe('盾 +25');
    expect(director.getSnapshot().unitEffects
      .some((item) => item.unitId === 'player:metal' && item.kind === 'shield_ward')).toBe(true);
    expect(director.getSnapshot().unitPoses['player:metal']).toBe('shield');

    director.resetTransient();
    director.dispatch({ type: 'SHIELD_GAINED', unitId: 'player:metal', value: 0, label: '护盾已满' });
    director.flushPendingBatch();
    expect(director.getSnapshot().clash).toBeNull();
    expect(director.hasActiveClash()).toBe(false);
  });

  it('击杀心魔化身（崩山拳攻防一体）：攻击对决 → 崩山拳 · 凝盾 → 心魔破灭 · 道心重聚 顺次出队', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      const caster = mkUnit('player:earth', 'player', 2, { element: 'earth', daoHeart: -50, ap: 3, maxAp: 7 });
      const projection = mkUnit('enemy:heart_demon:1', 'enemy', 1, {
        hp: 1, maxHp: 500, originalFaction: 'enemy', isHeartDemonProjection: true,
        projectionOwnerUnitId: caster.unitId, sourceId: 'prologue_ancestor_disciple', element: 'earth',
      });
      const result = executeSkill(mkState([caster, projection]), caster.unitId, 'skill_earth_1', [projection.unitId], 5);
      expect(result.events.some((event) => event.type === 'DAOHART_SHIFT' && event.label === '心魔破灭')).toBe(true);
      expect(result.events.some((event) => event.type === 'AP_GAINED' && event.label === '心魔破灭' && event.value === 2)).toBe(true);
      for (const event of result.events) director.dispatch(event);
      director.flushPendingBatch();

      expect(director.getSnapshot().clash!.kind).toBe('attack');
      expect(director.getSnapshot().clash!.skillName).toBe('崩山拳');
      expect(director.hasActiveClash()).toBe(true);

      vi.advanceTimersByTime(1050);
      expect(director.getSnapshot().clash!.kind).toBe('support');
      expect(director.getSnapshot().clash!.skillName).toBe('崩山拳 · 凝盾');
      expect(director.getSnapshot().clash!.effectKind).toBe('shield_ward');

      vi.advanceTimersByTime(920);
      const rebirth = director.getSnapshot().clash!;
      expect(rebirth.kind).toBe('support');
      expect(rebirth.skillName).toBe('心魔破灭 · 道心重聚');
      expect(rebirth.effectKind).toBe('dao_bless');
      expect(rebirth.attackerId).toBe(caster.unitId);
      expect(rebirth.targetId).toBe(caster.unitId);
      expect(rebirth.attackerArtKey).toBe('disciple.earth.idle');
      expect(rebirth.supportText).toBe('道心 +50 · 灵气 +2');
      expect(rebirth.targets![0].unitId).toBe(caster.unitId);
      expect(rebirth.targets![0].valueText).toBe('道心 +50 · 灵气 +2');
      expect(director.hasActiveClash()).toBe(true);

      vi.advanceTimersByTime(1140);
      expect(director.getSnapshot().clash?.skillName).toBe('心魔破灭 · 道心重聚');
      vi.advanceTimersByTime(20);
      expect(director.getSnapshot().clash).toBeNull();
      expect(director.hasActiveClash()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('击杀心魔化身：攻击对决结束后顺接 心魔破灭 · 道心重聚（dao_bless 特效 + 道心/灵气胶囊）', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      const caster = mkUnit('player:metal', 'player', 1, { element: 'metal', daoHeart: -50, ap: 3, maxAp: 7 });
      const projection = mkUnit('enemy:heart_demon:1', 'enemy', 1, {
        hp: 1, maxHp: 500, originalFaction: 'enemy', isHeartDemonProjection: true,
        projectionOwnerUnitId: caster.unitId, sourceId: 'prologue_ancestor_disciple', element: 'earth',
      });
      const result = executeSkill(mkState([caster, projection]), caster.unitId, 'skill_metal_1', [projection.unitId], 5);
      expect(result.events.some((event) => event.type === 'DEATH' && event.unitId === projection.unitId)).toBe(true);
      for (const event of result.events) director.dispatch(event);
      director.flushPendingBatch();

      expect(director.getSnapshot().clash!.kind).toBe('attack');
      vi.advanceTimersByTime(1050);
      const rebirth = director.getSnapshot().clash!;
      expect(rebirth.kind).toBe('support');
      expect(rebirth.skillName).toBe('心魔破灭 · 道心重聚');
      expect(rebirth.effectKind).toBe('dao_bless');
      expect(rebirth.attackerId).toBe(caster.unitId);
      expect(rebirth.targetId).toBe(caster.unitId);
      expect(rebirth.supportText).toBe('道心 +50 · 灵气 +2');
      expect(rebirth.targets![0].valueText).toBe('道心 +50 · 灵气 +2');
      expect(director.getSnapshot().unitEffects
        .some((item) => item.unitId === caster.unitId && item.kind === 'dao_bless')).toBe(true);

      vi.advanceTimersByTime(1140);
      expect(director.getSnapshot().clash?.skillName).toBe('心魔破灭 · 道心重聚');
      vi.advanceTimersByTime(20);
      expect(director.getSnapshot().clash).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('击杀心魔化身时灵气已满：恢复展示胶囊仅显示 道心 +50', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      director.dispatch({ type: 'SKILL_CAST', unitId: 'player:metal', label: '庚金剑气' });
      director.dispatch({ type: 'DAMAGE', unitId: 'enemy:heart_demon:1', value: 999 });
      director.dispatch({ type: 'DEATH', unitId: 'enemy:heart_demon:1' });
      director.dispatch({ type: 'DAOHART_SHIFT', unitId: 'player:metal', value: 50, label: '心魔破灭' });
      director.dispatch({ type: 'BERSERK_CLEARED', unitId: 'enemy:heart_demon:1', label: '心魔破灭' });
      director.flushPendingBatch();
      expect(director.getSnapshot().clash!.kind).toBe('attack');
      vi.advanceTimersByTime(1050);
      const rebirth = director.getSnapshot().clash!;
      expect(rebirth.skillName).toBe('心魔破灭 · 道心重聚');
      expect(rebirth.supportText).toBe('道心 +50');
      expect(rebirth.targets![0].valueText).toBe('道心 +50');
    } finally {
      vi.useRealTimers();
    }
  });

  it('情劫牵丝两段串联：主交锋仅「玩家→心魔」，第 2 镜「心魔→被转嫁弟子」claw_dark + 伤害转嫁', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      director.dispatch({ type: 'SKILL_CAST', unitId: 'player:earth', label: '崩山拳' });
      director.dispatch({ type: 'DAMAGE', unitId: 'enemy:heart_demon:1', value: 30 });
      director.dispatch({
        type: 'DAMAGE',
        unitId: 'player:earth',
        targetId: 'enemy:heart_demon:1',
        value: 10,
        label: '情劫牵丝',
        data: { sourceProjectionId: 'enemy:heart_demon:1' },
      });
      director.flushPendingBatch();

      // 第 1 镜：只有玩家攻击者与心魔，绝不把被转嫁队友放进主交锋 targets
      const main = director.getSnapshot().clash!;
      expect(main.kind).toBe('attack');
      expect(main.skillName).toBe('崩山拳');
      expect(main.attackerId).toBe('player:earth');
      expect(main.effectKind).toBe('quake_earth');
      expect(main.targets).toHaveLength(1);
      expect(main.targets![0].unitId).toBe('enemy:heart_demon:1');
      expect(main.targets![0].valueText).toBe('-30');
      expect(main.targets!.some((target) => target.unitId === 'player:earth')).toBe(false);
      // 主交锋阶段不对被转嫁队友放玩家五行斩击特效
      expect(director.getSnapshot().unitEffects
        .some((item) => item.unitId === 'player:earth' && item.kind === 'quake_earth')).toBe(false);

      // 第 2 镜：心魔化身 → 被转嫁弟子（攻击者本人），claw_dark / 伤害转嫁
      vi.advanceTimersByTime(1050);
      const transfer = director.getSnapshot().clash!;
      expect(transfer.kind).toBe('attack');
      expect(transfer.skillName).toBe('情劫牵丝 · 伤害转嫁');
      expect(transfer.effectKind).toBe('claw_dark');
      expect(transfer.attackerId).toBe('enemy:heart_demon:1');
      expect(transfer.attackerName).toBe('心魔·情劫');
      expect(transfer.attackerArtKey).toBe('disciple.earth.attack');
      expect(transfer.targets).toHaveLength(1);
      expect(transfer.targets![0].unitId).toBe('player:earth');
      expect(transfer.targets![0].artKey).toBe('disciple.earth.hit');
      expect(transfer.targets![0].valueText).toBe('-10');
      expect(transfer.targetId).toBe('player:earth');
      // onStart 同步触发暗蚀魔气/命中特效与 hit 姿态
      const effects = director.getSnapshot().unitEffects
        .filter((item) => item.unitId === 'player:earth')
        .map((item) => item.kind);
      expect(effects).toEqual(expect.arrayContaining(['debuff_hex', 'hit_burst']));
      expect(director.getSnapshot().unitPoses['player:earth']).toBe('hit');
      expect(director.hasActiveClash()).toBe(true);

      vi.advanceTimersByTime(800);
      expect(director.getSnapshot().clash?.skillName).toBe('情劫牵丝 · 伤害转嫁');
      vi.advanceTimersByTime(20);
      expect(director.getSnapshot().clash).toBeNull();
      expect(director.hasActiveClash()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('斩杀心魔化身三段串联：玩家斩击心魔 → 情劫牵丝 · 伤害转嫁 → 心魔破灭 · 道心重聚', () => {
    vi.useFakeTimers();
    try {
      const director = setupDirector();
      director.dispatch({ type: 'SKILL_CAST', unitId: 'player:earth', label: '崩山拳' });
      director.dispatch({ type: 'DAMAGE', unitId: 'enemy:heart_demon:1', value: 75 });
      director.dispatch({ type: 'DEATH', unitId: 'enemy:heart_demon:1' });
      director.dispatch({ type: 'DAOHART_SHIFT', unitId: 'player:earth', value: 50, label: '心魔破灭' });
      director.dispatch({ type: 'AP_GAINED', unitId: 'player:earth', value: 2, label: '心魔破灭' });
      director.dispatch({ type: 'BERSERK_CLEARED', unitId: 'enemy:heart_demon:1', label: '心魔破灭' });
      director.dispatch({
        type: 'DAMAGE',
        unitId: 'player:earth',
        targetId: 'enemy:heart_demon:1',
        value: 25,
        label: '情劫牵丝',
        data: { sourceProjectionId: 'enemy:heart_demon:1' },
      });
      director.flushPendingBatch();

      expect(director.getSnapshot().clash!.skillName).toBe('崩山拳');
      expect(director.getSnapshot().clash!.targets!.map((target) => target.unitId)).toEqual(['enemy:heart_demon:1']);

      vi.advanceTimersByTime(1050);
      const transfer = director.getSnapshot().clash!;
      expect(transfer.skillName).toBe('情劫牵丝 · 伤害转嫁');
      expect(transfer.effectKind).toBe('claw_dark');
      expect(transfer.targets![0].valueText).toBe('-25');

      vi.advanceTimersByTime(820);
      const rebirth = director.getSnapshot().clash!;
      expect(rebirth.kind).toBe('support');
      expect(rebirth.skillName).toBe('心魔破灭 · 道心重聚');
      expect(rebirth.effectKind).toBe('dao_bless');
      expect(rebirth.supportText).toBe('道心 +50 · 灵气 +2');

      vi.advanceTimersByTime(1140);
      expect(director.getSnapshot().clash?.skillName).toBe('心魔破灭 · 道心重聚');
      vi.advanceTimersByTime(20);
      expect(director.getSnapshot().clash).toBeNull();
      expect(director.hasActiveClash()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('SPEC-065：CutIn 与 ActionClash 严格串行互斥与心魔归属去重', () => {
  it('CutIn 在播时同批 clash 挂起，待全部 CutIn 队列清空后自动出队播放，永不同屏', () => {
    vi.useFakeTimers();
    try {
      const director = createDirector();
      director.setUnitElementResolver((unitId) => {
        if (unitId.includes('earth')) return 'earth';
        if (unitId.includes('wood')) return 'wood';
        return undefined;
      });
      director.dispatch({ type: 'DAOHART_PHASE_SHIFT', unitId: 'player:earth', label: 'broken' });
      director.dispatch({ type: 'DAOHART_PHASE_SHIFT', unitId: 'player:wood', label: 'dusty' });
      director.dispatch({ type: 'SKILL_CAST', unitId: 'enemy:monster_rotten_wood_puppet:1', label: '藤蔓重击' });
      director.dispatch({ type: 'DAMAGE', unitId: 'player:earth', value: 20 });
      director.flushPendingBatch();

      expect(director.getSnapshot().cutIn?.unitId).toBe('player:earth');
      expect(director.getSnapshot().clash).toBeNull();
      expect(director.hasActiveClash()).toBe(true);

      vi.advanceTimersByTime(2799);
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:earth');
      expect(director.getSnapshot().clash).toBeNull();

      vi.advanceTimersByTime(1);
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:wood');
      expect(director.getSnapshot().clash).toBeNull();

      vi.advanceTimersByTime(2799);
      expect(director.getSnapshot().cutIn?.unitId).toBe('player:wood');
      expect(director.getSnapshot().clash).toBeNull();

      vi.advanceTimersByTime(1);
      expect(director.getSnapshot().cutIn).toBeNull();
      const clash = director.getSnapshot().clash!;
      expect(clash.kind).toBe('attack');
      expect(clash.skillName).toBe('藤蔓重击');
      expect(clash.attackerId).toBe('enemy:monster_rotten_wood_puppet:1');

      vi.advanceTimersByTime(1050);
      expect(director.getSnapshot().clash).toBeNull();
      expect(director.hasActiveClash()).toBe(false);
      expect(director.hasActiveCutIn()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clash 在播时挂起 cutInQueue，待 clash 结束后才自动播放 CutIn', () => {
    vi.useFakeTimers();
    try {
      const director = createDirector();
      director.setUnitElementResolver((unitId) => (unitId.includes('earth') ? 'earth' : undefined));
      director.dispatch({ type: 'SKILL_CAST', unitId: 'player:earth', label: '崩山拳' });
      director.dispatch({ type: 'DAMAGE', unitId: 'enemy:monster:1', value: 12 });
      director.flushPendingBatch();
      expect(director.getSnapshot().clash?.kind).toBe('attack');
      expect(director.getSnapshot().clash?.attackerId).toBe('player:earth');

      director.dispatch({ type: 'DAOHART_PHASE_SHIFT', unitId: 'player:earth', label: 'dusty' });
      expect(director.getSnapshot().cutIn).toBeNull();
      expect(director.hasActiveCutIn()).toBe(true);

      vi.advanceTimersByTime(1049);
      expect(director.getSnapshot().clash?.kind).toBe('attack');
      expect(director.getSnapshot().cutIn).toBeNull();

      vi.advanceTimersByTime(1);
      expect(director.getSnapshot().clash).toBeNull();
      const cutIn = director.getSnapshot().cutIn!;
      expect(cutIn.unitId).toBe('player:earth');
      expect(cutIn.kind).toBe('dusty');
      expect(cutIn.assetKey).toBe('disciple.earth.cutin_dusty');

      vi.advanceTimersByTime(2800);
      expect(director.getSnapshot().cutIn).toBeNull();
      expect(director.hasActiveClash()).toBe(false);
      expect(director.hasActiveCutIn()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('BERSERK_CONVERTED 归一到 ownerUnitId 并按本体去重：只播一次正确五行破碎特写', () => {
    vi.useFakeTimers();
    try {
      const director = createDirector();
      director.setUnitElementResolver((unitId) => (unitId === 'player:earth' ? 'earth' : undefined));
      director.setUnitNameResolver((unitId) => (unitId === 'player:earth' ? '沈青崖' : unitId));
      director.setUnitMetaResolver((unitId) => {
        if (unitId === 'player:earth') {
          return { name: '沈青崖', element: 'earth', faction: 'player', originalFaction: 'player', sourceId: 'prologue_ancestor_shen' };
        }
        if (unitId.startsWith('enemy:heart_demon')) {
          return { name: '【心魔·情劫】', element: 'none', faction: 'enemy', originalFaction: 'enemy', sourceId: 'prologue_ancestor_shen', isHeartDemonProjection: true };
        }
        return undefined;
      });
      const event = {
        type: 'BERSERK_CONVERTED' as const,
        unitId: 'enemy:heart_demon:1',
        label: '心魔化身',
        data: { unitIds: ['enemy:heart_demon:1', 'enemy:heart_demon:2'], ownerUnitId: 'player:earth' },
      };
      director.dispatch(event);
      director.dispatch(event);

      const cutIn = director.getSnapshot().cutIn!;
      expect(cutIn.unitId).toBe('player:earth');
      expect(cutIn.unitName).toBe('沈青崖');
      expect(cutIn.assetKey).toBe('disciple.earth.cutin_broken');
      expect(cutIn.assetKey).not.toContain('metal');

      vi.advanceTimersByTime(2800);
      expect(director.getSnapshot().cutIn).toBeNull();
      expect(director.hasActiveCutIn()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('纯负向道心侵蚀技（如凄厉魔音无 DAMAGE）走 attack 交锋并显示道心扣减，绝不误弹「道心充盈」', () => {
    const director = createDirector();
    director.setUnitElementResolver((unitId) => (unitId === 'player:earth' ? 'earth' : undefined));
    director.setUnitNameResolver((unitId) => (unitId === 'player:earth' ? '沈青崖' : unitId));
    director.dispatch({ type: 'SKILL_CAST', unitId: 'enemy:monster_heart_corrupt_crow:2', label: '凄厉魔音' });
    director.dispatch({ type: 'DAOHART_SHIFT', unitId: 'player:earth', value: -20 });
    director.flushPendingBatch();

    const clash = director.getSnapshot().clash!;
    expect(clash).toBeTruthy();
    expect(clash.kind).toBe('attack');
    expect(clash.skillName).toBe('凄厉魔音');
    expect(clash.supportText).not.toBe('道心充盈');
    expect(clash.targets?.[0]?.unitId).toBe('player:earth');
    expect(clash.targets?.[0]?.artKey).toBe('disciple.earth.hit');
    expect(clash.targets?.[0]?.daoHeartText).toBe('道心 -20');
  });

  it('执念被动事件（情劫牵丝 / 惊魂护身 / 噬灵贪相 / 情丝缠心）生成对应飘字与战报，无标签 AP_SPENT 静默', () => {
    const director = createDirector();
    director.setUnitNameResolver((unitId) => (unitId === 'p1' ? '谢无尘' : unitId === 'e1' ? '【心魔·畏死】' : unitId));
    const bus = new EventBus<GameEvent>();
    const detach = director.attachAll(bus);
    try {
      bus.emit({ type: 'DAMAGE', unitId: 'p1', value: 12, label: '情劫牵丝' });
      bus.emit({ type: 'FORCED_MOVE', unitId: 'e1', label: '惊魂护身' });
      bus.emit({ type: 'AP_SPENT', unitId: 'p1', value: 1, label: '噬灵贪相' });
      bus.emit({ type: 'AP_SPENT', unitId: 'p1', value: 1 });
      bus.emit({ type: 'AP_GAINED', unitId: 'p1', value: 1, label: '情丝缠心' });

      const floatTexts = director.getSnapshot().floats.map((item) => item.text);
      expect(floatTexts).toEqual(['情劫牵丝 -12', '惊魂护身', '噬灵贪相 -1灵气', '情丝缠心 +1灵气']);
      expect(director.getSnapshot().log).toEqual([
        '谢无尘 · 情劫牵丝 -12',
        '【心魔·畏死】 · 惊魂护身 后撤',
        '谢无尘 · 噬灵贪相 -1灵气',
      ]);
    } finally {
      detach();
    }
  });
});
