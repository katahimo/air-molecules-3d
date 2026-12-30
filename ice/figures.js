// SVG figures of the explanations.
import { thicknessAt } from './growth.js';

const svg = (h, label, body) => `<svg class="fig" viewBox="0 0 320 ${h}" role="img" aria-label="${label}">${body}</svg>`;
const text = (x, y, s, anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`;
const box = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="#0003" />`;

export const FIG = {
  // thickness of a flat layer of ice during the first ten minutes
  thickness: (temps) => {
    const X = (min) => 40 + min * 22;
    const Y = (mm) => 136 - mm * 8.6;
    const colors = ['#142a6b', '#2050d8', '#4aa8ff'];
    return svg(
      172,
      '時間と氷の厚さの関係。はじめは速く、だんだん遅くなる',
      `<path d="M40 14V136H312" fill="none" stroke="#555" />` +
        [0, 2, 4, 6, 8, 10].map((m) => text(X(m), 150, m)).join('') +
        [5, 10].map((mm) => `<path d="M40 ${Y(mm)}H262" stroke="#ddd" />${text(34, Y(mm) + 4, mm, 'end')}`).join('') +
        temps.map((c, n) => {
          const pts = Array.from({ length: 41 }, (_, i) => `${X(i / 4).toFixed(1)} ${Y(1e3 * thicknessAt(15 * i, c)).toFixed(1)}`);
          return `<path d="M${pts.join('L')}" fill="none" stroke="${colors[n]}" stroke-width="2.2" />${text(265, Y(1e3 * thicknessAt(600, c)) + 4, `−${-c} ℃`, 'start')}`;
        }).join('') +
        text(312, 167, '時間（分）', 'end') + text(4, 11, '厚さ（mm）', 'start')
    );
  },
  // temperature across steel, ice and water
  gradient: (names) =>
    svg(
      150,
      'ステンレスから氷を通って水までの温度。氷の中で傾く',
      box(20, 20, 60, 100, '#c9ced4') + box(80, 20, 120, 100, '#d6f0fb') + box(200, 20, 100, 100, '#7fb8dc') +
        '<path d="M20 100H80L200 40H300" fill="none" stroke="#d42020" stroke-width="2.4" />' +
        '<path d="M185 78H105m8-5l-8 5l8 5" fill="none" stroke="#e07a10" stroke-width="2.4" />' +
        text(145, 95, names.heat) + text(50, 136, names.steel) + text(140, 136, names.ice) + text(250, 136, names.water) + text(250, 34, '0 ℃') + text(50, 94, '−10 ℃')
    ),
  // three stages of the surface
  swell: (names) =>
    svg(
      120,
      '縁から凍り、中央が盛り上がるまでの 3 段階',
      [0, 1, 2].map((n) => {
        const x = 8 + 106 * n;
        const wall = `<path d="M${x} 14V96H${x + 92}V14" fill="none" stroke="#8d9299" stroke-width="5" />`;
        const inner = [
          `<path d="M${x + 3} 40H${x + 89}V93H${x + 3}Z" fill="#7fb8dc" />`,
          `<path d="M${x + 3} 40Q${x + 14} 37 ${x + 22} 33H${x + 70}Q${x + 78} 37 ${x + 89} 40V93H${x + 3}Z" fill="#d6f0fb" /><path d="M${x + 22} 33V68Q${x + 22} 76 ${x + 30} 76H${x + 62}Q${x + 70} 76 ${x + 70} 68V33Z" fill="#7fb8dc" />`,
          `<path d="M${x + 3} 40Q${x + 34} 32 ${x + 46} 17Q${x + 58} 32 ${x + 89} 40V93H${x + 3}Z" fill="#d6f0fb" /><ellipse cx="${x + 46}" cy="52" rx="17" ry="22" fill="#fff" />`,
        ][n];
        return `${inner}${wall}<path d="M${x + 3} 40H${x + 89}" stroke="#e07a10" stroke-width="1.6" stroke-dasharray="5 4" />${text(x + 46, 114, names[n])}`;
      }).join('')
    ),
};
