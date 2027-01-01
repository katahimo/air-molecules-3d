// Entry point: controls, readouts and the animation loop.
import * as THREE from 'three';
import { fillTexts, onStageResize, onTextMode, show } from '../common/page.js';
import { atomScale as scaleOfAtoms, lookSwitches } from '../common/look.js';
import { ABS_ZERO_C, BOX_CONDENSED, C0 } from './physics.js';
import { DENSE_MAX_PS, app } from './state.js';
import { formatC } from '../common/format.js';
import { tx } from './texts.js';
import { Sim } from './sim.js';
import { CURVE, H_MAX, START_C, segOf } from './phase-sim.js';
import { COOL_BATH_C, CoolSim, criticalRadius } from './cool-sim.js';
import { EVAP_START_C, EvapSim, N2, N_AIR_1ATM, N_FILM, O2 } from './evap-sim.js';
import { MARK_COLORS, WATER_COLORS, makeCoolStage, makeEvapStage, makeStage, makeView } from './scene.js';
import { phaseSim, sims } from './models.js';
import { pairIcon, pathIcon, waterIcon } from './icons.js';
import { dialog } from './dialog.js';

const SPEED_PRESETS_PS = [1, 2, 5, 10, 20, 50, 100];
const SPEED_MAX_INDEX = { compare: 6, morph: 6, evap: 5, cool: 3 }; // the last two always contain liquid
lookSwitches();
const views = [
  makeView(document.getElementById('p-ice'), sims.ice),
  makeView(document.getElementById('p-water'), sims.water),
  makeView(document.getElementById('p-vapor'), sims.vapor, { refBox: true }),
];
const stage = makeStage(phaseSim);
const resizeAll = () => [...views, stage, ...[app.evap, app.cool].filter(Boolean).map((o) => o.stage)].forEach((v) => v.resize());
onStageResize(resizeAll);

const ui = {
  speed: document.getElementById('speed'),
  speedVal: document.getElementById('speedVal'),
  pause: document.getElementById('pause'),
  reset: document.getElementById('reset'),
  iceView: document.getElementById('iceView'),
  lead: document.getElementById('lead'),
  mark: document.getElementById('mark'),
  target: document.getElementById('target'),
  targetVal: document.getElementById('targetVal'),
  track: document.getElementById('track'),
  temp: document.getElementById('hudTemp'),
  phase: document.getElementById('phaseName'),
  phaseInfo: document.getElementById('phaseInfo'),
  bar: document.getElementById('hudBar'),
  thermo: document.getElementById('thermo'),
  curve: document.getElementById('curve'),
  box: document.getElementById('boxInfo'),
  scaleText: document.getElementById('scaleText'),
  scaleBar: document.getElementById('scaleBar'),
  morphText: document.getElementById('morphText'),
};
const SECTIONS = { compare: document.querySelector('main'), morph: document.getElementById('morph'), evap: document.getElementById('evap'), cool: document.getElementById('cool') };
const urlView = new URLSearchParams(location.search).get('view');
app.view = Object.hasOwn(SECTIONS, urlView ?? '') ? urlView : 'compare';
const speedIndex = { compare: Number(ui.speed.value), morph: Number(ui.speed.value), evap: SPEED_MAX_INDEX.evap, cool: SPEED_MAX_INDEX.cool }; // each view keeps its own speed
let iceTop = false;

function refreshLabels() {
  ui.speedVal.innerHTML = tx().speedVal(app.psPerSecond);
  ui.pause.textContent = tx().pause(app.paused);
  ui.iceView.textContent = tx().iceView(iceTop);
  ui.lead.innerHTML = tx()[{ compare: 'lead', morph: 'morphLead', evap: 'evapLead', cool: 'coolLead' }[app.view]];
  ui.targetVal.textContent = formatC(phaseSim.targetC);
}
const curveX = (h) => (190 * h) / H_MAX;
const TOP_C = 200; // highest temperature of the graph and of the thermometer
const heightF = (t) => (t - ABS_ZERO_C) / (TOP_C - ABS_ZERO_C);
const curveY = (t) => 74 - 66 * heightF(t);
const trackF = (t) => (t - ui.target.min) / (ui.target.max - ui.target.min);
for (const el of document.querySelectorAll('[data-tick]')) el.style.setProperty('--f', trackF(Number(el.dataset.tick)));
// the thermometer: a line every 20 ℃, a number every 100 ℃ and at absolute zero
const tickC = [ABS_ZERO_C];
for (let t = -260; t <= TOP_C; t += 20) tickC.push(t);
document.getElementById('thermoScale').innerHTML = tickC
  .map((t) => {
    const numbered = t % 100 === 0 || t === ABS_ZERO_C;
    return `<span class="${numbered ? 'numbered' : ''}${t === 0 || t === 100 ? ' change' : ''}" style="--f: ${heightF(t)}">${numbered ? formatC(Math.round(t)) : ''}</span>`;
  })
  .join('');
function drawCurve() {
  const pts = CURVE.map((c) => `${curveX(c.end)},${curveY(c.T1)}`).join(' ');
  show(
    ui.curve,
    `<svg viewBox="0 0 190 80" aria-hidden="true">
      <path d="M0 2V78H190" fill="none" stroke="var(--hudLine)" />
      <polyline points="0,${curveY(ABS_ZERO_C)} ${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <text x="${curveX(segOf('melt').start) + 4}" y="${curveY(0) - 5}">0 ℃</text>
      <text x="${curveX(segOf('boil').start) + 4}" y="${curveY(100) - 5}">100 ℃</text>
      <text x="190" y="71" text-anchor="end">${tx().curveX}</text>
      <circle r="5" fill="var(--hudNow)" stroke="#fff" /></svg>`
  );
}
function refreshHud() {
  const { state, dir, h, edge } = phaseSim;
  const name = tx().phaseName[state.phase];
  const onPlateau = Array.isArray(name);
  show(ui.temp, formatC(Math.round(state.tC)));
  ui.phaseInfo.dataset.info = state.phase;
  show(ui.phase, onPlateau ? name[dir + 1] : name);
  ui.bar.style.visibility = onPlateau ? 'visible' : 'hidden';
  if (onPlateau) {
    const done = state.phase === 'melt' ? state.melt : state.boil;
    ui.bar.firstElementChild.style.width = `${100 * (dir < 0 ? 1 - done : done)}%`;
  }
  ui.thermo.style.setProperty('--f', heightF(state.tC));
  drawCurve();
  const dot = ui.curve.querySelector('circle');
  dot.setAttribute('cx', curveX(h));
  dot.setAttribute('cy', curveY(state.tC));
  show(ui.box, tx().boxInfo(edge / 10, edge / BOX_CONDENSED));
  show(ui.morphText, state.phase === 'ice' ? tx().iceMotionText[phaseSim.quantum ? 'quantum' : 'classical'] : tx().phaseText[state.phase]);
  ui.track.style.setProperty('--f', trackF(state.tC));
  showScale(stage.pxPerNm(), ui.scaleText, ui.scaleBar);
}
function showScale(px, text, bar) {
  const nm = [10, 5, 2, 1, 0.5].find((l) => l * px <= 130) ?? 0.2;
  show(text, tx().scaleLbl(nm));
  bar.style.width = `${nm * px}px`;
}

const eui = Object.fromEntries(
  ['evapTemp', 'evapPhase', 'evapCurve', 'evapCount', 'evapScaleText', 'evapScaleBar', 'evapTarget', 'evapTargetVal', 'lid'].map((id) => [id, document.getElementById(id)])
);
function openEvap() {
  const sim = new EvapSim();
  app.evap = { sim, stage: makeEvapStage(sim), history: [] };
  app.evap.stage.resize();
  app.evap.stage.setMarks(ui.mark.checked);
  app.evap.stage.restart();
}
function applyEvapControls() {
  app.evap.sim.T = C0 + Number(eui.evapTarget.value);
  app.evap.sim.lid = eui.lid.checked;
}
const airButtons = [...document.querySelectorAll('#airs button')];
function restartEvap() {
  app.evap.sim.reset();
  app.evap.stage.begin();
  app.evap.history = [];
}
// another amount of air starts a new experiment
function setAir(n) {
  app.evap.sim.nAir = n;
  restartEvap();
  for (const b of airButtons) b.setAttribute('aria-pressed', Number(b.dataset.air) === n);
}
for (const b of airButtons) {
  b.setAttribute('aria-pressed', Number(b.dataset.air) === N_AIR_1ATM);
  b.addEventListener('click', () => setAir(Number(b.dataset.air)));
}
eui.evapTarget.value = EVAP_START_C;
eui.evapTarget.addEventListener('input', applyEvapControls);
eui.lid.addEventListener('change', applyEvapControls);
function refreshEvapHud() {
  const { sim, history } = app.evap;
  const c = sim.counts();
  const setting = formatC(Number(eui.evapTarget.value));
  show(eui.evapTemp, setting);
  show(eui.evapTargetVal, setting);
  show(eui.evapPhase, tx().evapPhase(sim.lid, c.liquid));
  show(eui.evapCount, tx().evapCount(c, sim));
  if (!history.length || sim.time - history.at(-1)[0] >= 1) {
    history.push([sim.time, c.liquid]);
    if (history.length > 400) app.evap.history = history.filter((_, k) => k % 2 === 0);
  }
  const end = Math.max(60, sim.time);
  const line = history.map(([t, n]) => `${((190 * t) / end).toFixed(1)},${(66 - (50 * n) / N_FILM).toFixed(1)}`).join(' ');
  show(
    eui.evapCurve,
    `<svg viewBox="0 0 190 78" aria-hidden="true">
      <path d="M0 14V66H190" fill="none" stroke="var(--hudLine)" />
      <polyline points="${line}" fill="none" stroke="var(--hudCurve)" stroke-width="2" />
      <text x="0" y="9">${tx().evapCurve}</text>
      <text x="190" y="77" text-anchor="end">${Math.round(sim.time)} ps</text></svg>`
  );
  showScale(app.evap.stage.pxPerNm(), eui.evapScaleText, eui.evapScaleBar);
}
const cui = Object.fromEntries(
  ['coolTemp', 'coolPhase', 'coolCurve', 'coolCount', 'coolScaleText', 'coolScaleBar', 'coolTarget', 'coolTargetVal'].map((id) => [id, document.getElementById(id)])
);
const nucleusButtons = [...document.querySelectorAll('#nuclei button')];
const bathButtons = [...document.querySelectorAll('#baths button')];
function openCool() {
  const sim = new CoolSim();
  app.cool = { sim, stage: makeCoolStage(sim), history: [] };
  app.cool.stage.resize();
  app.cool.stage.restart();
}
function applyBath() {
  app.cool.sim.bathC = Number(cui.coolTarget.value);
  for (const b of bathButtons) b.setAttribute('aria-pressed', b.dataset.bath === cui.coolTarget.value);
}
// a new temperature starts a new experiment, so that no separate reset is needed
function restartCool() {
  app.cool.sim.reset();
  applyBath();
  app.cool.history = [];
}
cui.coolTarget.value = COOL_BATH_C;
cui.coolTarget.addEventListener('input', applyBath);
cui.coolTarget.addEventListener('change', restartCool); // once the slider is released
for (const b of bathButtons)
  b.addEventListener('click', () => {
    cui.coolTarget.value = b.dataset.bath;
    restartCool();
  });
for (const b of nucleusButtons) b.addEventListener('click', () => app.cool.sim.nucleate(b.dataset.nucleus));
const COOL_WINDOW = 60; // ps shown in the temperature record
function refreshCoolHud() {
  const { sim, history } = app.cool;
  show(cui.coolTemp, formatC(Math.round(sim.tC) || 0));
  show(cui.coolTargetVal, formatC(Number(cui.coolTarget.value)));
  show(cui.coolPhase, tx().coolPhase[sim.stage]);
  show(cui.coolCount, tx().coolCount(sim.holder.length, criticalRadius(sim.tC)));
  for (const b of nucleusButtons) b.disabled = sim.ice > 0 || sim.nucleus !== null;
  if (!history.length || sim.time - history.at(-1)[0] >= 0.2) history.push([sim.time, sim.tC]);
  while (history[0][0] < sim.time - COOL_WINDOW) history.shift();
  const start = Math.max(0, sim.time - COOL_WINDOW);
  const Y = (t) => (66 - (54 * (t + 45)) / 65).toFixed(1);
  const line = history.map(([t, v]) => `${(22 + (166 * (t - start)) / COOL_WINDOW).toFixed(1)},${Y(v)}`).join(' ');
  show(
    cui.coolCurve,
    `<svg viewBox="0 0 190 78" aria-hidden="true">
      <path d="M22 12V66H190" fill="none" stroke="var(--hudLine)" /><path d="M22 ${Y(0)}H190" stroke="var(--hudZero)" stroke-dasharray="4 3" />
      <polyline points="${line}" fill="none" stroke="var(--hudCurve)" stroke-width="2" />
      <text x="22" y="8">${tx().coolCurve}</text><text x="18" y="${+Y(0) + 3}" text-anchor="end">0</text><text x="18" y="${+Y(-40) + 3}" text-anchor="end">−40</text>
      <text x="190" y="77" text-anchor="end">${Math.round(sim.time)} ps</text></svg>`
  );
  showScale(app.cool.stage.pxPerNm(), cui.coolScaleText, cui.coolScaleBar);
}

function setTarget(tC) {
  phaseSim.targetC = tC;
  ui.target.value = tC;
  refreshLabels();
}
// the slider moves in steps of 5 °C, so its lowest stop lies just below absolute zero
ui.target.addEventListener('input', () => setTarget(Math.max(ABS_ZERO_C, Number(ui.target.value))));
const motionButtons = [...document.querySelectorAll('#motions button')];
function setQuantum(on) {
  phaseSim.quantum = on;
  for (const b of motionButtons) b.setAttribute('aria-pressed', (b.dataset.quantum === '1') === on);
}
for (const b of motionButtons) b.addEventListener('click', () => setQuantum(b.dataset.quantum === '1'));
setQuantum(true);
for (const b of document.querySelectorAll('#presets button')) b.addEventListener('click', () => setTarget(Number(b.dataset.temp)));
// the key shows the marked molecules as they look in the picture
const markIcons = MARK_COLORS.map((c) => waterIcon(c)).join('');
document.getElementById('markIcons').innerHTML = markIcons;
ui.mark.addEventListener('change', () => {
  for (const s of [stage, app.evap?.stage]) s?.setMarks(ui.mark.checked);
  for (const el of document.querySelectorAll('#markKey, [data-key=marks]')) el.hidden = !ui.mark.checked;
});

function setView(next) {
  app.view = next;
  for (const [key, el] of Object.entries(SECTIONS)) el.hidden = key !== app.view;
  if (app.view === 'evap' && !app.evap) {
    openEvap();
    applyEvapControls();
  }
  if (app.view === 'cool' && !app.cool) {
    openCool();
    applyBath();
  }
  document.getElementById('markCtl').hidden = app.view !== 'morph' && app.view !== 'evap';
  for (const b of document.querySelectorAll('#viewMode button')) b.classList.toggle('active', b.dataset.view === app.view);
  ui.speed.max = SPEED_MAX_INDEX[app.view];
  ui.speed.value = speedIndex[app.view];
  app.psPerSecond = SPEED_PRESETS_PS[speedIndex[app.view]];
  resizeAll();
  refreshLabels();
}
for (const b of document.querySelectorAll('#viewMode button')) {
  b.addEventListener('click', () => {
    setView(b.dataset.view);
  });
}
const evapIcons = { water: waterIcon(WATER_COLORS), path: pathIcon, hit: waterIcon(WATER_COLORS, true), n2: pairIcon(N2), o2: pairIcon(O2), marks: markIcons };
function applyTextMode() {
  fillTexts(tx(), app.textMode);
  document.getElementById('evapKey').innerHTML = Object.entries(evapIcons).map(([key, icon]) => `<span data-key="${key}"${key === 'marks' && !ui.mark.checked ? ' hidden' : ''}>${icon}${tx().evapKey[key]}</span>`).join('');
  dialog.listTopics();
  refreshLabels();
}
onTextMode((mode) => {
  app.textMode = mode;
  applyTextMode();
});
applyTextMode();
setView(app.view);
setTarget(START_C);
stage.restart();

ui.speed.addEventListener('input', () => {
  speedIndex[app.view] = Number(ui.speed.value);
  app.psPerSecond = SPEED_PRESETS_PS[speedIndex[app.view]];
  refreshLabels();
});
function togglePause() {
  app.paused = !app.paused;
  refreshLabels();
}
ui.pause.addEventListener('click', togglePause);
ui.reset.addEventListener('click', () => {
  if (app.view === 'compare') return Object.values(sims).forEach((s) => s.reset());
  if (app.view === 'evap') {
    restartEvap();
    return app.evap.stage.restart();
  }
  if (app.view === 'cool') {
    restartCool();
    return app.cool.stage.restart();
  }
  phaseSim.reset();
  setTarget(START_C);
  stage.restart();
});
ui.iceView.addEventListener('click', () => {
  iceTop = !iceTop;
  views[0].setTopView(iceTop);
  refreshLabels();
});
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !dialog.isOpen()) {
    e.preventDefault();
    togglePause();
  }
});

const clock = new THREE.Clock();
const MAX_SPAN = 0.35; // ps; thermostat, rotation and phase changes are updated at least this often
// budget = ms after which the rest of the span is dropped, so that a slow computer still responds
function run(sim, span, after, piece = MAX_SPAN, budget = Infinity) {
  const parts = Math.ceil(span / piece);
  const start = performance.now();
  for (let k = 0; k < parts && performance.now() - start < budget; k++) {
    sim.advance(span / parts);
    after?.(span / parts);
  }
}
function animate() {
  requestAnimationFrame(animate);
  const frameDt = Math.min(clock.getDelta(), 1 / 30);
  const span = app.paused ? 0 : frameDt * app.psPerSecond; // ps of real time this frame
  const denseSpan = Math.min(span, frameDt * DENSE_MAX_PS);
  const atomScale = scaleOfAtoms();
  if (app.view === 'morph') {
    run(phaseSim, phaseSim.state.phase === 'vapor' ? span : denseSpan, stage.track);
    stage.render(atomScale, frameDt);
    refreshHud();
    return;
  }
  if (app.view === 'evap') {
    run(app.evap.sim, span, app.evap.stage.track, 0.1, 40); // short pieces: collisions with air last only a few tenths of a ps
    app.evap.stage.render(atomScale);
    refreshEvapHud();
    return;
  }
  if (app.view === 'cool') {
    if (span > 0) app.cool.sim.advance(span);
    app.cool.stage.render(atomScale);
    refreshCoolHud();
    return;
  }
  for (const s of Object.values(sims)) run(s, s.kind === 'vapor' ? span : denseSpan);
  for (const v of views) {
    v.update(atomScale);
    v.render();
  }
}
animate();

// exposed for automated checks
window.__sims = sims;
window.__Sim = Sim;
window.__phaseSim = phaseSim;
window.__evap = () => app.evap;
window.__cool = () => app.cool;
