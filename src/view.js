import { WIDTH } from './world.js';

const VOID = '#c2c9ca';
// So viel der Bildhöhe liegt über der Linie des Anfangs.
const HORIZON = 0.56;

// Übersetzt Weltmaße in Bildpunkte. Schmale Fenster zeigen nur einen Ausschnitt,
// `middle` ist die Spalte in seiner Mitte. `left` kann unter 0 und `right` über
// WIDTH liegen, weil die Welt ein Ring ist.
export function createView(width, height, middle = WIDTH / 2) {
  const scale = Math.max(width / WIDTH, height / 190, 2);
  return {
    width,
    height,
    scale,
    middle,
    left: Math.floor(middle - width / scale / 2),
    right: Math.ceil(middle + width / scale / 2),
    x: (column) => width / 2 + (column - middle) * scale,
    y: (up) => height * HORIZON - up * scale,
  };
}

export function draw(ctx, view, state, things) {
  ctx.fillStyle = VOID;
  ctx.fillRect(0, 0, view.width, view.height);
  const present = things.filter((thing) => thing.day <= state.day);
  for (const thing of present) thing.drawBehind?.(ctx, view, state);
  for (const thing of present) thing.draw?.(ctx, view, state);
  for (const thing of present) thing.drawOver?.(ctx, view, state);
}
