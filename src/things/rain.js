import { WIDTH, ring } from '../world.js';

// Tag 2: Es regnet.
//
// Es gibt eine feste Menge Wasser, die nur den Ort wechselt: Sie verdunstet in
// die Luft, sammelt sich zu Wolken, regnet ab, versickert oder läuft bergab und
// steht in den Tälern. Wolken entstehen eher dort, wo es nass ist, und regnen
// früher ab, wenn ein Berg sie anhebt. Fließendes Wasser nimmt Boden mit.
//
// Für alles, was später kommt:
//   state.water.depth[x]  Wasser, das auf dem Boden steht
//   state.water.soil[x]   Feuchte im Boden, 0 (trocken) bis 1 (satt)
//   state.water.clouds    Wolken mit Ort `at`, Menge `water` und `raining`
//   state.water.wind      Spalten pro Schritt, positiv nach rechts

const TOTAL = 700;
const MAX_WIND = 0.09;

const CLOUD_ALTITUDE = 54;
const BIRTH_CHANCE = 1 / 90;
const NEWBORN = 5;
const GROWTH = 0.035;
const HUMID_GROWTH = 0.0003;
const FULL = 62;
const FADED = 3;

const SOAK = 0.004;
const EVAPORATE = 0.0009;
const DRY = 0.00012;
const EROSION = 0.012;
const STANDING = 0.1;

export const rain = {
  id: 'rain',
  day: 2,
  date: '2026-12-26',
  name: 'Der Regen',
  story: 'Wasser sammelt sich in den Tälern, steigt als Wolke wieder auf und trägt die Berge ab.',

  begin(state, chance) {
    state.water = {
      air: TOTAL,
      depth: new Float64Array(WIDTH),
      soil: new Float64Array(WIDTH),
      clouds: [],
      nextCloud: 1,
      wind: chance.between(-MAX_WIND, MAX_WIND),
    };
  },

  step(state, chance) {
    const { water, ground } = state;
    water.wind += chance.drift() * 0.0012 - water.wind * 0.0004;
    water.wind = Math.min(MAX_WIND, Math.max(-MAX_WIND, water.wind));

    form(water, chance);
    for (const cloud of water.clouds) drift(cloud, water, ground);
    merge(water);
    fade(water);

    flow(water.depth, ground);
    level(water.depth, ground.height);
    // Wo die Sonne scheint, trocknet es schneller, nachts gar nicht.
    for (let x = 0; x < WIDTH; x++) soakAndDry(water, x, state.sun ? state.sun.light[x] : 1);
  },

  draw(ctx, view, state) {
    drawLakes(ctx, view, state);
    for (const cloud of state.water.clouds) {
      const reach = reachOf(cloud);
      for (const at of [cloud.at - WIDTH, cloud.at, cloud.at + WIDTH]) {
        if (at + reach * 1.5 < view.left || at - reach * 1.5 > view.right) continue;
        if (cloud.raining) drawRain(ctx, view, state, cloud, at, reach);
        drawCloud(ctx, view, cloud, at, reach);
      }
    }
  },
};

const reachOf = (cloud) => 2 + Math.sqrt(cloud.water) * 1.7;

function form(water, chance) {
  if (water.air < NEWBORN * 2 || chance.next() > BIRTH_CHANCE) return;
  const at = chance.next() * WIDTH;
  const x = Math.floor(at);
  const wet = Math.min(1, water.depth[x] + water.soil[x] * 0.3);
  if (chance.next() > 0.15 + wet) return;
  water.air -= NEWBORN;
  water.clouds.push({
    id: water.nextCloud++,
    at,
    water: NEWBORN,
    pace: chance.between(0.6, 1.4),
    raining: false,
  });
}

function drift(cloud, water, ground) {
  cloud.at = ring(cloud.at + water.wind * cloud.pace);
  if (!cloud.raining) {
    const gain = Math.min(water.air, GROWTH + water.air * HUMID_GROWTH);
    water.air -= gain;
    cloud.water += gain;
    const lifted = Math.max(0, ground.height[Math.floor(cloud.at)]);
    if (cloud.water > FULL - lifted) cloud.raining = true;
    return;
  }
  const reach = Math.floor(reachOf(cloud));
  const fall = 0.03 + cloud.water * 0.003;
  const share = fall / (2 * reach + 1);
  cloud.water -= fall;
  for (let j = -reach; j <= reach; j++) {
    water.depth[ring(Math.floor(cloud.at) + j)] += share;
  }
}

// Wolken, die sich weit genug überdecken, werden eine.
function merge(water) {
  for (const a of water.clouds) {
    for (const b of water.clouds) {
      if (a === b || a.water < b.water || b.water === 0) continue;
      const apart = ring(b.at - a.at + WIDTH / 2) - WIDTH / 2;
      if (Math.abs(apart) > reachOf(a) * 0.6) continue;
      a.at = ring(a.at + (apart * b.water) / (a.water + b.water));
      a.water += b.water;
      b.water = 0;
    }
  }
}

function fade(water) {
  water.clouds = water.clouds.filter((cloud) => {
    if (cloud.water >= FADED) return true;
    water.air += cloud.water;
    return false;
  });
}

function flow(depth, { height, roots }) {
  const wet = depth.slice();
  const solid = height.slice();
  for (let x = 0; x < WIDTH; x++) {
    const right = ring(x + 1);
    const fall = solid[x] + wet[x] - solid[right] - wet[right];
    const from = fall > 0 ? x : right;
    const to = fall > 0 ? right : x;
    const moved = Math.min(wet[from] / 2, Math.abs(fall) / 4);
    depth[from] -= moved;
    depth[to] += moved;

    // Nur wo es bergab geht, nimmt das Wasser Boden mit. Wurzeln halten ihn fest.
    const slope = solid[from] - solid[to];
    if (slope > 0) {
      const loose = roots ? 1 - roots[from] : 1;
      const carried = slope * Math.min(0.1, moved * EROSION) * loose;
      height[from] -= carried;
      height[to] += carried;
    }
  }
}

// Stehendes Wasser gleicht sich viel schneller aus, als es bergab läuft.
function level(depth, height) {
  const even = (x) => {
    const right = x + 1 === WIDTH ? 0 : x + 1;
    if (depth[x] < STANDING || depth[right] < STANDING) return;
    const half = (height[x] + depth[x] - height[right] - depth[right]) / 2;
    const moved = Math.max(-depth[right], Math.min(depth[x], half));
    depth[x] -= moved;
    depth[right] += moved;
  };
  for (let sweep = 0; sweep < 3; sweep++) {
    for (let x = 0; x < WIDTH; x++) even(x);
    for (let x = WIDTH - 1; x >= 0; x--) even(x);
  }
}

function soakAndDry(water, x, warmth) {
  const soaked = Math.min(water.depth[x], SOAK * (1 - water.soil[x]));
  water.depth[x] -= soaked;
  water.soil[x] += soaked;

  const risen = Math.min(water.depth[x], EVAPORATE * warmth);
  const dried = water.depth[x] > 0 ? 0 : water.soil[x] * DRY * warmth;
  water.depth[x] -= risen;
  water.soil[x] -= dried;
  water.air += risen + dried;
}

function drawLakes(ctx, view, state) {
  const { depth } = state.water;
  const { height } = state.ground;
  const visible = 0.12;
  ctx.fillStyle = '#3d8296';
  ctx.strokeStyle = '#a9d0d4';
  ctx.lineWidth = 1.5;
  for (let column = view.left - 1; column <= view.right + 1; column++) {
    if (depth[ring(column)] < visible) continue;
    const start = column;
    while (column <= view.right + 1 && depth[ring(column)] >= visible) column++;
    ctx.beginPath();
    for (let c = start; c < column; c++) {
      ctx.lineTo(view.x(c), view.y(height[ring(c)] + depth[ring(c)]));
    }
    ctx.stroke();
    for (let c = column; c >= start - 1; c--) ctx.lineTo(view.x(c), view.y(height[ring(c)]));
    ctx.closePath();
    ctx.fill();
  }
}

// Gleichbleibend "zufällige" Zahl, damit eine Wolke ihre Form behält.
function speck(a, b) {
  let t = Math.imul(a, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 15), 0xc2b2ae35);
  return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
}

function drawCloud(ctx, view, cloud, at, reach) {
  const dark = Math.max(0, Math.min(1, (cloud.water - 15) / 45));
  const tone = (light, heavy) => Math.round(light + (heavy - light) * dark);
  const base = CLOUD_ALTITUDE + speck(cloud.id, 99) * 8;
  // Oben immer hell, unten je dunkler, desto mehr Wasser sie trägt.
  const fill = ctx.createLinearGradient(0, view.y(base + reach * 0.7), 0, view.y(base - reach * 0.3));
  fill.addColorStop(0, '#eef2f2');
  fill.addColorStop(1, `rgb(${tone(222, 116)}, ${tone(228, 134)}, ${tone(228, 143)})`);
  ctx.fillStyle = fill;
  const puffs = 7;
  ctx.beginPath();
  for (let i = 0; i < puffs; i++) {
    const side = (i / (puffs - 1)) * 2 - 1;
    const radius = reach * (0.2 + 0.22 * (1 - side * side) + 0.1 * speck(cloud.id, i));
    const x = view.x(at + side * reach * 0.8);
    const y = view.y(base + radius * 0.5);
    ctx.moveTo(x + radius * view.scale, y);
    ctx.arc(x, y, radius * view.scale, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawRain(ctx, view, state, cloud, at, reach) {
  const { ground, water, tick } = state;
  const slant = water.wind * 40;
  const top = CLOUD_ALTITUDE + 2;
  const drops = Math.round(reach * 5);
  ctx.beginPath();
  for (let i = 0; i < drops; i++) {
    const from = at + (speck(cloud.id, i + 100) * 2 - 1) * reach;
    const phase = (tick / 34 + speck(cloud.id, i + 500)) % 1;
    const landing = from + slant;
    const bottom = ground.height[ring(Math.round(landing))] + water.depth[ring(Math.round(landing))];
    const end = Math.min(1, phase + 0.05);
    ctx.moveTo(view.x(from + slant * phase), view.y(top + (bottom - top) * phase));
    ctx.lineTo(view.x(from + slant * end), view.y(top + (bottom - top) * end));
  }
  ctx.strokeStyle = 'rgba(61, 130, 150, 0.6)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
}
