// Numbers and symbols written into the page.

export function formatJaNumber(n) {
  if (n >= 1e12) return `${+(n / 1e12).toPrecision(3)}兆`;
  if (n >= 1e8) return `${+(n / 1e8).toPrecision(4)}億`;
  return n.toLocaleString('ja-JP');
}
export const fmt = (x, d = 0) => x.toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
export const kT = 'k<sub>B</sub>T';
export const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

export const formatC = (t) => `${t < 0 ? '−' : ''}${Math.abs(t)} ℃`;
