import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear } from '../src/life.js';
import { grass } from '../src/things/grass.js';
import { things } from '../src/things/index.js';
import { rain } from '../src/things/rain.js';
import { WIDTH, createHistory, goLive, step } from '../src/world.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);
const waterIn = ({ air, depth, soil, clouds }) =>
  air + sum(depth) + sum(soil) + sum(clouds.map((cloud) => cloud.water));
const until = things.slice(0, grass.day);
const history = createHistory(until);

// Flacher Boden ohne Wolken, überall gleich feucht.
function meadow(moisture) {
  const state = history.at(grass.day);
  state.beings = [];
  state.ground.height.fill(0);
  state.ground.roots.fill(0);
  state.water.depth.fill(0);
  state.water.soil.fill(moisture);
  state.water.clouds = [];
  state.water.air = 0;
  return state;
}

function plant(state, at, genes) {
  const tuft = bear(state, grass, { at, energy: 5 }, chanceOf(state));
  Object.assign(tuft.genes, { moist: 0.5, tall: 0.5, cast: 5 }, genes);
  return tuft;
}

test('das Gras breitet sich aus, vererbt und lebt eine halbe Stunde weiter', () => {
  const state = goLive(history.at(grass.day), 3);
  const total = waterIn(state.water);
  assert.ok(state.beings.length > 40);
  for (let i = 0; i < 54_000; i++) step(state, until);
  assert.ok(state.beings.length > 0);
  assert.ok(Math.max(...state.beings.map((being) => being.generation)) > 15);
  assert.equal(new Set(state.beings.map((being) => being.at)).size, state.beings.length);
  assert.ok(Math.abs(waterIn(state.water) - total) < 1e-6);
  assert.ok(Math.min(...state.water.soil) >= 0);
  assert.ok(Math.min(...state.ground.roots) >= 0 && Math.max(...state.ground.roots) <= 1);
});

test('es gedeiht, wo der Boden zu ihm passt, und trinkt ihn leer', () => {
  const state = meadow(0.5);
  const fits = plant(state, 50, { moist: 0.5 });
  const parched = plant(state, 150, { moist: 1 });
  for (let i = 0; i < 100; i++) grass.step(state, chanceOf(state));
  assert.ok(fits.energy > 5 && parched.energy < 5);
  assert.ok(state.water.soil[50] < state.water.soil[150]);
});

test('hohe Nachbarn nehmen Licht', () => {
  const state = meadow(0.5);
  const shaded = plant(state, 50, { tall: 0.2 });
  const free = plant(state, 150, { tall: 0.2 });
  plant(state, 49, { tall: 1 });
  plant(state, 51, { tall: 1 });
  for (let i = 0; i < 100; i++) grass.step(state, chanceOf(state));
  assert.ok(shaded.energy < free.energy);
});

test('in tiefem Wasser ertrinkt es', () => {
  const state = meadow(0.5);
  const drowning = plant(state, 50);
  const dry = plant(state, 150);
  state.water.depth[50] = 5;
  for (let i = 0; i < 200; i++) grass.step(state, chanceOf(state));
  assert.ok(drowning.energy < dry.energy);
});

test('Wurzeln halten den Berg fest', () => {
  const eroded = [0, 0.8].map((grip) => {
    const state = meadow(1);
    const { ground, water } = state;
    ground.height.forEach((_, x) => { ground.height[x] = Math.abs(x - WIDTH / 2) / 4; });
    ground.roots.fill(grip);
    water.depth.fill(1);
    const peak = ground.height[0];
    for (let i = 0; i < 1000; i++) rain.step(state, { next: () => 1, drift: () => 0 });
    return peak - ground.height[0];
  });
  assert.ok(eroded[1] < eroded[0] * 0.6, `ohne ${eroded[0]}, mit ${eroded[1]}`);
});
