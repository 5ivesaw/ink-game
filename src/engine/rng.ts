export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}

export function nextRng(state: number): [number, number] {
  const value = (state + 0x6d2b79f5) >>> 0;
  let t = value;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, value];
}

export function randomInt(state: number, min: number, max: number): [number, number] {
  const [value, next] = nextRng(state);
  return [Math.floor(value * (max - min + 1)) + min, next];
}

export function randomId(prefix: string, seed: number): string {
  return `${prefix}_${seed.toString(36).padStart(7, '0')}`;
}
