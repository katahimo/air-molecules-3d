// Entry point: controls, readouts and the animation loop.
import { makeDialog } from '../common/dialog.js';
import { fillTexts, onStageResize, onTextMode, show, showScale } from '../common/page.js';
import { length } from '../common/format.js';
import { TOPICS, topicBody, topicTitle } from './info.js';
import { METALS, SCENES } from './iron.js';
import { UNIT, alignment } from './domains.js';
import { compared, deeper, frame, ironOrder, jump, pixelsPerUnit, position, resize } from './scene.js';
import { app } from './state.js';
import { ATOM, ATOM_LOOKS, DOMAINS, ELECTRON, STAGES, atomsAt, lengthAt, stageOf } from './steps.js';
import { tx } from './texts.js';

const $ = (id) => document.getElementById(id);
const dialog = makeDialog({ topics: TOPICS, title: (key) => topicTitle(key, app.textMode), body: (key) => topicBody(key, app.textMode) });
const button = (key, value, label, on) => `<button type="button" data-${key}="${value}" aria-pressed="${on}">${label}</button>`;
function many(n) {
  if (n < 20) return `${Math.round(n)}`;
  if (n < 1e4) return Number(n.toPrecision(2)).toLocaleString('ja-JP');
  const e = Math.floor(Math.log10(n));
  return `${(n / 10 ** e).toFixed(1)}×10<sup>${e}</sup>`;
}

let labelled = -1; // the step that the labels belong to
const IRON = Object.keys(SCENES);
function refreshIron(t) {
  $('iron').innerHTML = IRON.map((k, i) => button('iron', k, `${i + 1}. ${t.iron[k]}`, k === app.iron)).join('');
  $('nextIron').innerHTML = app.iron === IRON.at(-1) ? t.again : t.next;
  $('pauseIron').innerHTML = t.pause(app.paused);
  $('metals').innerHTML = METALS.map((k) => button('metal', k, t.metals[k], k === app.metal)).join('');
  $('stageText').innerHTML = t.ironText[app.iron === 'away' ? app.metal : app.iron];
  $('stageNote').innerHTML = t.ironNote[app.iron];
}
function refreshLabels() {
  const t = tx();
  const cutting = app.view === 'cut';
  $('views').innerHTML = ['cut', 'iron'].map((k) => button('view', k, t.views[k], k === app.view)).join('');
  for (const id of ['cutRow', 'stages', 'compareCtl', 'compassCtl', 'glassCtl', 'left', 'atomRow']) $(id).hidden = !cutting;
  $('ironRow').hidden = cutting;
  $('lead').innerHTML = cutting ? t.lead : t.ironLead;
  $('linesCtl').hidden = !cutting && app.iron === 'border';
  if (!cutting) return refreshIron(t);
  const n = labelled;
  const stage = stageOf(n);
  $('cut').innerHTML = t.cut(n);
  $('cut').disabled = n === ELECTRON;
  $('auto').innerHTML = t.auto(app.auto);
  $('auto').hidden = n >= ATOM;
  $('back').disabled = n === 0;
  $('pause').innerHTML = t.pause(app.paused);
  app.seenLast ||= n === ELECTRON;
  $('stages').innerHTML = Object.keys(STAGES).map((k) => button('stage', k, k === 'electron' && !app.seenLast ? '？' : t.stages[k], k === stage)).join('');
  const look = n === ATOM ? app.atom : 'rings';
  $('atomRow').hidden = n !== ATOM;
  $('looks').innerHTML = ATOM_LOOKS.map((k) => button('look', k, t.looks[k], k === app.atom)).join('');
  $('compareCtl').hidden = n === ELECTRON || look === 'seats';
  $('linesCtl').hidden = look === 'seats';
  $('compassCtl').hidden = n >= ATOM;
  $('glassCtl').hidden = n >= DOMAINS;
  $('stageText').innerHTML = t.text[look !== 'rings' ? look : n === 0 ? 'whole' : stage];
  $('stageNote').innerHTML = t.note[look !== 'rings' ? look : stage];
}
function readIron(t) {
  const border = app.iron === 'border';
  show($('sizeLbl'), border ? t.borderLbl : t.ironLbl(app.iron === 'magnet' ? 'magnet' : app.metal));
  show($('size'), border ? t.borderSize : t.ironSize);
  show($('note'), border ? t.borderNote : '');
  show($('cuts'), border ? '' : t.aligned(Math.round(100 * Math.max(0, alignment(ironOrder())))));
  $('cuts').parentElement.hidden = border;
  show($('count'), t.colours);
  $('event').classList.remove('on');
  $('scale').hidden = border;
  showScale(pixelsPerUnit() / UNIT);
}
function readout() {
  const t = tx();
  if (app.view === 'iron') return readIron(t);
  $('cuts').parentElement.hidden = false;
  const { step: n, phase } = position();
  if (n !== labelled) {
    labelled = n;
    refreshLabels();
  }
  // the numbers follow the cut: half the length first, then a quarter of what is left
  const m = lengthAt(phase ? n + 1 : n);
  const atoms = phase === 'half' ? atomsAt(n) / 2 : atomsAt(phase ? n + 1 : n);
  show($('sizeLbl'), t.sizeLbl(n));
  show($('size'), n < ATOM ? length(m) : n === ATOM ? '0.25 nm' : t.noSize);
  show($('note'), n === ELECTRON ? t.noSizeNote : '');
  const thing = compared();
  const size = n < ATOM ? length(m) : '約 0.25 nm';
  show($('dimOwn'), t.own(n, size));
  if (thing) show($('dimOther'), t.things[thing]);
  show($('cuts'), t.cuts(Math.min(n, ATOM)));
  show($('left'), n < STAGES.atoms ? '' : t.leftOver(n)); // where the way leads is not told before the atoms are seen
  show($('count'), n === ATOM && app.atom !== 'rings' ? t.lookCount[app.atom] : t.count(n, many(atoms)));
  if (phase) show($('event'), t.phase[phase]);
  $('event').classList.toggle('on', Boolean(phase) && !app.auto);
  // scale bar; one atom and one electron are diagrams without a scale
  $('scale').hidden = n >= ATOM;
  const px = pixelsPerUnit() / (lengthAt(n) / 4);
  showScale(px);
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
  app.auto = app.paused = false;
  jump(to);
  refreshLabels();
}
$('cut').addEventListener('click', () => {
  app.auto = app.paused = false;
  deeper(false);
  refreshLabels();
});
$('auto').addEventListener('click', () => {
  app.paused = false;
  setAuto(!app.auto);
});
$('back').addEventListener('click', () => go(Math.max(0, position().to - 1)));
$('pause').addEventListener('click', () => setPaused(!app.paused));
$('stages').addEventListener('click', (e) => {
  const b = e.target.closest('[data-stage]');
  if (b) go(STAGES[b.dataset.stage]);
});
$('looks').addEventListener('click', (e) => {
  const b = e.target.closest('[data-look]');
  if (!b) return;
  app.atom = b.dataset.look;
  refreshLabels();
});
function look(view, iron = app.iron) {
  Object.assign(app, { view, iron, auto: false, paused: false });
  refreshLabels();
}
$('views').addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]');
  if (b) look(b.dataset.view);
});
$('iron').addEventListener('click', (e) => {
  const b = e.target.closest('[data-iron]');
  if (b) look('iron', b.dataset.iron);
});
$('metals').addEventListener('click', (e) => {
  const b = e.target.closest('[data-metal]');
  if (!b) return;
  app.metal = b.dataset.metal;
  look('iron');
});
$('nextIron').addEventListener('click', () => look('iron', IRON[(IRON.indexOf(app.iron) + 1) % IRON.length]));
$('pauseIron').addEventListener('click', () => setPaused(!app.paused));
for (const key of ['compare', 'lines', 'compasses', 'glass']) {
  $(key).checked = app[key];
  $(key).addEventListener('change', () => (app[key] = $(key).checked));
}

function applyTextMode() {
  fillTexts(tx(), app.textMode);
  document.title = tx().title.replace(/<rt>.*?<\/rt>|<[^>]+>/g, '');
  dialog.listTopics();
  refreshLabels();
}
onTextMode((mode) => {
  app.textMode = mode;
  applyTextMode();
});
onStageResize(resize);

labelled = app.step;
applyTextMode();
resize();
requestAnimationFrame(animate);
