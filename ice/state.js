// Settings of the page that several modules read.
import { firstTextMode } from '../common/page.js';

const params = new URLSearchParams(location.search);

export const app = {
  view: params.get('view') === 'tray' ? 'tray' : 'zoom', // zoom: from the molecules outwards | tray: the ice tray only
  steelC: { zoom: -10, tray: -18 }, // °C; the growth of the molecules is known down to -10 °C only
  size: [22, 5, 11], // unit cells of the wall of ice
  fast: 500, // the ice grows this many times faster than it would, compared with the motion of the molecules
  speed: { zoom: 1, tray: 30 }, // times reality, once the camera has arrived
  small: false, // small atoms
  mark: params.get('mark') === 'ice', // make the molecules of the ice shine (?mark=ice). Off: freezing changes only the arrangement
  compare: true, // a thing of a known size beside the scale bar
  paused: false,
  textMode: firstTextMode(), // detail | easy
  stats: params.has('stats'), // frames per second for tests on real devices
};
