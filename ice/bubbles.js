// Air bubbles in the ice of the tray, from the calculation described in docs/ice-bubbles.md (water with 13 mL of air per litre).
const LEFT = [1, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15, 0.075, 0.025]; // share of the water still liquid when a place freezes
// by temperature of the steel (°C): area: mm2 of bubbles seen per mm3 of ice at the shares above, width: mm, long: length per width
const TABLE = {
  '-18': { width: 0.055, long: 4, area: [0, 0.04, 0.1, 0.16, 0.18, 0.22, 0.24, 0.27, 0.34, 0.52] },
  '-10': { width: 0.085, long: 4.5, area: [0, 0, 0.02, 0.12, 0.13, 0.16, 0.19, 0.2, 0.28, 0.49] },
  '-5': { width: 0.12, long: 12, area: [0, 0, 0, 0.02, 0.1, 0.15, 0.19, 0.27, 0.35, 0.4] }, // threads, drawn shorter than calculated
  '-2': { width: 0.24, long: 12, area: [0, 0, 0, 0, 0.01, 0.06, 0.06, 0.06, 0.06, 0.06] },
};

export const bubblesAt = (steelC) => TABLE[steelC];

// mm2 of bubbles per mm3 of ice where the share `left` of the water was still liquid
export function areaAt(steelC, left) {
  const { area } = TABLE[steelC];
  const i = LEFT.findIndex((x) => x <= left);
  if (i === 0) return area[0];
  if (i < 0) return area.at(-1);
  return area[i] + ((area[i - 1] - area[i]) * (left - LEFT[i])) / (LEFT[i - 1] - LEFT[i]);
}
