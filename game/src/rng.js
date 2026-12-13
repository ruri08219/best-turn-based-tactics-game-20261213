// rng.js — deterministic seeded random numbers (mulberry32). Every hit roll and AI
// tie-break draws from one stream, so a seed always replays the same battle.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  const nextFloat = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    nextFloat,
    nextInt: (maxExclusive) => Math.floor(nextFloat() * maxExclusive),
    rollPercent: () => Math.floor(nextFloat() * 100),   // 0..99 for hit rolls
    pick: (list) => list[Math.floor(nextFloat() * list.length)],
  };
}
