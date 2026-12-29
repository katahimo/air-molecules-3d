// Lengths and times over many powers of ten.
import { fmt } from '../water/format.js';

const pick = (x, units) => units.find(([k]) => x >= k * 0.9999) ?? units.at(-1);
const sig = (x, digits) => Number(x.toPrecision(digits)).toLocaleString('ja-JP');
export function length(m, digits = 2) {
  const [k, unit] = pick(m, [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm']]);
  return `${sig(m / k, digits)} ${unit}`;
}
export function duration(s) {
  const [k, unit] = pick(s, [[31557600, '年'], [86400, '日'], [3600, '時間'], [60, '分'], [1, '秒'], [1e-3, 'ミリ秒'], [1e-6, 'マイクロ秒'], [1e-9, 'ナノ秒']]);
  return `${sig(s / k, 2)} ${unit}`;
}
export const clock = (s) => (s < 60 ? `${Math.floor(s)} 秒` : `${Math.floor(s / 60)} 分 ${String(Math.floor(s % 60)).padStart(2, '0')} 秒`);
export const degrees = (c) => (c > -0.05 ? 'ほぼ 0 ℃' : `${fmt(c, Number.isInteger(c) ? 0 : 1)} ℃`);
