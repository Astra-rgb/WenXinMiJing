export interface RandomResult<T> {
  value: T;
  rngState: number;
}

export function normalizeSeed(seed: number): number {
  return Number.isFinite(seed) ? seed >>> 0 : 1;
}

export function nextRandom(rngState: number): RandomResult<number> {
  const state = normalizeSeed(rngState);
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, rngState: next };
}

export function randomInt(rngState: number, minInclusive: number, maxInclusive: number): RandomResult<number> {
  const rolled = nextRandom(rngState);
  const span = maxInclusive - minInclusive + 1;
  return {
    value: minInclusive + Math.floor(rolled.value * span),
    rngState: rolled.rngState,
  };
}

export function randomChance(rngState: number, probability: number): RandomResult<boolean> {
  const rolled = nextRandom(rngState);
  return { value: rolled.value < probability, rngState: rolled.rngState };
}

export function randomPick<T>(rngState: number, items: readonly T[]): RandomResult<T | undefined> {
  if (items.length === 0) return { value: undefined, rngState };
  const picked = randomInt(rngState, 0, items.length - 1);
  return { value: items[picked.value], rngState: picked.rngState };
}

export interface WeightedOption<T> {
  value: T;
  weight: number;
}

export function weightedPick<T>(rngState: number, options: readonly WeightedOption<T>[]): RandomResult<T | undefined> {
  const total = options.reduce((sum, option) => sum + Math.max(0, option.weight), 0);
  if (total <= 0) return { value: undefined, rngState };
  const rolled = nextRandom(rngState);
  let cursor = rolled.value * total;
  for (const option of options) {
    cursor -= Math.max(0, option.weight);
    if (cursor < 0) return { value: option.value, rngState: rolled.rngState };
  }
  const last = options[options.length - 1];
  return { value: last.value, rngState: rolled.rngState };
}
