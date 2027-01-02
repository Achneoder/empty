import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saved } from '../src/past/index.js';
import { pack, unpack } from '../src/past/pack.js';
import { things } from '../src/things/index.js';
import { createHistory } from '../src/world.js';

// Schlägt das fehl, hat jemand die Regeln eines alten Dings geändert.
test('die gespeicherten Tage sind genau die gerechneten', () => {
  const history = createHistory(things);
  assert.ok(saved.length > 0);
  for (const state of saved) assert.deepStrictEqual(state, history.at(state.day));
});

test('mit gespeicherten Tagen ist jeder Tag derselbe wie ohne', () => {
  const quick = createHistory(things, undefined, saved);
  const slow = createHistory(things);
  for (let day = things.length; day >= 0; day--) assert.deepStrictEqual(quick.at(day), slow.at(day));
});

test('beim Speichern ändert sich keine Zahl', () => {
  const state = { a: 0.1 + 0.2, b: new Float64Array([1 / 3, 1e-300, -5]), c: [{ d: null }] };
  assert.deepStrictEqual(unpack(pack(state)), state);
});
