import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chanceOf } from '../src/chance.js';
import { bear, beingsOf, inheritGenes } from '../src/life.js';
import { emptyWorld, step } from '../src/world.js';

// Eine Probe-Art nur für die Tests. Sie frisst umso besser, je näher ihre Größe
// an dem liegt, was die Umgebung hergibt. Niemand sagt ihr, welche Größe gut ist.
function probe(food, capacity = 200) {
  return {
    id: 'probe',
    day: 1,
    genes: { size: { min: 0, max: 10, drift: 0.4 } },
    step(state, chance) {
      const beings = beingsOf(state, this);
      const share = Math.min(1, capacity / beings.length);
      for (const being of beings) {
        const fit = Math.max(0, 1 - Math.abs(being.genes.size - food) / 10);
        being.energy += 2 * fit * share - 1;
        if (being.energy > 10) {
          being.energy -= 5;
          bear(state, this, { at: being.at, energy: 5, parents: [being] }, chance);
        }
      }
    },
  };
}

function populate(kind, seed) {
  const state = { ...emptyWorld(seed), day: 1 };
  const chance = chanceOf(state);
  for (let i = 0; i < 100; i++) bear(state, kind, { at: i, energy: 5 }, chance);
  return state;
}

const meanSize = (state) =>
  state.beings.reduce((sum, being) => sum + being.genes.size, 0) / state.beings.length;

test('Kinder ähneln ihren Eltern, mit kleinen Abweichungen in den Grenzen', () => {
  const chance = chanceOf(emptyWorld(7));
  const spec = { size: { min: 0, max: 10, drift: 0.5 } };
  const parents = [{ genes: { size: 2 } }, { genes: { size: 9.9 } }];
  const children = Array.from({ length: 500 }, () => inheritGenes(spec, parents, chance).size);
  assert.ok(children.every((size) => Math.abs(size - 2) <= 0.5 || Math.abs(size - 9.9) <= 0.5));
  assert.ok(children.every((size) => size <= 10));
  assert.ok(new Set(children).size > 400);
});

test('Erfahrung wird nicht vererbt', () => {
  const kind = probe(5);
  const state = populate(kind, 1);
  const parent = state.beings[0];
  parent.experience.food = 1;
  const child = bear(state, kind, { at: 0, energy: 5, parents: [parent] }, chanceOf(state));
  assert.deepEqual(child.experience, {});
  assert.equal(child.generation, 1);
});

test('Auslese entsteht aus der Umgebung, in jede Richtung', () => {
  for (const food of [2, 8]) {
    const kind = probe(food);
    const state = populate(kind, 42);
    for (let i = 0; i < 3000; i++) step(state, [kind]);
    assert.ok(state.beings.length > 0);
    assert.ok(Math.abs(meanSize(state) - food) < 1, `Nahrung ${food}, Größe ${meanSize(state)}`);
  }
});

test('eine Art kann aussterben', () => {
  const kind = probe(5, 0);
  const state = populate(kind, 3);
  for (let i = 0; i < 100; i++) step(state, [kind]);
  assert.equal(state.beings.length, 0);
});
