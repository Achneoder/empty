import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear, beingsOf } from '../src/life.js';
import { grass } from '../src/things/grass.js';
import { hare } from '../src/things/hare.js';
import { things } from '../src/things/index.js';
import { WIDTH, createHistory, goLive, step } from '../src/world.js';

const until = things.slice(0, hare.day);
const history = createHistory(until);

// Flache, trockene Welt mit einem einzigen Hasen und ohne Gras.
function plain() {
  const state = history.at(hare.day);
  const [being] = beingsOf(state, hare);
  state.beings = [being];
  state.ground.height.fill(0);
  state.water.depth.fill(0);
  Object.assign(being, { at: 100, energy: 30, goal: null, eaten: 0, waste: 0, born: state.tick });
  Object.assign(being.genes, { sight: 8, speed: 0.4, learn: 0.8 });
  being.experience.places.fill(0.3);
  return { state, being, chance: chanceOf(state) };
}

function plant(state, at, chance) {
  const tuft = bear(state, grass, { at, energy: 10 }, chance);
  tuft.genes.tall = 0.8;
  return tuft;
}

test('Hasen und Gras leben eine halbe Stunde miteinander', () => {
  const state = goLive(history.at(hare.day), 4);
  for (let i = 0; i < 54_000; i++) step(state, until);
  const hares = beingsOf(state, hare);
  assert.ok(hares.length > 1 && hares.length < 60, `Hasen: ${hares.length}`);
  assert.ok(beingsOf(state, grass).length > 10);
  assert.ok(Math.max(...hares.map((being) => being.generation)) > 5);
  assert.ok(hares.every((being) => being.at >= 0 && being.at < WIDTH));
});

test('ein Hase geht zum Gras, frisst es ab und lässt die Stoppeln stehen', () => {
  const { state, being, chance } = plain();
  const tuft = plant(state, 106, chance);
  for (let i = 0; i < 70; i++) hare.step(state, chance);
  assert.ok(being.energy > 30);
  assert.ok(tuft.energy > 3 && tuft.energy < 4, `Rest ${tuft.energy}`);
});

test('er lernt, wo es gut war, und geht später dorthin zurück', () => {
  const { state, being, chance } = plain();
  for (let x = 98; x < 106; x++) plant(state, x, chance);
  for (let i = 0; i < 200; i++, state.tick++) hare.step(state, chance);
  const { places } = being.experience;
  const here = Math.floor(100 / 16);
  assert.equal(places.indexOf(Math.max(...places)), here);

  state.beings = [being];
  being.at = 180;
  being.goal = null;
  hare.step(state, chance);
  assert.equal(being.goal.why, 'search');
  assert.equal(Math.floor(being.goal.to / 16), here);
});

test('enttäuscht ihn ein Ort, erwartet er dort weniger', () => {
  const { state, being, chance } = plain();
  const here = Math.floor(being.at / 16);
  being.experience.places[here] = 0.9;
  being.energy = 100;
  for (let i = 0; i < 60; i++, state.tick++) hare.step(state, chance);
  assert.ok(being.experience.places[here] < 0.3);
});

test('Junge erben die Anlagen, aber nicht das Wissen der Eltern', () => {
  const { state, being, chance } = plain();
  being.born = -10_000;
  being.energy = 55;
  const mate = structuredClone(being);
  mate.id = 9999;
  state.beings.push(mate);
  for (const parent of [being, mate]) parent.experience.places.fill(0.9);
  for (let i = 0; i < 40 && state.beings.length < 3; i++, state.tick++) hare.step(state, chance);
  const [, , young] = state.beings;
  assert.deepEqual(young.parents, [being.id, mate.id]);
  assert.ok(young.experience.places.every((expected) => expected === 0.3));
  assert.ok(Math.abs(young.genes.sight - 8) <= hare.genes.sight.drift);
});

test('was er nicht verdaut, wird wieder Gras von derselben Art', () => {
  const { state, being, chance } = plain();
  const seed = { id: 5, generation: 7, genes: { moist: 0.4, tall: 0.9, cast: 6 } };
  Object.assign(being, { waste: 3.1, seed });
  hare.step(state, chance);
  const [sprout] = beingsOf(state, grass);
  assert.equal(sprout.generation, 8);
  assert.deepEqual(sprout.parents, [5]);
  assert.ok(Math.abs(sprout.genes.tall - 0.9) <= grass.genes.tall.drift);
  assert.equal(being.waste, 0);
});
