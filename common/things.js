// Things of a known size that a page draws at their true size, to compare with.
import { H_LOCAL, R_H } from '../water/physics.js';

// size: m | span: the part of the picture's width that `size` measures (a body without its legs) | thread: a long thing, `size` is its thickness | model: atoms in 3D instead of a picture
export const THINGS = {
  eraser: { size: 0.043 },
  yen1: { size: 0.02 },
  ladybug: { size: 7e-3, span: [0.13, 0.9] },
  ant: { size: 5e-3, span: [0.24, 0.88] },
  flea: { size: 2.5e-3, span: [0.03, 0.98] },
  daphnia: { size: 1.5e-3, span: [0, 0.8] },
  sand_grain: { size: 5e-4 },
  paramecium: { size: 2e-4, span: [0.03, 0.97] },
  hair: { size: 8e-5, thread: true },
  pollen: { size: 3e-5 },
  red_blood_cell: { size: 8e-6 },
  e_coli: { size: 2e-6 },
  coronavirus: { size: 1e-7 },
  dna: { size: 2e-9, thread: true },
  water_molecule: { size: 2 * (Math.abs(H_LOCAL[0].x) + R_H) * 1e-10, model: true }, // from the outside of one H to that of the other,
};
export const LARGEST = 1.65; // times the length to compare with: more does not fit into the picture
const BEST = 0.8;
const names = Object.keys(THINGS);
// the thing that is most like `length` (m); null: all are too large
export function thingLike(length) {
  const off = (name) => {
    const ratio = THINGS[name].size / length;
    return ratio > LARGEST ? Infinity : Math.abs(Math.log(ratio / BEST));
  };
  const best = names.reduce((a, b) => (off(b) < off(a) ? b : a));
  return off(best) < Infinity ? best : null;
}

export const THING_NAMES = {
  detail: {
    eraser: '消しゴム 約 4.3 cm',
    yen1: '1 円玉 2 cm',
    ladybug: 'テントウムシ 約 7 mm',
    ant: 'アリ 約 5 mm',
    flea: 'ノミ 約 2.5 mm',
    daphnia: 'ミジンコ 約 1.5 mm',
    sand_grain: '砂粒 約 0.5 mm',
    paramecium: 'ゾウリムシ 約 0.2 mm',
    hair: '髪の毛の太さ 約 80 µm',
    pollen: '花粉 約 30 µm',
    red_blood_cell: '赤血球 約 8 µm',
    e_coli: '大腸菌 約 2 µm',
    coronavirus: 'コロナウイルス 約 0.1 µm',
    dna: 'DNA の太さ 約 2 nm',
    water_molecule: '水の分子 約 0.4 nm',
  },
  easy: {
    eraser: '消しゴム やく4.3 cm',
    yen1: '1円玉 2 cm',
    ladybug: 'テントウムシ やく7 mm',
    ant: 'アリ やく5 mm',
    flea: 'ノミ やく2.5 mm',
    daphnia: 'ミジンコ やく1.5 mm',
    sand_grain: 'すなつぶ やく0.5 mm',
    paramecium: 'ゾウリムシ やく0.2 mm',
    hair: 'かみの毛の 太さ',
    pollen: '<ruby>花粉<rt>かふん</rt></ruby>の つぶ',
    red_blood_cell: '<ruby>赤血球<rt>せっけっきゅう</rt></ruby>',
    e_coli: 'ばいきん（大ちょうきん）',
    coronavirus: 'コロナウイルス',
    dna: 'DNAの 太さ',
    water_molecule: '水の つぶ（<ruby>分子<rt>ぶんし</rt></ruby>）',
  },
};
export const COMPARE_TEXT = { detail: '身近なものと大きさを比べる', easy: 'みぢかな ものと 大きさを くらべる' };

export const pictureUrl = (name) => `common/things/${name}.webp`;

// The threads are drawn: one tile, to be repeated along the thread
export const TILE = 1.7; // length of a tile per width
function tile(h, draw) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = h;
  draw(c.getContext('2d'));
  return c;
}
const hair = () =>
  tile(256, (g) => {
    const shade = g.createLinearGradient(0, 0, 128, 0);
    for (const [at, color] of [[0, '#1c0f08'], [0.3, '#7a4b2c'], [0.42, '#a8754c'], [0.6, '#5a341d'], [1, '#160b05']]) shade.addColorStop(at, color);
    g.fillStyle = shade;
    g.fillRect(0, 0, 128, 256);
    // the scales on the surface of a hair
    g.strokeStyle = '#1a0d0688';
    g.lineWidth = 2;
    for (let y = 0; y < 256; y += 32) {
      g.beginPath();
      for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + 9 * Math.sin((x / 128) * Math.PI * 2 + y) * Math.sin((x / 128) * Math.PI) + 12);
      g.stroke();
    }
  });
// one turn of the double helix
const dna = () =>
  tile(220, (g) => {
    const x = (y, phase) => 64 + 54 * Math.cos((y / 220) * 2 * Math.PI + phase);
    g.lineWidth = 5;
    for (let y = 11; y < 220; y += 22) {
      const [a, b] = [x(y, 0), x(y, 2.4)];
      for (const [from, to, color] of [[a, (a + b) / 2, '#f0b04a'], [(a + b) / 2, b, '#5fc27a']]) {
        g.strokeStyle = color;
        g.beginPath();
        g.moveTo(from, y);
        g.lineTo(to, y);
        g.stroke();
      }
    }
    g.lineWidth = 15;
    for (const [phase, color] of [[0, '#6fa8ff'], [2.4, '#ff7d8c']]) {
      g.strokeStyle = color;
      g.beginPath();
      for (let y = -10; y <= 230; y += 5) g.lineTo(x(y, phase), y);
      g.stroke();
    }
  });
export const threadTile = (name) => (name === 'dna' ? dna() : hair());
