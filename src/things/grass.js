import { bear, beingsOf } from '../life.js';
import { WIDTH, nextTo, ring } from '../world.js';

// Tag 3: Es wächst Gras, das erste Lebewesen.
//
// Auf jeder Spalte ist Platz für einen Halmbüschel. Er lebt von Licht und
// feuchtem Boden, trinkt den Boden dabei leer und ertrinkt in tiefem Wasser. Wer
// genug Kraft hat, wirft Samen, die der Wind mitnimmt. Wurzeln halten den Boden
// fest, wenn Wasser darüberläuft.
//
// Vererbt wird, wie feucht es ein Büschel mag, wie hoch es wächst und wie weit
// es seine Samen wirft. Hoch zu wachsen nimmt den Nachbarn Licht, kostet aber Kraft.
//
// Für alles, was später kommt:
//   being.at, being.energy    Spalte und Kraft eines Büschels
//   sizeOf(being)             wie hoch es gerade steht
//   state.ground.roots[x]     wie fest Wurzeln den Boden halten, 0 bis 1

const FIRST = 40;
const SPROUT = 3;
const RIPE = 11;
const SEED_COST = 5;

const LIGHT = 0.04;
const SHADE = 0.8;
const TOLERANCE = 0.38;
const UPKEEP = 0.008;
const TALL_UPKEEP = 0.007;
const REST = 0.25;
const LIFESPAN = 4000;
const DRINK = 0.0006;

const WADE = 0.8;
const DROWN = 0.02;
const WIND_THROW = 90;

const ROOT = 0.002;
const ROT = 0.0008;
const HOLD = 0.85;

export const grass = {
  id: 'grass',
  day: 3,
  date: '2026-12-27',
  name: 'Das Gras',
  story: 'Es trinkt den Boden leer, hält ihn mit Wurzeln fest und gibt seine Eigenschaften weiter.',

  genes: {
    moist: { min: 0, max: 1, drift: 0.12 },
    tall: { min: 0.2, max: 1, drift: 0.1 },
    cast: { min: 1, max: 14, drift: 1.5 },
  },

  begin(state, chance) {
    state.ground.roots = new Float64Array(WIDTH);
    const taken = new Set();
    for (let i = 0; i < FIRST; i++) {
      const at = Math.floor(chance.next() * WIDTH);
      if (taken.has(at) || state.water.depth[at] > WADE) continue;
      taken.add(at);
      bear(state, this, { at, energy: SPROUT }, chance);
    }
  },

  step(state, chance) {
    const { ground } = state;
    const beings = beingsOf(state, this);
    const field = new Array(WIDTH).fill(null);
    for (const being of beings) field[being.at] = being;

    for (const being of beings) {
      live(being, field, state);
      if (being.energy > RIPE) sow(being, field, state, this, chance);
    }

    for (let x = 0; x < WIDTH; x++) {
      const change = field[x] ? ROOT * (HOLD - ground.roots[x]) : -ROT * ground.roots[x];
      ground.roots[x] += change;
    }
  },

  draw(ctx, view, state) {
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, view.scale * 0.28);
    for (const being of beingsOf(state, this)) {
      for (const at of [being.at - WIDTH, being.at, being.at + WIDTH]) {
        if (at >= view.left - 1 && at <= view.right + 1) drawTuft(ctx, view, state, being, at);
      }
    }
    ctx.lineCap = 'butt';
  },
};

export const sizeOf = (being) => being.genes.tall * Math.min(1, being.energy / RIPE);

function live(being, field, { water, tick, sun }) {
  const { at, genes } = being;
  const off = (water.soil[at] - genes.moist) / TOLERANCE;
  const thrive = Math.max(0, 1 - off * off);
  const size = sizeOf(being);
  let shade = 0;
  const left = field[at === 0 ? WIDTH - 1 : at - 1];
  const right = field[nextTo(at)];
  if (left) shade += Math.max(0, sizeOf(left) - size) * SHADE;
  if (right) shade += Math.max(0, sizeOf(right) - size) * SHADE;
  const light = sun ? sun.light[at] : 1;
  const growth = thrive * Math.max(0, 1 - shade) * light;
  const age = (tick - being.born) / LIFESPAN;
  // Ist es zu trocken, zu nass oder dunkel, ruht das Gras und verbraucht wenig.
  const awake = REST + (1 - REST) * thrive * Math.min(1, light);
  being.energy += LIGHT * growth - (UPKEEP + TALL_UPKEEP * size) * awake * (1 + age);
  // Hohes Gras steht auch in etwas tieferem Wasser noch.
  if (water.depth[at] > WADE + size * 2) being.energy -= DROWN;

  const drunk = DRINK * growth * water.soil[at];
  water.soil[at] -= drunk;
  water.air += drunk;
}

function sow(parent, field, state, kind, chance) {
  parent.energy -= SEED_COST;
  const { cast } = parent.genes;
  const carried = chance.drift() * cast + state.water.wind * WIND_THROW * (cast / 14);
  const at = ring(Math.round(parent.at + carried));
  if (field[at] || state.water.depth[at] > WADE) return;
  field[at] = bear(state, kind, { at, energy: SPROUT, parents: [parent] }, chance);
}

// Trockenliebendes Gras ist strohgelb, feuchtliebendes tiefgrün.
const DRY_COLOR = [201, 176, 92];
const WET_COLOR = [38, 122, 84];

function drawTuft(ctx, view, state, being, at) {
  const { ground, water, tick } = state;
  const mix = DRY_COLOR.map((dry, i) => Math.round(dry + (WET_COLOR[i] - dry) * being.genes.moist));
  const size = 1 + sizeOf(being) * 7;
  const sway = water.wind * 14 + Math.sin(tick / 25 + at * 0.35) * 0.25;
  const base = ground.height[being.at];
  ctx.beginPath();
  for (let blade = -1; blade <= 1; blade++) {
    const foot = at + blade * 0.3;
    const tip = size * (blade === 0 ? 1 : 0.75);
    const lean = blade * 0.7 + (sway * size) / 8;
    ctx.moveTo(view.x(foot), view.y(base - 0.3));
    ctx.quadraticCurveTo(
      view.x(foot + lean * 0.2), view.y(base + tip * 0.6),
      view.x(foot + lean), view.y(base + tip),
    );
  }
  ctx.strokeStyle = `rgb(${mix})`;
  ctx.stroke();
}
