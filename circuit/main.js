import { M_PER_UNIT, PARTS, PRESETS, SLOTS, conducts, driftSpeed, electronsPerSecond, isShort, part, solve, switchDistance } from './circuit.js';
import { energyLines } from './field.js';
import { duration, texts } from './texts.js';
import { makeView } from './scene.js';

const $ = (id) => document.getElementById(id);
const TEXT_MODE_KEY = 'airModelTextMode'; // shared with the other pages
const LIGHT = 299792458 / M_PER_UNIT / 1e9; // units per ns
const NS_PER_S = 0.15; // slow motion: ns shown in one second

const asked = new URLSearchParams(location.search).get('mode') ?? localStorage.getItem(TEXT_MODE_KEY);
const app = {
  mode: asked === 'detail' ? 'detail' : 'easy',
  parts: PRESETS.one(),
  chosen: 3,
  speedUp: 1000,
  front: null, // { ns, dist, end } while the slow motion runs
};
let sol;
let energyStale = true;
const view = makeView(document.querySelector('#stage canvas'));
const t = () => texts[app.mode];

function updateHud() {
  const { status, speedNote } = t();
  const top = Math.max(...sol.current.map(Math.abs));
  const short = isShort(app.parts, sol);
  $('status').classList.toggle('warn', short);
  const mm = driftSpeed(top) * 1000;
  let head = status.on;
  let note = speedNote[app.speedUp === 1 ? 'real' : 'fast'](mm, duration(10 / mm));
  if (app.front) {
    head = status.front(app.front.ns);
    note = speedNote.front;
  } else if (!top) {
    head = app.parts.some((p) => p.kind === 'cell') ? status.off : status.noCell;
    note = speedNote.off;
  } else if (short) head = status.short;
  // a live region is only rewritten when the words change
  if ($('status').dataset.html !== head) $('status').innerHTML = $('status').dataset.html = head;
  if ($('speedNote').dataset.html !== note) $('speedNote').innerHTML = $('speedNote').dataset.html = note;
}

function updatePanel() {
  const words = t();
  const switches = app.parts.filter((p) => p.kind === 'switch');
  const allClosed = switches.length > 0 && switches.every((p) => p.closed);
  $('switchBtn').disabled = !switches.length;
  $('switchBtn').innerHTML = !switches.length ? words.noSwitch : allClosed ? words.switchOff : words.switchOn;
  const closed = solve(app.parts.map((p) => ({ ...p, closed: true })));
  $('slowBtn').disabled = !switches.length || closed.current.every((amp) => !amp);
  for (const b of document.querySelectorAll('#textMode button')) b.classList.toggle('active', b.dataset.mode === app.mode);
  for (const b of document.querySelectorAll('#speed button')) b.classList.toggle('active', Number(b.dataset.speed) === app.speedUp);
  document.querySelectorAll('#map button').forEach((b, i) => {
    const { kind } = app.parts[i];
    b.innerHTML = `${words.part[kind]}`;
    b.setAttribute('aria-label', `${words.slot[SLOTS[i].key]}：${words.part[kind]}`.replace(/<rt>.*?<\/rt>|<[^>]+>/g, ''));
    b.classList.toggle('active', i === app.chosen);
    b.classList.toggle('none', kind === 'empty');
  });
  const p = app.parts[app.chosen];
  for (const b of document.querySelectorAll('#palette button')) {
    b.innerHTML = words.part[b.dataset.part];
    b.classList.toggle('active', b.dataset.part === p.kind);
  }
  const amp = app.front ? 0 : Math.abs(sol.current[app.chosen]);
  const action = { cell: words.flip, switch: words.toggle }[p.kind];
  $('partInfo').innerHTML =
    `<b>${words.slot[SLOTS[app.chosen].key]}：${words.part[p.kind]}</b>` +
    (action ? `<button type="button">${action}</button>` : '') +
    (p.kind === 'empty' ? '' : `<br />${p.kind === 'cell' ? words.cellInfo : app.front ? words.speedNote.front : words.partInfo(electronsPerSecond(amp), amp, sol.heat[app.chosen])}`);
}

// after any change of the parts
function rebuild() {
  app.front = null;
  sol = solve(app.parts);
  energyStale = true;
  view.setCircuit(app.parts);
  updatePanel();
  updateHud();
}
function choose(i) {
  app.chosen = i;
  view.setChosen(i);
  updatePanel();
}
function setAllSwitches(closed) {
  for (const p of app.parts) if (p.kind === 'switch') p.closed = closed;
  rebuild();
}

function applyTexts() {
  for (const el of document.querySelectorAll('[data-t]')) el.innerHTML = t()[el.dataset.t];
  updatePanel();
  updateHud();
}

// the plan of the board: places of the seven slots in a 5 × 3 grid
const PLACE = [[1, 2], [1, 4], [2, 1], [2, 3], [2, 5], [3, 2], [3, 4]];
PLACE.forEach(([row, col], i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.gridArea = `${row} / ${col}`;
  b.addEventListener('click', () => choose(i));
  $('map').append(b);
});
for (const kind of PARTS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.part = kind;
  b.addEventListener('click', () => {
    if (app.parts[app.chosen].kind === kind) return;
    app.parts[app.chosen] = part(kind);
    rebuild();
  });
  $('palette').append(b);
}
$('partInfo').addEventListener('click', (e) => {
  if (!e.target.closest('button')) return;
  const p = app.parts[app.chosen];
  if (p.kind === 'cell') p.plus = p.plus === 'b' ? 'a' : 'b';
  else p.closed = !p.closed;
  rebuild();
  $('partInfo').querySelector('button').focus();
});
for (const b of document.querySelectorAll('#presets button')) {
  b.addEventListener('click', () => {
    app.parts = PRESETS[b.dataset.preset]();
    rebuild();
  });
}
for (const b of document.querySelectorAll('#speed button')) {
  b.addEventListener('click', () => {
    app.speedUp = Number(b.dataset.speed);
    updatePanel();
    updateHud();
  });
}
for (const b of document.querySelectorAll('#textMode button')) {
  b.addEventListener('click', () => {
    app.mode = b.dataset.mode;
    localStorage.setItem(TEXT_MODE_KEY, app.mode);
    applyTexts();
  });
}
$('switchBtn').addEventListener('click', () => setAllSwitches(app.parts.some((p) => p.kind === 'switch' && !p.closed)));
$('slowBtn').addEventListener('click', () => {
  setAllSwitches(true);
  const dist = switchDistance(app.parts);
  // the last point to be reached in any slot that will carry a current
  const far = SLOTS.map((s, i) => (conducts(app.parts[i]) && sol.current[i] ? (dist[s.a] + dist[s.b] + s.len) / 2 : 0));
  app.front = { ns: 0, dist, end: Math.max(...far) / LIGHT };
  updatePanel();
  updateHud();
});
view.onPick(choose);
addEventListener('resize', view.resize);

rebuild();
view.setChosen(app.chosen);
applyTexts();
view.home();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (app.front) {
    app.front.ns += dt * NS_PER_S;
    if (app.front.ns > app.front.end + 0.1) {
      app.front = null;
      updatePanel();
    }
    updateHud();
  }
  const showEnergy = $('showEnergy').checked;
  if (showEnergy && energyStale) {
    view.setEnergy(energyLines(app.parts, sol));
    energyStale = false;
  }
  view.render({
    parts: app.parts,
    sol,
    dt,
    time: now / 1000,
    speedUp: app.speedUp,
    front: app.front && { reach: app.front.ns * LIGHT, dist: app.front.dist },
    showElectrons: $('showElectrons').checked,
    showEnergy,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
