import type { EngineResult, GameEvent, MapNode } from '../../core/types/common.types';
import { nextRandom } from '../../core/utils/rng';
import { createOuterNodes, OUTER_LEVEL } from '../../data/levels/outer.level';

const SHUFFLE_POOL: MapNode['type'][] = [
  'battle', 'battle', 'battle', 'battle', 'battle',
  'chest', 'chest', 'chest',
  'camp', 'shop',
];

function shuffle<T>(items: T[], rngState: number): { items: T[]; rngState: number } {
  const result = items.slice();
  let rng = rngState;
  for (let index = result.length - 1; index > 0; index -= 1) {
    const rolled = nextRandom(rng);
    rng = rolled.rngState;
    const target = Math.floor(rolled.value * (index + 1));
    const temp = result[index];
    result[index] = result[target];
    result[target] = temp;
  }
  return { items: result, rngState: rng };
}

export function generateOuterMap(rngState: number): EngineResult<Record<string, MapNode>> {
  const nodes = createOuterNodes();
  const { items, rngState: shuffled } = shuffle(SHUFFLE_POOL, rngState);
  const assignable = OUTER_LEVEL.nodeTemplate.filter((node) => node.id !== 'n0' && node.id !== 'n11');
  assignable.forEach((node, index) => {
    nodes[node.id].type = items[index] ?? 'battle';
  });
  const events: GameEvent[] = [{ type: 'NODE_UNLOCKED', label: 'n0', value: 1 }];
  return { nextState: nodes, events, rngState: shuffled };
}

export function getVisibleNodeIds(nodes: Record<string, MapNode>, currentNodeId: string): string[] {
  const current = nodes[currentNodeId];
  if (!current) return [];
  const visible = new Set<string>();
  for (const node of Object.values(nodes)) {
    if (node.visited) visible.add(node.id);
    if (node.id === currentNodeId || node.unlocked) visible.add(node.id);
  }
  for (const nextId of current.nextIds) visible.add(nextId);
  return Array.from(visible);
}

export function getNewNodeCount(nodes: Record<string, MapNode>): number {
  return Object.values(nodes).filter((node) => node.visited).length - 1;
}
