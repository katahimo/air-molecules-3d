// Lifelike drawings of the sample circuits, made from the same data as the 3D board.
import { NODES, SLOTS } from './circuit.js';

// one set of shadings for all drawings
const stops = (list) => list.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('');
const across = (id, list) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(list)}</linearGradient>`;
document.body.insertAdjacentHTML(
  'beforeend',
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${across('picCan', [[0, '#1d242a'], [0.3, '#77858f'], [0.55, '#39444c'], [1, '#11161a']])}
    ${across('picTop', [[0, '#8a5200'], [0.3, '#ffd27a'], [0.6, '#d98f1c'], [1, '#6d3f00']])}
    ${across('picMetal', [[0, '#6b747a'], [0.35, '#f4f7f8'], [1, '#6b747a']])}
    ${across('picCap', [[0, '#17305f'], [0.3, '#7ea6f0'], [0.6, '#2f5bb0'], [1, '#122448']])}
    <radialGradient id="picGlass" cx="0.38" cy="0.35">${stops([[0, '#fffef2'], [0.45, '#ffeb8f'], [1, '#e8b93a']])}</radialGradient>
  </defs></svg>`,
);

const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rect = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;

// each part lies along x, centred on 0, from the slot's first node to its second
const PART = {
  wire: () => '',
  cell: ({ plus }) =>
    `<g transform="scale(${plus === 'b' ? 1 : -1} 1)">${rect(1.9, -0.4, 0.4, 0.8, 'url(#picMetal)', 0.1)}${rect(-2, -0.95, 4, 1.9, 'url(#picCan)', 0.2)}${rect(0.9, -0.95, 1.1, 1.9, 'url(#picTop)', 0.2)}` +
    `${line('M1.45 -.4V.4M1.05 0H1.85', '#fff', 0.2)}${line('M-1.4 -.4V.4', '#fff', 0.2)}</g>`,
  bulb: () =>
    `<circle r="1.75" fill="#ffe37a" opacity=".35"/><circle r="1.3" fill="url(#picGlass)" stroke="#a98a35" stroke-width=".08"/>` +
    `${line('M-1.3 0H-.7L-.5 -.45L-.25 .45L0 -.45L.25 .45L.5 -.45L.7 0H1.3', '#7a4a10', 0.13)}${rect(-1.6, -0.45, 0.45, 0.9, 'url(#picMetal)', 0.1)}${rect(1.15, -0.45, 0.45, 0.9, 'url(#picMetal)', 0.1)}`,
  coil: () => {
    const turns = Array.from({ length: 9 }, (_, k) => `<ellipse cx="${-1.6 + 0.4 * k}" rx=".26" ry=".85" fill="none" stroke="#9c4f1f" stroke-width=".22"/><path d="M${-1.6 + 0.4 * k} -.85A.26 .85 0 0 1 ${-1.34 + 0.4 * k} 0" fill="none" stroke="#f3b07c" stroke-width=".12"/>`);
    return rect(-1.9, -0.4, 3.8, 0.8, '#f1ead8') + turns.join('');
  },
  cap: () => `${rect(-1.7, -1.05, 3.4, 2.1, 'url(#picCap)', 0.3)}${rect(-1.25, -1.05, 0.6, 2.1, '#dfe9ff')}${line('M-.95 -.35V.35', '#24407c', 0.2)}`,
  switch: () =>
    `${rect(-1.9, -0.75, 3.8, 1.5, '#c9a06a', 0.15)}${rect(-1.9, 0.5, 3.8, 0.25, '#94703f', 0.1)}${rect(-1.45, -0.4, 0.6, 0.8, 'url(#picMetal)', 0.1)}${rect(0.85, -0.4, 0.6, 0.8, 'url(#picMetal)', 0.1)}` +
    `${line('M-1.15 0L.75 -1.5', '#59636a', 0.36)}${line('M-1.15 -.04L.75 -1.54', '#dfe6ea', 0.16)}<circle cx=".8" cy="-1.54" r=".34" fill="#c62828"/>`,
};

// parts: a board as in PRESETS
// free places in a ring, for the button to build a circuit of one's own
export function emptyPicture() {
  const places = SLOTS.filter((s) => s.from[0] <= 0 && s.from[0] + s.dir[0] * s.len <= 0).map((s) => {
    const x = s.from[0] + (s.dir[0] * s.len) / 2;
    const y = s.from[1] + (s.dir[1] * s.len) / 2;
    const [w, h] = s.dir[0] ? [3.8, 1.7] : [1.7, 3.8];
    return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx=".3" fill="none" stroke="#667" stroke-width=".18" stroke-dasharray=".5 .35"/>${line(`M${x - 0.45} ${y}h.9M${x} ${y - 0.45}v.9`, '#334', 0.22)}`;
  });
  return `<svg viewBox="-8 -5.2 10 9.4" style="aspect-ratio:10/9.4" aria-hidden="true">${places.join('')}</svg>`;
}
export function picture(parts) {
  const used = SLOTS.flatMap((s, i) => (parts[i].kind === 'empty' ? [] : [{ ...s, part: parts[i] }]));
  const right = Math.max(...used.flatMap((s) => [NODES[s.a][0], NODES[s.b][0]]));
  const wires = used.map((s) => `M${NODES[s.a]}L${NODES[s.b]}`).join('');
  const bodies = used.map((s) => {
    const x = s.from[0] + (s.dir[0] * s.len) / 2;
    const y = s.from[1] + (s.dir[1] * s.len) / 2;
    return `<g transform="translate(${x} ${y}) rotate(${s.dir[1] ? 90 : 0})">${PART[s.part.kind](s.part)}</g>`;
  });
  const width = right + 10;
  return `<svg viewBox="-8 -5.2 ${width} 9.4" style="aspect-ratio:${width}/9.4" aria-hidden="true">${line(wires, '#8c3f16', 0.5)}${line(wires, '#e79a63', 0.18)}${bodies.join('')}</svg>`;
}
