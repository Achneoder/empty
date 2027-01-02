import { bear, beingsOf } from '../life.js';
import { WIDTH, ring, way } from '../world.js';
import { hare } from './hare.js';

// Tag 6: Bäume, die ersten Wesen, die alle anderen überragen.
//
// Ein Baum fängt das Licht ab, bevor es den Boden erreicht. Unter seiner Krone
// hat das Gras weniger Licht. Seine Wurzeln trinken aus dem Boden und halten den
// Hang. Der höhere Baum nimmt dem niedrigeren das Licht.
//
// Junge Bäume sind in Gefahr: Hasen knabbern an ihnen, bis sie hoch genug sind.
// Samen ruhen im Boden, bis eine Stelle feucht genug, hell und frei ist.
//
// Vererbt wird, wie hoch ein Baum wird, wie breit seine Krone ist und wie feucht
// er es mag.
//
// Für alles, was später kommt:
//   being.size                wie weit er ausgewachsen ist, 0 (ruhender Samen) bis 1
//   heightOf(being)           Höhe über dem Boden
//   crownOf(being)            wie weit die Krone nach beiden Seiten reicht

const FIRST = 14;
const SEEDLING = 0.06;
const SEED_LIFE = 10800;
const SPROUT_CHANCE = 1 / 60;
const PLANTED = 0.2;
const STORE = 8;
const WOOD_STORE = 22;

const LIGHT = 0.05;
const TOLERANCE = 0.6;
const DEEP = 6;
const UPKEEP = 0.005;
const SIZE_UPKEEP = 0.012;
const REST = 0.2;
const LIFESPAN = 12000;
const GROWTH = 0.00035;
const WOOD = 24;
const DRINK = 0.0002;

const SHADE = 0.25;
const WADE = 1.5;
const DROWN = 0.02;
const ROOT = 0.003;
const HOLD = 0.9;

const RIPE = 0.6;
const SEED_COST = 5;
const SEED_CHANCE = 1 / 160;
const SPACE = 16;
const WIND_THROW = 120;

const TENDER = 0.15;
const NIBBLE = 0.04;
const NOURISH = 0.4;

export const tree = {
  id: 'tree',
  day: 6,
  date: '2026-12-30',
  name: 'Der Baum',
  story: 'Er nimmt dem Gras das Licht und hält den Hang. Jung wird er gern angeknabbert.',

  genes: {
    tall: { min: 9, max: 26, drift: 3 },
    wide: { min: 0.7, max: 1.4, drift: 0.12 },
    moist: { min: 0, max: 1, drift: 0.12 },
  },

  begin(state, chance) {
    for (let i = 0; i < FIRST; i++) {
      const at = Math.floor(chance.next() * WIDTH);
      if (hasRoom(at, beingsOf(state, this), state)) plant(state, { at, size: PLANTED }, chance);
    }
  },

  step(state, chance) {
    const all = beingsOf(state, this);
    const trees = all.filter((being) => being.size > 0).sort((a, b) => heightOf(b) - heightOf(a) || a.id - b.id);
    const awake = beingsOf(state, hare).filter((being) => being.goal?.why !== 'sleep');
    // Von oben nach unten: Jeder bekommt das Licht, das die Höheren übrig lassen.
    for (const being of trees) {
      live(being, state);
      castShade(being, state.sun.light);
      if (being.size < TENDER) nibbled(being, awake);
      if (being.size > RIPE && being.energy > SEED_COST && chance.next() < SEED_CHANCE) {
        sow(being, state, chance);
      }
    }
    for (const seed of all) if (seed.size === 0) wait(seed, trees, state, chance);
  },

  // Bäume stehen hinter allem, was sich am Boden bewegt.
  drawBehind(ctx, view, state) {
    for (const being of beingsOf(state, this)) {
      if (being.size === 0) continue;
      for (const at of [being.at - WIDTH, being.at, being.at + WIDTH]) {
        if (at >= view.left - 14 && at <= view.right + 14) drawTree(ctx, view, state, being, at);
      }
    }
  },
};

export const heightOf = (being) => being.size * being.genes.tall;
export const crownOf = (being) => heightOf(being) * 0.32 * being.genes.wide;

export function plant(state, { at, size, parents }, chance) {
  const being = bear(state, tree, { at, energy: 4, parents }, chance);
  being.size = size;
  return being;
}

function hasRoom(at, trees, { water }) {
  return water.depth[at] < 0.5 && trees.every((other) => Math.abs(way(at, other.at)) >= SPACE);
}

function live(being, { sun, water, ground, tick }) {
  const { at, size } = being;
  const growth = fit(being, water.soil) * sun.light[at];
  const age = (tick - being.born) / LIFESPAN;
  // Nachts und bei Trockenheit ruht der Baum, sonst überlebte er keine Nacht.
  const awake = REST + (1 - REST) * Math.min(1, growth);
  being.energy += LIGHT * growth * (0.2 + size) - (UPKEEP + SIZE_UPKEEP * size) * awake * (1 + age * age);
  const store = STORE + WOOD_STORE * size;
  being.energy = Math.min(being.energy, store);
  if (water.depth[at] > WADE) being.energy -= DROWN;
  if (being.energy > store * 0.6 && size < 1) {
    being.size = Math.min(1, size + GROWTH);
    being.energy -= GROWTH * WOOD;
  }

  const reach = Math.ceil(crownOf(being));
  for (let j = -reach; j <= reach; j++) {
    const x = ring(at + j);
    const drunk = DRINK * growth * size * water.soil[x];
    water.soil[x] -= drunk;
    water.air += drunk;
    ground.roots[x] += ROOT * size * Math.max(0, HOLD - ground.roots[x]);
  }
}

// Tiefe Wurzeln reichen weit. So merkt ein Baum kaum, wenn eine Stelle austrocknet.
function fit({ at, genes }, soil) {
  let sum = 0;
  for (let j = -DEEP; j <= DEEP; j++) sum += soil[ring(at + j)];
  const off = (sum / (2 * DEEP + 1) - genes.moist) / TOLERANCE;
  return Math.max(0, 1 - off * off);
}

function castShade(being, light) {
  const reach = Math.floor(crownOf(being));
  const passes = 1 - SHADE * Math.min(1, being.size * 2);
  for (let j = -reach; j <= reach; j++) light[ring(being.at + j)] *= passes;
}

function nibbled(being, hares) {
  for (const other of hares) {
    if (Math.abs(way(being.at, other.at)) > 1) continue;
    being.energy -= NIBBLE;
    other.energy += NIBBLE * NOURISH;
  }
}

function sow(parent, state, chance) {
  parent.energy -= SEED_COST;
  const thrown = chance.drift() * (6 + heightOf(parent)) + state.water.wind * WIND_THROW;
  plant(state, { at: ring(Math.round(parent.at + thrown)), size: 0, parents: [parent] }, chance);
}

// Ein Samen ruht im Boden, bis die Stelle feucht genug, hell und frei ist.
function wait(seed, trees, state, chance) {
  const { sun, water, tick } = state;
  if (tick - seed.born > SEED_LIFE) seed.energy = 0;
  else if (
    sun.light[seed.at] > 1 &&
    fit(seed, water.soil) > 0.7 &&
    chance.next() < SPROUT_CHANCE &&
    hasRoom(seed.at, trees, state)
  ) {
    seed.size = SEEDLING;
    trees.push(seed);
  }
}

// Bäume, die es trocken mögen, sind olivgrün, die anderen tiefgrün.
const DRY_LEAF = [128, 134, 70];
const WET_LEAF = [40, 104, 78];
const BLOBS = [[-0.62, 0, 0.55], [0.62, 0.02, 0.55], [-0.3, 0.42, 0.62], [0.34, 0.45, 0.6], [0, 0.85, 0.55], [0, 0.2, 0.75]];

function drawTree(ctx, view, state, being, at) {
  const { ground, water, sun, tick } = state;
  const tall = heightOf(being);
  const crown = Math.max(0.5, crownOf(being));
  const base = ground.height[being.at];
  const sway = (water.wind * 9 + Math.sin(tick / 40 + being.id) * 0.12) * being.size;
  const leaf = DRY_LEAF.map((dry, i) => dry + (WET_LEAF[i] - dry) * being.genes.moist);
  const shade = (light) => `rgb(${leaf.map((value) => Math.round(value * light))})`;
  const heart = base + tall - crown * 1.2;

  ctx.beginPath();
  ctx.moveTo(view.x(at - tall * 0.035), view.y(base - 1));
  ctx.quadraticCurveTo(view.x(at), view.y(base + tall * 0.4), view.x(at + sway), view.y(heart + crown * 0.4));
  ctx.quadraticCurveTo(view.x(at + tall * 0.02), view.y(base + tall * 0.4), view.x(at + tall * 0.035), view.y(base - 1));
  ctx.fillStyle = '#5d4a3f';
  ctx.fill();

  // Die Seite zur Sonne ist heller.
  const toSun = Math.max(-1, Math.min(1, way(being.at, sun.at) / 40));
  for (const [light, size, shift] of [[0.82, 1, 0], [1.12, 0.72, 0.24]]) {
    ctx.fillStyle = shade(light);
    ctx.beginPath();
    for (const [x, y, r] of BLOBS) {
      const cx = view.x(at + sway + (x + toSun * shift) * crown);
      const cy = view.y(heart + (y + shift * 0.8) * crown);
      ctx.moveTo(cx + r * size * crown * view.scale, cy);
      ctx.arc(cx, cy, r * size * crown * view.scale, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}
