// How fast a flat wall of ice grows on a plate below 0 °C. Two steps in series share the temperature difference:
//   molecules line up at the front:        v = BETA * (0 °C - front)
//   latent heat leaves through the ice:    RHO_L * v = K_ICE * (front - plate) / h
// The water itself is taken to be at the temperature of the front, so it neither brings nor takes heat.
const BETA = 0.0096; // m/(s·K): 9.6 cm/s at 10 K in molecular dynamics (arXiv:1308.6541); used only down to -10 °C
export const RHO_L = 3.06e8; // J/m³ of ice
export const K_ICE = 2.2; // W/(m·K)

export const speedAt = (h, plateC) => -plateC / (1 / BETA + (RHO_L * h) / K_ICE); // m/s at thickness h (m)
export const timeTo = (h, plateC) => (h / BETA + (RHO_L * h * h) / (2 * K_ICE)) / -plateC; // s
export const frontC = (h, plateC) => -speedAt(h, plateC) / BETA;
// share of the temperature difference used up by the conduction of heat
export const heatShare = (h, plateC) => 1 - frontC(h, plateC) / plateC;
// molecules leaving the ice for each one that joins it
export const leaveRatio = (tC) => Math.exp((6010 * tC) / 273.15 / (8.314 * (273.15 + tC)));
// thickness (m) reached after t seconds: timeTo solved for h
export function thicknessAt(t, plateC) {
  const a = RHO_L / (2 * K_ICE);
  const b = 1 / BETA;
  return (2 * -plateC * t) / (b + Math.sqrt(b * b + 4 * a * -plateC * t));
}
