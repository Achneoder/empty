import { TICKS_PER_DAY, WIDTH, way } from '../world.js';

// Tag 5: Es wird hell, und es wird Nacht.
//
// Die Welt ist ein Ring, und die Sonne wandert einmal am Tag um ihn herum. Es ist
// also nie überall Tag: Während hier die Sonne aufgeht, wird es anderswo dunkel.
// Dicke Wolken werfen Schatten.
//
// Licht lässt das Gras wachsen und das Wasser verdunsten, im Dunkeln schlafen die
// Hasen. Diese Regeln stehen bei Gras, Regen und Hase.
//
// Für alles, was später kommt:
//   state.sun.at         über dieser Spalte steht die Sonne
//   state.sun.light[x]   Licht am Boden: 0 ist Nacht, 3,8 ist Mittag ohne Wolken

const PACE = WIDTH / TICKS_PER_DAY;
// So weit reicht das Licht nach beiden Seiten. Der Rest des Rings ist Nacht.
const REACH = 80;
const NOON = 3.8;
const CLOUD_SHADE = 0.5;
const THICK = 60;

export const sun = {
  id: 'sun',
  day: 5,
  date: '2026-12-29',
  name: 'Die Sonne',
  story: 'Sie wandert um die Welt und zieht Tag und Nacht hinter sich her.',

  begin(state, chance) {
    state.sun = { at: chance.next() * WIDTH, light: new Float64Array(WIDTH) };
    shine(state);
  },

  step(state) {
    state.sun.at = (state.sun.at + PACE) % WIDTH;
    shine(state);
  },

  drawBehind(ctx, view, state) {
    paintSky(ctx, view, state.sun);
    paintTwilight(ctx, view, state.sun);
    paintStars(ctx, view, state.sun);
    paintSun(ctx, view, state.sun);
  },

  drawOver(ctx, view, state) {
    const night = ctx.createLinearGradient(0, 0, view.width, 0);
    eachStop(view, state.sun, (offset, far) => {
      night.addColorStop(offset, `rgba(12, 20, 44, ${0.56 * smooth(DUSK, NIGHT, far)})`);
    });
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, view.width, view.height);
  },
};

function shine({ sun: { at, light }, water }) {
  for (let x = 0; x < WIDTH; x++) {
    const far = way(at, x) / REACH;
    light[x] = Math.max(0, 1 - far * far) * NOON;
  }
  for (const cloud of water.clouds) {
    const reach = Math.floor(2 + Math.sqrt(cloud.water) * 1.7);
    const passes = 1 - CLOUD_SHADE * Math.min(1, cloud.water / THICK);
    for (let j = -reach; j <= reach; j++) {
      light[(Math.floor(cloud.at) + j + WIDTH) % WIDTH] *= passes;
    }
  }
}

// Ab hier nur noch Aussehen. `far` ist der Abstand zur Sonne in Spalten.
const DUSK = 52;
const NIGHT = 104;
const SKY = [
  [0, [146, 199, 227]],
  [40, [152, 200, 224]],
  [66, [150, 170, 200]],
  [84, [98, 104, 150]],
  [104, [38, 47, 86]],
  [128, [20, 27, 54]],
];

const smooth = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

function skyColor(far) {
  const i = Math.max(1, SKY.findIndex(([edge]) => edge >= far));
  const [from, a] = SKY[i - 1];
  const [to, b] = SKY[i];
  const t = (far - from) / (to - from);
  return a.map((value, c) => Math.round(value + (b[c] - value) * t));
}

function eachStop(view, { at }, paint) {
  const steps = 48;
  const width = view.width / view.scale;
  for (let i = 0; i <= steps; i++) {
    const column = view.middle + (i / steps - 0.5) * width;
    paint(i / steps, Math.abs(way(at, column)));
  }
}

function paintSky(ctx, view, sky) {
  const across = ctx.createLinearGradient(0, 0, view.width, 0);
  eachStop(view, sky, (offset, far) => across.addColorStop(offset, `rgb(${skyColor(far)})`));
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, view.width, view.height);

  const haze = ctx.createLinearGradient(0, 0, 0, view.y(0));
  haze.addColorStop(0, 'rgba(255, 244, 226, 0)');
  haze.addColorStop(1, 'rgba(255, 244, 226, 0.3)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, view.width, view.height);
}

// Wo die Sonne gerade auf- oder untergeht, glüht der Horizont.
function paintTwilight(ctx, view, { at }) {
  for (const column of [at - REACH, at + REACH]) {
    glow(ctx, view, column, 0, 58, [
      [0, 'rgba(255, 176, 112, 0.85)'],
      [0.35, 'rgba(240, 142, 112, 0.5)'],
      [1, 'rgba(200, 110, 130, 0)'],
    ]);
  }
}

// Ein runder Schein an einer Stelle des Rings, auch über den Rand hinweg.
function glow(ctx, view, column, up, size, stops) {
  const radius = view.scale * size;
  for (const turn of [-2 * WIDTH, -WIDTH, 0, WIDTH]) {
    const x = view.x(column + turn);
    const y = view.y(up);
    if (x + radius < 0 || x - radius > view.width) continue;
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    for (const [offset, color] of stops) light.addColorStop(offset, color);
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
}

function paintStars(ctx, view, { at }) {
  ctx.fillStyle = '#f4f1e4';
  for (let i = 0; i < 150; i++) {
    const column = (i * 97.31) % WIDTH;
    const up = 6 + ((i * 61.7) % 110);
    ctx.globalAlpha = smooth(DUSK + 28, NIGHT + 14, Math.abs(way(at, column))) * (0.35 + ((i * 7) % 10) / 16);
    const size = 1 + (i % 3) * 0.5;
    for (const turn of [-WIDTH, 0, WIDTH]) {
      ctx.fillRect(view.x(column + turn), view.y(up), size, size);
    }
  }
  ctx.globalAlpha = 1;
}

function paintSun(ctx, view, { at }) {
  const up = Math.min(64, (view.y(0) / view.scale) * 0.86);
  glow(ctx, view, at, up, 46, [
    [0, 'rgba(255, 246, 214, 0.75)'],
    [0.3, 'rgba(255, 240, 200, 0.22)'],
    [1, 'rgba(255, 240, 200, 0)'],
  ]);
  ctx.fillStyle = '#fff6da';
  for (const column of [at - WIDTH, at, at + WIDTH]) {
    ctx.beginPath();
    ctx.arc(view.x(column), view.y(up), view.scale * 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
