import assert from 'node:assert/strict';
import { test } from 'node:test';
import { things } from '../src/things/index.js';
import { createHistory, emptyWorld, goLive, step } from '../src/world.js';

const sum = (values) => values.reduce((a, b) => a + b, 0);

test('jeder Tag bringt genau ein Ding', () => {
  assert.deepEqual(things.map((thing) => thing.day), things.map((_, i) => i + 1));
  assert.equal(new Set(things.map((thing) => thing.id)).size, things.length);
});

test('Tag 0 ist leer und bleibt leer', () => {
  const state = createHistory(things).at(0);
  for (let i = 0; i < 1000; i++) step(state, things);
  assert.deepEqual(state, { ...emptyWorld(), tick: 1000 });
});

test('die Vergangenheit ist immer dieselbe', () => {
  assert.deepEqual(createHistory(things).at(things.length), createHistory(things).at(things.length));
});

test('ein neues Ding verändert die Tage davor nicht', () => {
  const next = {
    id: 'next',
    day: things.length + 1,
    step: (state, chance) => { state.ground.height[0] += chance.next(); },
  };
  const before = createHistory(things);
  const after = createHistory([...things, next]);
  after.at(next.day);
  for (let day = 0; day <= things.length; day++) assert.deepEqual(after.at(day), before.at(day));
});

test('live laufen verändert die Vergangenheit nicht, und jede Zukunft ist anders', () => {
  const history = createHistory(things);
  const past = history.at(1);
  const futures = [1, 2].map((seed) => {
    const state = goLive(history.at(1), seed);
    for (let i = 0; i < 2000; i++) step(state, things);
    return state;
  });
  assert.notDeepEqual(futures[0].ground.height, futures[1].ground.height);
  assert.deepEqual(history.at(1), past);
});

test('der Boden bewegt sich, geht nicht verloren und wächst nicht ins Unendliche', () => {
  const state = createHistory(things).at(1);
  const start = state.ground.height.slice();
  let highest = 0;
  for (let i = 0; i < 100_000; i++) {
    step(state, things);
    if (i % 100 === 0) highest = Math.max(highest, ...state.ground.height.map(Math.abs));
  }
  assert.notDeepEqual(state.ground.height, start);
  assert.ok(Math.abs(sum(state.ground.height)) < 1e-6);
  assert.ok(highest > 5 && highest < 60, `höchste Auslenkung: ${highest}`);
});
