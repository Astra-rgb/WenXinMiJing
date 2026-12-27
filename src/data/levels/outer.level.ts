import { TIER_INITIAL_MIASMA } from '../../core/constants/economy.constants';
import type { ExpeditionTier, MapNode } from '../../core/types/common.types';

export interface LevelTemplateNode {
  id: string;
  layer: number;
  type: MapNode['type'];
  nextIds: string[];
}

export interface LevelDef {
  tier: ExpeditionTier;
  initialMiasma: number;
  nodeTemplate: readonly LevelTemplateNode[];
  normalEncounterPool: readonly string[];
  eliteEncounterPool: readonly string[];
  objectiveTypes: readonly ('explore' | 'slay_elite' | 'collect_relics')[];
  totalNodes: number;
}

/** 外围秘境终点 Boss 节点（9 层 20 节点） */
export const OUTER_BOSS_NODE_ID = 'n19';

const template: LevelTemplateNode[] = [
  { id: 'n0', layer: 0, type: 'start', nextIds: ['n1', 'n2'] },
  { id: 'n1', layer: 1, type: 'battle', nextIds: ['n3', 'n4'] },
  { id: 'n2', layer: 1, type: 'chest', nextIds: ['n4', 'n5'] },
  { id: 'n3', layer: 2, type: 'battle', nextIds: ['n6', 'n7'] },
  { id: 'n4', layer: 2, type: 'chest', nextIds: ['n7', 'n8'] },
  { id: 'n5', layer: 2, type: 'battle', nextIds: ['n8'] },
  { id: 'n6', layer: 3, type: 'camp', nextIds: ['n9', 'n10'] },
  { id: 'n7', layer: 3, type: 'battle', nextIds: ['n10', 'n11'] },
  { id: 'n8', layer: 3, type: 'shop', nextIds: ['n11'] },
  { id: 'n9', layer: 4, type: 'battle', nextIds: ['n12', 'n13'] },
  { id: 'n10', layer: 4, type: 'chest', nextIds: ['n13', 'n14'] },
  { id: 'n11', layer: 4, type: 'battle', nextIds: ['n14'] },
  { id: 'n12', layer: 5, type: 'camp', nextIds: ['n15', 'n16'] },
  { id: 'n13', layer: 5, type: 'battle', nextIds: ['n16'] },
  { id: 'n14', layer: 5, type: 'shop', nextIds: ['n16'] },
  { id: 'n15', layer: 6, type: 'chest', nextIds: ['n17', 'n18'] },
  { id: 'n16', layer: 6, type: 'battle', nextIds: ['n18'] },
  { id: 'n17', layer: 7, type: 'camp', nextIds: ['n19'] },
  { id: 'n18', layer: 7, type: 'battle', nextIds: ['n19'] },
  { id: 'n19', layer: 8, type: 'elite', nextIds: [] },
];

export const OUTER_LEVEL: LevelDef = {
  tier: 'outer',
  initialMiasma: TIER_INITIAL_MIASMA.outer,
  nodeTemplate: template,
  normalEncounterPool: ['monster_rotten_wood_puppet', 'monster_heart_corrupt_crow', 'monster_crimson_tail_fox'],
  eliteEncounterPool: ['monster_stone_smash_ape'],
  objectiveTypes: ['explore', 'slay_elite', 'collect_relics'],
  totalNodes: 20,
};

export function createOuterNodes(): Record<string, MapNode> {
  const result: Record<string, MapNode> = {};
  for (const node of OUTER_LEVEL.nodeTemplate) {
    result[node.id] = {
      id: node.id,
      layer: node.layer,
      type: node.type,
      nextIds: node.nextIds.slice(),
      visited: node.id === 'n0',
      unlocked: node.id === 'n0',
      cleared: false,
    };
  }
  return result;
}

export const OUTER_OBJECTIVE_REQUIREMENTS = {
  explore: 8,
  slay_elite: 1,
  collect_relics: 2,
} as const;
