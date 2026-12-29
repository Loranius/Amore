// Чи не лишилось чогось, що відеокарта вперше бачить уже посеред гри: програми,
// форми, текстури. Кожна така мить — зупинка на телефоні (iPhone 13 стояв 0,4 с,
// щойно рушала хвиля). Рахуємо виклики WebGL, а не час: у пісочниці він нічого не каже.
//
//   node scripts/live/zone-first.mjs [місце…]     без слів — усі місця
import { createRequire } from 'node:module';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const ALL = ['dytiatky', 'lis', 'kivsh', 'pripyat', 'kvartyra', 'lazurnyi', 'shchyt', 'noha', 'reaktor', 'labor'];
const queue = process.argv.length > 2 ? process.argv.slice(2) : ALL;
const { url } = await serveZone(5196);
const browser = await chromium.launch({
  executablePath: resolveChromium(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'],
});

/** У сторінці, до гри: рахувати все, що відеокарта бачить уперше. */
function count(place) {
  localStorage.setItem('zone:progress:v1', JSON.stringify({ version: 1, met: true, place, briefed: [place], point: null, memories: [], sound: false }));
  const gl = WebGL2RenderingContext.prototype, seen = new WeakSet();
  const counts = window.__first = { programs: 0, buffers: 0, textures: 0 };
  let current = null;
  const listen = (name, hear) => {
    const original = gl[name];
    gl[name] = function call(...args) { hear(args); return original.apply(this, args); };
  };
  listen('useProgram', ([program]) => { current = program; });
  for (const name of ['drawElements', 'drawArrays']) {
    listen(name, () => { if (current && !seen.has(current)) { seen.add(current); counts.programs += 1; } });
  }
  listen('bufferData', () => { counts.buffers += 1; });
  for (const name of ['texImage2D', 'texSubImage2D']) listen(name, () => { counts.textures += 1; });
}

/** У сторінці, після завантаження: коло пішки, коло з фотоапаратом, хвиля й ожиле місце. */
function tour() {
  const { engine, location, raf } = window.__zone;
  cancelAnimationFrame(raf);
  const counts = window.__first, late = {}, eye = location.points[0].at;
  const prize = location.targets.find(({ kind }) => kind === 'artefact').id;
  const frame = { x: 20, y: 150, width: 353, height: 341 };
  let time = 9;
  const step = (name, lens, life) => {
    const before = { ...counts };
    for (let i = 0; i < 6; i += 1) {
      const yaw = (i * Math.PI) / 3;
      time += 0.05;
      location.update({ time, dt: 0.05, eye, yaw, life: new Map(life ? [[prize, life]] : []) });
      engine.render({ eye, look: { yaw, pitch: 0 }, lens, dim: lens ? 1 : 0 }, time);
    }
    for (const kind of Object.keys(counts)) if (counts[kind] > before[kind]) (late[name] ??= {})[kind] = counts[kind] - before[kind];
  };
  step('пішки', null, 0);
  step('фотоапарат', frame, 0);
  location.awaken(prize);
  step('хвиля', null, 0.3);
  step('ожило', null, 1);
  return { programs: counts.programs, late };
}

let bad = 0;
async function work() {
  for (let place = queue.shift(); place; place = queue.shift()) {
    const page = await browser.newPage({ viewport: { width: 393, height: 650 } });
    await page.addInitScript(count, place);
    await page.goto(url);
    await page.waitForFunction(() => window.__zone?.location, null, { timeout: 60_000 });
    const { programs, late } = await page.evaluate(tour);
    const clean = Object.keys(late).length === 0 && programs > 0;
    if (!clean) bad += 1;
    console.log(`${clean ? '✓' : '✗'} ${place}: програм ${programs}${clean ? ', усе зібрано до гри' : `, запізнілі ${JSON.stringify(late)}`}`);
    await page.close();
  }
}
await Promise.all([work(), work()]);
await browser.close();
process.exit(bad > 0 ? 1 : 0);
