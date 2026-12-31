// SVG figures of the explanations.
import { C0, D_OH, R_H, R_O } from './physics.js';
import { fmt, range } from '../common/format.js';
import { FUSION_VOL, GAMMA_SL, criticalRadius } from './cool-sim.js';

// line plot in a 320 x 170 frame; `lines` are arrays of [x, y] in data units
export function plot({ x: [x0, x1], y: [y0, y1], lines, extra = () => '', xTicks, xName, yName, label }) {
  const X = (x) => +(40 + ((x - x0) / (x1 - x0)) * 268).toFixed(1);
  const Y = (y) => +(136 - ((y - y0) / (y1 - y0)) * 116).toFixed(1);
  return `<svg class="fig" viewBox="0 0 320 172" role="img" aria-label="${label}">
    <path d="M40 14V136H312" fill="none" stroke="#555" />
    ${extra(X, Y)}
    ${lines.map((pts) => `<path d="M${pts.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}" fill="none" stroke="#2050d8" stroke-width="2.2" stroke-linejoin="round" />`).join('')}
    ${xTicks.map((x) => `<text x="${X(x)}" y="150" text-anchor="middle">${x}</text>`).join('')}
    <text x="312" y="167" text-anchor="end">${xName}</text><text x="4" y="11">${yName}</text></svg>`;
}
const atom = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#0004" />`;
const RED = '#d42020';
const WHITE = '#f4f4f4';

export const FIG = {
  // two hydrogen-bonded molecules drawn to scale with the radii of the 3D model, all atoms in the plane of the page
  bond: (() => {
    const k = 36; // px per Å
    const O1 = [94, 88];
    const O2 = [O1[0] + 2.76 * k, O1[1]];
    const at = ([x, y], deg) => [x + D_OH * k * Math.cos((deg * Math.PI) / 180), y - D_OH * k * Math.sin((deg * Math.PI) / 180)];
    const Hs = [at(O1, 104.52), at(O1, 0), at(O2, 52.26), at(O2, -52.26)];
    const atoms = [O1, O2, ...Hs].map(([x, y], i) => ({ x, y, r: (i < 2 ? R_O : R_H) * k, fill: i < 2 ? 'bondO' : 'bondH' }));
    // two overlapping spheres meet along a straight line in this view: cut each circle at those lines
    const visible = (p) => {
      let pts = range(0, 2 * Math.PI, 120).map((t) => [p.x + p.r * Math.cos(t), p.y + p.r * Math.sin(t)]);
      for (const q of atoms) {
        if (q === p) continue;
        const side = ([x, y]) => (x - q.x) ** 2 + (y - q.y) ** 2 - q.r ** 2 - ((x - p.x) ** 2 + (y - p.y) ** 2 - p.r ** 2); // >= 0: belongs to p
        pts = pts.flatMap((u, i) => {
          const w = pts[(i + 1) % pts.length];
          const [su, sw] = [side(u), side(w)];
          const cross = su * sw < 0 ? [u.map((c, d) => c + ((w[d] - c) * su) / (su - sw))] : [];
          return su >= 0 ? [u, ...cross] : cross;
        });
      }
      return `<path d="M${pts.map((v) => v.map((c) => c.toFixed(1)).join(' ')).join('L')}Z" fill="url(#${p.fill})" stroke="#0005" stroke-width="0.8" />`;
    };
    const shade = (id, light, dark) =>
      `<radialGradient id="${id}" cx="0.4" cy="0.3" r="0.8"><stop offset="0" stop-color="${light}" /><stop offset="1" stop-color="${dark}" /></radialGradient>`;
    const line = (a, b) => `<path d="M${a.join(' ')}L${b.join(' ')}" stroke="#0007" stroke-width="1.5" />`;
    const sign = ([x, y], text, dx, dy, color) => `<text x="${x + dx}" y="${y + dy}" text-anchor="middle" style="fill: ${color}; font-size: 13px; font-weight: 700">${text}</text>`;
    const dot = ([x, y]) => `<circle cx="${x}" cy="${y}" r="2" />`;
    return `<svg class="fig" viewBox="0 0 320 202" role="img" aria-label="水素結合した 2 個の水分子の空間充填モデル">
      <defs>${shade('bondO', '#f0605c', '#b01414')}${shade('bondH', '#ffffff', '#c9c9c9')}</defs>
      ${atoms.map(visible).join('')}
      ${line(O1, Hs[0])}${line(O1, Hs[1])}${line(O2, Hs[2])}${line(O2, Hs[3])}
      <path d="M${Hs[1].join(' ')}L${O2.join(' ')}" stroke="#ffd34d" stroke-width="3" stroke-dasharray="5 3" />
      ${[O1, O2, ...Hs].map(dot).join('')}
      ${sign(O1, 'δ−', -26, 6, '#fff')}${sign(O2, 'δ−', 26, 5, '#fff')}
      ${sign(Hs[0], 'δ+', -4, -14, '#333')}${sign(Hs[1], 'δ+', 8.5, 22, '#333')}${sign(Hs[2], 'δ+', 14, -10, '#333')}${sign(Hs[3], 'δ+', 14, 18, '#333')}
      <path d="M${(Hs[1][0] + O2[0]) / 2} 84V20" stroke="#555" /><text x="${(Hs[1][0] + O2[0]) / 2}" y="14" text-anchor="middle">水素結合</text>
      <path d="M${O1[0]} 160V182M${O2[0]} 160V182M${O1[0]} 177H${O2[0]}" fill="none" stroke="#555" />
      <text x="${(O1[0] + O2[0]) / 2}" y="195" text-anchor="middle">O…O 2.76 Å</text></svg>
      <p class="cap">赤：酸素、白：水素。原子の半径と距離の比は 3D モデルと同じ。点は原子の中心、黄色の点線は水素結合。</p>`;
  })(),
  ice: (() => {
    const at = (k, r) => [160 + r * Math.cos((Math.PI * (2 * k + 1)) / 6), 88 + r * Math.sin((Math.PI * (2 * k + 1)) / 6)];
    const ks = [0, 1, 2, 3, 4, 5];
    const seg = (a, b) => `<path d="M${a.join(' ')}L${b.join(' ')}" stroke="#d08a00" stroke-width="2.5" stroke-dasharray="5 4" />`;
    const h = (a, b, f) => atom(...a.map((v, d) => v + (b[d] - v) * f), 7, WHITE);
    return `<svg class="fig" viewBox="0 0 320 178" role="img" aria-label="氷の六角形のすき間">
      ${ks.map((k) => seg(at(k, 52), at(k + 1, 52)) + seg(at(k, 52), at(k, 82))).join('')}
      ${ks.map((k) => h(at(k, 52), at(k + 1, 52), 0.35) + (k % 2 ? h(at(k, 52), at(k, 82), 0.6) : '')).join('')}
      ${ks.map((k) => atom(...at(k, 52), 11, RED)).join('')}
      <text x="160" y="92" text-anchor="middle">すき間</text></svg>
      <p class="cap">真上（c 軸方向）から見た模式図。赤：酸素、白：水素、点線：水素結合。上下にのびる結合は省略。すき間と水素結合の向きが見えるように、原子の球を実際の比率より小さくかいている（3D モデルでは球どうしが重なる）。</p>`;
  })(),
  lj: plot({
    x: [2.4, 7],
    y: [-1.2, 1.5],
    lines: [range(2.68, 7, 90).map((r) => [r, 4 * ((2.8 / r) ** 12 - (2.8 / r) ** 6)])],
    extra: (X, Y) =>
      `<path d="M40 ${Y(0)}H312" stroke="#bbb" /><path d="M${X(3.143)} ${Y(0)}V${Y(-1)}" stroke="${RED}" stroke-dasharray="4 3" />
       <text x="${X(3.143) + 5}" y="${Y(0) - 6}">3.14 Å</text><text x="${X(2.8) + 8}" y="${Y(1.15)}">反発</text><text x="${X(4.3)}" y="${Y(-0.6)}">引力</text>
       <text x="36" y="${Y(0) + 4}" text-anchor="end">0</text><text x="36" y="${Y(-1) + 4}" text-anchor="end">−1</text><text x="36" y="${Y(1) + 4}" text-anchor="end">1</text>`,
    xTicks: [3, 4, 5, 6, 7],
    xName: '分子間の距離 r（Å）',
    yName: 'U / ε',
    label: 'Lennard-Jones ポテンシャルのグラフ',
  }),
  // Antoine equation for water, 1-100 °C
  pressure: plot({
    x: [0, 110],
    y: [0, 120],
    lines: [range(0, 103, 60).map((t) => [t, 0.133322 * 10 ** (8.07131 - 1730.63 / (233.426 + t))])],
    extra: (X, Y) =>
      [
        [101.3, 100, '1 気圧'],
        [64, 87.7, '富士山頂'],
      ]
        .map(
          ([p, t, name]) =>
            `<path d="M40 ${Y(p)}H${X(t)}V136" fill="none" stroke="${RED}" stroke-dasharray="4 3" /><text x="46" y="${Y(p) - 4}">${name} ${p} kPa → ${Math.round(t)} ℃</text>`
        )
        .join(''),
    xTicks: [0, 20, 40, 60, 80, 100],
    xName: '温度（℃）',
    yName: '蒸気圧（kPa）',
    label: '水の飽和蒸気圧のグラフ',
  }),
  // evaluated when shown: the constants are defined further down
  get nucleation() {
    return plot({
      x: [0, 5],
      y: [-6, 11],
      lines: [-20, -40].map((t) =>
        range(0, 5, 100)
          .map((r) => [r, (4 * Math.PI * GAMMA_SL * r ** 2 - ((4 / 3) * Math.PI * r ** 3 * 1e-9 * FUSION_VOL * -t) / C0) * 10])
          .filter(([, g]) => g > -6)
      ),
      extra: (X, Y) =>
        `<path d="M40 ${Y(0)}H312" stroke="#bbb" />` +
        [-20, -40]
          .map((t) => {
            const r = criticalRadius(t);
            const g = (4 / 3) * Math.PI * GAMMA_SL * r ** 2 * 10;
            return `<path d="M${X(r)} ${Y(0)}V${Y(g)}" stroke="${RED}" stroke-dasharray="4 3" /><text x="${X(t === -40 ? 1.15 : r)}" y="${t === -40 ? Y(0) + 17 : Y(g) - 6}" text-anchor="middle">−${-t} ℃：r* = ${fmt(r, 1)} nm</text>`;
          })
          .join('') +
        [-5, 0, 5, 10].map((g) => `<text x="36" y="${Y(g) + 4}" text-anchor="end">${fmt(g)}</text>`).join(''),
      xTicks: [0, 1, 2, 3, 4, 5],
      xName: '核の半径 r（nm）',
      yName: 'ΔG（10⁻¹⁹ J）',
      label: '核の半径と自由エネルギーのグラフ',
    });
  },
  heat:
    plot({
      x: [0, 3391],
      y: [-100, 200],
      lines: [[[0, -100], [180, 0], [514, 0], [934, 100], [3191, 100], [3391, 200]]],
      extra: (X, Y) =>
        `<text x="${X(347)}" y="${Y(0) + 14}" text-anchor="middle">融解</text><text x="${X(2060)}" y="${Y(100) - 6}" text-anchor="middle">沸騰 2257 J</text>
         ${[-100, 0, 100, 200].map((t) => `<text x="36" y="${Y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('')}`,
      xTicks: [0, 1000, 2000, 3000],
      xName: '水 1 g に加えた熱（J）',
      yName: '温度（℃）',
      label: '実際の熱の割合でかいた加熱曲線',
    }) + '<p class="cap">実際の熱の割合でかいたグラフ。</p>',
};
