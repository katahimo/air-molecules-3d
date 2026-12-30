// The calculation of the tray for one temperature of the steel: started early, kept when it is finished.
import { freeze } from './tray.js';

const finished = new Map(); // by temperature
let running = null;

// Returns { share, ice, work(ms) }: the share that is calculated and the result of freeze(), null until it is there.
// work() has to be called for every picture; it calculates only where the browser cannot run the worker.
export function trayJob(steelC) {
  if (finished.has(steelC)) return finished.get(steelC);
  if (running?.steelC === steelC) return running;
  running?.stop();
  let steps = null;
  let worker = null;
  const job = {
    steelC,
    share: 0,
    ice: null,
    stop: () => worker?.terminate(),
    work(ms) {
      const until = performance.now() + ms;
      while (steps && !job.ice && performance.now() < until) {
        const r = steps.next();
        if (r.done) finish(r.value);
        else job.share = r.value;
      }
    },
  };
  const finish = (ice) => {
    job.ice = ice;
    finished.set(steelC, job);
    running = null;
    job.stop();
  };
  const alone = () => (steps ??= freeze(steelC));
  try {
    worker = new Worker(import.meta.resolve('./tray-worker.js'), { type: 'module' });
    worker.addEventListener('message', ({ data }) => (data.ice ? finish(data.ice) : (job.share = data.share)));
    worker.addEventListener('error', alone);
    worker.postMessage({ module: import.meta.resolve('./tray.js'), steelC });
  } catch {
    alone();
  }
  return (running = job);
}
