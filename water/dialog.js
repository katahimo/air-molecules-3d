// Explanation dialog, including the values computed from the running models.
import { termList } from './terms.js';
import { C0, ICE_OMEGA, KB, MASS, SIGMA, vMean } from './physics.js';
import { app } from './state.js';
import { fmt, formatC, range } from './format.js';
import { tx } from './texts.js';
import { plot } from './figures.js';
import { INFO, TOPICS, topicTitle } from './info.js';
import { C_WATER, FUSION, barrierKT, criticalRadius, moleculesIn } from './cool-sim.js';
import { N_AIR } from './evap-sim.js';
import { phaseSim, sims } from './models.js';

export const info = Object.fromEntries(['Dlg', 'Topic', 'Title', 'Body', 'Prev', 'Next', 'Close'].map((k) => [k, document.getElementById(`info${k}`)]));
let topic = 0;
let speeds = []; // recent snapshots of the vapour speeds, m/s

const liveTable = (rows) => `<div class="tbl"><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table></div>`;
// with zero-point motion the kinetic energy is larger than (3/2)kT, so it no longer measures the temperature
const instantT = (sim) => [
  sim.quantum ? '運動エネルギーを古典力学の式で温度に換算した値（零点振動の分だけ高い）' : '瞬時の温度（運動エネルギーから計算）',
  `${fmt(sim.temperature() - 273.15)} ℃`,
];
const notNow = (phase) => `<p>${phase}の分子がないため計算対象外。</p>`;
// values computed from the running model, refreshed while the dialog is open
const LIVE = {
  state() {
    const { state, holder, nGas, n, edge } = phaseSim;
    const vol = (edge / 10) ** 3;
    return liveTable([
      ['設定温度', formatC(phaseSim.targetC)],
      ['現在の温度', `${fmt(state.tC)} ℃`],
      instantT(phaseSim),
      ['結晶・液体・気体の分子数', `${holder.length}・${n - holder.length - nGas}・${nGas}`],
      ['箱の 1 辺', `${fmt(edge / 10, 1)} nm`],
      ['箱の体積', `${fmt(vol, vol < 100 ? 1 : 0)} nm<sup>3</sup>`],
    ]) + '<p class="cap">「温度で変化させる」の 240 分子の値。</p>';
  },
  ice() {
    const sim = app.view === 'morph' ? phaseSim : sims.ice;
    const home = app.view === 'morph' ? sim.anchor : sim.sites;
    const held = range(0, sim.n - 1, sim.n - 1).filter((i) => app.view !== 'morph' || (sim.siteOf[i] >= 0 && sim.free[i] === 0));
    if (!held.length) return notNow('氷');
    let sum = 0;
    for (const i of held) for (let d = 0; d < 3; d++) sum += (sim.pos[3 * i + d] - home[3 * i + d]) ** 2;
    return liveTable([
      ['格子点にある分子', `${held.length} 個`],
      ['振幅 √⟨x²⟩（1 方向あたり）', `${fmt(Math.sqrt(sum / (3 * held.length)), 3)} Å`],
      [
        sim.quantum ? '理論値（量子力学）' : '理論値 √(k<sub>B</sub>T/k)',
        `${fmt(Math.sqrt((KB * (sim.quantum ? sim.oscillatorT(ICE_OMEGA) : sim.T)) / sim.kSpring), 3)} Å`,
      ],
      instantT(sim),
    ]);
  },
  water() {
    const sim = app.view === 'morph' ? phaseSim : sims.water;
    const wet = range(0, sim.n - 1, sim.n - 1).filter((i) => app.view !== 'morph' || (sim.siteOf[i] < 0 && !sim.isGas[i]));
    if (!wet.length) return notNow('液体');
    let near = 0;
    for (const i of wet)
      for (const j of wet)
        if (i !== j && Math.hypot(...[0, 1, 2].map((d) => sim.pos[3 * i + d] - sim.pos[3 * j + d])) < 1.5 * SIGMA) near++;
    return liveTable([
      ['液体の分子', `${wet.length} 個`],
      ['4.2 Å 以内にある隣の分子（平均）', `${fmt(near / wet.length, 1)} 個`],
      instantT(sim),
    ]) + '<p class="cap">表面や壁ぎわの分子は隣が少ないため、平均は 12 より小さい。</p>';
  },
  cool() {
    if (!app.cool) return `<p>「${tx().viewCool}」のモードを開くと、ここに数値を表示。</p>`;
    const { sim } = app.cool;
    const r = criticalRadius(sim.tC);
    return liveTable([
      ['状態', tx().coolPhase[sim.stage]],
      ['水の温度・まわりの温度', `${fmt(sim.tC, 1)} ℃・${fmt(sim.bathC)} ℃`],
      ['臨界半径 r*', sim.tC < -0.5 ? `${fmt(r, 1)} nm` : '—'],
      ['臨界核の分子数', sim.tC < -0.5 ? `約 ${fmt(+moleculesIn(r).toPrecision(2))}` : '—'],
      ['ΔG*/k<sub>B</sub>T', sim.tC < -0.5 ? fmt(+barrierKT(sim.tC).toPrecision(2)) : '—'],
      ['凍った割合 f', `${fmt(100 * sim.ice, 1)} %`],
      ['凍り始めたときの温度', sim.peak === null ? '—' : `${fmt(sim.peak, 1)} ℃`],
      ['一気に凍る割合の予想 cΔT/L', sim.peak === null ? '—' : `${fmt((-100 * sim.peak * C_WATER) / FUSION)} %`],
    ]);
  },
  evap() {
    if (!app.evap) return `<p>「${tx().viewEvap}」のモードを開くと、ここに数値を表示。</p>`;
    const { sim } = app.evap;
    const c = sim.counts();
    return liveTable([
      ['水に残る・空気中・外へ出た', `${c.liquid}・${c.air}・${c.out}`],
      ['空気の分子数', `${sim.nAir}（約 ${sim.nAir === N_AIR ? 11 : 1} 気圧）`],
      ['空気と容器の温度（設定）', `${fmt(sim.T - C0)} ℃`],
      ['水の瞬時の温度（運動エネルギーから計算）', c.liquid ? `${fmt(sim.waterTemperature() - C0)} ℃` : '—'],
      ['経過時間', `${fmt(sim.time)} ps`],
      ['蒸発した回数・水に戻った回数', `${sim.evaporated}・${sim.returned}`],
      ['空気の分子が水に当たった回数', `${sim.hits}`],
      ['蒸発の直前（約 2 ps）に空気が当たっていた割合', sim.evaporated ? `${fmt((100 * sim.evaporatedAfterHit) / sim.evaporated)} %` : '—'],
    ]) + '<p class="cap">割合が小さいほど、水の分子どうしの衝突で飛び出したものが多い。</p>';
  },
  vapor() {
    const sim = app.view === 'morph' ? phaseSim : sims.vapor;
    const gas = range(0, sim.n - 1, sim.n - 1).filter((i) => app.view !== 'morph' || sim.gas[i] === 1);
    if (gas.length < 10) return notNow('水蒸気');
    if (!app.paused || !speeds.length) speeds.unshift(gas.map((i) => Math.hypot(...sim.vel.subarray(3 * i, 3 * i + 3)) * 100));
    speeds.length = Math.min(speeds.length, 40);
    const all = speeds.flat();
    const bin = 100;
    const a = MASS / (2 * KB * sim.T * 1e4); // m / 2kT in (s/m)²
    const pdf = (v) => 4 * Math.PI * (a / Math.PI) ** 1.5 * v * v * Math.exp(-a * v * v) * bin * 100;
    const bars = range(0, 19, 19).map((k) => (100 * all.filter((v) => v >= k * bin && v < (k + 1) * bin).length) / all.length);
    return (
      plot({
        x: [0, 2000],
        y: [0, 20],
        lines: [range(0, 2000, 80).map((v) => [v, pdf(v)])],
        extra: (X, Y) =>
          bars.map((p, k) => `<rect x="${X(k * bin) + 1}" y="${Y(Math.min(p, 20))}" width="11.4" height="${136 - Y(Math.min(p, 20))}" fill="#e2a08e" />`).join('') +
          [10, 20].map((p) => `<text x="36" y="${Y(p) + 4}" text-anchor="end">${p}</text>`).join(''),
        xTicks: [0, 500, 1000, 1500, 2000],
        xName: '速さ（m/s）',
        yName: '割合（%）',
        label: '水蒸気の分子の速さの分布',
      }) +
      `<p class="cap">棒：モデルの分子の速さ（直近 ${speeds.length} 回の平均）。青線：マクスウェル・ボルツマン分布。</p>` +
      liveTable([
        ['気体の分子', `${gas.length} 個`],
        ['平均の速さ（モデル）', `${fmt(all.reduce((x, y) => x + y) / all.length)} m/s`],
        ['平均の速さ（理論）', `${fmt(vMean(sim.T))} m/s`],
      ])
    );
  },
};
function refreshLive() {
  for (const el of info.Body.querySelectorAll('[data-live]')) el.innerHTML = `<h4>いまの分子で計算</h4>${LIVE[el.dataset.live]()}`;
}

function showTopic(i) {
  topic = (i + TOPICS.length) % TOPICS.length;
  const [key] = TOPICS[topic];
  info.Topic.innerHTML = TOPICS.map((t, k) => `<option value="${k}"${k === topic ? ' selected' : ''}>${topicTitle(t)}</option>`).join('');
  info.Title.textContent = topicTitle(TOPICS[topic]);
  const entry = INFO[app.textMode][key];
  info.Body.innerHTML = (typeof entry === 'function' ? entry() : entry) + (app.textMode === 'detail' ? termList(key) : '');
  speeds = [];
  refreshLive();
  info.Dlg.scrollTop = 0;
}
document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-info]');
  if (opener) {
    if (!info.Dlg.open) info.Dlg.showModal();
    showTopic(TOPICS.findIndex(([key]) => key === opener.dataset.info));
  } else if (e.target === info.Dlg) info.Dlg.close(); // backdrop
});
info.Topic.addEventListener('change', () => showTopic(Number(info.Topic.value)));
info.Prev.addEventListener('click', () => showTopic(topic - 1));
info.Next.addEventListener('click', () => showTopic(topic + 1));
info.Close.addEventListener('click', () => info.Dlg.close());
setInterval(() => {
  if (info.Dlg.open) refreshLive();
}, 500);
