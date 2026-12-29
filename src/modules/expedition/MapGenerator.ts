import type { EngineResult, GameEvent, MapNode } from '../../core/types/common.types';
import { nextRandom } from '../../core/utils/rng';
import { OUTER_BOSS_NODE_ID } from '../../data/levels/outer.level';
import { OBJECTIVE_BATTLE_HARDENED_TARGET } from '../../core/constants/economy.constants';

const TOTAL_LAYERS = 10; // 0 (起点) + 1..8 (路径层) + 9 (Boss)
const LANE_COUNT = 4; // 0..3 纵向四道
const PATH_COUNT = 6;

export const MIN_NON_FINAL_BATTLES_ON_PATH = 2;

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

function nodeIdAt(layer: number, lane: number): string {
  return `n_${layer}_${lane}`;
}

function crossesExisting(edges: Array<[number, number]>, u: number, v: number): boolean {
  for (const [a, b] of edges) {
    if ((u < a && v > b) || (u > a && v < b)) return true;
  }
  return false;
}

/**
 * 杀戮尖塔式无交叉有向无环图（DAG）地图生成器：
 * - 10 层（0..9）× 4 纵向通道（0..3）
 * - 严格无交叉边：(u < a => v <= b)
 * - 双向斜向分叉（上/直/下），杜绝底层单行死胡同
 * - 层 1 战斗/宝箱热身，层 8 全营地休整，层 9 为 Boss
 * - 禁止连续 shop->shop 或 camp->camp，并优先同源分叉异质化
 * - 全图首回合即完整可见（revealed = true）
 */
function buildOuterMapAttempt(rngState: number): { nodes: Record<string, MapNode>; rng: number } {
  let rng = rngState;
  const roll = (): number => {
    const r = nextRandom(rng);
    rng = r.rngState;
    return r.value;
  };

  // 1. 生成 6 条从层 1 到层 8 的无交叉路径
  const edgesByLayer: Array<Array<[number, number]>> = Array.from({ length: TOTAL_LAYERS }, () => []);
  const activeLanesByLayer: Array<Set<number>> = Array.from({ length: TOTAL_LAYERS }, () => new Set<number>());

  const lanePool = shuffle([0, 1, 2, 3], rng);
  rng = lanePool.rngState;
  const startLanes: number[] = lanePool.items.slice(0, 3);
  while (startLanes.length < PATH_COUNT) {
    startLanes.push(Math.floor(roll() * LANE_COUNT));
  }

  for (let p = 0; p < PATH_COUNT; p += 1) {
    let u = startLanes[p];
    activeLanesByLayer[1].add(u);
    for (let layer = 1; layer < 8; layer += 1) {
      const layerEdges = edgesByLayer[layer];
      const candidates = [u - 1, u, u + 1]
        .filter((v) => v >= 0 && v < LANE_COUNT && !crossesExisting(layerEdges, u, v));
      const v = candidates.length > 0
        ? candidates[Math.floor(roll() * candidates.length)]
        : u;
      if (!layerEdges.some(([a, b]) => a === u && b === v)) {
        layerEdges.push([u, v]);
      }
      activeLanesByLayer[layer + 1].add(v);
      u = v;
    }
  }

  // 2. 适度补全非交叉双向斜边，保证玩家在中后段拥有上/下改道空间
  let hasUpwardEdge = false;
  let hasDownwardEdge = false;
  for (let layer = 1; layer < 8; layer += 1) {
    for (const [u, v] of edgesByLayer[layer]) {
      if (v < u) hasUpwardEdge = true;
      if (v > u) hasDownwardEdge = true;
    }
  }

  for (let layer = 1; layer < 8; layer += 1) {
    const layerEdges = edgesByLayer[layer];
    const activeFrom = Array.from(activeLanesByLayer[layer]).sort((a, b) => a - b);
    for (const u of activeFrom) {
      const currentTargets = layerEdges.filter(([a]) => a === u).map(([, b]) => b);
      if (currentTargets.length >= 2) continue;
      for (const dv of [-1, 1]) {
        const v = u + dv;
        if (v < 0 || v >= LANE_COUNT) continue;
        if (!activeLanesByLayer[layer + 1].has(v)) continue;
        if (currentTargets.includes(v)) continue;
        if (crossesExisting(layerEdges, u, v)) continue;
        const needUp = dv < 0 && !hasUpwardEdge;
        const needDown = dv > 0 && !hasDownwardEdge;
        const chance = needUp || needDown ? 1.0 : currentTargets.length === 1 ? 0.52 : 0.22;
        if (roll() < chance) {
          layerEdges.push([u, v]);
          currentTargets.push(v);
          if (dv < 0) hasUpwardEdge = true;
          if (dv > 0) hasDownwardEdge = true;
          if (currentTargets.length >= 2) break;
        }
      }
    }
  }

  // 3. 构建节点骨架
  const nodes: Record<string, MapNode> = {};
  nodes['n0'] = {
    id: 'n0',
    layer: 0,
    lane: 1,
    type: 'start',
    nextIds: Array.from(activeLanesByLayer[1]).sort((a, b) => a - b).map((lane) => nodeIdAt(1, lane)),
    visited: true,
    unlocked: true,
    cleared: false,
    revealed: true,
  };

  for (let layer = 1; layer <= 8; layer += 1) {
    const lanes = Array.from(activeLanesByLayer[layer]).sort((a, b) => a - b);
    for (const lane of lanes) {
      const id = nodeIdAt(layer, lane);
      const nextIds = layer === 8
        ? [OUTER_BOSS_NODE_ID]
        : Array.from(
            new Set(
              edgesByLayer[layer]
                .filter(([u]) => u === lane)
                .map(([, v]) => nodeIdAt(layer + 1, v)),
            ),
          ).sort((a, b) => {
            const la = Number(a.split('_')[2]);
            const lb = Number(b.split('_')[2]);
            return la - lb;
          });
      nodes[id] = {
        id,
        layer,
        lane,
        type: layer === 8 ? 'camp' : 'battle',
        nextIds,
        visited: false,
        unlocked: layer === 1,
        cleared: false,
        revealed: true,
      };
    }
  }

  nodes[OUTER_BOSS_NODE_ID] = {
    id: OUTER_BOSS_NODE_ID,
    layer: 9,
    lane: 1,
    type: 'elite',
    nextIds: [],
    visited: false,
    unlocked: false,
    cleared: false,
    revealed: true,
  };

  // 建立父节点索引便于检查连续同类型（camp->camp / shop->shop）与同源兄弟差异化
  const parentsOf: Record<string, string[]> = {};
  const siblingsOf: Record<string, string[]> = {};
  for (const node of Object.values(nodes)) {
    for (const nextId of node.nextIds) {
      if (!parentsOf[nextId]) parentsOf[nextId] = [];
      parentsOf[nextId].push(node.id);
    }
    if (node.nextIds.length > 1) {
      for (const nextId of node.nextIds) {
        if (!siblingsOf[nextId]) siblingsOf[nextId] = [];
        for (const other of node.nextIds) {
          if (other !== nextId && !siblingsOf[nextId].includes(other)) siblingsOf[nextId].push(other);
        }
      }
    }
  }

  // 4. 按层分配房间类型
  // 层 1：保底至少 1 战斗，其余为 battle 或 chest
  const l1Ids = nodes['n0'].nextIds.slice();
  const l1Shuffled = shuffle(l1Ids, rng);
  rng = l1Shuffled.rngState;
  for (let i = 0; i < l1Shuffled.items.length; i += 1) {
    const id = l1Shuffled.items[i];
    nodes[id].type = i === 0 ? 'battle' : roll() < 0.34 ? 'chest' : 'battle';
  }

  // 层 2..7：遵循禁忌规则（层 2 禁 camp，层 7 禁 camp 以免与层 8 全 camp 连续，禁连续 shop/camp）
  const canAssignType = (id: string, layer: number, candidate: MapNode['type']): boolean => {
    if (candidate === 'camp') {
      if (layer <= 2 || layer >= 7) return false;
      if ((parentsOf[id] ?? []).some((pid) => nodes[pid]?.type === 'camp')) return false;
    }
    if (candidate === 'shop') {
      if (layer <= 1) return false;
      if ((parentsOf[id] ?? []).some((pid) => nodes[pid]?.type === 'shop')) return false;
    }
    if (candidate === 'event') {
      if (layer <= 1 || layer >= 8) return false;
      if ((parentsOf[id] ?? []).some((pid) => nodes[pid]?.type === 'event')) return false;
      if ((nodes[id]?.nextIds ?? []).some((childId) => nodes[childId]?.type === 'event')) return false;
    }
    return true;
  };

  for (let layer = 2; layer <= 7; layer += 1) {
    const ids = Array.from(activeLanesByLayer[layer]).sort((a, b) => a - b).map((lane) => nodeIdAt(layer, lane));
    for (const id of ids) {
      const siblingTypes = new Set((siblingsOf[id] ?? []).map((sid) => nodes[sid]?.type));
      const candidates: Array<{ type: MapNode['type']; weight: number }> = [
        { type: 'battle', weight: 36 },
        { type: 'chest', weight: 18 },
        { type: 'event', weight: 18 },
        { type: 'camp', weight: 14 },
        { type: 'shop', weight: 14 },
      ];
      const weighted = candidates.filter((entry) => canAssignType(id, layer, entry.type));

      // 同源分叉优先不同房间类型：降低与已分配兄弟相同的非战斗权重
      const adjusted = weighted.map((entry) => ({
        type: entry.type,
        weight: entry.type !== 'battle' && siblingTypes.has(entry.type) ? Math.max(2, Math.floor(entry.weight * 0.25)) : entry.weight,
      }));
      const totalWeight = adjusted.reduce((sum, entry) => sum + entry.weight, 0);
      let cursor = roll() * totalWeight;
      let chosen: MapNode['type'] = 'battle';
      for (const entry of adjusted) {
        cursor -= entry.weight;
        if (cursor <= 0) {
          chosen = entry.type;
          break;
        }
      }
      nodes[id].type = chosen;
    }
  }

  // 保底全图至少 2 个宝箱（保证 collect_relics 目标可完成）、至少 1 个商店与至少 2 处奇遇
  const ensureMinCount = (targetType: MapNode['type'], minCount: number, minLayer: number, maxLayer: number): void => {
    let count = Object.values(nodes).filter((node) => node.type === targetType).length;
    if (count >= minCount) return;
    const candidates = Object.values(nodes)
      .filter((node) => node.layer >= minLayer && node.layer <= maxLayer && node.type === 'battle' && canAssignType(node.id, node.layer, targetType))
      .map((node) => node.id);
    const shuffled = shuffle(candidates, rng);
    rng = shuffled.rngState;
    for (const id of shuffled.items) {
      if (count >= minCount) break;
      nodes[id].type = targetType;
      count += 1;
    }
  };
  ensureMinCount('chest', 2, 1, 7);
  ensureMinCount('shop', 1, 2, 7);
  ensureMinCount('event', 2, 2, 7);

  // 层 4–6 安插 1–2 处中段强敌：同层保留 >=1 条非强敌路径可绕行，父节点不得为强敌
  const minibossCandidates = Object.values(nodes).filter((node) => {
    if (node.layer < 4 || node.layer > 6 || node.type !== 'battle') return false;
    const layerNodes = Object.values(nodes).filter((candidate) => candidate.layer === node.layer);
    if (layerNodes.length < 2) return false;
    if (layerNodes.filter((candidate) => candidate.type !== 'miniboss' && candidate.id !== node.id).length < 2) return false;
    return (parentsOf[node.id] ?? []).every((pid) => nodes[pid]?.type !== 'miniboss');
  }).map((node) => node.id);
  const shuffledMiniboss = shuffle(minibossCandidates, rng);
  rng = shuffledMiniboss.rngState;
  let minibossCount = 0;
  for (const id of shuffledMiniboss.items) {
    if (minibossCount >= 2) break;
    const layer = nodes[id].layer;
    const layerNodes = Object.values(nodes).filter((candidate) => candidate.layer === layer);
    if (layerNodes.length < 2) continue;
    if (layerNodes.filter((candidate) => candidate.type !== 'miniboss' && candidate.id !== id).length < 2) continue;
    if ((parentsOf[id] ?? []).some((pid) => nodes[pid]?.type === 'miniboss')) continue;
    if (nodes[id].nextIds.some((childId) => nodes[childId]?.type === 'miniboss')) continue;
    const originalType = nodes[id].type;
    nodes[id].type = 'miniboss';
    if (!hasMinibossFreePath(nodes)) {
      nodes[id].type = originalType;
      continue;
    }
    minibossCount += 1;
  }

  // 强敌保底：层 4–6 无可用 battle 候选时，按 camp → chest → shop 优先级把冗余节点转为 miniboss，
  // 保持全图 chest >= 2、shop >= 1、同层保留 >=2 个非强敌节点且父子不直连。
  if (minibossCount < 1) {
    const countType = (type: MapNode['type']): number => Object.values(nodes).filter((node) => node.type === type).length;
    const fallbackTypes: MapNode['type'][] = ['camp', 'chest', 'shop', 'event'];
    for (const fallbackType of fallbackTypes) {
      if (minibossCount >= 1) break;
      if (fallbackType === 'chest' && countType('chest') <= 2) continue;
      if (fallbackType === 'shop' && countType('shop') <= 1) continue;
      if (fallbackType === 'event' && countType('event') <= 2) continue;
      const candidates = Object.values(nodes).filter((node) => {
        if (node.layer < 4 || node.layer > 6 || node.type !== fallbackType) return false;
        const layerNodes = Object.values(nodes).filter((candidate) => candidate.layer === node.layer);
        if (layerNodes.length < 2) return false;
        if (layerNodes.filter((candidate) => candidate.type !== 'miniboss' && candidate.id !== node.id).length < 2) return false;
        if ((parentsOf[node.id] ?? []).some((pid) => nodes[pid]?.type === 'miniboss')) return false;
        if (node.nextIds.some((childId) => nodes[childId]?.type === 'miniboss')) return false;
        return true;
      }).map((node) => node.id);
      if (candidates.length === 0) continue;
      const shuffledFallback = shuffle(candidates, rng);
      rng = shuffledFallback.rngState;
      for (const candidateId of shuffledFallback.items) {
        if (minibossCount >= 1) break;
        const originalType = nodes[candidateId].type;
        nodes[candidateId].type = 'miniboss';
        if (!hasMinibossFreePath(nodes)) {
          nodes[candidateId].type = originalType;
          continue;
        }
        minibossCount += 1;
      }
    }
  }

  // 「以战养战」可达性保底：沿 n0 → n19 路径将冗余非战斗节点转为 battle 直到非终局战斗数 >= 4；
  // 层 8 全营地（不在候选范围）与 chest >= 2、shop >= 1 不变量保持不变。
  while (maxNonFinalBattlesOnPath(nodes) < OBJECTIVE_BATTLE_HARDENED_TARGET) {
    const path = bestBattlePathNodeIds(nodes);
    const countType = (type: MapNode['type']): number => Object.values(nodes).filter((node) => node.type === type).length;
    const convertId = path.find((id) => {
      const node = nodes[id];
      if (!node || node.layer < 1 || node.layer > 7) return false;
      if (node.type === 'camp') return true;
      if (node.type === 'chest') return countType('chest') > 2;
      if (node.type === 'shop') return countType('shop') > 1;
      if (node.type === 'event') return countType('event') > 2;
      return false;
    });
    if (!convertId) break;
    nodes[convertId].type = 'battle';
  }

  // 最短战斗下限保底：任何 n0 → n19 路线至少经历 MIN_NON_FINAL_BATTLES_ON_PATH 场非终局战斗，
  // 仅转化最短战斗路径上的冗余非战斗节点，保持 chest >= 2、shop >= 1 与层 8 全营地不变量。
  while (minNonFinalBattlesOnPath(nodes) < MIN_NON_FINAL_BATTLES_ON_PATH) {
    const path = shortestBattlePathNodeIds(nodes);
    const countType = (type: MapNode['type']): number => Object.values(nodes).filter((node) => node.type === type).length;
    const convertible = path
      .map((id) => nodes[id])
      .filter((node): node is MapNode => {
        if (!node || node.layer < 1 || node.layer > 7) return false;
        if (node.type === 'battle' || node.type === 'miniboss') return false;
        if (node.type === 'chest') return countType('chest') > 2;
        if (node.type === 'shop') return countType('shop') > 1;
        if (node.type === 'event') return countType('event') > 2;
        return node.type === 'camp';
      });
    const target = convertible.find((node) => node.type === 'camp')
      ?? convertible.find((node) => node.type === 'chest')
      ?? convertible.find((node) => node.type === 'shop')
      ?? convertible.find((node) => node.type === 'event');
    if (!target) break;
    target.type = 'battle';
  }

  return { nodes, rng };
}

/** 统计地图中段强敌（miniboss）节点数量 */
export function countMinibossNodes(nodes: Record<string, MapNode>): number {
  return Object.values(nodes).filter((node) => node.type === 'miniboss').length;
}

/** 统计地图奇遇（event）节点数量 */
export function countEventNodes(nodes: Record<string, MapNode>): number {
  return Object.values(nodes).filter((node) => node.type === 'event').length;
}

/** 沿 n0 → n19 的 DAG 拓扑 DP 求单条可达路径上 battle/miniboss 节点数的最大值 */
function bestBattlePathNodeIds(nodes: Record<string, MapNode>): string[] {
  const memo = new Map<string, { count: number; next: string | null }>();
  const visit = (id: string): { count: number; next: string | null } => {
    const cached = memo.get(id);
    if (cached) return cached;
    const node = nodes[id];
    if (!node) return { count: -1, next: null };
    const self = node.type === 'battle' || node.type === 'miniboss' ? 1 : 0;
    if (node.nextIds.length === 0) {
      const leaf = { count: self, next: null };
      memo.set(id, leaf);
      return leaf;
    }
    let best: { count: number; next: string | null } = { count: -1, next: null };
    for (const nextId of node.nextIds) {
      if (!nodes[nextId]) continue;
      const child = visit(nextId);
      if (child.count > best.count) best = { count: child.count, next: nextId };
    }
    const result = best.count < 0 ? { count: -1, next: null } : { count: self + best.count, next: best.next };
    memo.set(id, result);
    return result;
  };
  const path: string[] = [];
  const seen = new Set<string>();
  let cursor: string | null = 'n0';
  while (cursor && nodes[cursor] && !seen.has(cursor)) {
    seen.add(cursor);
    path.push(cursor);
    cursor = visit(cursor).next;
  }
  return path;
}

/** 全局图连通检查：从 n0 出发不经过任何 miniboss 节点，是否仍可达 OUTER_BOSS_NODE_ID */
export function hasMinibossFreePath(nodes: Record<string, MapNode>): boolean {
  const start = nodes['n0'];
  if (!start) return false;
  const visited = new Set<string>();
  const queue: string[] = ['n0'];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const node = nodes[id];
    if (!node) continue;
    if (id === OUTER_BOSS_NODE_ID) return true;
    if (node.type === 'miniboss') continue;
    for (const nextId of node.nextIds) {
      if (!visited.has(nextId) && nodes[nextId] && nodes[nextId].type !== 'miniboss') {
        queue.push(nextId);
      }
    }
  }
  return false;
}

/** 沿 n0 → n19 的 DAG 拓扑 DP 求单条可达路径上 battle/miniboss 节点数的最小值 */
function shortestBattlePathNodeIds(nodes: Record<string, MapNode>): string[] {
  const INF = Number.POSITIVE_INFINITY;
  const memo = new Map<string, { count: number; next: string | null }>();
  const visit = (id: string): { count: number; next: string | null } => {
    const cached = memo.get(id);
    if (cached) return cached;
    const node = nodes[id];
    if (!node) return { count: INF, next: null };
    const self = node.type === 'battle' || node.type === 'miniboss' ? 1 : 0;
    if (node.nextIds.length === 0) {
      const leaf = { count: id === OUTER_BOSS_NODE_ID ? self : INF, next: null };
      memo.set(id, leaf);
      return leaf;
    }
    let best: { count: number; next: string | null } = { count: INF, next: null };
    for (const nextId of node.nextIds) {
      if (!nodes[nextId]) continue;
      const child = visit(nextId);
      if (child.count < best.count) best = { count: child.count, next: nextId };
    }
    const result = best.count === INF ? { count: INF, next: null } : { count: self + best.count, next: best.next };
    memo.set(id, result);
    return result;
  };
  const path: string[] = [];
  const seen = new Set<string>();
  let cursor: string | null = 'n0';
  while (cursor && nodes[cursor] && !seen.has(cursor)) {
    seen.add(cursor);
    path.push(cursor);
    cursor = visit(cursor).next;
  }
  return path;
}

export function minNonFinalBattlesOnPath(nodes: Record<string, MapNode>): number {
  return shortestBattlePathNodeIds(nodes).filter((id) => {
    const type = nodes[id]?.type;
    return type === 'battle' || type === 'miniboss';
  }).length;
}

export function maxNonFinalBattlesOnPath(nodes: Record<string, MapNode>): number {
  return bestBattlePathNodeIds(nodes).filter((id) => {
    const type = nodes[id]?.type;
    return type === 'battle' || type === 'miniboss';
  }).length;
}

export function generateOuterMap(rngState: number): EngineResult<Record<string, MapNode>> {
  let seed = rngState;
  let built = buildOuterMapAttempt(seed);
  for (let attempt = 1; attempt < 16; attempt += 1) {
    const okMiniboss = countMinibossNodes(built.nodes) >= 1;
    const okMinibossFree = hasMinibossFreePath(built.nodes);
    const okBattles = maxNonFinalBattlesOnPath(built.nodes) >= OBJECTIVE_BATTLE_HARDENED_TARGET;
    const okMinBattles = minNonFinalBattlesOnPath(built.nodes) >= MIN_NON_FINAL_BATTLES_ON_PATH;
    const okEvents = countEventNodes(built.nodes) >= 2;
    if (okMiniboss && okMinibossFree && okBattles && okMinBattles && okEvents) break;
    seed = nextRandom(built.rng).rngState;
    built = buildOuterMapAttempt(seed);
  }
  const events: GameEvent[] = [{ type: 'NODE_UNLOCKED', label: 'n0', value: 1 }];
  return { nextState: built.nodes, events, rngState: built.rng };
}

export function getVisibleNodeIds(nodes: Record<string, MapNode>, _currentNodeId: string): string[] {
  return Object.keys(nodes);
}

export function getNewNodeCount(nodes: Record<string, MapNode>): number {
  return Object.values(nodes).filter((node) => node.visited).length - 1;
}

export const PROLOGUE_NODE_IDS = {
  start: 'n0',
  battle1: 'pro_battle_1',
  miasma: 'pro_miasma',
  daoheart: 'pro_daoheart',
  sealBoss: 'pro_seal_boss',
} as const;

/** 序章线性节点顺序：入画口 → 初阵 → 墨障 → 问心 → 封魔 */
export const PROLOGUE_NODE_CHAIN: readonly string[] = [
  PROLOGUE_NODE_IDS.start,
  PROLOGUE_NODE_IDS.battle1,
  PROLOGUE_NODE_IDS.miasma,
  PROLOGUE_NODE_IDS.daoheart,
  PROLOGUE_NODE_IDS.sealBoss,
];

/** 三百年前「封魔残章」五节点线性画卷：n0 → pro_battle_1 → pro_miasma → pro_daoheart → pro_seal_boss */
export function generatePrologueMap(): Record<string, MapNode> {
  const node = (
    id: string,
    layer: number,
    type: MapNode['type'],
    nextIds: string[],
    opts: { visited?: boolean; unlocked?: boolean } = {},
  ): MapNode => ({
    id,
    layer,
    lane: 1,
    type,
    nextIds,
    visited: opts.visited ?? false,
    unlocked: opts.unlocked ?? false,
    cleared: false,
    revealed: true,
  });
  return {
    [PROLOGUE_NODE_IDS.start]: node(PROLOGUE_NODE_IDS.start, 0, 'start', [PROLOGUE_NODE_IDS.battle1], { visited: true, unlocked: true }),
    [PROLOGUE_NODE_IDS.battle1]: node(PROLOGUE_NODE_IDS.battle1, 1, 'battle', [PROLOGUE_NODE_IDS.miasma], { unlocked: true }),
    [PROLOGUE_NODE_IDS.miasma]: node(PROLOGUE_NODE_IDS.miasma, 2, 'battle', [PROLOGUE_NODE_IDS.daoheart]),
    [PROLOGUE_NODE_IDS.daoheart]: node(PROLOGUE_NODE_IDS.daoheart, 3, 'battle', [PROLOGUE_NODE_IDS.sealBoss]),
    [PROLOGUE_NODE_IDS.sealBoss]: node(PROLOGUE_NODE_IDS.sealBoss, 4, 'elite', []),
  };
}

/** 旧导出名保留：转发至序章画卷生成（SPEC-061 起序章即三百年前封魔残章） */
export function generateTutorialMap(): Record<string, MapNode> {
  return generatePrologueMap();
}
