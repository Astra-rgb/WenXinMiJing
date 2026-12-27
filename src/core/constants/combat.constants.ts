import type { ElementType, PositionSlot } from '../types/common.types';

export const ELEMENTS: readonly ElementType[] = ['metal', 'wood', 'water', 'fire', 'earth'];
export const POSITION_SLOTS: readonly PositionSlot[] = [1, 2, 3, 4];

export const AP_INITIAL = 3;
export const AP_PER_ROUND = 2;
export const AP_MAX = 7;
export const MIN_COOLDOWN = 1;
export const SWAP_AP_COST = 1;
export const POTION_AP_COST = 1;
export const POTION_COOLDOWN = 1;
export const ENEMY_ACTIONS_PER_ROUND = 1;

export const RESISTANCE_MIN = -50;
export const RESISTANCE_MAX = 80;
export const HIT_RATE_MIN = 10;
export const HIT_RATE_MAX = 100;
export const CRIT_MULTIPLIER = 1.5;
export const CRIT_DAMAGE_BONUS = 0;

export const DEATH_DOOR_RESIST_BASE = 65;
export const DEATH_DOOR_RESIST_MAX = 85;
export const DEATH_DOOR_RECOVERY_RATIO = 0;
export const DEATH_DOOR_SELF_DAO_HEART = -40;
export const DEATH_DOOR_ALLY_DAO_HEART = -15;
export const DEATH_DAO_HEART_TO_ALLIES = -50;
export const SCARECROW_RECOVERY_RATIO = 0.2;
export const BERSERK_CLEAR_RECOVERY_RATIO = 0.1;
export const BERSERK_CLEAR_DAO_HEART = -100;

export const DAO_HEART_MIN = -200;
export const DAO_HEART_MAX = 200;
export const ENLIGHTENMENT_THRESHOLD = 100;
export const DUSTY_THRESHOLD = -100;
export const BROKEN_THRESHOLD = -200;
export const DUSTY_CHAIN_DAMAGE = -20;
export const BROKEN_CHAIN_DAMAGE = -45;
export const CORRUPTION_CHAIN_DAMAGE = -20;
export const CRIT_DAO_HEART_GAIN = 12;
export const CRIT_DAO_HEART_LOSS = -20;
export const KILL_NORMAL_SELF_DAO_HEART = 10;
export const KILL_NORMAL_ALLY_DAO_HEART = 5;
export const KILL_ELITE_SELF_DAO_HEART = 25;
export const KILL_ELITE_ALLY_DAO_HEART = 15;
export const FLEE_DAO_HEART = -40;
export const RETREAT_DAO_HEART = -50;
export const CLEAR_MIASMA_HIT_BONUS = 5;
export const CLEAR_MIASMA_CRIT_BONUS = 5;
export const CLEAR_MIASMA_DAO_HEART_REDUCTION = 0.1;
export const STUN_RESIST_BONUS = 50;
export const BASE_MONSTER_SPIRIT_ROOT = 39;
export const SHIELD_RATIO_CAP = 0.6;
export const SHIELD_TURN_DECAY_RATIO = 0.25;

export const SKILL_LEVEL_MULTIPLIERS: readonly number[] = [1, 1, 1.12, 1.25, 1.4, 1.58];
export const SKILL_LEVEL_CONTROL_BONUS = 0.05;
export const SKILL_MAX_LEVEL = 5;
