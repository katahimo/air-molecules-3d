// Settings of the page that several modules read.
import { firstTextMode } from '../common/page.js';

export const app = {
  view: 'compare', // compare | morph | evap | cool
  psPerSecond: 2, // ps of real time per displayed second
  paused: false,
  textMode: firstTextMode(), // detail | easy
  // { sim, stage, history }, each created when its view is first opened
  evap: null,
  cool: null,
};

export const tooFast = () => app.psPerSecond > DENSE_MAX_PS && app.view !== 'evap'; // only the vapour runs at the chosen speed
export const DENSE_MAX_PS = 20; // ps per displayed second: ice and liquid water take too much computing to go faster
