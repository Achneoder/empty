import { bear, beingsOf } from '../life.js';
import { WIDTH, ring, way } from '../world.js';
import { grass } from './grass.js';

// Tag 7: Glühwürmchen, die ersten Wesen, die einander etwas mitteilen.
//
// Tagsüber sitzen sie im Gras. Im Dunkeln blinkt jedes in seinem eigenen Takt.
// Sieht eines ein anderes leuchten, blinkt es selbst etwas früher und lernt, ob
// sein Takt zu langsam oder zu schnell ist. Niemand gibt den Takt vor.
// Ein Paar findet sich nur, wenn beide gleichzeitig leuchten.
//
// Sie trinken Tau vom Gras, an jedem Büschel wird nur eines satt. Ihr Licht fällt
// auf den Boden: Das Gras wächst davon nachts ein wenig, und ein Hase, neben dem
// es hell wird, schläft nicht weiter.
//
// Die Larven ruhen im Boden, bis es dunkel ist und Gras in der Nähe steht.
//
// Vererbt wird der angeborene Takt, wie stark ein Glühwürmchen auf andere achtet
// und wie hell es leuchtet.
//
// Für alles, was später kommt:
//   being.larva               ruht noch im Boden
//   being.up                  Höhe über dem Boden
//   being.glow                wie hell es gerade leuchtet, 0 bis 1
//   being.experience.tempo    der gelernte Takt, Anteil eines Blinkens je Schritt

const FIRST = 26;
const HATCHED = 6;
const STORE = 14;
const RIPE = 8;
const EGG_COST = 3;
const EGGS = 3;
const SCATTER = 12;
const LIFESPAN = 8000;
const LARVA_REST = 600;
const LARVA_LIFE = 14400;
const HATCH_CHANCE = 1 / 120;

const DUSK = 0.15;
const UPKEEP = 0.0025;
const FLASH_COST = 0.12;
const DEW = 0.012;
const SIP = 0.0002;

const FADE = 0.86;
const SHINE = 1.2;
const LEARN = 0.12;
const TOGETHER = 0.5;
const PAIR = 6;
const CROWD = 8;
const ELBOWROOM = 10;

const HOVER = 0.06;
const FLY = 0.12;
const NEAR = 8;
const SEARCH = 24;

export const firefly = {
  id: 'firefly',
  day: 7,
  date: '2026-12-31',
  name: 'Das Glühwürmchen',
  story: 'Es blinkt nachts im eigenen Takt und lernt dabei den seiner Nachbarn.',

  genes: {
    tempo: { min: 0.01, max: 0.03, drift: 0.002 },
    heed: { min: 0, max: 0.4, drift: 0.05 },
    bright: { min: 0.1, max: 1, drift: 0.12 },
  },

  begin(state, chance) {
    const meadow = beingsOf(state, grass);
    for (let i = 0; i < FIRST; i++) {
      const tuft = meadow[Math.floor(chance.next() * meadow.length)];
      hatch(lay(state, { at: tuft?.at ?? chance.next() * WIDTH }, chance), state, chance);
    }
  },

  step(state, chance) {
    const field = new Array(WIDTH).fill(null);
    for (const tuft of beingsOf(state, grass)) field[tuft.at] = tuft;
    const all = beingsOf(state, this);
    const flying = all.filter((being) => !being.larva);

    const dewy = field.map((tuft) => tuft !== null);
    const flashes = [];
    for (const being of flying) {
      const dark = state.sun.light[Math.floor(being.at)] < DUSK;
      live(being, field, dewy, dark, state, chance);
      if (dark && beat(being)) flashes.push(being);
    }
    for (const being of flashes) {
      for (const other of flying) if (other !== being && sees(other, being)) heed(other, being);
      pair(being, flying, state, chance);
    }
    for (const being of flying) lightUp(being, state.sun.light);
    for (const being of all) if (being.larva) wait(being, field, state, chance);
  },

  // Über dem Schleier der Nacht, damit sie wirklich leuchten.
  drawOver(ctx, view, state) {
    ctx.save();
    for (const being of beingsOf(state, this)) {
      if (being.larva) continue;
      for (const at of [being.at - WIDTH, being.at, being.at + WIDTH]) {
        if (at >= view.left - 6 && at <= view.right + 6) drawFirefly(ctx, view, state, being, at);
      }
    }
    ctx.restore();
  },
};

function lay(state, { at, parents }, chance) {
  const being = bear(state, firefly, { at: ring(at), energy: HATCHED, parents }, chance);
  Object.assign(being, { larva: true, up: 0, glow: 0, phase: 0, to: null });
  being.experience.tempo = being.genes.tempo;
  return being;
}

function hatch(being, state, chance) {
  being.larva = false;
  being.born = state.tick;
  being.phase = chance.next();
}

const hasGrass = (at, field) => {
  for (let j = -2; j <= 2; j++) if (field[ring(Math.floor(at) + j)]) return true;
  return false;
};

function wait(being, field, state, chance) {
  const age = state.tick - being.born;
  if (age > LARVA_LIFE) being.energy = 0;
  else if (
    age > LARVA_REST &&
    state.sun.light[Math.floor(being.at)] < DUSK &&
    hasGrass(being.at, field) &&
    chance.next() < HATCH_CHANCE
  ) hatch(being, state, chance);
}

function live(being, field, dewy, dark, { water, tick }, chance) {
  const x = Math.floor(being.at);
  const age = (tick - being.born) / LIFESPAN;
  being.energy -= UPKEEP * (1 + age * age);
  // Jedes Büschel hat in jedem Schritt nur Tau für eines.
  const drinks = dewy[x];
  if (drinks) {
    dewy[x] = false;
    const sip = SIP * water.soil[x];
    being.energy = Math.min(STORE, being.energy + DEW * water.soil[x]);
    water.soil[x] -= sip;
    water.air += sip;
  }
  being.glow *= FADE;

  // Wer satt ist, tanzt umher. Wer Durst hat, sucht ein freies Büschel und bleibt.
  if (dark && being.energy > RIPE) {
    if (being.to === null || chance.next() < HOVER) being.to = ring(being.at + chance.drift() * NEAR);
  } else if (drinks) being.to = null;
  else if (being.to === null || !field[Math.floor(being.to)] || chance.next() < HOVER) {
    being.to = findDew(x, dewy);
  }
  if (being.to === null) return rise(being, dark, water.depth[x]);
  const left = way(being.at, being.to);
  being.at = ring(being.at + Math.sign(left) * Math.min(Math.abs(left), FLY));
  rise(being, dark, water.depth[x]);
}

function rise(being, dark, depth) {
  const height = dark ? 3 + (being.id % 5) : 1;
  being.up += (Math.max(height, depth + 1) - being.up) * 0.02;
}

function findDew(x, dewy) {
  for (let far = 1; far <= SEARCH; far++) {
    for (const at of [ring(x - far), ring(x + far)]) if (dewy[at]) return at + 0.5;
  }
  return null;
}

function beat(being) {
  being.phase += being.experience.tempo;
  if (being.phase < 1) return false;
  being.phase = 0;
  being.glow = 1;
  being.energy -= FLASH_COST * being.genes.bright;
  return true;
}

const sees = (being, other) =>
  Math.abs(way(being.at, other.at)) < 6 + other.genes.bright * 20;

// Wer beim fremden Leuchten schon fast so weit war, ist etwas zu langsam. Wer
// gerade erst geleuchtet hat, ist etwas zu schnell.
function heed(being, other) {
  const { heed: care, tempo } = being.genes;
  const { experience, phase } = being;
  if (being.glow > TOGETHER) return;
  const late = phase > 0.5;
  const wish = experience.tempo * (late ? 1 / Math.max(0.5, phase) : 1 / (1 + phase));
  experience.tempo += LEARN * care * (wish - experience.tempo);
  experience.tempo = Math.min(tempo * 1.5, Math.max(tempo / 1.5, experience.tempo));
  if (late) being.phase = Math.min(1, phase + care * phase);
  else being.phase = phase * (1 - care);
  // Nur wer satt ist, fliegt zum Licht. Die anderen bleiben beim Gras.
  if (being.energy > RIPE) being.to = other.at;
}

function pair(being, flying, state, chance) {
  if (being.energy <= RIPE) return;
  const near = flying.filter((other) => Math.abs(way(being.at, other.at)) < ELBOWROOM);
  if (near.length > CROWD) return;
  const mate = near.find((other) =>
    other !== being && other.energy > RIPE && other.glow > TOGETHER
    && Math.abs(way(being.at, other.at)) < PAIR);
  if (!mate) return;
  being.energy -= EGG_COST;
  mate.energy -= EGG_COST;
  for (let i = 0; i < EGGS; i++) {
    lay(state, { at: being.at + chance.drift() * SCATTER, parents: [being, mate] }, chance);
  }
}

function lightUp(being, light) {
  const x = Math.floor(being.at);
  const strength = SHINE * being.glow * being.genes.bright;
  if (strength < 0.01) return;
  for (let j = -2; j <= 2; j++) light[ring(x + j)] += strength / (1 + j * j);
}

// Schnelle blinken grünlich, langsame golden.
const SLOW = [255, 196, 92];
const QUICK = [186, 255, 122];

function drawFirefly(ctx, view, state, being, at) {
  const { tempo, bright } = being.genes;
  const x = Math.floor(being.at);
  const bob = Math.sin(state.tick / 17 + being.id * 2.4) * 0.6;
  const px = view.x(at);
  const py = view.y(state.ground.height[x] + being.up + bob);
  const quick = (tempo - 0.01) / 0.02;
  const color = SLOW.map((slow, i) => Math.round(slow + (QUICK[i] - slow) * quick));
  if (being.glow > 0.04) {
    const radius = view.scale * (2 + bright * 3.5);
    const light = ctx.createRadialGradient(px, py, 0, px, py, radius);
    light.addColorStop(0, `rgba(${color}, ${0.7 * being.glow})`);
    light.addColorStop(0.3, `rgba(${color}, ${0.25 * being.glow})`);
    light.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = light;
    ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
  }
  ctx.fillStyle = being.glow > 0.3 ? '#fffbe0' : '#4a4030';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(1, view.scale * 0.3), 0, Math.PI * 2);
  ctx.fill();
}
