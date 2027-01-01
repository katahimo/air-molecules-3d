// Films the moving pictures for the list at yubisaki.katahimo.com (shots/<page>.mp4) and their first frames (shots/<page>.webp).
// Run `npm run shots` for every page, or `npm run shots -- circuit` for one. Needs Playwright with Chromium, and ffmpeg.
// The page gets a clock that moves one step per frame, so the film is smooth however slowly this computer draws.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const FPS = 30;
const FADE = 15; // frames: the end melts into the start, so that the loop has no jump
const SIZE = { width: 960, height: 600 };
const OUT_WIDTH = 800;

// a click on something that the film leaves out
const press = (selector) => (page) => page.locator(selector).evaluate((el) => el.click());

// page: address of the model | stage: what fills the picture | before: prepares the model
// seconds: length of the film | pace(s): how many times faster than the page, whole numbers | cues: { second of film: action }
export const SHOTS = {
  air_molecules: {
    page: 'air_molecules.html',
    stage: 'body > canvas',
    before: async ({ page, run }) => {
      await press('#sideToggle')(page);
      await page.mouse.move(480, 300);
      for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -100);
      await run(2);
    },
    seconds: 6,
    pace: () => 1,
  },
  water_states: {
    page: 'water_states.html?view=morph',
    stage: '#stage',
    before: async ({ page, run }) => {
      await press('#mark')(page);
      await run(1);
    },
    seconds: 8,
    pace: () => 6,
    cues: { 0.8: press('[data-temp="120"]') },
  },
  ice_growth: {
    page: 'ice_growth.html',
    stage: '#ice .stage',
    // the ice tray, then all the way in to the molecules at the front of the ice
    before: async ({ page, run }) => {
      await run(1);
      await press('#out')(page);
      await run(24);
    },
    seconds: 8,
    pace: (s) => (s > 1.2 && s < 5 ? 3 : 1),
    cues: { 1.2: press('#out') },
  },
  circuit: {
    page: 'circuit.html?mode=detail',
    stage: '#stage',
    before: async ({ page, run }) => {
      await press('#switchBtn')(page);
      await page.mouse.move(480, 300);
      for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
      await run(4);
    },
    seconds: 6,
    pace: () => 1,
  },
  magnet: {
    page: 'magnet.html',
    stage: '#magnet .stage',
    before: ({ run }) => run(1),
    // a cut, then the atoms and the electron
    seconds: 15,
    pace: () => 1,
    cues: { 1: press('#cut'), 9: press('[data-stage="atoms"]'), 10.5: press('[data-stage="atom"]'), 11.5: press('#cut') },
  },
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
function serve() {
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    try {
      const body = readFileSync(join(root, path));
      res.setHeader('content-type', TYPES[extname(path)] ?? 'application/octet-stream');
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

// runs in the page before its own scripts
function stepClock() {
  let now = 0;
  let waiting = [];
  performance.now = () => now;
  window.requestAnimationFrame = (f) => waiting.push(f);
  window.__step = (ms) => {
    now += ms;
    const due = waiting;
    waiting = [];
    for (const f of due) f(now);
  };
}

async function film(browser, origin, name) {
  const { page: address, stage, before, seconds, pace, cues = {} } = SHOTS[name];
  const page = await browser.newPage({ viewport: SIZE });
  page.on('pageerror', (e) => console.error(`${name}: ${e.message}`));
  // the same three.js as on the CDN, without the network
  await page.route('https://unpkg.com/three@0.160.0/**', (r) =>
    r.fulfill({ path: join(root, 'node_modules/three', new URL(r.request().url()).pathname.replace('/three@0.160.0/', '')), contentType: 'text/javascript' })
  );
  await page.addInitScript(stepClock);
  await page.goto(`${origin}/${address}`);
  await page.addStyleTag({
    content: `body * { visibility: hidden !important; }
      ${stage} { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-width: none !important; max-height: none !important; margin: 0 !important; border-radius: 0 !important; z-index: 99; }
      canvas:is(${stage}, ${stage} > *) { visibility: visible !important; }`,
  });
  await page.evaluate(() => window.dispatchEvent(new window.Event('resize')));
  await page.waitForTimeout(3000); // workers and shaders use the real clock
  const step = (ms) => page.evaluate((t) => window.__step(t), ms);
  const run = async (s) => {
    for (let i = 0; i < s * FPS; i++) await step(1000 / FPS);
  };
  await before({ page, run });

  const dir = mkdtempSync(join(tmpdir(), 'shots-'));
  const length = Math.round(seconds * FPS);
  const actions = new Map(Object.entries(cues).map(([at, act]) => [Math.round(at * FPS), act]));
  for (let i = 0; i < length + FADE; i++) {
    await actions.get(i)?.(page);
    for (let k = 0; k < pace(i / FPS); k++) await step(1000 / FPS); // the pages limit how much time one frame may take
    await page.screenshot({ path: join(dir, `${String(i).padStart(4, '0')}.png`) });
  }
  await page.close();

  const loop =
    `[0]split[a][b];[a]trim=start_frame=${FADE},setpts=PTS-STARTPTS[rest];[b]trim=end_frame=${FADE},setpts=PTS-STARTPTS[start];` +
    `[rest][start]xfade=duration=${FADE / FPS}:offset=${(length - FADE) / FPS},scale=${OUT_WIDTH}:-2:flags=lanczos,format=yuv420p`;
  const out = join(root, 'shots', name);
  const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  ffmpeg('-framerate', `${FPS}`, '-i', join(dir, '%04d.png'), '-filter_complex', loop, '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '29', '-movflags', '+faststart', `${out}.mp4`);
  ffmpeg('-i', join(dir, `${String(FADE).padStart(4, '0')}.png`), '-vf', `scale=${OUT_WIDTH}:-2:flags=lanczos`, '-quality', '82', `${out}.webp`);
  rmSync(dir, { recursive: true });
  console.log(`shots/${name}`);
}

const asked = process.argv.slice(2);
const names = asked.length ? asked : Object.keys(SHOTS);
const unknown = names.filter((name) => !Object.hasOwn(SHOTS, name));
if (unknown.length) throw new Error(`not in SHOTS: ${unknown.join(', ')}`);
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const name of names) await film(browser, `http://127.0.0.1:${server.address().port}`, name);
await browser.close();
server.close();
