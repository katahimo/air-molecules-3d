// Settings of the page that several modules read.
import { firstTextMode } from '../common/page.js';
import { METALS, SCENES } from './iron.js';
import { ATOM_LOOKS, ELECTRON, STAGES } from './steps.js';

const params = new URLSearchParams(location.search);
const asked = STAGES[params.get('stage')] ?? Number(params.get('cuts'));

const scene = params.get('iron'); // ?iron=near
export const app = {
  view: scene === null ? 'cut' : 'iron', // the magnet that is cut | iron and magnet
  iron: scene in SCENES ? scene : 'iron',
  metal: METALS.includes(params.get('metal')) ? params.get('metal') : 'steel', // ?metal=soft
  step: Number.isInteger(asked) ? Math.min(ELECTRON, Math.max(0, asked)) : 0, // cuts so far (?cuts=9 or ?stage=domains)
  seenLast: false, // the last step stays a riddle ("？") until it is reached
  auto: false, // go on cutting
  paused: false,
  atom: ATOM_LOOKS.includes(params.get('atom')) ? params.get('atom') : 'rings', // ?stage=atom&atom=clouds
  compare: true, // things of a known size below the magnet, with lines that show the sizes
  lines: true,
  compasses: false,
  glass: false, // look into the solid magnet
  textMode: firstTextMode(), // detail | easy
};
