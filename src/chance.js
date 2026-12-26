// Zufall, dessen Stand im Zustand der Welt liegt (Mulberry32). Dadurch lässt
// sich jeder Moment der Welt kopieren und genauso wiederholen.
export function chanceOf(state) {
  const next = () => {
    state.chance = (state.chance + 0x6d2b79f5) >>> 0;
    let t = state.chance;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (low, high) => low + (high - low) * next(),
    // Glockenförmig um 0, immer zwischen -1 und 1.
    drift: () => ((next() + next() + next()) / 3) * 2 - 1,
  };
}
