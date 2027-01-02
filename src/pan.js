import { WIDTH, ring } from './world.js';

// Verschiebt den Ausschnitt seitlich: mit Finger oder Maus ziehen, mit dem Rad oder
// Touchpad, oder mit den Pfeiltasten. Die Welt ist ein Ring und hat keinen Rand.

// So viel Schwung bleibt nach einer Millisekunde übrig.
const FRICTION = 0.996;
const SLOWEST = 0.02;
const PAUSE = 80;
const KEY_STEP = 48;

export function createPan(canvas, scaleOf) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let middle = WIDTH / 2;
  // Bildpunkte je Millisekunde, nach dem Loslassen.
  let speed = 0;
  let held = null;

  const shift = (pixels) => { middle = ring(middle - pixels / scaleOf()); };

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    held = { id: event.pointerId, x: event.clientX, time: event.timeStamp };
    speed = 0;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (held?.id !== event.pointerId) return;
    const moved = event.clientX - held.x;
    const passed = Math.max(1, event.timeStamp - held.time);
    shift(moved);
    speed += (moved / passed - speed) * 0.4;
    held.x = event.clientX;
    held.time = event.timeStamp;
  });
  const release = (event) => {
    if (held?.id !== event.pointerId) return;
    // Wer den Finger vor dem Loslassen ruhig hält, will dort bleiben.
    if (event.type !== 'pointerup' || event.timeStamp - held.time > PAUSE || calm.matches) speed = 0;
    held = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener('wheel', (event) => {
    const sideways = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
    if (event.ctrlKey || Math.abs(sideways) < Math.abs(event.deltaY) && !event.shiftKey) return;
    event.preventDefault();
    speed = 0;
    shift(-sideways);
  }, { passive: false });

  canvas.addEventListener('keydown', (event) => {
    const turn = { ArrowLeft: 1, ArrowRight: -1 }[event.key];
    if (!turn || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    speed = 0;
    shift(turn * KEY_STEP);
  });

  return {
    get middle() { return middle; },
    glide(passed) {
      if (held || speed === 0) return;
      shift(speed * passed);
      speed *= FRICTION ** passed;
      if (Math.abs(speed) < SLOWEST) speed = 0;
    },
  };
}
