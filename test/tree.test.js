import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear } from '../src/life.js';
import { hare } from '../src/things/hare.js';
import { things } from '../src/things/index.js';
import { crownOf, heightOf, tree } from '../src/things/tree.js';
import { WIDTH, createHistory, goLive, step } from '../src/world.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);
const waterIn = ({ air, depth, soil, clouds }) =>
  air + sum(depth) + sum(soil) + sum(clouds.map((cloud) => cloud.water));
const until = things.slice(0, tree.day);
const history = createHistory(until);
const treesOf = (state) => state.beings.filter((being) => being.kind === 'tree');

// Flacher, gleichmäßig feuchter und heller Boden ohne Lebewesen.
function clearing(light = 3) {
  const state = history.at(tree.day);
  state.beings = [];
  state.ground.height.fill(0);
  state.ground.roots.fill(0);
  state.water.depth.fill(0);
  state.water.soil.fill(0.5);
  state.sun.light.fill(light);
  return state;
}

function plant(state, at, size, genes) {
  const being = bear(state, tree, { at, energy: 5 }, chanceOf(state));
  being.size = size;
  Object.assign(being.genes, { moist: 0.5, tall: 20, wide: 1 }, genes);
  return being;
}

// Nur der Baum rechnet. Das Licht kommt jeden Tick neu.
function grow(state, ticks, light = 3) {
  for (let i = 0; i < ticks; i++) {
    state.sun.light.fill(light);
    tree.step(state, chanceOf(state));
    state.tick++;
  }
}

test('der Wald lebt eine halbe Stunde weiter, ohne die Welt zu füllen', () => {
  const state = goLive(history.at(tree.day), 3);
  const total = waterIn(state.water);
  for (let i = 0; i < 54_000; i++) step(state, until);
  const standing = treesOf(state).filter((being) => being.size > 0);
  assert.ok(standing.length > 0 && standing.length <= WIDTH / 16);
  assert.ok(Math.max(...treesOf(state).map((being) => being.generation)) > 3);
  assert.ok(Math.abs(waterIn(state.water) - total) < 1e-6);
  assert.ok(Math.min(...state.water.soil) >= 0);
  assert.ok(Math.max(...state.ground.roots) <= 1);
});

test('er wirft Schatten, hält den Hang und trinkt', () => {
  const state = clearing();
  const being = plant(state, 100, 1);
  grow(state, 200);
  assert.ok(state.sun.light[100] < state.sun.light[200]);
  assert.ok(state.ground.roots[100] > 0.2 && state.ground.roots[200] === 0);
  assert.ok(state.water.soil[100] < state.water.soil[200]);
  assert.ok(crownOf(being) < heightOf(being));
});

test('der höhere Baum nimmt dem niedrigeren das Licht', () => {
  const state = clearing();
  const low = plant(state, 104, 0.5, { tall: 10 });
  const free = plant(state, 200, 0.5, { tall: 10 });
  plant(state, 100, 1, { tall: 26 });
  grow(state, 50);
  assert.ok(low.energy < free.energy);
});

test('Hasen knabbern an jungen Bäumen, nicht an großen', () => {
  const state = clearing(0);
  const eaten = plant(state, 50, 0.1);
  const safe = plant(state, 150, 0.1);
  const tall = plant(state, 100, 1);
  const alone = plant(state, 200, 1);
  for (const at of [50, 100]) bear(state, hare, { at, energy: 20 }, chanceOf(state));
  grow(state, 20, 0);
  assert.ok(eaten.energy < safe.energy);
  assert.equal(tall.energy, alone.energy);
});

test('ein Samen ruht, bis die Stelle passt', () => {
  const state = clearing();
  const dry = plant(state, 50, 0, { moist: 1 });
  const crowded = plant(state, 104, 0);
  plant(state, 100, 1, { tall: 10 });
  const free = plant(state, 200, 0);
  grow(state, 900);
  assert.ok(free.size > 0);
  assert.equal(dry.size, 0);
  assert.equal(crowded.size, 0);

  const night = clearing(0);
  const waiting = plant(night, 50, 0);
  grow(night, 900, 0);
  assert.equal(waiting.size, 0);
});
