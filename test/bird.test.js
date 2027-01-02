import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear, beingsOf } from '../src/life.js';
import { bird } from '../src/things/bird.js';
import { fox } from '../src/things/fox.js';
import { grass } from '../src/things/grass.js';
import { things } from '../src/things/index.js';
import { tree } from '../src/things/tree.js';
import { saved } from '../src/past/index.js';
import { createHistory, goLive, step, way } from '../src/world.js';

const until = things.slice(0, bird.day);
const history = createHistory(until, undefined, saved.filter(({ day }) => day < bird.day));

// Flache, helle Welt ohne Lebewesen.
function sky(light = 3) {
  const state = history.at(bird.day);
  state.beings = [];
  state.foxes = [];
  state.tick = 100_000;
  state.ground.height.fill(0);
  state.water.depth.fill(0);
  state.windfall.fill(0);
  state.sun.light.fill(light);
  return state;
}

function release(state, at, { energy = 30, age = 3000, trees = {}, up = 20, ...genes } = {}) {
  const being = bear(state, bird, { at, energy }, chanceOf(state));
  Object.assign(being, { up, vx: 0, vy: 0, goal: null, scared: 0, busy: 0, seed: null });
  being.born = state.tick - age;
  being.experience.trees = trees;
  Object.assign(being.genes, { speed: 0.4, flock: 0.8, shy: 10 }, genes);
  return being;
}

function grow(state, at, fruit = 0) {
  const host = bear(state, tree, { at, energy: 20 }, chanceOf(state));
  Object.assign(host, { size: 1, fruit });
  host.genes.tall = 20;
  return host;
}

function pass(state, ticks) {
  for (let i = 0; i < ticks; i++) {
    bird.step(state, chanceOf(state));
    state.tick++;
  }
}

test('die Vögel leben eine halbe Stunde weiter, ohne den Himmel zu füllen', () => {
  const state = goLive(history.at(bird.day), 6);
  for (let i = 0; i < 54_000; i++) step(state, until);
  const birds = beingsOf(state, bird);
  assert.ok(birds.length > 0 && birds.length < 90, `Vögel: ${birds.length}`);
  assert.ok(Math.max(...birds.map((being) => being.generation)) > 3);
  assert.ok(birds.every((being) => being.up >= state.ground.height[Math.floor(being.at)] - 1));
});

test('hungrig frisst er Früchte, lässt etwas fallen und trägt den Kern fort', () => {
  const state = sky();
  const host = grow(state, 100, 6);
  const being = release(state, 80, { energy: 15 });
  pass(state, 200);
  assert.ok(host.fruit < 6 && being.energy > 15);
  assert.ok(state.windfall.some((fruit) => fruit > 0.3));
  assert.equal(being.seed.id, host.id);
  pass(state, 1500);
  const seeds = beingsOf(state, tree).filter(({ size }) => size === 0);
  assert.ok(seeds.length > 0);
  assert.deepEqual(seeds[0].parents, [host.id]);
});

test('nachts schläft er im Baum', () => {
  const state = sky(0);
  const host = grow(state, 100);
  const being = release(state, 70);
  pass(state, 400);
  assert.equal(being.goal.why, 'roost');
  assert.ok(being.vx === 0 && Math.abs(way(being.at, host.at)) < 6);
});

test('wer den Schwarm sucht, fliegt am Ende mit ihm', () => {
  const spread = (flock) => {
    const state = sky();
    const birds = [0, 1, 2, 3, 4, 5].map((i) =>
      release(state, 100 + i * 5, { flock, energy: 32, up: 25 + i }));
    pass(state, 300);
    return new Set(birds.map((being) => Math.sign(being.vx))).size;
  };
  assert.equal(spread(1), 1);
  assert.equal(spread(0), 2);
});

test('im selben Baum lernt einer vom anderen, welcher Baum sich lohnt', () => {
  // Nicht satt genug für Junge, denn die wüssten noch nichts und lernten mit.
  const state = sky(0);
  const host = grow(state, 100);
  const far = grow(state, 200);
  release(state, 100, { energy: 18, trees: { [far.id]: 1, [host.id]: 1 } });
  const young = release(state, 104, { energy: 18, trees: { 12345: 1 } });
  pass(state, 400);
  assert.ok(young.experience.trees[far.id] > 0.6);
  assert.ok(!(12345 in young.experience.trees));
});

test('am Boden scheucht der Fuchs ihn auf', () => {
  const state = sky();
  bear(state, grass, { at: 100, energy: 11 }, chanceOf(state));
  const being = release(state, 100.5, { energy: 10, up: 0 });
  pass(state, 5);
  assert.equal(being.goal.why, 'peck');
  state.foxes = [{ at: 105, loud: 0.9 }];
  pass(state, 40);
  assert.ok(being.up > 2);
});

test('ein hungriger Fuchs ohne Beute sammelt Früchte auf', () => {
  const state = sky();
  const being = bear(state, fox, { at: 100, energy: 30 }, chanceOf(state));
  Object.assign(being, { goal: null, rest: 0 });
  being.genes.sight = 30;
  being.experience.places = new Array(16).fill(0.3);
  being.experience.leap = 5;
  state.windfall[110] = 1;
  for (let i = 0; i < 80; i++) fox.step(state, chanceOf(state));
  assert.ok(being.energy > 45);
  assert.equal(state.windfall[110], 0);
});
