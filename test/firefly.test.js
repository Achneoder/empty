import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear } from '../src/life.js';
import { firefly } from '../src/things/firefly.js';
import { grass } from '../src/things/grass.js';
import { things } from '../src/things/index.js';
import { WIDTH, createHistory, goLive, step } from '../src/world.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);
const waterIn = ({ air, depth, soil, clouds }) =>
  air + sum(depth) + sum(soil) + sum(clouds.map((cloud) => cloud.water));
const until = things.slice(0, firefly.day);
const history = createHistory(until);
const swarmOf = (state) => state.beings.filter((being) => being.kind === 'firefly');

// Eine flache, dunkle Welt ohne Lebewesen.
function night() {
  const state = history.at(firefly.day);
  state.beings = [];
  state.ground.height.fill(0);
  state.water.depth.fill(0);
  state.water.soil.fill(0.5);
  return state;
}

function release(state, at, { larva = false, energy = 7, phase = 0, ...genes } = {}) {
  const being = bear(state, firefly, { at, energy }, chanceOf(state));
  Object.assign(being, { larva, up: 3, glow: 0, phase, to: null });
  Object.assign(being.genes, { tempo: 0.02, heed: 0.3, bright: 0.5 }, genes);
  being.experience.tempo = being.genes.tempo;
  return being;
}

// Nur die Glühwürmchen rechnen. `light` ist das Licht ohne sie.
function glow(state, ticks, light = 0, watch = () => {}) {
  for (let i = 0; i < ticks; i++) {
    state.sun.light.fill(light);
    firefly.step(state, chanceOf(state));
    state.tick++;
    watch();
  }
}

test('die Glühwürmchen leben eine halbe Stunde weiter, ohne die Welt zu füllen', () => {
  const state = goLive(history.at(firefly.day), 3);
  const total = waterIn(state.water);
  for (let i = 0; i < 54_000; i++) step(state, until);
  const swarm = swarmOf(state);
  assert.ok(swarm.length > 0 && swarm.length < 2 * WIDTH);
  assert.ok(Math.max(...swarm.map((being) => being.generation)) > 3);
  assert.ok(Math.abs(waterIn(state.water) - total) < 1e-6);
  assert.ok(Math.min(...state.water.soil) >= 0);
});

test('sie leuchten nur im Dunkeln und erhellen den Boden', () => {
  const state = night();
  const being = release(state, 100, { phase: 0.99 });
  glow(state, 1, 3);
  assert.equal(being.glow, 0);
  assert.equal(state.sun.light[100], 3);
  glow(state, 1, 0);
  assert.equal(being.glow, 1);
  assert.ok(state.sun.light[100] > 0.15 && state.sun.light[150] === 0);
});

test('zwei Nachbarn lernen einen gemeinsamen Takt, zwei entfernte nicht', () => {
  const apart = (from, to) => {
    const state = night();
    const slow = release(state, from, { tempo: 0.018 });
    const quick = release(state, to, { tempo: 0.022, phase: 0.5 });
    glow(state, 1500);
    return Math.abs(slow.experience.tempo - quick.experience.tempo);
  };
  assert.ok(apart(100, 103) < apart(50, 180));
  assert.ok(Math.abs(apart(50, 180) - 0.004) < 1e-9);
});

test('ein Paar legt nur Eier, wenn beide zugleich leuchten', () => {
  const eggs = (phase) => {
    const state = night();
    release(state, 100, { phase: 0.99, energy: 12, heed: 0 });
    release(state, 102, { phase, energy: 12, heed: 0 });
    glow(state, 10);
    return swarmOf(state).filter((being) => being.larva).length;
  };
  assert.ok(eggs(0.98) > 0);
  assert.equal(eggs(0.4), 0);
});

test('Larven warten auf Dunkelheit und Gras', () => {
  const state = night();
  bear(state, grass, { at: 50, energy: 8 }, chanceOf(state));
  const near = release(state, 50, { larva: true });
  const bare = release(state, 150, { larva: true });
  glow(state, 1800, 3);
  assert.ok(near.larva);
  glow(state, 1800, 0);
  assert.ok(!near.larva && bare.larva);
});

test('Tau gibt es nur am Gras', () => {
  const state = night();
  bear(state, grass, { at: 50, energy: 8 }, chanceOf(state));
  const drinking = release(state, 50, { energy: 4 });
  const thirsty = release(state, 150, { energy: 4 });
  glow(state, 200, 3);
  assert.ok(drinking.energy > 4 && thirsty.energy < 4);
});
