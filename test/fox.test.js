import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear, beingsOf } from '../src/life.js';
import { fox } from '../src/things/fox.js';
import { grass } from '../src/things/grass.js';
import { hare } from '../src/things/hare.js';
import { things } from '../src/things/index.js';
import { createHistory, goLive, step } from '../src/world.js';

const until = things.slice(0, fox.day);
const history = createHistory(until);

// Flache, trockene, helle Welt mit einem hungrigen Fuchs bei 100 und ohne Gras.
function plain(light = 3) {
  const state = history.at(fox.day);
  const [being] = beingsOf(state, fox);
  state.tick = 100_000;
  state.beings = [being];
  state.foxes = [];
  state.ground.height.fill(0);
  state.water.depth.fill(0);
  state.sun.light.fill(light);
  Object.assign(being, { at: 100, energy: 40, goal: null, rest: 0, born: state.tick - 3000 });
  Object.assign(being.genes, { sight: 30, speed: 0.7, sly: 1 });
  being.experience.places.fill(0.3);
  being.experience.leap = 5;
  return { state, being, chance: chanceOf(state) };
}

function settle(state, at, chance, { age = 4000, ...genes } = {}) {
  const other = bear(state, hare, { at, energy: 30 }, chance);
  Object.assign(other, { goal: null, eaten: 0, waste: 0, seed: null, born: state.tick - age });
  Object.assign(other.genes, { sight: 10, speed: 0.1, learn: 0.5 }, genes);
  other.experience.places = new Array(16).fill(0.3);
  return other;
}

test('Fuchs, Hase und Gras leben eine halbe Stunde miteinander', () => {
  const state = goLive(history.at(fox.day), 7);
  for (let i = 0; i < 54_000; i++) step(state, until);
  const foxes = beingsOf(state, fox);
  assert.ok(foxes.length > 0 && foxes.length < 8, `Füchse: ${foxes.length}`);
  assert.ok(foxes.some((being) => being.generation > 0));
  assert.ok(beingsOf(state, hare).length > 1);
  assert.ok(beingsOf(state, grass).length > 10);
});

test('er schleicht sich an, rennt los, wird satt und traut sich danach mehr zu', () => {
  const { state, being, chance } = plain();
  const prey = settle(state, 112, chance);
  fox.step(state, chance);
  assert.equal(being.goal.why, 'stalk');
  for (let i = 0; i < 200 && prey.energy > 0; i++) fox.step(state, chance);
  assert.ok(prey.energy <= 0 && being.energy > 50);
  assert.ok(being.experience.leap > 5);
  assert.equal(being.goal.why, 'rest');
});

test('nach einem Fehlversuch will er näher heran', () => {
  const { state, being, chance } = plain();
  const prey = settle(state, 104, chance);
  being.genes.speed = 0.35;
  for (let i = 0; i < 120; i++) {
    prey.at = (prey.at + 0.4) % 256;
    fox.step(state, chance);
  }
  assert.ok(prey.energy > 0);
  assert.ok(being.experience.leap < 5);
});

test('satt lässt er die Hasen in Ruhe, junge Hasen und hohes Gras übersieht er', () => {
  const why = (prepare) => {
    const { state, being, chance } = plain();
    prepare(state, being, chance);
    fox.step(state, chance);
    return being.goal.why;
  };
  const near = (state, chance, options) => settle(state, 110, chance, options);
  assert.equal(why((state, being, chance) => near(state, chance)), 'stalk');
  assert.equal(why((state, being, chance) => {
    near(state, chance);
    being.energy = 90;
  }), 'rest');
  assert.equal(why((state, being, chance) => near(state, chance, { age: 100 })), 'search');
  assert.equal(why((state, being, chance) => {
    near(state, chance);
    bear(state, grass, { at: 110, energy: 11 }, chance).genes.tall = 1;
  }), 'search');
});

test('ein wacher Hase flieht, ein schlafender nur, wenn Licht auf ihn fällt', () => {
  const flees = (light, asleep) => {
    const { state, chance } = plain(light);
    const prey = settle(state, 104, chance);
    if (asleep) prey.goal = { to: 104, why: 'sleep' };
    state.foxes = [{ at: 100, loud: 0.9 }];
    state.tick = 100_001 - prey.id;
    hare.step(state, chance);
    return prey.at > 104;
  };
  assert.ok(flees(3, false));
  assert.ok(!flees(0, true));
  assert.ok(flees(0.5, true));
});

test('Junge gibt es nur mit Revier und genug Hasen', () => {
  const young = (hares, rival) => {
    const { state, being, chance } = plain();
    being.energy = 99;
    for (let i = 0; i < hares; i++) settle(state, 90 + i, chance);
    if (rival) {
      const other = structuredClone(being);
      state.beings.push(Object.assign(other, { id: 99_999, at: 130, energy: 70 }));
    }
    const before = beingsOf(state, fox).length;
    fox.step(state, chance);
    return beingsOf(state, fox).length - before;
  };
  assert.equal(young(20, false), 1);
  assert.equal(young(20, true), 0);
  assert.equal(young(3, false), 0);
});
