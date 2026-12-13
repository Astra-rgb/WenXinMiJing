export function moveElement<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
    return items.slice();
  }
  const next = items.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function compact<T>(items: (T | null)[]): T[] {
  return items.filter((item): item is T => item !== null);
}

export function groupBy<T, K extends string | number>(items: T[], keyOf: (item: T) => K): Record<string, T[]> {
  const result: Record<string, T[]> = {};
  for (const item of items) {
    const key = String(keyOf(item));
    if (!result[key]) result[key] = [];
    result[key].push(item);
  }
  return result;
}
