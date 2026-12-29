import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear, beingsOf } from '../src/life.js';
import { grass } from '../src/things/grass.js';
import { hare } from '../src/things/hare.js';
import { things } from '../src/things/index.js';
import { rain } from '../src/things/rain.js';
import { sun } from '../src/things/sun.js';
import { TICKS_PER_DAY, createHistory, goLive, step, way } from '../src/world.js';

const until = things.slice(0, sun.day);
const history = createHistory(until);
const sum = (values) => values.reduce((a, b) => a + b, 0);

// Klarer Himmel über flachem, feuchtem Boden. Mittag ist bei 50, Nacht bei 178.
function clear() {
  const state = history.at(sun.day);
  state.beings = [];
  state.ground.height.fill(0);
  state.water.depth.fill(0);
  state.water.soil.fill(0.5);
  state.water.clouds = [];
  state.water.air = 0;
  state.sun.at = 50;
  sun.step(state);
  return { state, chance: chanceOf(state) };
}

test('Leben und Wasser halten eine halbe Stunde Tag und Nacht aus', () => {
  const state = goLive(history.at(sun.day), 1);
  const waterIn = ({ air, depth, soil, clouds }) =>
    air + sum(depth) + sum(soil) + sum(clouds.map((cloud) => cloud.water));
  const total = waterIn(state.water);
  for (let i = 0; i < 54_000; i++) step(state, until);
  assert.ok(beingsOf(state, hare).length > 1);
  assert.ok(beingsOf(state, grass).length > 10);
  assert.ok(Math.abs(waterIn(state.water) - total) < 1e-6);
});

test('die Sonne läuft in einem Tag um die Welt, und nie ist überall Tag', () => {
  const { state } = clear();
  const start = state.sun.at;
  const litAt200 = new Set();
  for (let i = 0; i < TICKS_PER_DAY; i++) {
    sun.step(state);
    litAt200.add(state.sun.light[200] > 0);
    if (i % 100 === 0) {
      assert.ok(state.sun.light.some((light) => light === 0));
      assert.ok(state.sun.light.some((light) => light > 3));
    }
  }
  assert.equal(litAt200.size, 2);
  assert.ok(Math.abs(way(start, state.sun.at)) < 1e-6);
});

test('dicke Wolken werfen Schatten', () => {
  const { state } = clear();
  const before = state.sun.light[50];
  state.water.clouds = [{ id: 1, at: 50, water: 60, pace: 1, raining: false }];
  sun.step(state);
  assert.ok(state.sun.light[50] < before * 0.6);
  assert.ok(state.sun.light[90] > 0);
});

test('Gras wächst am Tag und ruht in der Nacht', () => {
  const { state, chance } = clear();
  const plant = (at) => {
    const tuft = bear(state, grass, { at, energy: 5 }, chance);
    Object.assign(tuft.genes, { moist: 0.5, tall: 0.5 });
    return tuft;
  };
  const day = plant(50);
  const night = plant(178);
  for (let i = 0; i < 40; i++) grass.step(state, chance);
  assert.ok(day.energy > 7);
  assert.ok(night.energy < 5 && night.energy > 4.7);
});

test('nur wo es hell ist, verdunstet Wasser', () => {
  const { state } = clear();
  state.water.depth.fill(1);
  state.water.soil.fill(1);
  rain.step(state, { next: () => 1, drift: () => 0 });
  assert.ok(state.water.depth[50] < 1);
  assert.equal(state.water.depth[178], 1);
});

test('nachts schläft der Hase, ohne zu vergessen, wo es gut war', () => {
  const { state, chance } = clear();
  const [first, second] = beingsOf(history.at(sun.day), hare);
  Object.assign(first, { at: 178, energy: 30, goal: null, eaten: 0, waste: 0 });
  Object.assign(second, { at: 178, energy: 5, goal: null, eaten: 0, waste: 0 });
  first.experience.places[Math.floor(178 / 16)] = 0.9;
  state.beings = [first, second];
  for (let i = 0; i < 300; i++, state.tick++) hare.step(state, chance);
  assert.equal(first.at, 178);
  assert.equal(first.experience.places[Math.floor(178 / 16)], 0.9);
  assert.notEqual(second.goal?.why, 'sleep', 'ein hungriger Hase sucht weiter');
});
