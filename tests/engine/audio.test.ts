import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  audioManager,
  attachAudioToBus,
  resolveBgmTrack,
  PRELOAD_SFX_KINDS,
  type BgmTrackId,
  type SfxKind,
} from '../../src/services/AudioManager';
import { EventBus, gameBus } from '../../src/core/events/EventBus';
import type { GameEvent } from '../../src/core/events/GameEvents';
import type { CombatState, CombatUnit } from '../../src/core/types/common.types';
import { useGameStore } from '../../src/store/useGameStore';
import { generateOuterMap } from '../../src/modules/expedition/MapGenerator';
import { SKILL_LIST } from '../../src/data/tables/skills.table';

const ALL_SFX_KINDS: SfxKind[] = [
  'seal', 'tap', 'hit', 'hit_metal', 'hit_wood', 'hit_water', 'hit_fire', 'hit_earth', 'hit_dark',
  'crit', 'evade', 'swap', 'heal', 'shield', 'dao_loss', 'death_door', 'death_door_save',
  'chest', 'victory', 'defeat', 'tick', 'cutin',
  'shield_break', 'shield_absorb', 'death', 'potion', 'buff', 'debuff', 'burn_tick', 'forced_move',
  'berserk_clear', 'chain_shock', 'encounter', 'flee', 'round_start', 'dao_gain',
  'cutin_enlightened', 'cutin_dusty', 'cutin_broken', 'camp', 'food_ok', 'food_starve', 'loot',
  'upgrade', 'equip', 'recruit', 'trait_reveal', 'ui_click', 'ui_error',
];

const ALL_BGM_TRACKS: BgmTrackId[] = [
  'title_sect', 'expedition', 'expedition_deep', 'combat_normal', 'combat_boss',
];

function makeActiveExpedition(partyOrder: string[]) {
  return {
    tier: 'outer' as const,
    objectiveType: 'explore' as const,
    objectiveCompleted: false,
    nodes: generateOuterMap(42).nextState,
    currentNodeId: 'n0',
    unlockedNewNodeCount: 0,
    miasma: 0,
    partyOrder,
    backpack: [],
    earnedSpiritStones: 0,
    droppedTreasureIds: [],
  };
}

function makeCombatUnit(
  unitId: string,
  sourceId: string,
  faction: 'player' | 'enemy',
  position: 1 | 2 | 3 | 4,
): CombatUnit {
  return {
    unitId,
    sourceId,
    faction,
    originalFaction: faction,
    position,
    element: 'metal',
    spiritRootValue: 50,
    hp: faction === 'player' ? 100 : 0,
    maxHp: 100,
    deathDoorResist: 65,
    shield: 0,
    isAtDeathsDoor: false,
    ap: 7,
    maxAp: 7,
    skillCooldowns: {},
    potionCooldowns: {},
    daoHeart: 0,
    lockedEnlightenmentId: null,
    hasTriggeredDustyChain: false,
    hasTriggeredBrokenChain: false,
    scarecrowUsedInRun: false,
    statuses: [],
  };
}

describe('SPEC-044：SFX 预加载与 6 处操作音效补齐', () => {
  let detachAudio: (() => void) | null = null;

  beforeEach(() => {
    gameBus.clearHistory();
    useGameStore.setState({
      scene: 'sect',
      paused: false,
      confirm: null,
      settlement: null,
      combat: null,
      pendingLoot: null,
      bountyPromptOpen: false,
      prep: { tier: 'outer', partyIds: [], supplies: {}, objectiveType: 'battle_hardened' },
      selectedDiscipleId: null,
      selectedBuilding: null,
      vaultOpen: false,
    });
  });

  afterEach(() => {
    detachAudio?.();
    detachAudio = null;
    vi.restoreAllMocks();
    gameBus.clearHistory();
  });

  it('PRELOAD_SFX_KINDS 精确覆盖 27 个已实装 .ogg 音效且无重复', () => {
    expect(PRELOAD_SFX_KINDS).toEqual([
      'ui_click', 'ui_error', 'tap', 'tick', 'seal', 'trait_reveal',
      'hit', 'hit_metal', 'hit_wood', 'hit_earth', 'hit_dark', 'crit',
      'shield', 'shield_absorb', 'shield_break', 'evade', 'swap', 'forced_move',
      'flee', 'chest', 'loot', 'equip', 'potion', 'encounter',
      'round_start', 'upgrade', 'death',
    ]);
    expect(new Set(PRELOAD_SFX_KINDS).size).toBe(27);
  });

  it('测试 / 无音频环境下 preloadInstalledSfx 与 unlock 静默安全且不发 fetch', () => {
    const scope = globalThis as unknown as { fetch?: typeof fetch; AudioContext?: unknown; webkitAudioContext?: unknown };
    const originalFetch = scope.fetch;
    const fetchSpy = vi.fn(() => {
      throw new Error('测试环境不应发起音频网络请求');
    });
    scope.fetch = fetchSpy as unknown as typeof fetch;
    const originalAudioContext = scope.AudioContext;
    const originalWebkitAudioContext = scope.webkitAudioContext;
    scope.AudioContext = undefined;
    scope.webkitAudioContext = undefined;
    try {
      expect(() => {
        audioManager.preloadInstalledSfx();
        audioManager.unlock();
      }).not.toThrow();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      if (originalFetch === undefined) delete scope.fetch;
      else scope.fetch = originalFetch;
      scope.AudioContext = originalAudioContext;
      scope.webkitAudioContext = originalWebkitAudioContext;
    }
  });

  it('forgeDisciple / learnSkill 经真实 store action 触发 BUILDING_UPGRADED / SKILL_UPGRADED 并播放 upgrade', () => {
    useGameStore.getState().startNewGame();
    const discipleId = Object.keys(useGameStore.getState().save!.disciples)[0];
    const disciple = useGameStore.getState().save!.disciples[discipleId];
    const skill = SKILL_LIST.find(
      (candidate) => candidate.element === disciple.element && !disciple.learnedSkillIds.includes(candidate.id),
    );
    expect(skill).toBeDefined();

    const playSpy = vi.spyOn(audioManager, 'play');
    detachAudio = attachAudioToBus(gameBus);

    useGameStore.getState().forgeDisciple(discipleId, 'spirit');
    expect(useGameStore.getState().save!.disciples[discipleId].spiritForgeTier).toBe(1);
    const forgeEvent = gameBus.getHistory().find((event) => event.type === 'BUILDING_UPGRADED');
    expect(forgeEvent).toMatchObject({ type: 'BUILDING_UPGRADED', label: 'forge:spirit', unitId: discipleId });
    expect(playSpy).toHaveBeenLastCalledWith('upgrade');

    playSpy.mockClear();
    gameBus.clearHistory();
    useGameStore.getState().learnSkill(discipleId, skill!.id);
    expect(useGameStore.getState().save!.disciples[discipleId].learnedSkillIds).toContain(skill!.id);
    const learnEvent = gameBus.getHistory().find((event) => event.type === 'SKILL_UPGRADED');
    expect(learnEvent).toMatchObject({ type: 'SKILL_UPGRADED', unitId: discipleId, label: skill!.id, value: 1 });
    expect(playSpy).toHaveBeenLastCalledWith('upgrade');
  });

  it('claimPendingLoot / buyTreasure 经真实 store action 触发 ITEM_ADDED 并播放 loot', () => {
    useGameStore.getState().startNewGame();
    const base = useGameStore.getState().save!;
    const party = Object.keys(base.disciples).slice(0, 1);
    useGameStore.getState().adoptSave({
      ...base,
      spiritStones: 99999,
      activeExpedition: makeActiveExpedition(party),
    });

    const playSpy = vi.spyOn(audioManager, 'play');
    detachAudio = attachAudioToBus(gameBus);

    useGameStore.getState().openPendingLoot({
      source: 'battle',
      title: '击溃敌人 · 战利品',
      spiritStones: 0,
      items: [
        { key: 'relic:0:relic_jade_fragment', itemId: 'relic_jade_fragment', kind: 'relic', quantity: 1, status: 'pending' },
      ],
    });
    gameBus.clearHistory();
    expect(useGameStore.getState().claimPendingLoot('relic:0:relic_jade_fragment')).toBe(true);
    expect(gameBus.getHistory()).toContainEqual({ type: 'ITEM_ADDED', label: 'relic_jade_fragment', value: 1 });
    expect(playSpy).toHaveBeenLastCalledWith('loot');

    playSpy.mockClear();
    gameBus.clearHistory();
    useGameStore.getState().buyTreasure('treasure_001');
    expect(useGameStore.getState().save!.activeExpedition!.backpack.some((slot) => slot.itemId === 'treasure_001')).toBe(true);
    expect(gameBus.getHistory()).toContainEqual({ type: 'ITEM_ADDED', label: 'treasure_001', value: 1 });
    expect(playSpy).toHaveBeenLastCalledWith('loot');
  });

  it('finishCombat 首次达成悬赏时触发 OBJECTIVE_COMPLETED 并播放 seal', () => {
    useGameStore.getState().startNewGame();
    const base = useGameStore.getState().save!;
    const party = Object.keys(base.disciples).slice(0, 1);
    const expedition = makeActiveExpedition(party);
    const battleNode = Object.values(expedition.nodes).find((node) => node.type === 'battle')!;
    expect(battleNode).toBeDefined();
    useGameStore.getState().adoptSave({
      ...base,
      activeExpedition: {
        ...expedition,
        objectiveType: 'battle_hardened',
        clearedCombatCount: 3,
        currentNodeId: battleNode.id,
        bountyPromptShown: false,
      },
    });
    const combat: CombatState = {
      units: [
        makeCombatUnit(`player:${party[0]}`, party[0], 'player', 1),
        makeCombatUnit('enemy:monster_rotten_wood_puppet:1', 'monster_rotten_wood_puppet', 'enemy', 1),
      ],
      round: 1,
      activeUnitId: null,
      turnOrder: [],
      turnIndex: 0,
      outcome: 'victory',
      encounterKind: 'normal',
      miasma: 0,
      droppedTreasureIds: [],
      stats: {},
      treasureByDisciple: {},
      skillLevelsByUnit: {},
      backpack: [],
    };
    useGameStore.setState({
      combat,
      combatRng: 7,
      scene: 'combat',
      settlement: null,
      pendingLoot: null,
      bountyPromptOpen: false,
    });

    const playSpy = vi.spyOn(audioManager, 'play');
    detachAudio = attachAudioToBus(gameBus);
    gameBus.clearHistory();

    useGameStore.getState().finishCombat();
    expect(useGameStore.getState().save!.activeExpedition!.objectiveCompleted).toBe(true);
    expect(gameBus.getHistory()).toContainEqual({ type: 'OBJECTIVE_COMPLETED', label: 'battle_hardened' });
    expect(playSpy).toHaveBeenCalledWith('seal');
  });
});

describe('SPEC-043：resolveBgmTrack 分场景 BGM 分流', () => {
  it('boot / loading 返回 null', () => {
    expect(resolveBgmTrack({ scene: 'boot' })).toBeNull();
    expect(resolveBgmTrack({ scene: 'loading' })).toBeNull();
  });

  it('标题、宗门、备战、商店、结算统一 title_sect', () => {
    for (const scene of ['title', 'sect', 'expedition_prep', 'expedition_shop', 'settlement'] as const) {
      expect(resolveBgmTrack({ scene })).toBe('title_sect');
    }
  });

  it('expedition_map 按迷障 46 阈值分流 expedition / expedition_deep', () => {
    expect(resolveBgmTrack({ scene: 'expedition_map' })).toBe('expedition');
    expect(resolveBgmTrack({ scene: 'expedition_map', miasma: 45 })).toBe('expedition');
    expect(resolveBgmTrack({ scene: 'expedition_map', miasma: 46 })).toBe('expedition_deep');
    expect(resolveBgmTrack({ scene: 'expedition_map', miasma: 100 })).toBe('expedition_deep');
  });

  it('combat 按遇敌类型分流 combat_boss / combat_normal', () => {
    expect(resolveBgmTrack({ scene: 'combat', encounterKind: 'elite' })).toBe('combat_boss');
    expect(resolveBgmTrack({ scene: 'combat', encounterKind: 'normal' })).toBe('combat_normal');
    expect(resolveBgmTrack({ scene: 'combat', encounterKind: 'miniboss' })).toBe('combat_normal');
    expect(resolveBgmTrack({ scene: 'combat', encounterKind: null })).toBe('combat_normal');
    expect(resolveBgmTrack({ scene: 'combat' })).toBe('combat_normal');
  });
});

describe('SPEC-046：全局背景音乐开关', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    audioManager.setVolumes({ bgmEnabled: true, bgmVolume: 0.4, sfxVolume: 0.7 });
    audioManager.playBgm(null);
    useGameStore.getState().updateSettings({ bgmEnabled: true, bgmVolume: 0.4, sfxVolume: 0.7, battleSpeed: 1, cutInSimple: false });
  });

  it('setVolumes / getVolumes 维护 bgmEnabled：关闭保留 bgmVolume 与 currentBgm，开启恢复', () => {
    audioManager.setVolumes({ bgmEnabled: true, bgmVolume: 0.4, sfxVolume: 0.7 });
    audioManager.playBgm('title_sect');
    expect(audioManager.getCurrentBgm()).toBe('title_sect');

    audioManager.setVolumes({ bgmEnabled: false, bgmVolume: 0.35 });
    expect(audioManager.getVolumes()).toEqual({ bgmEnabled: false, bgmVolume: 0.35, sfxVolume: 0.7 });
    expect(audioManager.getCurrentBgm()).toBe('title_sect');

    // 关闭期间切换场景仅记录曲目，不改音量
    audioManager.playBgm('combat_normal');
    expect(audioManager.getCurrentBgm()).toBe('combat_normal');
    expect(audioManager.getVolumes().bgmVolume).toBe(0.35);

    audioManager.setVolumes({ bgmEnabled: true });
    expect(audioManager.getVolumes()).toEqual({ bgmEnabled: true, bgmVolume: 0.35, sfxVolume: 0.7 });
    expect(audioManager.getCurrentBgm()).toBe('combat_normal');
  });

  it('无浏览器音频环境下开关切换静默安全且不发网络请求', () => {
    const scope = globalThis as unknown as {
      fetch?: typeof fetch;
      Audio?: unknown;
      AudioContext?: unknown;
      webkitAudioContext?: unknown;
    };
    const originalFetch = scope.fetch;
    const originalAudio = scope.Audio;
    const fetchSpy = vi.fn(() => {
      throw new Error('测试环境不应发起音频网络请求');
    });
    scope.fetch = fetchSpy as unknown as typeof fetch;
    scope.Audio = undefined;
    scope.AudioContext = undefined;
    scope.webkitAudioContext = undefined;
    try {
      expect(() => {
        audioManager.setVolumes({ bgmEnabled: true, bgmVolume: 0.4, sfxVolume: 0.7 });
        audioManager.playBgm('title_sect');
        audioManager.setVolumes({ bgmEnabled: false });
        audioManager.playBgm('expedition');
        audioManager.setVolumes({ bgmEnabled: true });
        audioManager.setVolumes({ bgmVolume: 0 });
        audioManager.setVolumes({ bgmVolume: 0.4 });
        audioManager.playBgm(null);
      }).not.toThrow();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      if (originalFetch === undefined) delete scope.fetch;
      else scope.fetch = originalFetch;
      scope.Audio = originalAudio;
    }
  });

  it('store 默认 bgmEnabled 为 true，旧设置缺失字段按 true 兜底，updateSettings 可往返切换', () => {
    useGameStore.setState({
      settings: { bgmVolume: 0.4, sfxVolume: 0.7, battleSpeed: 1, cutInSimple: false } as never,
    });
    useGameStore.getState().updateSettings({ bgmVolume: 0.5 });
    expect(useGameStore.getState().settings.bgmEnabled).toBe(true);

    useGameStore.getState().updateSettings({ bgmEnabled: false });
    expect(useGameStore.getState().settings.bgmEnabled).toBe(false);
    expect(useGameStore.getState().settings.bgmVolume).toBe(0.5);

    useGameStore.getState().updateSettings({ bgmEnabled: true });
    expect(useGameStore.getState().settings.bgmEnabled).toBe(true);
    expect(useGameStore.getState().settings.bgmVolume).toBe(0.5);
  });
});

describe('SPEC-043：无音频环境静默安全与 attachAudioToBus 事件映射', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('全量 SfxKind 与 BGM 轨在无 AudioContext / Audio / fetch 环境下静默不抛异常', () => {
    expect(() => {
      for (const kind of ALL_SFX_KINDS) audioManager.play(kind);
      for (const track of ALL_BGM_TRACKS) {
        audioManager.playBgm(track);
        expect(audioManager.getCurrentBgm()).toBe(track);
      }
      audioManager.playBgm(null);
      expect(audioManager.getCurrentBgm()).toBeNull();
      audioManager.unlock();
      audioManager.setVolumes({ bgmVolume: 0, sfxVolume: 0 });
      audioManager.setVolumes({ bgmVolume: 0.4, sfxVolume: 0.7 });
    }).not.toThrow();
  });

  it('战斗基础/新增事件逐项映射到对应音效', () => {
    const bus = new EventBus<GameEvent>();
    const detach = attachAudioToBus(bus);
    const spy = vi.spyOn(audioManager, 'play');

    const mappings: Array<[GameEvent, SfxKind]> = [
      [{ type: 'SHIELD_BREAK' }, 'shield_break'],
      [{ type: 'SHIELD_ABSORB' }, 'shield_absorb'],
      [{ type: 'DEATH' }, 'death'],
      [{ type: 'POTION_USED' }, 'potion'],
      [{ type: 'FORCED_MOVE' }, 'forced_move'],
      [{ type: 'BERSERK_CLEARED' }, 'berserk_clear'],
      [{ type: 'CORRUPTION_CHAIN' }, 'chain_shock'],
      [{ type: 'BERSERK_CHAIN' }, 'chain_shock'],
      [{ type: 'ENCOUNTER' }, 'encounter'],
      [{ type: 'FLEE' }, 'flee'],
      [{ type: 'ROUND_START' }, 'round_start'],
      [{ type: 'CAMP_REST' }, 'camp'],
      [{ type: 'ITEM_ADDED' }, 'loot'],
      [{ type: 'TREASURE_RECOVERED' }, 'loot'],
      [{ type: 'BUILDING_UPGRADED' }, 'upgrade'],
      [{ type: 'SKILL_UPGRADED' }, 'upgrade'],
      [{ type: 'SPIRIT_ROOT_ROLLED' }, 'upgrade'],
      [{ type: 'EQUIP' }, 'equip'],
      [{ type: 'UNEQUIP' }, 'equip'],
      [{ type: 'RECRUIT' }, 'recruit'],
      [{ type: 'TRAIT_AWARDED' }, 'trait_reveal'],
    ];
    for (const [event, expected] of mappings) {
      spy.mockClear();
      bus.emit(event);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(expected);
    }
    detach();
  });

  it('DAOHART_SHIFT 按正负分派 dao_loss / dao_gain，0 不发声', () => {
    const bus = new EventBus<GameEvent>();
    const detach = attachAudioToBus(bus);
    const spy = vi.spyOn(audioManager, 'play');

    bus.emit({ type: 'DAOHART_SHIFT', unitId: 'p1', value: -10 });
    expect(spy).toHaveBeenLastCalledWith('dao_loss');
    bus.emit({ type: 'DAOHART_SHIFT', unitId: 'p1', value: 15 });
    expect(spy).toHaveBeenLastCalledWith('dao_gain');
    spy.mockClear();
    bus.emit({ type: 'DAOHART_SHIFT', unitId: 'p1', value: 0 });
    expect(spy).not.toHaveBeenCalled();
    detach();
  });

  it('道心三态 Cut-in 与锁定 / 魔化事件精准分派', () => {
    const bus = new EventBus<GameEvent>();
    const detach = attachAudioToBus(bus);
    const spy = vi.spyOn(audioManager, 'play');

    const cases: Array<[GameEvent, SfxKind]> = [
      [{ type: 'DAOHART_PHASE_SHIFT', label: 'enlightened' }, 'cutin_enlightened'],
      [{ type: 'DAOHART_PHASE_SHIFT', label: 'dusty' }, 'cutin_dusty'],
      [{ type: 'DAOHART_PHASE_SHIFT', label: 'broken' }, 'cutin_broken'],
      [{ type: 'DAOHART_PHASE_SHIFT', label: 'unknown' }, 'cutin'],
      [{ type: 'ENLIGHTENMENT_LOCKED', label: '剑心通明' }, 'cutin_enlightened'],
      [{ type: 'BERSERK_CONVERTED', data: { unitIds: ['p1'] } }, 'cutin_broken'],
    ];
    for (const [event, expected] of cases) {
      spy.mockClear();
      bus.emit(event);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(expected);
    }
    detach();
  });

  it('STATUS_APPLIED 按正负状态表分派 buff / debuff', () => {
    const bus = new EventBus<GameEvent>();
    const detach = attachAudioToBus(bus);
    const spy = vi.spyOn(audioManager, 'play');

    for (const label of ['burn', 'slow', 'root', 'stun', 'resist_down', 'atk_down', 'evasion_down', 'damage_taken_up']) {
      spy.mockClear();
      bus.emit({ type: 'STATUS_APPLIED', unitId: 'p1', label });
      expect(spy).toHaveBeenCalledWith('debuff');
    }
    for (const label of ['regen', 'crit_up', 'resist_up', 'taunt', 'guard', 'pierce', 'atk_up', 'hit_up', 'evasion_up', 'stun_resist', 'shield_thorns', 'next_damage_up']) {
      spy.mockClear();
      bus.emit({ type: 'STATUS_APPLIED', unitId: 'p1', label });
      expect(spy).toHaveBeenCalledWith('buff');
    }
    detach();
  });

  it('STATUS_TICK 按灼烧 / 回春 / 眩晕分派，其余不发声', () => {
    const bus = new EventBus<GameEvent>();
    const detach = attachAudioToBus(bus);
    const spy = vi.spyOn(audioManager, 'play');

    bus.emit({ type: 'STATUS_TICK', unitId: 'p1', label: 'burn', value: 8 });
    expect(spy).toHaveBeenLastCalledWith('burn_tick');
    bus.emit({ type: 'STATUS_TICK', unitId: 'p1', label: 'regen', value: 8 });
    expect(spy).toHaveBeenLastCalledWith('heal');
    bus.emit({ type: 'STATUS_TICK', unitId: 'p1', label: 'stun' });
    expect(spy).toHaveBeenLastCalledWith('debuff');
    spy.mockClear();
    bus.emit({ type: 'STATUS_TICK', unitId: 'p1', label: 'other' });
    expect(spy).not.toHaveBeenCalled();
    detach();
  });

  it('FOOD_CHECK 分粮 / 断粮分派 food_ok / food_starve', () => {
    const bus = new EventBus<GameEvent>();
    const detach = attachAudioToBus(bus);
    const spy = vi.spyOn(audioManager, 'play');

    bus.emit({ type: 'FOOD_CHECK', label: 'starved' });
    expect(spy).toHaveBeenLastCalledWith('food_starve');
    bus.emit({ type: 'FOOD_CHECK', label: 'ok' });
    expect(spy).toHaveBeenLastCalledWith('food_ok');
    bus.emit({ type: 'FOOD_CHECK' });
    expect(spy).toHaveBeenLastCalledWith('food_ok');
    detach();
  });

  it('DAMAGE 仍按最近一次施法技能五行播放对应命中音效，且 SKILL_CAST 本身不再触发 tap', () => {
    const bus = new EventBus<GameEvent>();
    const detach = attachAudioToBus(bus);
    const spy = vi.spyOn(audioManager, 'play');

    bus.emit({ type: 'SKILL_CAST', unitId: 'p1', label: '赤焰诀' });
    expect(spy).not.toHaveBeenCalled();
    bus.emit({ type: 'DAMAGE', unitId: 'e1', value: 12 });
    expect(spy).toHaveBeenLastCalledWith('hit_fire');
    detach();
  });

  it('dispose 在无音频环境下同样安全静默', () => {
    expect(() => audioManager.dispose()).not.toThrow();
  });
});
