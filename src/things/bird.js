import { bear, beingsOf } from '../life.js';
import { WIDTH, ring, way } from '../world.js';
import { grass } from './grass.js';
import { heightOf, plant, tree } from './tree.js';

// Tag 9: Vögel, die ersten Wesen, die den Boden verlassen.
//
// Ausgewachsene Bäume tragen seitdem Früchte. Die Vögel fressen sie und lassen die
// Kerne unterwegs fallen, oft auf der anderen Seite eines Tals. Gibt es keine
// Früchte, picken sie im Gras nach Körnern. Dort scheucht sie der Fuchs auf. Er hat
// aber auch etwas von ihnen: Beim Fressen fällt immer etwas herunter.
//
// Am Tag fliegen satte Vögel im Schwarm. Niemand führt ihn an: Jeder hält Abstand,
// fliegt in dieselbe Richtung wie seine Nachbarn und bleibt in ihrer Nähe. Nachts
// schlafen sie in den Bäumen.
//
// Jeder merkt sich, welcher Baum sich gelohnt hat. Wer neben einem anderen sitzt,
// lernt auch von ihm. So kann Wissen den Vogel überleben, der es zuerst hatte.
//
// Vererbt wird, wie schnell ein Vogel fliegt, wie sehr er den Schwarm sucht und wie
// früh er vor dem Fuchs flieht.
//
// Für alles, was später kommt:
//   being.at, being.up        Ort und Höhe über der Linie des Anfangs
//   being.vx, being.vy        Flug, beides 0, wenn er sitzt
//   being.goal                was er vorhat: { why, tree, at }
//   being.experience.trees    was er von Bäumen erwartet: { [id]: 0 bis 1 }
//   tree.fruit                reife Früchte an einem Baum
//   state.windfall[x]         Früchte, die am Boden liegen

const FIRST = 9;
const NEWBORN = 14;
const STORE = 32;
const HUNGRY = 22;
const RIPE = 19;
const EGG_COST = 8;
const EGGS = 3;
const ADULT = 1500;
const LIFESPAN = 16000;
const NEST = 4;

const UPKEEP = 0.004;
const FLIGHT = 0.002;
const SLEEP = 0.3;

const BEARING = 0.6;
const FRUIT_GROWTH = 0.008;
const FRUIT_MAX = 6;
const FRUIT_FOOD = 4;
const EAT_TIME = 40;
const DROP_CHANCE = 1 / 200;
const PECK = 0.02;
const PECK_LEFT = 8;
const SPILL = 0.5;
const ROT = 0.9997;

const DUSK = 0.15;
const THINK = 30;
const WADE = 0.5;
const SCARE = 90;

const CRUISE = 30;
const CEILING = 50;
const TURN = 0.05;
const SEE = 30;
const SPACE = 4;
const LAND = 1;

const HOPE = 0.5;
const LEARN = 0.3;
const COPY = 0.15;
const FAR = 0.005;

export const bird = {
  id: 'bird',
  day: 9,
  date: '2027-01-02',
  name: 'Der Vogel',
  story: 'Er frisst Früchte, trägt die Kerne weit fort und schläft nachts in den Bäumen.',

  genes: {
    speed: { min: 0.2, max: 0.5, drift: 0.03 },
    flock: { min: 0, max: 1, drift: 0.12 },
    shy: { min: 2, max: 20, drift: 2 },
  },

  begin(state, chance) {
    state.windfall = new Float64Array(WIDTH);
    const at = chance.next() * WIDTH;
    for (let i = 0; i < FIRST; i++) {
      arrive(state, { at: ring(at + chance.drift() * 20), up: CRUISE }, chance);
    }
  },

  step(state, chance) {
    const trees = beingsOf(state, tree).filter((being) => being.size > BEARING);
    for (const being of trees) {
      being.fruit = Math.min(FRUIT_MAX, (being.fruit ?? 0) + FRUIT_GROWTH * state.sun.light[being.at]);
    }
    for (let x = 0; x < WIDTH; x++) state.windfall[x] *= ROT;
    const field = new Array(WIDTH).fill(null);
    for (const tuft of beingsOf(state, grass)) field[tuft.at] = tuft;

    const birds = beingsOf(state, this);
    for (const being of birds) {
      const age = (state.tick - being.born) / LIFESPAN;
      const effort = being.goal?.why === 'roost' && sits(being) ? SLEEP : 1;
      being.energy -= UPKEEP * effort * (1 + age * age) + (sits(being) ? 0 : FLIGHT);

      if (being.scared > 0) being.scared--;
      else if (isNearFox(being, state)) flush(being, birds);
      if (!being.goal || (state.tick + being.id) % THINK === 0) {
        being.goal = decide(being, trees, field, state, chance);
      }
      const spot = placeFor(being, trees, state);
      if (spot && hasReached(being, spot)) settle(being, spot, birds, trees, field, state, chance);
      else fly(being, spot, birds, state);
      if (being.seed && !sits(being) && chance.next() < DROP_CHANCE) dropSeed(being, state, chance);
    }
  },

  // Die Früchte hängen vor der Krone, die Vögel fliegen vor allem anderen.
  draw(ctx, view, state) {
    for (const being of beingsOf(state, tree)) {
      if (being.fruit >= 1) onRing(view, being.at, 14, (at) => drawFruit(ctx, view, state, being, at));
    }
    drawWindfall(ctx, view, state);
    for (const being of beingsOf(state, this)) {
      onRing(view, being.at, 4, (at) => drawBird(ctx, view, state, being, at));
    }
  },
};

const sits = (being) => being.vx === 0 && being.vy === 0;

function arrive(state, { at, up, parents }, chance) {
  const being = bear(state, bird, { at, energy: NEWBORN, parents }, chance);
  Object.assign(being, { up, vx: 0, vy: 0, goal: null, scared: 0, busy: 0, seed: null });
  being.experience.trees = {};
  return being;
}

function isNearFox(being, { foxes, ground }) {
  if (being.up > ground.height[Math.floor(being.at)] + 4) return false;
  return foxes.some(({ at, loud }) => loud > 0 && Math.abs(way(at, being.at)) < being.genes.shy);
}

// Fliegt einer auf, fliegen die anderen am Boden mit.
function flush(being, birds) {
  for (const other of birds) {
    if (other.goal?.why !== 'peck' && other !== being) continue;
    if (Math.abs(way(being.at, other.at)) > SEE / 2) continue;
    other.scared = SCARE;
    other.goal = { why: 'roam' };
  }
}

function decide(being, trees, field, state, chance) {
  const dark = state.sun.light[Math.floor(being.at)] < DUSK;
  if (being.scared > 0) return { why: 'roam' };
  if (dark) {
    if (being.goal?.why === 'roost' && trees.some(({ id }) => id === being.goal.tree)) return being.goal;
    const home = bestTree(being, trees, () => true);
    if (home) return { why: 'roost', tree: home.id };
  }
  if (being.energy > HUNGRY && being.goal?.why !== 'fruit') return { why: 'roam' };
  if (being.energy > STORE - FRUIT_FOOD) return { why: 'roam' };
  const meal = bestTree(being, trees, ({ fruit }) => fruit >= 1);
  if (meal) return { why: 'fruit', tree: meal.id };
  if (being.energy > HUNGRY) return { why: 'roam' };
  const at = findGrain(being, field, state, chance);
  return at === null ? { why: 'roam' } : { why: 'peck', at };
}

function bestTree(being, trees, suits) {
  const { trees: known } = being.experience;
  let best = null;
  let hope = -Infinity;
  for (const other of trees) {
    if (!suits(other)) continue;
    const expected = (known[other.id] ?? HOPE) - Math.abs(way(being.at, other.at)) * FAR;
    if (expected > hope) {
      hope = expected;
      best = other;
    }
  }
  return best;
}

const hasGrain = (tuft) => tuft && tuft.energy > PECK_LEFT + 1;

function findGrain(being, field, { water }, chance) {
  const { goal } = being;
  if (goal?.why === 'peck' && hasGrain(field[goal.at])) return goal.at;
  const from = Math.floor(being.at + chance.drift() * 10);
  for (let far = 0; far < SEE; far++) {
    for (const at of [ring(from - far), ring(from + far)]) {
      if (hasGrain(field[at]) && water.depth[at] < WADE) return at;
    }
  }
  return null;
}

// Jeder hat seinen eigenen Platz in der Krone.
function placeFor(being, trees, { ground }) {
  const { goal } = being;
  if (goal.why === 'roam') return null;
  if (goal.why === 'peck') return { at: goal.at + 0.5, up: ground.height[goal.at] };
  const host = trees.find(({ id }) => id === goal.tree);
  if (!host) return null;
  const tall = heightOf(host);
  const side = ((being.id % 5) - 2) * 0.09;
  return {
    at: ring(host.at + tall * side),
    up: ground.height[host.at] + tall * (0.72 + (being.id % 3) * 0.1),
    host,
  };
}

const hasReached = (being, spot) =>
  Math.abs(way(being.at, spot.at)) < LAND && Math.abs(being.up - spot.up) < LAND;

function settle(being, spot, birds, trees, field, state, chance) {
  Object.assign(being, { at: ring(spot.at), up: spot.up, vx: 0, vy: 0 });
  const { why, at } = being.goal;
  if (why === 'peck') {
    const tuft = field[at];
    if (!hasGrain(tuft)) being.goal = null;
    else {
      tuft.energy -= PECK;
      being.energy += PECK;
    }
    return;
  }
  const { host } = spot;
  const company = birds.filter((other) => sits(other) && other.goal?.tree === host.id);
  if ((state.tick + being.id) % THINK === 0) listen(being, company, trees);
  if (why === 'fruit') eat(being, host, state.windfall);
  if ((state.tick + being.id) % THINK === 0) breed(being, company, state, chance);
}

function eat(being, host, windfall) {
  if (++being.busy < EAT_TIME) return;
  being.busy = 0;
  const { trees } = being.experience;
  const found = host.fruit >= 1 ? 1 : 0;
  trees[host.id] = (trees[host.id] ?? HOPE) + LEARN * (found - (trees[host.id] ?? HOPE));
  if (!found) {
    being.goal = null;
    return;
  }
  host.fruit -= 1;
  windfall[Math.floor(being.at)] += SPILL;
  being.energy = Math.min(STORE, being.energy + FRUIT_FOOD);
  being.seed = { id: host.id, generation: host.generation, genes: { ...host.genes } };
}

// Lernen von anderen: Was der Nachbar über die Bäume weiß, färbt ab. Bäume, die es
// nicht mehr gibt, geraten in Vergessenheit.
function listen(being, company, trees) {
  const known = being.experience.trees;
  for (const other of company) {
    if (other === being) continue;
    for (const { id } of trees) {
      const told = other.experience.trees[id];
      if (told !== undefined) known[id] = (known[id] ?? HOPE) + COPY * (told - (known[id] ?? HOPE));
    }
  }
  for (const id of Object.keys(known)) {
    if (!trees.some((other) => other.id === Number(id))) delete known[id];
  }
}

// In jedem Baum ist nur Platz für ein paar Vögel.
function breed(being, company, state, chance) {
  const ready = (other) => other.energy > RIPE && state.tick - other.born > ADULT;
  if (!ready(being) || company.length >= NEST) return;
  const mate = company.find((other) => other !== being && ready(other));
  if (!mate) return;
  being.energy -= EGG_COST;
  mate.energy -= EGG_COST;
  for (let i = 0; i < EGGS; i++) {
    arrive(state, { at: being.at, up: being.up, parents: [being, mate] }, chance);
  }
}

function dropSeed(being, state, chance) {
  plant(state, { at: Math.floor(being.at), size: 0, parents: [being.seed] }, chance);
  being.seed = null;
}

function fly(being, spot, birds, { ground }) {
  const { speed, flock } = being.genes;
  let x = 0;
  let y = 0;
  if (spot) {
    x = way(being.at, spot.at);
    y = spot.up - being.up;
  } else {
    // Weiter in die eigene Richtung, und dazu das, was die Nachbarn tun.
    x = being.vx !== 0 ? Math.sign(being.vx) * 0.4 : being.id % 2 ? 0.4 : -0.4;
    const level = Math.min(CEILING, Math.max(0, ground.height[Math.floor(being.at)]) + CRUISE);
    y = (level - being.up) * 0.05;
    let near = 0;
    let middleX = 0;
    let middleY = 0;
    let withX = 0;
    let withY = 0;
    for (const other of birds) {
      if (other === being || sits(other)) continue;
      const dx = way(being.at, other.at);
      const dy = other.up - being.up;
      const gap = Math.sqrt(dx * dx + dy * dy);
      if (gap > SEE) continue;
      near++;
      middleX += dx;
      middleY += dy;
      withX += other.vx;
      withY += other.vy;
      if (gap < SPACE) {
        x -= (dx / (gap + 0.1)) * 0.6;
        y -= (dy / (gap + 0.1)) * 0.6;
      }
    }
    if (near) {
      x += flock * ((middleX / near) * 0.04 + (withX / near) * 4);
      y += flock * ((middleY / near) * 0.04 + (withY / near) * 2);
    }
  }
  const far = Math.sqrt(x * x + y * y) || 1;
  // Kurz vor dem Ziel wird er langsamer.
  const pace = spot ? Math.min(speed, far * 0.1 + 0.05) : speed;
  const turn = spot && far < 10 ? TURN * 4 : TURN;
  being.vx += ((x / far) * pace - being.vx) * turn;
  being.vy += ((y / far) * pace - being.vy) * turn;
  being.at = ring(being.at + being.vx);
  being.up = Math.max(ground.height[Math.floor(being.at)] + 0.5, being.up + being.vy);
}

function onRing(view, column, margin, paint) {
  for (const at of [column - WIDTH, column, column + WIDTH]) {
    if (at >= view.left - margin && at <= view.right + margin) paint(at);
  }
}

function drawFruit(ctx, view, { ground }, being, at) {
  const tall = heightOf(being);
  ctx.fillStyle = '#c8433a';
  ctx.beginPath();
  for (let i = 0; i < Math.floor(being.fruit); i++) {
    const x = view.x(at + tall * (((i * 0.37 + being.id * 0.13) % 1) - 0.5) * 0.42);
    const y = view.y(ground.height[being.at] + tall * (0.6 + ((i * 0.61 + being.id * 0.29) % 1) * 0.3));
    const r = Math.max(1.2, view.scale * 0.38);
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawWindfall(ctx, view, { windfall, ground }) {
  ctx.fillStyle = '#a8453a';
  ctx.beginPath();
  for (let column = view.left - 1; column <= view.right + 1; column++) {
    const x = ring(column);
    if (windfall[x] < 0.3) continue;
    const r = Math.max(1, view.scale * 0.34);
    const px = view.x(column + 0.5);
    const py = view.y(ground.height[x]) - r * 0.6;
    ctx.moveTo(px + r, py);
    ctx.arc(px, py, r, 0, Math.PI * 2);
  }
  ctx.fill();
}

// Wer den Schwarm sucht, ist schieferblau, Einzelgänger sind rostrot.
const LONER = [158, 84, 58];
const SOCIAL = [44, 62, 92];

function drawBird(ctx, view, state, being, at) {
  const { tick } = state;
  const grown = Math.min(1, 0.6 + ((tick - being.born) / ADULT) * 0.4);
  const u = view.scale * grown;
  const color = LONER.map((lone, i) => Math.round(lone + (SOCIAL[i] - lone) * being.genes.flock));
  const flies = !sits(being);
  const facing = flies ? Math.sign(being.vx) || 1 : being.id % 2 ? 1 : -1;
  const pecks = !flies && being.goal?.why === 'peck' && Math.sin(tick * 0.3 + being.id) > 0.2;

  ctx.save();
  ctx.translate(view.x(at), view.y(being.up + (flies ? 0 : 0.9)));
  ctx.scale(facing * u, u);
  if (flies) ctx.rotate(Math.max(-0.5, Math.min(0.5, -being.vy * 1.6)));
  else if (pecks) ctx.rotate(0.7);
  ctx.fillStyle = `rgb(${color})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.25, 0.58, flies ? 0 : -0.35, 0, Math.PI * 2);
  ctx.ellipse(1.15, -0.45, 0.48, 0.44, 0, 0, Math.PI * 2);
  ctx.moveTo(-0.9, -0.1);
  ctx.lineTo(-2.4, 0.1);
  ctx.lineTo(-2.2, 0.6);
  ctx.lineTo(-0.8, 0.4);
  ctx.fill();
  if (flies) {
    // Ein Schlag nach oben und unten, leicht versetzt von Vogel zu Vogel.
    const beat = Math.sin(tick * 0.55 + being.id * 1.7) * 1.9;
    ctx.beginPath();
    ctx.moveTo(0.6, -0.2);
    ctx.quadraticCurveTo(-0.1, -beat * 0.9 - 0.3, -1.1, -beat - 0.3);
    ctx.quadraticCurveTo(-0.8, -beat * 0.3, -0.6, 0.1);
    ctx.fill();
  }
  ctx.fillStyle = '#e0a63c';
  ctx.beginPath();
  ctx.moveTo(1.55, -0.6);
  ctx.lineTo(2.2, -0.38);
  ctx.lineTo(1.55, -0.25);
  ctx.fill();
  ctx.restore();
}
