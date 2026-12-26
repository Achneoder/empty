import assert from 'node:assert/strict';
import { test } from 'node:test';
import { things } from '../src/things/index.js';
import { rain } from '../src/things/rain.js';
import { createHistory, step } from '../src/world.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);
const waterIn = ({ air, depth, soil, clouds }) =>
  air + sum(depth) + sum(soil) + sum(clouds.map((cloud) => cloud.water));

const until = things.slice(0, rain.day);

test('Wasser und Boden gehen im Kreislauf nicht verloren, und er steht nie still', () => {
  const state = createHistory(until).at(rain.day);
  const total = waterIn(state.water);
  let wet = 0;
  let dry = 0;
  for (let i = 0; i < 60_000; i++) {
    step(state, until);
    if (state.water.clouds.some((cloud) => cloud.raining)) wet++;
    else dry++;
  }
  assert.ok(Math.abs(waterIn(state.water) - total) < 1e-6);
  assert.ok(Math.abs(sum(state.ground.height)) < 1e-6);
  assert.ok(Math.min(...state.water.depth, ...state.water.soil, state.water.air) >= 0);
  assert.ok(Math.max(...state.water.soil) <= 1);
  assert.ok(wet > 6000 && dry > 6000, `Regen ${wet}, trocken ${dry}`);
});

test('Wasser sammelt sich im Tal und trägt den Berg ab', () => {
  const state = createHistory(until).at(rain.day);
  const { ground, water } = state;
  ground.stirs = [];
  ground.height.forEach((_, x) => { ground.height[x] = Math.abs(x - 128) / 4 - 16; });
  water.depth.fill(1);
  water.soil.fill(1);
  water.clouds = [];
  water.air = 0;
  const chance = { next: () => 1, drift: () => 0 };
  const peak = ground.height[0];
  for (let i = 0; i < 2000; i++) rain.step(state, chance);
  assert.ok(water.depth[128] > 3, `Tal ${water.depth[128]}`);
  assert.ok(water.depth[0] < 0.1, `Gipfel ${water.depth[0]}`);
  assert.ok(ground.height[0] < peak);
});
