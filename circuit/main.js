import { CAP_F, CELL_V, E_CHARGE, M_PER_UNIT, PARTS, PRESETS, SETTINGS, SLOTS, advanceCaps, capState, conducts, driftSpeed, electronsPerSecond, isShort, part, resistance, sides, solve, switchDistance, voltsOver } from './circuit.js';
import { energyLines } from './field.js';
import { duration, texts } from './texts.js';
import { listTopics } from './dialog.js';
import { emptyPicture, picture } from './pictures.js';
import { makeView } from './scene.js';
import { BatterySim } from './battery-sim.js';
import { BulbSim, MELT_K, filamentDrift, filamentKelvin } from './bulb-sim.js';
import { OhmSim } from './ohm-sim.js';
import { CapSim } from './cap-sim.js';
import { makeBatteryView, makeCapView, makeFilamentView, makeOhmView } from './micro-scene.js';

const $ = (id) => document.getElementById(id);
const TEXT_MODE_KEY = 'airModelTextMode'; // shared with the other pages
const LIGHT = 299792458 / M_PER_UNIT / 1e9; // units per ns
const NS_PER_S = 0.15; // slow motion: ns shown in one second

const asked = new URLSearchParams(location.search).get('mode') ?? localStorage.getItem(TEXT_MODE_KEY);
const app = {
  mode: asked === 'detail' ? 'detail' : 'easy',
  parts: PRESETS.one(),
  editing: false, // whether the free places and the parts to put there are shown
  chosen: 3,
  speedUp: 2000,
  watched: 0, // s since the present flow began, for the distance covered
  view: 'circuit', // or the inside of one part: 'cell', 'bulb', 'cap', 'ohm' (the coil)
  energy: { circuit: true, bulb: true }, // whether the energy flow is shown in each view
  set: { ...SETTINGS },
  changed: null, // the setting that was changed last
  step: 0, // the step of the hand-over in the bulb that is picked out, 0 for all
  playing: 0, // s left of that step while the steps run by themselves
  slot: null, // the part whose inside is shown
  zoom: null, // { to, legs, f } while the camera flies to another view; a leg is { slot, s }, slot null = whole board
  // slow motion: { phase: 'before', left } with the switch still open, then { phase: 'spread', ns, end, dist, heat }
  front: null,
  arrived: null, // { end, left }: the clock stays for a moment after the change has been everywhere
};
let sol;
let energyStale = true;
const view = makeView(document.querySelector('#stage canvas'));
const sims = { cell: new BatterySim(), bulb: new BulbSim(), cap: new CapSim(), ohm: new OhmSim(SETTINGS) };
const micro = { cell: makeBatteryView(view.renderer), bulb: makeFilamentView(view.renderer), cap: makeCapView(view.renderer), ohm: makeOhmView(view.renderer) };
const STEP_S = 6; // time for one step
const SLOW_STEPS = [1, 1, 0.4, 0.4, 1]; // speed of the particles in each step
const t = () => texts[app.mode];

function setHtml(el, html) {
  // the status is a live region: rewrite it only when the words change
  if (el.dataset.html !== html) el.innerHTML = el.dataset.html = html;
}

const PART_OF = { ohm: 'coil' };
// the explanation that goes with a kind of part, and the view that shows its inside
const TOPIC_OF = { wire: 'current', cell: 'cell', bulb: 'bulb', coil: 'ohm', cap: 'cap', switch: 'signal' };
const INSIDE = { cell: 'cell', bulb: 'bulb', coil: 'ohm', cap: 'cap' };
// the part to look into: the chosen one, else one that carries a current, else any
function slotOf(kind) {
  const want = PART_OF[kind] ?? kind;
  const all = SLOTS.map((_, i) => i).filter((i) => app.parts[i].kind === want);
  return all.find((i) => i === app.chosen) ?? all.find((i) => sol.current[i]) ?? all[0] ?? null;
}
// voltage over the shown coil
const coilVolts = () => Math.abs(sol.current[app.slot]) * resistance(app.parts[app.slot]);
// the bulb would burn out in reality
const capSlots = () => SLOTS.map((_, i) => i).filter((i) => app.parts[i].kind === 'cap');
const melts = (i) => app.parts[i].kind === 'bulb' && filamentKelvin(sol.heat[i]) > MELT_K;
// current through the shown battery, positive while it discharges
function cellAmp() {
  const amp = sol.current[app.slot];
  return app.parts[app.slot].plus === 'b' ? amp : -amp;
}

// what meters at a part would show: [voltage, current, temperature of a filament], as far as the part has them
function readings(i) {
  const { kind, volts } = app.parts[i];
  if (kind === 'empty') return [];
  const { volt, amp, kelvin } = t().meter;
  const list = [`<b class="amp">${amp(Math.abs(sol.current[i]))}</b>`];
  if (INSIDE[kind]) list.unshift(`<b class="volt">${volt(kind === 'cap' ? Math.abs(volts) : voltsOver(sol, i))}</b>`);
  if (kind === 'bulb') list.push(`<b class="heat">${kelvin(app.view === 'bulb' ? sims.bulb.kelvin : filamentKelvin(sol.heat[i]), melts(i))}</b>`);
  return list;
}
// where a part's readings go, from the middle of the part (x, z), and which point of the tag lies there
const BESIDE = { at: [1.35, 0], pin: [0, -50] };
const ABOVE = { at: [0, -1.5], pin: [-50, -100] };
const BELOW = { at: [0, 1.4], pin: [-50, 0] };
const METER_AT = { topL: ABOVE, topR: ABOVE, left: BESIDE, mid: BESIDE, right: BESIDE, botL: BELOW, botR: BELOW };
function updateMeters() {
  const inside = app.view !== 'circuit';
  // the view of the coil has its numbers in the headline; a used-up battery on the screen gives none
  const on = $('showNumbers').checked && !app.zoom && !app.front && app.view !== 'ohm' && !(app.view === 'cell' && sims.cell.empty);
  $('meters').hidden = !on;
  if (!on) return;
  [...$('meters').children].forEach((el, i) => {
    el.hidden = inside ? i !== app.slot : !INSIDE[app.parts[i].kind];
    if (el.hidden) return;
    setHtml(el, readings(i).join('<br />'));
    const width = $('stage').clientWidth;
    if (inside) {
      el.style.transform = `translate(${width - 12}px, ${$('top').offsetTop + $('top').offsetHeight + 8}px) translate(-100%, 0)`;
      return;
    }
    const s = SLOTS[i];
    const place = ({ at, pin }) => ({ pin, xy: view.project(s.from[0] + (s.dir[0] * s.len) / 2 + at[0], s.from[1] + (s.dir[1] * s.len) / 2 + at[1]) });
    let tag = place(METER_AT[s.key]);
    // no room beside the last part on a phone: then below it, so that the part stays in sight
    if (tag.pin === BESIDE.pin && tag.xy[0] + el.offsetWidth > width - 4) tag = place(BELOW);
    // the words at the bottom would hide it
    const y = Math.min(tag.xy[1], $('speedNote').offsetTop - 2 - (1 + tag.pin[1] / 100) * el.offsetHeight);
    const left = tag.xy[0] + (tag.pin[0] / 100) * el.offsetWidth;
    el.style.transform = `translate(${Math.max(4, Math.min(width - 4 - el.offsetWidth, left))}px, ${y}px) translate(0, ${tag.pin[1]}%)`;
  });
}

function updateMicroHud() {
  const words = t().micro[app.view];
  let warn = false;
  let head;
  let note;
  if (app.view === 'cell') {
    const sim = sims.cell;
    const amp = cellAmp();
    warn = amp < 0;
    head = amp < 0 ? words.status.reverse : sim.empty ? words.status.empty : amp ? words.status.on : words.status.off;
    note = words.note(sim.zincLeft, sim.zinc.length, sim.electronsOut);
  } else if (app.view === 'cap') {
    const volts = Math.abs(app.parts[app.slot].volts);
    head = words.status[volts || sol.current[app.slot] ? capState(app.parts, sol, app.slot) : 'empty'];
    note = words.note(volts, sims.cap.stored);
  } else if (app.view === 'ohm') {
    const { time, flow } = sims.ohm;
    const amp = Math.abs(sol.current[app.slot]);
    const seconds = Math.floor(time);
    head = amp ? words.status.on(coilVolts(), resistance(app.parts[app.slot]), amp) : words.status.off;
    note = words.why[amp ? app.changed ?? 'start' : 'off'] ?? words.why.start;
    if (amp && seconds >= 3) note += `<br />${words.count(seconds, Math.max(0, Math.round(flow * seconds)))}`;
  } else {
    const amp = Math.abs(sol.current[app.slot]);
    const celsius = Math.round((Math.min(MELT_K, sims.bulb.kelvin) - 273) / 100) * 100;
    warn = melts(app.slot);
    head = warn ? words.status.melt : app.step ? words.steps[app.step] : amp ? words.status.on(celsius) : celsius > 100 ? words.status.cooling(celsius) : words.status.off;
    note = app.step ? '' : amp ? (typeof words.note.on === 'string' ? words.note.on : words.note.on(filamentDrift(amp) * 1000)) : celsius > 100 ? '' : words.note.off;
  }
  $('status').classList.toggle('warn', warn);
  setHtml($('status'), head);
  setHtml($('speedNote'), note);
  $('speedNote').hidden = !note;
}

// shows the circuit or the inside of a part at once
function show(name) {
  app.zoom = null;
  app.front = app.arrived = null;
  app.step = app.playing = 0;
  $('showEnergy').checked = !!app.energy[name];
  app.view = name;
  app.slot = name === 'circuit' ? null : slotOf(name);
  if (name === 'bulb') sims.bulb.settle(sol.heat[app.slot]);
  if (name === 'cap') sims.cap.settle(Math.abs(app.parts[app.slot].volts));
  for (const [key, m] of Object.entries(micro)) m.activate(key === name);
  if (name === 'circuit') view.home();
  $('speedNote').hidden = false;
  applyTexts();
}
// flies there: out of the present part to the whole board, then into the next part
function open(name) {
  if (name === (app.zoom?.to ?? app.view)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    show(name);
    return;
  }
  const legs = [];
  const from = app.slot;
  if (app.view !== 'circuit') {
    show('circuit');
    if (from !== null) view.jumpTo(from);
    legs.push({ slot: null, s: 0.9 });
    if (name !== 'circuit') legs.push({ slot: null, s: 0.3 }); // a short look at the whole circuit
  } else if (name === 'circuit') legs.push({ slot: null, s: 0.9 });
  if (name !== 'circuit') legs.push({ slot: slotOf(name), s: 0.9 });
  app.front = app.arrived = null;
  app.zoom = { to: name, legs, f: 0 };
  view.startFlight(legs[0].slot);
  updatePanel();
  updateHud();
}
function advanceZoom(dt) {
  const { zoom } = app;
  zoom.f = Math.min(1, zoom.f + dt / zoom.legs[0].s);
  view.fly(zoom.f);
  if (zoom.f < 1) return;
  zoom.legs.shift();
  zoom.f = 0;
  if (zoom.legs.length) view.startFlight(zoom.legs[0].slot);
  else show(zoom.to);
}

function updateHud() {
  if (app.view !== 'circuit') return updateMicroHud();
  const { status, speedNote } = t();
  const top = Math.max(...sol.current.map(Math.abs));
  const short = isShort(app.parts, sol);
  const melt = !app.front && SLOTS.some((_, i) => melts(i));
  $('status').classList.toggle('warn', short || melt);
  const mm = driftSpeed(top, app.set.thickWire) * 1000;
  let head = status.on;
  let note = speedNote[app.speedUp === 1 ? 'real' : 'fast'](mm, duration(10 / mm), Math.floor(app.watched));
  if (app.front?.phase === 'before') {
    head = status.before;
    note = speedNote.before;
  } else if (app.front) {
    head = status.front;
    note = $('showEnergy').checked ? speedNote.frontEnergy : speedNote.front;
  } else if (top < 1e-3) {
    head = capSlots().some((i) => app.parts[i].volts) ? status.capFull : app.parts.some((p) => p.kind === 'cell') ? status.off : status.noCell;
    note = speedNote.off;
  } else if (short) head = status.short;
  else if (melt) head = status.melt;
  if (!app.front && capSlots().length) {
    const i = capSlots().reduce((x, y) => (Math.abs(app.parts[y].volts) > Math.abs(app.parts[x].volts) ? y : x));
    const state = capState(app.parts, sol, i);
    if (!short && !melt && state !== 'rest') head = status[state];
    note = speedNote.cap(Math.abs(app.parts[i].volts), state === 'discharge' ? app.watched : null);
  }
  setHtml($('status'), head);
  setHtml($('speedNote'), note);
}

function updateTimer() {
  const { front, arrived } = app;
  const { timer } = t();
  $('timer').hidden = !front && !arrived;
  if (front?.phase === 'before') setHtml($('timer'), timer.before(Math.ceil(front.left)));
  else if (front && front.ns < front.end) setHtml($('timer'), timer.on(front.ns, front.ns < NS_PER_S, 1e9 / NS_PER_S));
  else if (front || arrived) setHtml($('timer'), timer.end((front ?? arrived).end, 1e9 / NS_PER_S));
  $('timer').classList.toggle('on', front?.phase !== 'before');
}

function updatePanel() {
  const words = t();
  for (const el of document.querySelectorAll('[data-views]')) el.hidden = !el.dataset.views.split(' ').includes(app.zoom?.to ?? app.view);
  for (const b of document.querySelectorAll('#views button')) {
    b.classList.toggle('active', b.dataset.view === (app.zoom?.to ?? app.view));
    // the inside of a part can be seen only while the circuit has that part
    b.hidden = b.dataset.view !== 'circuit' && slotOf(b.dataset.view) === null;
  }
  const switches = app.parts.filter((p) => p.kind === 'switch');
  const allClosed = switches.length > 0 && switches.every((p) => p.closed);
  $('switchBtn').disabled = !switches.length;
  $('switchBtn').innerHTML = !switches.length ? words.noSwitch : allClosed ? words.switchOff : words.switchOn;
  const closed = solve(app.parts.map((p) => ({ ...p, closed: true })));
  // the slow motion shows the first instant, for which a capacitor would need a story of its own
  $('slowBtn').innerHTML = capSlots().length ? words.slowCap : words.slow;
  $('slowBtn').disabled = capSlots().length > 0 || !switches.length || closed.current.every((amp) => !amp);
  $('playBtn').disabled = app.view === 'bulb' && !closed.current[app.slot];
  for (const b of document.querySelectorAll('#stepBtns button')) {
    b.classList.toggle('active', Number(b.dataset.step) === app.step);
    b.disabled = $('playBtn').disabled;
  }
  for (const b of document.querySelectorAll('#textMode button')) b.classList.toggle('active', b.dataset.mode === app.mode);
  for (const b of document.querySelectorAll('#speed button')) b.classList.toggle('active', Number(b.dataset.speed) === app.speedUp);
  document.querySelectorAll('#slots button').forEach((b, i) => {
    const { kind, cells } = app.parts[i];
    const name = words.part[kind] + (kind === 'cell' && cells > 1 ? `×${cells}` : '');
    b.innerHTML = `${words.slot[SLOTS[i].key]}：${name}`;
    b.setAttribute('aria-pressed', i === app.chosen);
    b.hidden = kind === 'empty' && !app.editing;
  });
  $('swap').hidden = !app.editing;
  $('customBtn').classList.toggle('active', app.editing);
  $('customBtn').setAttribute('aria-pressed', app.editing);
  $('customBtn').lastElementChild.innerHTML = app.editing ? words.customEnd : words.custom;
  for (const b of document.querySelectorAll('#settings [data-set] button')) b.classList.toggle('active', Number(b.dataset.value) === Number(app.set[b.parentElement.dataset.set]));
  $('coilSet').hidden ||= slotOf('ohm') === null;
  $('setWhy').innerHTML = words.setWhy[app.changed] ?? words.micro.ohm.why[app.changed] ?? '';
  const p = app.parts[app.chosen];
  for (const b of document.querySelectorAll('#palette button')) {
    b.innerHTML = words.part[b.dataset.part];
    b.classList.toggle('active', b.dataset.part === p.kind);
  }
  const action = { cell: app.editing && words.flip, switch: p.closed ? words.openSwitch : words.closeSwitch }[p.kind];
  setHtml(
    $('partInfo'),
    `<h2>${words.part[p.kind]}${p.kind === 'cell' && p.cells > 1 ? `×${p.cells}` : ''}${TOPIC_OF[p.kind] ? `<button type="button" class="info" data-info="${TOPIC_OF[p.kind]}" aria-label="解説"></button>` : ''}</h2><div class="row">` +
      (INSIDE[p.kind] ? `<button type="button" class="look" data-act="look">${words.look[p.kind]}</button>` : '') +
      (action ? `<button type="button" data-act="change">${action}</button>` : '') +
      `</div><p>${words.about[p.kind]}<br /><span id="partNow"></span></p>`,
  );
  updateNow();
}
// what goes on in the chosen part; apart from the buttons, since it changes all the time with a capacitor
function updateNow() {
  const words = t();
  const { kind, volts } = app.parts[app.chosen];
  const amp = Math.abs(sol.current[app.chosen]);
  let now = '';
  if (kind === 'cap') now = words.capInfo(Math.abs(volts), (CAP_F * Math.abs(volts)) / E_CHARGE);
  else if (kind !== 'empty' && kind !== 'cell') now = app.front?.phase === 'spread' ? words.speedNote.front : words.partInfo(electronsPerSecond(amp), amp, sol.heat[app.chosen]);
  // the detailed words always give the numbers; those of a capacitor are among its own
  const numbers = kind !== 'cap' && !app.front && (app.mode === 'detail' || $('showNumbers').checked) ? readings(app.chosen).join('　') : '';
  setHtml($('partNow'), [numbers, now].filter(Boolean).join('<br />'));
}

// after any change of the parts
function rebuild() {
  app.watched = 0;
  app.front = app.arrived = null;
  app.step = app.playing = 0;
  for (const p of app.parts) Object.assign(p, app.set);
  sol = solve(app.parts);
  sims.ohm = new OhmSim(app.set);
  energyStale = true;
  view.setCircuit(app.parts, app.editing);
  // a free place can be chosen only while it is shown
  if (!app.editing && app.parts[app.chosen].kind === 'empty') choosePart();
  if (app.zoom) return show('circuit');
  if (app.view !== 'circuit') {
    app.slot = slotOf(app.view);
    if (app.slot === null) return show('circuit');
  }
  updatePanel();
  updateHud();
}
function choosePart() {
  // the part that a circuit is about
  const kind = ['cap', 'coil', 'bulb', 'cell', 'switch', 'wire', 'empty'].find((k) => app.parts.some((p) => p.kind === k));
  app.chosen = app.parts.findIndex((p) => p.kind === kind);
  view.setChosen(app.chosen);
}
function choose(i) {
  app.chosen = i;
  view.setChosen(i);
  if ((PART_OF[app.view] ?? app.view) === app.parts[i].kind) app.slot = i;
  updatePanel();
}
function setAllSwitches(closed) {
  for (const p of app.parts) if (p.kind === 'switch') p.closed = closed;
  rebuild();
}

function setStep(step, seconds = 0) {
  if (app.view !== 'bulb') return; // still on the way there
  // the steps need a current
  if (step && !sol.current[app.slot]) setAllSwitches(true);
  app.step = step;
  app.playing = seconds;
  updatePanel();
  updateHud();
}

function applyTexts() {
  for (const el of document.querySelectorAll('[data-t]')) el.innerHTML = t()[el.dataset.t];
  const words = app.view === 'circuit' ? t() : t().micro[app.view];
  $('legend').innerHTML = words.legend;
  listTopics(app.mode);
  $('viewInfo').dataset.info = app.view === 'circuit' ? 'current' : app.view;
  $('labels').innerHTML = (micro[app.view]?.labels ?? []).map(({ key }) => `<span>${words.labels[key]}</span>`).join('');
  updatePanel();
  updateHud();
}

// turns a battery round, or opens or closes a switch
function change() {
  const p = app.parts[app.chosen];
  if (p.kind === 'cell') p.plus = p.plus === 'b' ? 'a' : 'b';
  else p.closed = !p.closed;
  rebuild();
}
// the first tap on a part explains it, another one looks inside or works the switch
function pick(i) {
  if (i !== app.chosen) return choose(i);
  const { kind } = app.parts[i];
  if (INSIDE[kind]) open(INSIDE[kind]);
  else if (kind === 'switch') change();
}
SLOTS.forEach((_, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.addEventListener('click', () => pick(i));
  $('slots').append(b);
  $('meters').append(document.createElement('span'));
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
  const act = e.target.closest('button')?.dataset.act;
  if (act === 'look') open(INSIDE[app.parts[app.chosen].kind]);
  else if (act) {
    change();
    $('partInfo').querySelector('[data-act=change]').focus();
  }
});
for (const b of document.querySelectorAll('#presets [data-preset]')) {
  b.insertAdjacentHTML('afterbegin', picture(PRESETS[b.dataset.preset]()));
  b.addEventListener('click', () => {
    app.parts = PRESETS[b.dataset.preset]();
    app.editing = false;
    choosePart();
    rebuild();
  });
}
$('customBtn').insertAdjacentHTML('afterbegin', emptyPicture());
$('customBtn').addEventListener('click', () => {
  if (app.view !== 'circuit' || app.zoom) show('circuit');
  app.editing = !app.editing;
  const free = app.parts.findIndex((p) => p.kind === 'empty');
  if (app.editing && free >= 0) app.chosen = free;
  view.setChosen(app.chosen);
  rebuild();
  // the places and the parts to put there are at the top of the page
  if (app.editing) $('stage').scrollIntoView({ block: 'start' });
});
for (const b of document.querySelectorAll('#speed button')) {
  b.addEventListener('click', () => {
    app.speedUp = Number(b.dataset.speed);
    app.watched = 0;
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
const BEFORE_S = 5; // countdown, to look at the circuit before the switch closes
const AFTER_S = 4; // the clock stays that long after the end
$('slowBtn').addEventListener('click', () => {
  if (app.zoom) show('circuit');
  setAllSwitches(false);
  view.setPoles(app.parts, sides(app.parts, sol), switchDistance(app.parts.map((p) => ({ ...p, closed: true }))));
  app.front = { phase: 'before', left: BEFORE_S };
  // on a phone the button is below the 3D view
  $('stage').scrollIntoView({ block: 'nearest' });
  updateHud();
});
function startSpread() {
  const { heat } = sol;
  setAllSwitches(true);
  const dist = switchDistance(app.parts);
  // the last point to be reached in any slot that will carry a current
  const far = SLOTS.map((s, i) => (conducts(app.parts[i]) && sol.current[i] ? (dist[s.a] + dist[s.b] + s.len) / 2 : 0));
  app.front = { phase: 'spread', ns: 0, dist, heat, end: Math.max(...far) / LIGHT };
  updatePanel();
  updateHud();
}
for (const b of document.querySelectorAll('#views button')) b.addEventListener('click', () => open(b.dataset.view));
for (const b of document.querySelectorAll('#settings [data-set] button')) {
  b.addEventListener('click', () => {
    const key = b.parentElement.dataset.set;
    const value = key === 'cells' ? Number(b.dataset.value) : b.dataset.value === '1';
    if (app.set[key] === value) return;
    app.set[key] = value;
    app.changed = key;
    rebuild();
  });
}
$('showEnergy').addEventListener('change', (e) => {
  app.energy[app.view] = e.target.checked;
});
$('playBtn').addEventListener('click', () => setStep(1, STEP_S));
for (const b of document.querySelectorAll('#stepBtns button')) b.addEventListener('click', () => setStep(Number(b.dataset.step)));
$('freshBtn').addEventListener('click', () => {
  sims.cell = new BatterySim();
});
view.onPick(pick);
addEventListener('resize', () => {
  view.resize();
  for (const m of Object.values(micro)) m.resize();
});

rebuild();
view.setChosen(app.chosen);
applyTexts();
view.home();

// charges and discharges the capacitors
let capKey = '';
function runCaps(dt) {
  const caps = capSlots();
  if (!caps.length || app.front) return;
  sol = advanceCaps(app.parts, sol, dt);
  // the energy lines keep their shape while a capacitor discharges, but not while it fills up
  const key = caps.map((i) => (capState(app.parts, sol, i) === 'charge' ? `charge${Math.floor(Math.abs(app.parts[i].volts) / 0.5)}` : capState(app.parts, sol, i))).join();
  if (key !== capKey) energyStale = true;
  capKey = key;
  if (app.view === 'circuit') {
    updateHud();
    updateNow();
  }
}

$('showNumbers').addEventListener('change', () => {
  updateNow();
  updateHud();
});
function renderMicro(dt, time, showEnergy) {
  const amp = Math.abs(sol.current[app.slot] ?? 0);
  const batteries = app.view === 'ohm' ? coilVolts() / CELL_V : 0;
  if (app.view === 'ohm') sims.ohm.advance(dt, batteries);
  else if (app.view === 'cap') sims.cap.advance(dt, Math.abs(app.parts[app.slot].volts));
  else if (app.view === 'cell') sims.cell.advance(dt, Math.max(0, cellAmp()));
  else {
    if (app.playing > 0) {
      app.playing -= dt;
      if (app.playing <= 0) setStep((app.step + 1) % 5, app.step < 4 ? STEP_S : 0);
    }
    sims.bulb.advance(dt * SLOW_STEPS[app.step], amp, sol.heat[app.slot]);
  }
  const now = micro[app.view];
  now.render({ sim: sims[app.view], time, dt, amp, batteries, showEnergy, step: app.step });
  [...$('labels').children].forEach((el, k) => {
    const [x, y] = now.project(now.labels[k].at);
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  });
  updateHud();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  const real = Math.min(0.5, (now - last) / 1000); // the clock keeps time even where drawing is slow
  last = now;
  if (app.front?.phase === 'before') {
    app.front.left -= real;
    if (app.front.left <= 0) startSpread();
  } else if (app.front) {
    app.front.ns += real * NS_PER_S;
    if (app.front.ns > app.front.end + 0.3) {
      app.arrived = { end: app.front.end, left: AFTER_S };
      app.front = null;
      updatePanel();
    }
    updateHud();
  } else if (app.arrived) {
    app.arrived.left -= real;
    if (app.arrived.left <= 0) app.arrived = null;
  }
  updateTimer();
  updateMeters();
  if (app.zoom) advanceZoom(dt);
  runCaps(real);
  if (!app.front && app.view === 'circuit') {
    const seconds = Math.floor(app.watched);
    app.watched += real;
    if (Math.floor(app.watched) !== seconds) updateHud();
  }
  const showEnergy = $('showEnergy').checked;
  if (app.view !== 'circuit') {
    renderMicro(dt, now / 1000, showEnergy);
    requestAnimationFrame(frame);
    return;
  }
  if (showEnergy && energyStale) {
    view.setEnergy(energyLines(app.parts, sol), app.parts);
    energyStale = false;
  }
  view.render({
    parts: app.parts,
    sol,
    dt,
    time: now / 1000,
    speedUp: app.speedUp,
    front: app.front?.phase === 'spread' ? { reach: app.front.ns * LIGHT, speed: LIGHT * NS_PER_S, dist: app.front.dist, heat: app.front.heat } : null,
    poles: !app.front ? null : app.front.phase === 'before' ? -1 : app.front.ns * LIGHT,
    showElectrons: $('showElectrons').checked,
    showEnergy,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
