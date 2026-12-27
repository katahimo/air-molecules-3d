// The simulations that exist from the start.
import { BOX_CONDENSED, BOX_VAPOR, N_VAPOR, T_ICE, T_VAPOR, T_WATER } from './physics.js';
import { Sim } from './sim.js';
import { PhaseSim } from './phase-sim.js';

export const sims = {
  ice: new Sim({ kind: 'ice', n: 240, box: BOX_CONDENSED, T: T_ICE }),
  water: new Sim({ kind: 'water', n: 240, box: BOX_CONDENSED, T: T_WATER }),
  vapor: new Sim({ kind: 'vapor', n: N_VAPOR, box: BOX_VAPOR, T: T_VAPOR }),
};
export const phaseSim = new PhaseSim();
