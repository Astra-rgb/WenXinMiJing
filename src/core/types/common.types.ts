import type { GameEvent } from '../events/GameEvents';
export type { GameEvent } from '../events/GameEvents';

export type ElementType = 'metal' | 'wood' | 'water' | 'fire' | 'earth';
export type QualityTier = 'huang' | 'xuan' | 'di' | 'tian';
export type DaoHeartPhase = 'broken' | 'dusty' | 'clear' | 'enlightened';
export type PositionSlot = 1 | 2 | 3 | 4;
export type Faction = 'player' | 'enemy';

export interface StatusInstance {
  id: string;
  kind:
    | 'burn'
    | 'regen'
    | 'slow'
    | 'stun'
    | 'root'
    | 'taunt'
    | 'guard'
    | 'resist_up'
    | 'resist_down'
    | 'atk_up'
    | 'atk_down'
    | 'hit_up'
    | 'crit_up'
    | 'evasion_up'
    | 'evasion_down'
    | 'shield_thorns'
    | 'next_damage_up'
    | 'pierce'
    | 'damage_taken_up'
    | 'stun_resist';
  remainingTurns: number;
  potency: number;
  sourceId?: string;
  element?: ElementType;
}

export interface Disciple {
  id: string;
  name: string;
  avatarVariant: number;
  element: ElementType;
  spiritRootValue: number;
  level: number;
  exp: number;
  maxHp: number;
  hp: number;
  atk: number;
  critRate: number;
  hitRate: number;
  evasion: number;
  speed: number;
  resistances: Record<ElementType, number>;
  deathDoorResist: number;
  forgeTier: number;
  learnedSkillIds: string[];
  equippedSkillIds: string[];
  skillLevels: Record<string, number>;
  positiveTraits: { id: string; locked: boolean }[];
  negativeTraits: { id: string; locked: boolean }[];
  treasureIds: (string | null)[];
  status: 'idle' | 'meditating' | 'disciplining' | 'dead';
  recoveryTurnsLeft: number;
  daoHeart: number;
}

export interface CombatUnit {
  unitId: string;
  sourceId: string;
  faction: Faction;
  originalFaction: Faction;
  position: PositionSlot;
  element: ElementType;
  spiritRootValue: number;
  hp: number;
  maxHp: number;
  deathDoorResist: number;
  shield: number;
  isAtDeathsDoor: boolean;
  ap: number;
  maxAp: number;
  skillCooldowns: Record<string, number>;
  potionCooldowns: Record<string, number>;
  daoHeart: number;
  lockedEnlightenmentId: string | null;
  hasTriggeredDustyChain: boolean;
  hasTriggeredBrokenChain: boolean;
  scarecrowUsedInRun: boolean;
  statuses: StatusInstance[];
}

export interface BackpackSlot {
  itemId: string;
  kind: 'food' | 'ward_orb' | 'potion' | 'relic' | 'treasure';
  quantity: number;
}

export interface MapNode {
  id: string;
  layer: number;
  type: 'start' | 'battle' | 'elite' | 'chest' | 'camp' | 'shop';
  nextIds: string[];
  visited: boolean;
  unlocked: boolean;
  cleared: boolean;
}

export type ExpeditionTier = 'outer' | 'deep' | 'abyss' | 'ancient';

export interface ExpeditionState {
  tier: ExpeditionTier;
  objectiveType: 'explore' | 'slay_elite' | 'collect_relics';
  objectiveCompleted: boolean;
  nodes: Record<string, MapNode>;
  currentNodeId: string;
  unlockedNewNodeCount: number;
  miasma: number;
  partyOrder: string[];
  backpack: BackpackSlot[];
  earnedSpiritStones: number;
  droppedTreasureIds: string[];
}

export interface CombatState {
  units: CombatUnit[];
  round: number;
  activeUnitId: string | null;
  turnOrder: string[];
  turnIndex: number;
  outcome: 'ongoing' | 'victory' | 'defeat' | 'fled';
  encounterKind: 'normal' | 'elite';
  miasma: number;
  droppedTreasureIds: string[];
  stats: Record<string, ComputedStats>;
  treasureByDisciple: Record<string, string[]>;
  backpack?: BackpackSlot[];
  skillLevelsByUnit: Record<string, Record<string, number>>;
}

export interface EngineResult<T> {
  nextState: T;
  events: GameEvent[];
  rngState: number;
}

export interface ComputedStats {
  maxHp: number;
  atk: number;
  critRate: number;
  hitRate: number;
  evasion: number;
  speed: number;
  resistances: Record<ElementType, number>;
  deathDoorResist: number;
  skillMultiplier: number;
  daoHeartTakenMultiplier: number;
  apBonus: number;
  apMax: number;
  hasScarecrow?: boolean;
  backpackBonus?: number;
  treasureIds?: readonly (string | null)[];
}
