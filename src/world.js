import { chanceOf } from './chance.js';
import { buryDead } from './life.js';

// Die Welt ist ein Ring: Wer rechts hinausgeht, kommt links wieder herein.
export const WIDTH = 256;
export const ring = (column) => ((column % WIDTH) + WIDTH) % WIDTH;
// Dasselbe wie ring(x + 1) für Spalten, die schon im Ring liegen, nur viel schneller.
export const nextTo = (column) => (column + 1 === WIDTH ? 0 : column + 1);
// Der kürzeste Weg von a nach b, negativ nach links.
export const way = (a, b) => ring(b - a + WIDTH / 2) - WIDTH / 2;

export const TICKS_PER_SECOND = 30;
// So lange läuft die Welt, bevor das nächste Ding dazukommt.
export const TICKS_PER_DAY = 3600;

const SEED = 20261226;

// Der Zustand besteht nur aus Daten, nie aus Funktionen. So kann man ihn kopieren.
export function emptyWorld(seed = SEED) {
  return { day: 0, tick: 0, chance: seed >>> 0, beings: [], nextBeing: 1 };
}

// Die Dinge handeln in der Reihenfolge, in der sie in die Welt gekommen sind.
export function step(state, things) {
  const chance = chanceOf(state);
  for (const thing of things) {
    if (thing.day <= state.day) thing.step?.(state, chance);
  }
  buryDead(state);
  state.tick++;
}

// Die Vergangenheit: Jeder Tag beginnt mit dem Zustand am Ende des Vortags, dann
// kommt das neue Ding dazu. Neue Dinge können frühere Tage deshalb nie verändern.
// `saved` enthält fertig gerechnete Tage (src/past/), damit nicht jeder Besuch
// wieder bei Tag 0 anfängt.
export function createHistory(things, seed = SEED, saved = []) {
  const days = [emptyWorld(seed)];
  for (const state of saved) days[state.day] = state;
  return {
    latest: things.length,
    at(day) {
      let known = day;
      while (!days[known]) known--;
      while (known < day) {
        const state = structuredClone(days[known]);
        state.day = ++known;
        things[state.day - 1].begin?.(state, chanceOf(state));
        for (let i = 0; i < TICKS_PER_DAY; i++) step(state, things);
        days[known] = state;
      }
      return structuredClone(days[day]);
    },
  };
}

// Die Vergangenheit steht fest, die Zukunft nicht: Ab hier würfelt die Welt neu.
export function goLive(state, seed) {
  state.chance = seed >>> 0;
  return state;
}
