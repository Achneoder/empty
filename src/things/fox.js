import { bear, beingsOf } from '../life.js';
import { WIDTH, ring, way } from '../world.js';
import { grass, sizeOf } from './grass.js';
import { hare } from './hare.js';

// Tag 8: Der Fuchs, der erste Jäger.
//
// Hat er Hunger, streift er durch die Gegenden, in denen er schon Hasen gefunden
// hat. Sieht er einen, schleicht er sich an und rennt erst auf den letzten Metern.
// Wann er losrennt, lernt er aus jedem Versuch. Hohes Gras versteckt die Hasen.
// Satt liegt er herum, und wenn er nichts findet, braucht er immer weniger.
//
// Seit es Vögel gibt, sammelt er ohne Beute auch Früchte auf, die sie fallen lassen.
//
// Hasen fliehen, sobald sie ihn bemerken. Ein schlafender Hase bemerkt ihn nur,
// wenn Licht auf ihn fällt. Diese Regeln stehen beim Hasen.
//
// Jeder Fuchs braucht sein Revier. Nachwuchs gibt es nur, wo noch Platz ist.
//
// Vererbt wird, wie weit ein Fuchs sieht, wie schnell er rennt und wie leise er
// schleicht.
//
// Für alles, was später kommt:
//   state.foxes               wo Füchse sind und wie laut: { at, loud }
//   being.goal                was er vorhat: { to, why, prey }
//   being.experience.leap     aus welcher Entfernung er losrennt
//   being.experience.places   was er von jeder Gegend erwartet, 0 bis 1

const FIRST = 2;
const NEWBORN = 45;
const STORE = 100;
const HUNGRY = 62;
const RIPE = 85;
const YOUNG_COST = 50;
const ADULT = 2400;
const LIFESPAN = 15000;
const TERRITORY = 120;
const PLENTY = 14;

const UPKEEP = 0.003;
const THRIFT = 0.35;
const SIGHT_UPKEEP = 0.00005;
const MOVE_COST = 0.05;
const CLIMB_COST = 0.03;
const MEAL = 12;
const MEAL_SHARE = 0.6;

const TROT = 0.2;
const CREEP = 0.11;
const WADE = 1;
const SWIM = 0.4;
const REACH = 0.8;
const BREATH = 90;
const FRUIT_FOOD = 25;
const FRUIT_LEFT = 0.3;
const REST = 900;
const GIVE_UP = 500;

const HIDE = 2;
const SCENTLESS = 3000;
const LOUD = 0.9;
const QUIET = 0.5;

const PLACES = 16;
const PLACE = WIDTH / PLACES;
const CURIOSITY = 0.3;
const FORGET = 0.01;
const LEARN = 0.3;
const FAR = 0.003;
const LEAP = 5;
const LEAP_MIN = 1.5;
const LEAP_MAX = 14;

export const fox = {
  id: 'fox',
  day: 8,
  date: '2027-01-01',
  name: 'Der Fuchs',
  story: 'Er schleicht sich an Hasen an und lernt, wann er losrennen muss.',

  genes: {
    sight: { min: 10, max: 45, drift: 4 },
    speed: { min: 0.35, max: 0.8, drift: 0.05 },
    sly: { min: 0, max: 1, drift: 0.12 },
  },

  begin(state, chance) {
    const at = chance.next() * WIDTH;
    for (let i = 0; i < FIRST; i++) {
      arrive(state, { at: ring(at + (i * WIDTH) / FIRST) }, chance);
    }
    state.foxes = [];
  },

  step(state, chance) {
    const foxes = beingsOf(state, this);
    const hares = beingsOf(state, hare);
    // Junge Hasen riechen noch nach nichts. An ihnen läuft er vorbei.
    const scented = hares.filter((other) => state.tick - other.born > SCENTLESS);
    const cover = coverOf(beingsOf(state, grass));

    for (const being of foxes) {
      being.goal = decide(being, scented, cover, state.windfall, chance);
      act(being, hares, state);
      if (being.energy > RIPE) breed(being, foxes, hares, state, chance);
    }
    state.foxes = foxes.map((being) => ({ at: being.at, loud: loudness(being) }));
  },

  draw(ctx, view, state) {
    for (const being of beingsOf(state, this)) {
      for (const at of [being.at - WIDTH, being.at, being.at + WIDTH]) {
        if (at >= view.left - 8 && at <= view.right + 8) drawFox(ctx, view, state, being, at);
      }
    }
  },
};

// Wie gut man sich an jeder Stelle im Gras verstecken kann, 0 bis 1. Je weniger
// Hasen es gibt, desto höher steht das Gras und desto sicherer sind die übrigen.
function coverOf(tufts) {
  const cover = new Float64Array(WIDTH);
  for (const tuft of tufts) {
    const hides = Math.min(1, sizeOf(tuft) * HIDE);
    for (let j = -2; j <= 2; j++) {
      const x = ring(tuft.at + j);
      if (cover[x] < hides) cover[x] = hides;
    }
  }
  return cover;
}

const placeOf = (at) => Math.floor(at / PLACE) % PLACES;

function arrive(state, { at, parents }, chance) {
  const being = bear(state, fox, { at, energy: NEWBORN, parents }, chance);
  being.goal = null;
  being.rest = 0;
  being.experience.places = new Array(PLACES).fill(CURIOSITY);
  being.experience.leap = LEAP;
  return being;
}

// Ein liegender Fuchs fällt niemandem auf.
function loudness({ goal, genes }) {
  if (goal.why === 'rest') return 0;
  return goal.why === 'stalk' ? QUIET * (1 - 0.8 * genes.sly) : LOUD;
}

function decide(being, hares, cover, windfall, chance) {
  const { goal, experience } = being;
  if (being.rest > 0) {
    being.rest--;
    return { to: being.at, why: 'rest' };
  }
  if (goal?.why === 'chase') return goal;
  if (being.energy > HUNGRY) return { to: being.at, why: 'rest' };

  const prey = spot(being, hares, cover);
  if (prey) {
    const gap = Math.abs(way(being.at, prey.at));
    if (gap > experience.leap) return { to: prey.at, why: 'stalk', prey: prey.id };
    return { to: prey.at, why: 'chase', prey: prey.id, from: gap, breath: BREATH };
  }
  const fruit = windfall ? findFruit(being, windfall) : null;
  if (fruit !== null) return { to: fruit, why: 'gather' };
  if (goal?.why === 'search' && Math.abs(way(being.at, goal.to)) > 1) return goal;
  // Nichts gefunden: Er merkt es sich und legt sich erst einmal hin. So lässt er
  // die letzten Hasen eher in Ruhe, als sie zu suchen, bis keiner mehr da ist.
  if (goal?.why === 'search') {
    expect(being, 0);
    being.rest = GIVE_UP;
    return { to: being.at, why: 'rest' };
  }
  return { to: bestPlace(being, chance), why: 'search' };
}

// Der nächste Hase, den er sieht. Im hohen Gras sieht er ihn erst aus der Nähe.
function spot(being, hares, cover) {
  let closest = null;
  let near = Infinity;
  for (const other of hares) {
    const gap = Math.abs(way(being.at, other.at));
    const seen = being.genes.sight * (1 - cover[Math.floor(other.at)]);
    if (gap < seen && gap < near) {
      closest = other;
      near = gap;
    }
  }
  return closest;
}

// `windfall` gibt es erst ab Tag 9.
function findFruit(being, windfall) {
  const from = Math.floor(being.at);
  for (let far = 0; far <= being.genes.sight; far++) {
    for (const x of [ring(from - far), ring(from + far)]) {
      if (windfall[x] > FRUIT_LEFT) return x + 0.5;
    }
  }
  return null;
}

// Lernen: Was er von dieser Gegend erwartet, rückt zu dem, was gerade war.
function expect(being, found) {
  const { places } = being.experience;
  const here = placeOf(being.at);
  for (let i = 0; i < PLACES; i++) places[i] += FORGET * (CURIOSITY - places[i]);
  places[here] += LEARN * (found - places[here]);
}

function bestPlace(being, chance) {
  const { places } = being.experience;
  let best = 0;
  let hope = -Infinity;
  for (let i = 0; i < PLACES; i++) {
    if (i === placeOf(being.at)) continue;
    const middle = (i + 0.5) * PLACE;
    const luck = chance.next() * 0.1;
    const expected = places[i] - Math.abs(way(being.at, middle)) * FAR + luck;
    if (expected > hope) {
      hope = expected;
      best = middle;
    }
  }
  return best;
}

function act(being, hares, { ground, water, tick, windfall }) {
  const { genes, goal } = being;
  const age = (tick - being.born) / LIFESPAN;
  // Wer hungert, kommt mit weniger aus.
  const thrift = THRIFT + (1 - THRIFT) * Math.min(1, being.energy / HUNGRY);
  being.energy -= (UPKEEP + SIGHT_UPKEEP * genes.sight) * thrift * (1 + age * age);
  if (goal.why === 'rest') return;

  const prey = goal.prey && hares.find((other) => other.id === goal.prey && other.energy > 0);
  if (goal.prey && !prey) {
    being.goal = { to: being.at, why: 'rest' };
    return;
  }
  const left = way(being.at, prey ? prey.at : goal.to);
  const from = Math.floor(being.at);
  const pace = { search: TROT, gather: TROT, stalk: CREEP, chase: genes.speed }[goal.why];
  const stride = Math.min(Math.abs(left), pace * (water.depth[from] > WADE ? SWIM : 1));
  being.at = ring(being.at + Math.sign(left) * stride);
  const climb = Math.max(0, ground.height[Math.floor(being.at)] - ground.height[from]);
  being.energy -= stride * pace * MOVE_COST + climb * CLIMB_COST;

  if (goal.why === 'gather' && Math.abs(way(being.at, goal.to)) < REACH) {
    const x = Math.floor(goal.to);
    being.energy = Math.min(STORE, being.energy + windfall[x] * FRUIT_FOOD);
    windfall[x] = 0;
  }
  if (goal.why !== 'chase') return;
  if (Math.abs(way(being.at, prey.at)) < REACH) finish(being, prey);
  else if (--goal.breath <= 0) finish(being, null);
}

// Lernen: Hat es geklappt, traut er sich beim nächsten Mal etwas mehr zu. Sonst
// muss er näher heran.
function finish(being, prey) {
  const { experience, goal } = being;
  const wish = prey ? goal.from * 1.3 : goal.from * 0.7;
  experience.leap += LEARN * (wish - experience.leap);
  experience.leap = Math.min(LEAP_MAX, Math.max(LEAP_MIN, experience.leap));
  expect(being, prey ? 1 : 0.5);
  being.rest = REST;
  being.goal = { to: being.at, why: 'rest' };
  if (!prey) return;
  being.energy = Math.min(STORE, being.energy + MEAL + prey.energy * MEAL_SHARE);
  prey.energy = 0;
}

// Ein Junges gibt es nur, wo Platz für ein Revier ist und genug Hasen leben.
function breed(being, foxes, hares, state, chance) {
  if (state.tick - being.born < ADULT) return;
  const near = hares.filter((other) => Math.abs(way(being.at, other.at)) < TERRITORY / 2);
  if (near.length < PLENTY) return;
  const others = foxes.filter((other) => other !== being && other.energy > 0);
  if (others.some((other) => Math.abs(way(being.at, other.at)) < TERRITORY)) return;
  being.energy -= YOUNG_COST;
  arrive(state, { at: being.at, parents: [being] }, chance);
}

function drawFox(ctx, view, state, being, at) {
  const { ground, water, tick } = state;
  const x = Math.floor(being.at);
  const { why, to } = being.goal ?? { why: 'rest', to: being.at };
  const grown = Math.min(1, 0.6 + ((tick - being.born) / ADULT) * 0.4);
  const u = view.scale * grown * 1.15;
  const moves = why !== 'rest';
  const swims = water.depth[x] > WADE;
  const step = way(being.at, to);
  const quick = { rest: 0, search: 0.25, gather: 0.25, stalk: 0.12, chase: 0.6 }[why];
  const low = why === 'rest' ? 1.1 : why === 'stalk' ? 0.5 : 0;
  const hop = why === 'chase' ? Math.abs(Math.sin(tick * 0.35)) * 0.8 : 0;
  const lift = swims ? water.depth[x] - 1.2 : hop;

  ctx.save();
  ctx.translate(view.x(at), view.y(ground.height[x] + lift));
  ctx.scale((moves ? Math.sign(step) || 1 : being.id % 2 ? 1 : -1) * u, u);
  ctx.translate(0, low);

  if (why !== 'rest') {
    ctx.strokeStyle = '#4b2a20';
    ctx.lineWidth = 0.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [foot, turn] of [[-1.6, 0], [-1.1, 3], [1.2, 2], [1.7, 5]]) {
      ctx.moveTo(foot, -1.8);
      ctx.lineTo(foot + Math.sin(tick * quick + turn) * 0.8, -low);
    }
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  ctx.fillStyle = '#c8602c';
  oval(ctx, -3.6, -2.1, 1.9, 0.7, why === 'rest' ? -0.1 : 0.25);
  ctx.fillStyle = '#f3e9dc';
  oval(ctx, -5, -2.3 - (why === 'rest' ? -0.3 : 0.15), 0.7, 0.48, 0.2);
  ctx.fillStyle = '#c8602c';
  oval(ctx, 0, -2.3, 2.5, 1, 0);
  oval(ctx, 2.6, -3, 1.1, 0.85, 0.1);
  ctx.beginPath();
  ctx.moveTo(3.2, -3.4);
  ctx.lineTo(4.8, -2.6);
  ctx.lineTo(3, -2.3);
  ctx.moveTo(1.8, -3.4);
  ctx.lineTo(2, -5);
  ctx.lineTo(2.7, -3.7);
  ctx.moveTo(2.5, -3.5);
  ctx.lineTo(2.9, -4.9);
  ctx.lineTo(3.3, -3.4);
  ctx.fill();
  ctx.fillStyle = '#f3e9dc';
  oval(ctx, 3, -2.5, 0.8, 0.35, 0.15);
  ctx.restore();
}

function oval(ctx, x, y, width, height, turn) {
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, turn, 0, Math.PI * 2);
  ctx.fill();
}
