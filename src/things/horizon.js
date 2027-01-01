import { WIDTH, nextTo, ring } from '../world.js';

// Tag 1: Es gibt ein Oben und ein Unten.
//
// Der Boden beginnt als gerade Linie. Unruhe in der Tiefe hebt ihn an einer
// Stelle und senkt ihn daneben, und was zu steil wird, rutscht ab. Boden geht
// dabei nie verloren. Alte Oberflächen bleiben als Schichten im Boden liegen,
// falten sich mit und verschwinden, wo der Boden bis auf sie abgetragen wird.
//
// Für alles, was später kommt:
//   state.ground.height[x]  Höhe des Bodens (0 ist die Linie des Anfangs)

const MAX_STIRS = 3;
const STIR_CHANCE = 1 / 240;
const STEEPEST = 0.7;
const SLIDE = 0.2;
const SMOOTH = 0.0012;
const LAYERS = 9;
const TICKS_PER_LAYER = 700;

export const horizon = {
  id: 'horizon',
  day: 1,
  date: '2026-12-26',
  name: 'Der Horizont',
  story: 'Es gibt ein Oben und ein Unten. Der Boden hebt sich, und was zu steil wird, rutscht ab.',

  begin(state) {
    state.ground = {
      height: new Float64Array(WIDTH),
      layers: [],
      stirs: [],
    };
  },

  step(state, chance) {
    const { ground } = state;
    if (ground.stirs.length < MAX_STIRS && chance.next() < STIR_CHANCE) {
      ground.stirs.push({
        at: Math.floor(chance.next() * WIDTH),
        reach: Math.floor(chance.between(18, 60)),
        force: chance.between(0.008, 0.024),
        ticks: Math.floor(chance.between(400, 1400)),
      });
    }
    for (const stir of ground.stirs) {
      lift(ground, stir);
      stir.ticks--;
    }
    ground.stirs = ground.stirs.filter((stir) => stir.ticks > 0);

    const { height } = ground;
    settle(height);
    for (const layer of ground.layers) wear(layer, height);

    if (state.tick % TICKS_PER_LAYER === 0) {
      ground.layers.push(ground.height.slice());
      if (ground.layers.length > LAYERS) ground.layers.shift();
    }
  },

  draw(ctx, view, state) {
    const { height, layers } = state.ground;
    const fill = ctx.createLinearGradient(0, view.y(20), 0, view.height);
    fill.addColorStop(0, '#6f7f84');
    fill.addColorStop(0.45, '#4c5b62');
    fill.addColorStop(1, '#333f46');
    trace(ctx, view, height);
    ctx.lineTo(view.width, view.height + 1);
    ctx.lineTo(0, view.height + 1);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    // Ältere Schichten liegen tiefer, auch im Bild.
    ctx.lineWidth = 1.25;
    layers.forEach((layer, i) => {
      const age = layers.length - i;
      trace(ctx, view, layer, age * 3.2);
      ctx.strokeStyle = `rgba(214, 224, 224, ${0.3 - age * 0.025})`;
      ctx.stroke();
    });
  },
};

function lift({ height, layers }, { at, reach, force }) {
  // In der Mitte hoch, an den Rändern hinunter, in der Summe genau null.
  const push = [];
  let sum = 0;
  for (let j = -reach; j <= reach; j++) {
    const u = (j / reach) ** 2;
    const value = force * (1 - u) * (1 - 5 * u);
    push.push(value);
    sum += value;
  }
  const mean = sum / push.length;
  push.forEach((value, i) => {
    const x = ring(at - reach + i);
    height[x] += value - mean;
    for (const layer of layers) layer[x] += value - mean;
  });
}

function settle(height) {
  const before = height.slice();
  for (let x = 0; x < WIDTH; x++) {
    const right = nextTo(x);
    const slope = before[x] - before[right];
    const steep = Math.abs(slope) - STEEPEST;
    const slide = steep > 0 ? Math.sign(slope) * steep * SLIDE : 0;
    const moved = slope * SMOOTH + slide;
    height[x] -= moved;
    height[right] += moved;
  }
}

// Eine eigene Funktion, weil das die meistgelaufene Schleife der Welt ist.
function wear(layer, height) {
  for (let x = 0; x < WIDTH; x++) {
    const top = height[x];
    if (layer[x] > top) layer[x] = top;
  }
}

function trace(ctx, view, heights, depth = 0) {
  ctx.beginPath();
  for (let column = view.left - 1; column <= view.right + 1; column++) {
    ctx.lineTo(view.x(column), view.y(heights[ring(column)] - depth));
  }
}
