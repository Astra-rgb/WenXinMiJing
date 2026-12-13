export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampPercent(value: number): number {
  return clamp(value, 0, 100);
}

export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function spiritRootCurve(value: number): number {
  const normalized = clamp((value - 1) / 99, 0, 1);
  return normalized ** 1.25;
}

export function sumRecord(values: Record<string, number>): number {
  return Object.values(values).reduce((sum, value) => sum + value, 0);
}
