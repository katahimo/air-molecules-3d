// Settings of the page that several modules read.

export const app = {
  view: 'compare', // compare | morph | evap | cool
  psPerSecond: 2, // ps of real time per displayed second
  paused: false,
  textMode: 'detail', // detail | easy
  // { sim, stage, history }, each created when its view is first opened
  evap: null,
  cool: null,
};

export const tooFast = () => app.psPerSecond > DENSE_MAX_PS && app.view !== 'evap'; // only the vapour runs at the chosen speed
export const DENSE_MAX_PS = 20; // ps per displayed second: ice and liquid water take too much computing to go faster

export const TEXT_MODE_KEY = 'airModelTextMode'; // shared with air_molecules.html
const urlMode = new URLSearchParams(location.search).get('mode');
if (urlMode === 'easy' || urlMode === 'detail') localStorage.setItem(TEXT_MODE_KEY, urlMode);
app.textMode = localStorage.getItem(TEXT_MODE_KEY) === 'easy' ? 'easy' : 'detail';
