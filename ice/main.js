// Entry point: controls, readouts and the animation loop.
import { clearSwitch } from '../common/atoms.js';
import { TOPICS, topicTitle } from './info.js';
import { showValues } from './dialog.js';
import { length } from './format.js';
import { PS_PER_SECOND, camera, controls, follow, pixels, render, run, setup, sim } from './molecules.js';
import { TEXT_MODE_KEY, app } from './state.js';
import { tx } from './texts.js';
import * as zoom from './zoom.js';

const $ = (id) => document.getElementById(id);
const NEAR_SPEEDS = [100, 250, 500, 1000]; // app.fast
const FAR_SPEEDS = [1, 10, 30, 100]; // app.speed
const SIZES = [['12,4,7', '2,700'], ['22,5,11', '1 万'], ['44,5,11', '2 万']];
const STEEL = { zoom: [-10, -5, -2], tray: [-18, -10, -5, -2] }; // °C
const LIKE = [[3e-4, 8e-4, 'lead'], [5e-5, 1.5e-4, 'hair'], [5e-6, 1.2e-5, 'cell'], [7e-7, 3e-6, 'germ'], [6e-8, 2e-7, 'virus']]; // m

let ready = false;
let state = null; // what zoom.frame() returned
let phase = ''; // near: molecules at the steel | tip: molecules at the front of thick ice | way: between them and the tray | tray
const atMolecules = () => phase === 'near' || phase === 'tip';
const show = (el, html) => {
  if (el.innerHTML !== html) el.innerHTML = html;
};

function refreshLabels() {
  const t = tx();
  const near = atMolecules();
  $('lead').innerHTML = t.lead[app.view];
  $('out').textContent = near || zoom.inwards() ? t.out : t.back;
  $('pause').textContent = t.pause(app.paused);
  const speeds = near ? NEAR_SPEEDS.map((v) => [v, t.nearSpeed(NEAR_SPEEDS.indexOf(v), v * (sim?.boost ?? 1) * PS_PER_SECOND * 1e-12), v === app.fast]) : FAR_SPEEDS.map((v) => [v, t.farButton(v), v === app.speed[app.view]]);
  $('speedLbl').innerHTML = near ? t.nearSpeedLbl : t.speedLbl;
  $('speed').innerHTML = speeds.map(([v, label, on]) => `<button type="button" data-speed="${v}" aria-pressed="${on}">${label}</button>`).join('');
  $('size').innerHTML = SIZES.map(([v, n]) => `<option value="${v}"${v === `${app.size}` ? ' selected' : ''}>${t.size(n)}</option>`).join('');
  $('temps').innerHTML = STEEL[app.view].map((c) => `<button type="button" data-steel="${c}" aria-pressed="${c === app.steelC[app.view]}">−${-c} ℃</button>`).join('');
  $('mark').innerHTML = [false, true].map((on) => `<button type="button" data-mark="${on ? 1 : ''}" aria-pressed="${on === app.mark}">${t.mark(on)}</button>`).join('');
  $('stageText').innerHTML = t.text[phase];
  $('stageNote').innerHTML = t.note[phase];
  for (const el of document.querySelectorAll('[data-fast]')) el.textContent = t.times(app.fast * (sim?.boost ?? 1));
  $('out').hidden = app.view === 'tray';
  $('markRow').hidden = $('sizeCtl').hidden = $('smallCtl').hidden = $('clearCtl').hidden = !near;
  $('seekRow').hidden = phase !== 'tray';
}
function setPhase(next) {
  if (next === phase) return;
  phase = next;
  refreshLabels();
}
function restart() {
  zoom.close();
  state = null;
  ready = false;
  setPhase(app.view === 'tray' ? 'tray' : 'near');
  $('loading').hidden = false;
  $('loading').textContent = tx().preparing;
  // let the browser show the message first
  window.setTimeout(() => {
    setup();
    refreshLabels();
    if (app.view === 'tray') zoom.open(true);
    ready = true;
    $('loading').hidden = app.view === 'zoom';
  }, 50);
}
function setView(view) {
  app.view = view;
  for (const b of document.querySelectorAll('#viewMode button')) b.classList.toggle('active', b.dataset.view === view);
  refreshLabels();
  restart();
}

function frameNear(raw) {
  const dt = Math.min(0.1, raw);
  const span = app.paused ? 0 : Math.min(dt, 1 / 20) * PS_PER_SECOND;
  follow(dt);
  run(span, 30);
  zoom.prepare();
  controls.update();
  render();
  readout({ t: (sim.since ?? 0) + sim.real, h: sim.thick, rate: sim.fast * PS_PER_SECOND * 1e-12, px: pixels(camera.position.distanceTo(controls.target) * 1e-9) });
}
function frameFar(raw) {
  controls.update();
  state = zoom.frame(raw);
  $('loading').hidden = state.waiting === undefined;
  if (state.waiting !== undefined) {
    $('loading').textContent = tx().calculating(Math.round(100 * state.waiting));
    return;
  }
  if (state.inside) {
    zoom.close();
    state = null;
    setPhase('tip');
    return;
  }
  setPhase(state.arrived ? 'tray' : 'way');
  if (state.arrived && document.activeElement !== $('seek')) $('seek').value = state.t / state.total;
  readout(state);
}
function readout(s) {
  const t = tx();
  show($('thick'), length(s.h));
  show($('time'), t.time(s.t, !atMolecules() || phase === 'tip'));
  const like = LIKE.find(([a, b]) => s.h >= a && s.h < b);
  show($('like'), s.held !== undefined ? t.calculating(Math.round(100 * s.held)) : phase === 'way' && zoom.rewinding() ? t.rewind : phase === 'way' && like ? t.like[like[2]] : '');
  show($('rate'), phase === 'tray' ? t.farSpeed(s.rate) : t.perSecond(s.rate));
  show($('count'), atMolecules() ? t.nearCount(sim, phase === 'near') : phase === 'way' ? t.wayCount(s) : t.trayCount(s));
  // scale bar
  const len = 10 ** Math.floor(Math.log10(110 / s.px));
  const nice = [5, 2, 1].find((k) => k * len * s.px <= 110) * len;
  show($('scaleText'), length(nice, 1));
  $('scaleBar').style.width = `${nice * s.px}px`;
}
let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const raw = Math.max(0, (now - last) / 1000);
  last = now;
  if (!ready) return;
  if (zoom.isOpen()) frameFar(raw);
  else frameNear(raw);
  if (app.stats) $('stats').textContent = `${Math.round(1 / Math.max(raw, 0.001))} fps${zoom.isOpen() ? `・画質 ${Math.round(100 * zoom.quality())} %` : ''}`;
}

function applyTextMode() {
  for (const el of document.querySelectorAll('[data-t]')) el.innerHTML = tx()[el.dataset.t];
  document.title = tx().title;
  $('topicList').innerHTML = TOPICS.map((t) => `<li><button type="button" data-info="${t[0]}">${topicTitle(t)}</button></li>`).join('');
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
for (const b of document.querySelectorAll('#viewMode button')) b.addEventListener('click', () => setView(b.dataset.view));
$('out').addEventListener('click', () => {
  if (!ready) return;
  if (!zoom.isOpen()) zoom.open(false);
  else if (!zoom.turnBack()) zoom.close();
  state = null;
  $('loading').hidden = true;
  setPhase(zoom.isOpen() ? 'way' : 'near');
  refreshLabels(); // the button may have turned round without a new phase
});
$('speed').addEventListener('click', (e) => {
  const b = e.target.closest('[data-speed]');
  if (!b) return;
  const v = Number(b.dataset.speed);
  if (atMolecules()) {
    app.fast = v;
    sim.fast = v * sim.boost;
  } else app.speed[app.view] = v;
  refreshLabels();
});
$('size').addEventListener('change', () => {
  app.size = $('size').value.split(',').map(Number);
  restart();
});
// show a change in the picture that stands still
const redraw = () => app.paused && !zoom.isOpen() && run(0, 0);
$('mark').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mark]');
  if (!b) return;
  app.mark = Boolean(b.dataset.mark);
  redraw();
  refreshLabels();
});
clearSwitch($('clear'), redraw);
$('small').addEventListener('change', () => {
  app.small = $('small').checked;
});
$('temps').addEventListener('click', (e) => {
  const b = e.target.closest('[data-steel]');
  if (!b) return;
  app.steelC[app.view] = Number(b.dataset.steel);
  refreshLabels();
  restart();
});
$('seek').addEventListener('input', () => zoom.seek(Number($('seek').value)));
$('seek').addEventListener('change', () => $('seek').blur()); // follow the time again
function togglePause() {
  app.paused = !app.paused;
  refreshLabels();
}
$('pause').addEventListener('click', togglePause);
$('reset').addEventListener('click', restart);
addEventListener('resize', zoom.resize);
showValues(() => ({ sim, state, h: state?.h ?? sim.thick, steelC: app.steelC[app.view] }));

phase = app.view === 'tray' ? 'tray' : 'near';
applyTextMode();
zoom.resize();
setView(app.view);
requestAnimationFrame(animate);
