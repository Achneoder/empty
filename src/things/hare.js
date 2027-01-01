import { bear, beingsOf } from '../life.js';
import { WIDTH, ring, way } from '../world.js';
import { grass, sizeOf } from './grass.js';

// Tag 4: Hasen, die ersten Tiere und die ersten Wesen, die lernen.
//
// Ein Hase frisst Gras bis auf die Stoppeln und zieht weiter. Niedriges Gras
// übersieht er. Sieht er keins, muss er sich erinnern: Jeder Hase merkt sich zu
// jeder Gegend, wie gut er dort gefressen hat, und geht dorthin, wo er am meisten
// erwartet. Junge Hasen wissen noch nichts und halten jede Gegend für möglich.
// Zwei satte Hasen, die sich treffen, bekommen ein Junges, aber nicht im Gedränge.
//
// Das Gras hat auch etwas davon: Was der Hase nicht verdaut, lässt er unterwegs
// fallen, und daraus wächst ein Büschel mit den Eigenschaften des gefressenen.
//
// Seit es Nacht wird, schläft er im Dunkeln, wenn er nicht gerade Hunger hat.
//
// Seit es den Fuchs gibt, flieht er, sobald er ihn bemerkt. Schläft er, bemerkt er
// ihn nur, wenn es hell um ihn wird, zum Beispiel durch ein Glühwürmchen.
//
// Vererbt wird, wie weit ein Hase sieht, wie schnell er ist und wie stark ihn eine
// neue Erfahrung umstimmt. Was er gelernt hat, stirbt mit ihm.
//
// Für alles, was später kommt:
//   being.at                  Ort, auch zwischen zwei Spalten
//   being.goal                wohin er will: { to, why }
//   being.experience.places   was er von jeder Gegend erwartet, 0 bis 1

const FIRST = 8;
const NEWBORN = 24;
const FULL = 60;
const RIPE = 45;
const YOUNG_COST = 22;
const CROWD = 4;
const ELBOWROOM = 32;
const ADULT = 1500;
const LIFESPAN = 9000;

const UPKEEP = 0.01;
const SIGHT_UPKEEP = 0.0003;
const MOVE_COST = 0.06;
const CLIMB_COST = 0.05;

const BITE = 0.16;
const DIGEST = 0.8;
const STUBBLE = 3.5;
const NOTICED = 0.12;
const DROPPING = 3;

const DARK = 0.15;
const HUNGRY = 12;
const SLEEP = 0.35;

const WADE = 1;
const SWIM = 0.4;

const FLEE = 2.2;
const FLEE_FAR = 24;

const THINK = 30;
const PLACES = 16;
const PLACE = WIDTH / PLACES;
const CURIOSITY = 0.3;
const FORGET = 0.004;
const FAR = 0.004;

export const hare = {
  id: 'hare',
  day: 4,
  date: '2026-12-28',
  name: 'Der Hase',
  story: 'Er frisst das Gras und merkt sich, wo es gut war. Was er gelernt hat, stirbt mit ihm.',

  genes: {
    sight: { min: 3, max: 30, drift: 3 },
    speed: { min: 0.08, max: 0.45, drift: 0.05 },
    learn: { min: 0, max: 1, drift: 0.12 },
  },

  begin(state, chance) {
    const meadow = beingsOf(state, grass);
    for (let i = 0; i < FIRST; i++) {
      const tuft = meadow[Math.floor(chance.next() * meadow.length)];
      arrive(state, { at: tuft?.at ?? chance.next() * WIDTH, energy: NEWBORN }, chance);
    }
  },

  step(state, chance) {
    const hares = beingsOf(state, this);
    const field = new Array(WIDTH).fill(null);
    for (const tuft of beingsOf(state, grass)) field[tuft.at] = tuft;

    for (const being of hares) {
      if ((state.tick + being.id) % THINK === 0) {
        if (being.goal?.why !== 'sleep') remember(being);
        being.goal = null;
      }
      if (state.foxes) watchOut(being, state);
      being.goal ??= decide(being, hares, field, state);
      act(being, field, state);
      if (being.waste >= DROPPING) dropSeed(being, field, state, chance);
      if (being.goal?.why === 'mate') meet(being, hares, state, chance);
    }
  },

  draw(ctx, view, state) {
    for (const being of beingsOf(state, this)) {
      for (const at of [being.at - WIDTH, being.at, being.at + WIDTH]) {
        if (at >= view.left - 4 && at <= view.right + 4) drawHare(ctx, view, state, being, at);
      }
    }
  },
};

const placeOf = (at) => Math.floor(at / PLACE) % PLACES;
const isCrowded = (being, hares) =>
  hares.filter((other) => Math.abs(way(being.at, other.at)) < ELBOWROOM).length > CROWD;
// Im Wasser schläft er nicht ein.
const isDark = ({ at }, { sun, water }) =>
  sun !== undefined && sun.light[Math.floor(at)] < DARK && water.depth[Math.floor(at)] <= WADE;
const isAdult = (being, state) => state.tick - being.born > ADULT;

function arrive(state, { at, energy, parents }, chance) {
  const being = bear(state, hare, { at, energy, parents }, chance);
  being.experience.places = new Array(PLACES).fill(CURIOSITY);
  being.goal = null;
  being.eaten = 0;
  being.waste = 0;
  being.seed = null;
  return being;
}

// Lernen: Die Erwartung rückt ein Stück zu dem, was gerade wirklich war. Alles
// andere verblasst langsam, bis der Hase wieder neugierig darauf ist.
function remember(being) {
  const { places } = being.experience;
  const here = placeOf(being.at);
  for (let i = 0; i < PLACES; i++) places[i] += FORGET * (CURIOSITY - places[i]);
  places[here] += being.genes.learn * (being.eaten / (BITE * THINK) - places[here]);
  being.eaten = 0;
}

function decide(being, hares, field, state) {
  if (isDark(being, state) && being.energy > HUNGRY) return { to: being.at, why: 'sleep' };
  const crowded = isCrowded(being, hares);
  if (being.energy > RIPE && isAdult(being, state) && !crowded) {
    const mate = nearest(being, hares.filter((other) =>
      other !== being && other.energy > RIPE && isAdult(other, state)));
    if (mate) return { to: mate.at, why: 'mate' };
  }
  // Satt im Gedränge sucht er sich eine ruhigere Gegend, statt sitzen zu bleiben.
  if (being.energy > FULL) {
    return crowded ? { to: bestPlace(being), why: 'search' } : { to: being.at, why: 'rest' };
  }
  const tuft = seeGrass(being, field);
  if (tuft) return { to: tuft.at, why: 'graze' };
  return { to: bestPlace(being), why: 'search' };
}

// `state.foxes` gibt es erst ab Tag 8: { at, loud }. Ein schleichender Fuchs ist
// leise, ein rennender laut.
function watchOut(being, { foxes, sun }) {
  if (being.goal?.why === 'sleep' && sun.light[Math.floor(being.at)] < DARK) return;
  for (const { at, loud } of foxes) {
    const gap = way(at, being.at);
    if (Math.abs(gap) > being.genes.sight * loud) continue;
    being.goal = { to: ring(being.at + (gap < 0 ? -FLEE_FAR : FLEE_FAR)), why: 'flee' };
    return;
  }
}

function seeGrass(being, field) {
  const here = Math.floor(being.at);
  const sight = Math.floor(being.genes.sight);
  for (let far = 0; far <= sight; far++) {
    for (const x of [ring(here - far), ring(here + far)]) {
      const tuft = field[x];
      if (tuft && tuft.energy > STUBBLE + 1 && sizeOf(tuft) > NOTICED) return tuft;
    }
  }
  return null;
}

function bestPlace(being) {
  const { places } = being.experience;
  let best = 0;
  let hope = -Infinity;
  for (let i = 0; i < PLACES; i++) {
    if (i === placeOf(being.at)) continue;
    const middle = (i + 0.5) * PLACE;
    const expected = places[i] - Math.abs(way(being.at, middle)) * FAR;
    if (expected > hope) {
      hope = expected;
      best = middle;
    }
  }
  return best;
}

function nearest(being, others) {
  let closest = null;
  for (const other of others) {
    if (!closest || Math.abs(way(being.at, other.at)) < Math.abs(way(being.at, closest.at))) {
      closest = other;
    }
  }
  return closest;
}

function act(being, field, { ground, water, tick }) {
  const { genes, goal } = being;
  const age = (tick - being.born) / LIFESPAN;
  const effort = goal.why === 'sleep' ? SLEEP : 1;
  being.energy -= (UPKEEP + SIGHT_UPKEEP * genes.sight) * (1 + age * age) * effort;

  const left = way(being.at, goal.to);
  if (Math.abs(left) > 0.5) {
    const from = Math.floor(being.at);
    const swims = water.depth[from] > WADE;
    const haste = goal.why === 'flee' ? FLEE : 1;
    const stride = Math.min(Math.abs(left), genes.speed * haste * (swims ? SWIM : 1));
    being.at = ring(being.at + Math.sign(left) * stride);
    const climb = Math.max(0, ground.height[Math.floor(being.at)] - ground.height[from]);
    being.energy -= stride * genes.speed * MOVE_COST + climb * CLIMB_COST;
    return;
  }
  if (goal.why === 'graze') graze(being, field[goal.to]);
  else if (goal.why === 'search' || goal.why === 'flee') being.goal = null;
}

function graze(being, tuft) {
  if (!tuft || tuft.energy <= STUBBLE) {
    being.goal = null;
    return;
  }
  const bite = Math.min(BITE, tuft.energy - STUBBLE);
  tuft.energy -= bite;
  being.energy += bite * DIGEST;
  being.eaten += bite;
  being.waste += bite * (1 - DIGEST);
  being.seed = { id: tuft.id, generation: tuft.generation, genes: { ...tuft.genes } };
}

function dropSeed(being, field, state, chance) {
  const at = Math.floor(being.at);
  if (field[at] || state.water.depth[at] > WADE) return;
  field[at] = bear(state, grass, { at, energy: being.waste, parents: [being.seed] }, chance);
  being.waste = 0;
}

function meet(being, hares, state, chance) {
  const mate = hares.find((other) =>
    other !== being && other.energy > RIPE && isAdult(other, state)
    && Math.abs(way(being.at, other.at)) < 1.5);
  if (!mate || being.energy <= RIPE || isCrowded(being, hares)) return;
  being.energy -= YOUNG_COST;
  mate.energy -= YOUNG_COST;
  being.goal = null;
  mate.goal = null;
  arrive(state, { at: being.at, energy: NEWBORN, parents: [being, mate] }, chance);
}

// Je dunkler das Fell, desto stärker lernt der Hase aus einer neuen Erfahrung.
const PALE_FUR = [196, 152, 112];
const DARK_FUR = [92, 56, 40];

function drawHare(ctx, view, state, being, at) {
  const { ground, water, tick } = state;
  const x = Math.floor(being.at);
  const grown = Math.min(1, 0.55 + ((tick - being.born) / ADULT) * 0.45);
  const u = view.scale * grown;
  const step = being.goal ? way(being.at, being.goal.to) : 0;
  const runs = Math.abs(step) > 0.5;
  const swims = water.depth[x] > WADE;
  const hop = runs && !swims ? Math.abs(Math.sin(tick * 0.28 + being.id)) * 1.3 : 0;
  const sleeps = being.goal?.why === 'sleep';
  const grazes = (being.goal?.why === 'graze' || sleeps) && !runs;
  const lift = swims ? water.depth[x] - 0.9 : hop;
  const fur = PALE_FUR.map((pale, i) => Math.round(pale + (DARK_FUR[i] - pale) * being.genes.learn));

  ctx.save();
  ctx.translate(view.x(at), view.y(ground.height[x] + lift));
  // Er schaut dorthin, wohin er will, sonst je nach Hase nach links oder rechts.
  ctx.scale(runs ? Math.sign(step) * u : (being.id % 2 ? u : -u), u);
  ctx.fillStyle = `rgb(${fur})`;
  oval(ctx, 0, -1.2, 1.9, 1.15, runs ? -0.12 : 0);
  oval(ctx, -0.9, -1, 1.1, 1, 0);
  const head = grazes ? [1.95, -0.9] : [1.75, -2.2];
  oval(ctx, head[0], head[1], 0.85, 0.68, 0.2);
  const ears = runs || sleeps ? -2.2 : -1.8;
  oval(ctx, head[0] - 0.55, head[1] - 1.2, 1.15, 0.27, ears + 3.3);
  oval(ctx, head[0] - 0.15, head[1] - 1.3, 1.15, 0.27, ears + 3.6);
  ctx.fillStyle = '#f1eee8';
  oval(ctx, -2, -1.5, 0.5, 0.5, 0);
  ctx.restore();
}

function oval(ctx, x, y, width, height, turn) {
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, turn, 0, Math.PI * 2);
  ctx.fill();
}
