// Settings of the page that several modules read.
import { ELECTRON, STAGES } from './steps.js';

export const TEXT_MODE_KEY = 'airModelTextMode'; // shared with the other pages
const params = new URLSearchParams(location.search);
const urlMode = params.get('mode');
if (urlMode === 'easy' || urlMode === 'detail') localStorage.setItem(TEXT_MODE_KEY, urlMode);
const asked = STAGES[params.get('stage')] ?? Number(params.get('cuts'));

export const app = {
  step: Number.isInteger(asked) ? Math.min(ELECTRON, Math.max(0, asked)) : 0, // cuts so far (?cuts=9 or ?stage=domains)
  auto: false, // go on cutting
  paused: false,
  compare: true, // things of a known size below the magnet, with lines that show the sizes
  lines: true,
  compasses: false,
  glass: false, // look into the solid magnet
  plain: false, // step DOMAINS: iron that is not a magnet
  textMode: localStorage.getItem(TEXT_MODE_KEY) === 'easy' ? 'easy' : 'detail', // detail | easy
};
