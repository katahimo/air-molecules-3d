// What the pages have in common around the picture: the two kinds of text, and what is written into the page while it runs.
import { length } from './format.js';

export const TEXT_MODE_KEY = 'airModelTextMode'; // the choice holds for all pages

// detail | easy; ?mode=easy|detail in the address goes before the remembered choice
export function firstTextMode() {
  const asked = new URLSearchParams(location.search).get('mode');
  if (asked === 'easy' || asked === 'detail') localStorage.setItem(TEXT_MODE_KEY, asked);
  return localStorage.getItem(TEXT_MODE_KEY) === 'easy' ? 'easy' : 'detail';
}
const buttons = () => document.querySelectorAll('#textMode button');
export function onTextMode(change) {
  for (const b of buttons())
    b.addEventListener('click', () => {
      localStorage.setItem(TEXT_MODE_KEY, b.dataset.mode);
      change(b.dataset.mode);
    });
}
// writes the fixed texts, <span data-t="key">, and marks the button of the mode
export function fillTexts(texts, mode) {
  for (const el of document.querySelectorAll('[data-t]')) {
    const text = texts[el.dataset.t];
    el.innerHTML = typeof text === 'function' ? text() : text;
  }
  for (const b of buttons()) b.classList.toggle('active', b.dataset.mode === mode);
}

// Calls resize() when the picture may have another size: with the window, and when the texts above it take more or fewer lines.
export function onStageResize(resize) {
  const size = () => [...document.querySelectorAll('.stage')].map((el) => `${el.clientWidth}x${el.clientHeight}`).join();
  let last;
  const run = () => {
    last = size();
    resize();
  };
  addEventListener('resize', run);
  new ResizeObserver(() => {
    if (size() !== last) run();
  }).observe(document.querySelector('header'));
}

// writes only when the content has changed
const shown = new WeakMap();
export function show(el, html) {
  if (shown.get(el) === html) return;
  shown.set(el, html);
  el.innerHTML = html;
}
// a scale bar of 1, 2 or 5 times a power of ten, at most 110 pixels long; px: pixels per metre
export function showScale(px) {
  const len = 10 ** Math.floor(Math.log10(110 / px));
  const nice = [5, 2, 1].find((k) => k * len * px <= 110) * len;
  show(document.getElementById('scaleText'), length(nice, 1));
  document.getElementById('scaleBar').style.width = `${nice * px}px`;
}
