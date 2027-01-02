import { saved } from './past/index.js';
import { things } from './things/index.js';
import { TICKS_PER_SECOND, createHistory, goLive, step } from './world.js';
import { createPan } from './pan.js';
import { createView, draw } from './view.js';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const slider = document.querySelector('#day');
const dayLabel = document.querySelector('#day-label');
const nameLabel = document.querySelector('#name');
const storyLabel = document.querySelector('#story');

const history = createHistory(things, undefined, saved);
const nothing = { name: 'Nichts', story: 'So hat es angefangen.' };

let state;
let view;
const pan = createPan(canvas, () => view.scale);

function goTo(day) {
  state = goLive(history.at(day), crypto.getRandomValues(new Uint32Array(1))[0]);
  const thing = things[day - 1] ?? nothing;
  dayLabel.textContent = `Tag ${day}`;
  nameLabel.textContent = thing.name;
  storyLabel.textContent = thing.story;
  slider.setAttribute('aria-valuetext', `Tag ${day}: ${thing.name}`);
}

function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  view = createView(width, height, pan.middle);
  draw(ctx, view, state, things);
}

let last = performance.now();
let owed = 0;
function frame(now) {
  // Nach einer Pause (Tab im Hintergrund) macht die Welt dort weiter, wo sie war.
  const passed = Math.min(now - last, 250);
  owed += (passed / 1000) * TICKS_PER_SECOND;
  last = now;
  for (; owed >= 1; owed--) step(state, things);
  pan.glide(passed);
  if (pan.middle !== view.middle) view = createView(view.width, view.height, pan.middle);
  draw(ctx, view, state, things);
  requestAnimationFrame(frame);
}

slider.max = history.latest;
slider.value = history.latest;
slider.addEventListener('input', () => goTo(slider.valueAsNumber));
goTo(history.latest);
new ResizeObserver(resize).observe(canvas);
resize();
requestAnimationFrame(frame);
