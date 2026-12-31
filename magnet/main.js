// Entry point: controls, readouts and the animation loop.
import { length } from '../ice/format.js';
import { listTopics } from './dialog.js';
import { deeper, frame, jump, pixelsPerUnit, position, resize } from './scene.js';
import { TEXT_MODE_KEY, app } from './state.js';
import { ATOM, DOMAINS, ELECTRON, STAGES, atomsAt, lengthAt, stageOf } from './steps.js';
import { tx } from './texts.js';

const $ = (id) => document.getElementById(id);
const LIKE = [[0.03, 'eraser'], [0.015, 'coin', 0.025], [2e-3, 'bead', 6e-3], [2e-4, 'sand', 1.5e-3], [5e-5, 'hair', 1.5e-4], [5e-6, 'cell', 1.2e-5], [7e-7, 'germ', 3e-6], [6e-8, 'virus', 2e-7], [2e-9, 'dna', 3e-9]]; // m: from, name, to
const show = (el, html) => {
  if (el.innerHTML !== html) el.innerHTML = html;
};
const button = (key, value, label, on) => `<button type="button" data-${key}="${value}" aria-pressed="${on}">${label}</button>`;
function many(n) {
  if (n < 20) return `${Math.round(n)}`;
  if (n < 1e4) return Number(n.toPrecision(2)).toLocaleString('ja-JP');
  const e = Math.floor(Math.log10(n));
  return `${(n / 10 ** e).toFixed(1)}×10<sup>${e}</sup>`;
}

let labelled = -1; // the step that the labels belong to
function refreshLabels() {
  const t = tx();
  const n = labelled;
  const stage = stageOf(n);
  $('cut').innerHTML = t.cut(n);
  $('cut').disabled = n === ELECTRON;
  $('auto').innerHTML = t.auto(app.auto);
  $('auto').hidden = n >= ATOM;
  $('back').disabled = n === 0;
  $('pause').innerHTML = t.pause(app.paused);
  $('stages').innerHTML = Object.keys(STAGES).map((k) => button('stage', k, t.stages[k], k === stage)).join('');
  $('ironRow').hidden = n !== DOMAINS;
  $('iron').innerHTML = [false, true].map((plain) => button('plain', plain ? 1 : '', t.iron[plain ? 'plain' : 'magnet'], plain === app.plain)).join('');
  $('compassCtl').hidden = n >= ATOM;
  $('glassCtl').hidden = n >= DOMAINS;
  $('stageText').innerHTML = t.text[stage];
  $('stageNote').innerHTML = t.note[stage];
}
function readout() {
  const t = tx();
  const { step: n, phase } = position();
  if (n !== labelled) {
    labelled = n;
    if (n !== DOMAINS) app.plain = false;
    refreshLabels();
  }
  // the numbers follow the cut: half the length first, then a quarter of what is left
  const m = lengthAt(phase ? n + 1 : n);
  const atoms = phase === 'half' ? atomsAt(n) / 2 : atomsAt(phase ? n + 1 : n);
  show($('sizeLbl'), t.sizeLbl(n));
  show($('size'), n < ATOM ? length(m) : n === ATOM ? '0.25 nm' : t.noSize);
  const like = n < ATOM && LIKE.find(([from, , to = Infinity]) => m >= from && m < to);
  show($('like'), like ? t.like[like[1]] : n === ELECTRON ? t.noSizeNote : '');
  show($('cuts'), t.cuts(Math.min(n, ATOM)));
  show($('left'), t.leftOver(n));
  show($('count'), t.count(n, many(atoms)));
  if (phase) show($('event'), t.phase[phase]);
  $('event').classList.toggle('on', Boolean(phase) && !app.auto);
  // scale bar; one atom and one electron are diagrams without a scale
  $('scale').hidden = n >= ATOM;
  const px = pixelsPerUnit() / (lengthAt(n) / 4);
  const len = 10 ** Math.floor(Math.log10(110 / px));
  const nice = [5, 2, 1].find((k) => k * len * px <= 110) * len;
  show($('scaleText'), length(nice, 1));
  $('scaleBar').style.width = `${nice * px}px`;
}

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (app.auto && !app.paused && !position().moving) {
    if (position().step < ATOM) deeper(true);
    else setAuto(false);
  }
  frame(dt);
  readout();
}

function setAuto(on) {
  app.auto = on;
  refreshLabels();
}
function setPaused(on) {
  app.paused = on;
  refreshLabels();
}
function go(to) {
  app.auto = app.plain = app.paused = false;
  jump(to);
  refreshLabels();
}
$('cut').addEventListener('click', () => {
  app.auto = app.plain = app.paused = false;
  deeper(false);
  refreshLabels();
});
$('auto').addEventListener('click', () => {
  app.paused = app.plain = false;
  setAuto(!app.auto);
});
$('back').addEventListener('click', () => go(Math.max(0, position().to - 1)));
$('pause').addEventListener('click', () => setPaused(!app.paused));
$('stages').addEventListener('click', (e) => {
  const b = e.target.closest('[data-stage]');
  if (b) go(STAGES[b.dataset.stage]);
});
$('iron').addEventListener('click', (e) => {
  const b = e.target.closest('[data-plain]');
  if (!b) return;
  app.plain = Boolean(b.dataset.plain);
  refreshLabels();
});
for (const key of ['lines', 'compasses', 'glass']) {
  $(key).checked = app[key];
  $(key).addEventListener('change', () => (app[key] = $(key).checked));
}

function applyTextMode() {
  for (const el of document.querySelectorAll('[data-t]')) el.innerHTML = tx()[el.dataset.t];
  document.title = tx().title.replace(/<rt>.*?<\/rt>|<[^>]+>/g, '');
  listTopics(app.textMode);
  for (const b of document.querySelectorAll('#textMode button')) b.classList.toggle('active', b.dataset.mode === app.textMode);
  refreshLabels();
}
for (const b of document.querySelectorAll('#textMode button')) {
  b.addEventListener('click', () => {
    app.textMode = b.dataset.mode;
    localStorage.setItem(TEXT_MODE_KEY, app.textMode);
    applyTextMode();
  });
}
addEventListener('resize', resize);

labelled = app.step;
applyTextMode();
resize();
requestAnimationFrame(animate);
