// Виміри «Зони», яких не видно на кадрі (ADR-0303): гучність синтезу й пам'ять
// після зміни локації. node scripts/live/zone-probe.mjs
import { chromium } from 'playwright-core';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const PORT = 5196;
const server = await serveZone(PORT);
const { url } = server;
const browser = await chromium.launch({
  executablePath: resolveChromium(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 393, height: 659 }, serviceWorkers: 'block' });
page.on('pageerror', (error) => console.log('PAGEERROR', error.message));
await page.addInitScript(() => {
  // Підслуховуємо все, що йде до динаміка.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...rest) {
    if (target instanceof AudioDestinationNode && !window.__tap) {
      window.__tap = this.context.createAnalyser();
      window.__tap.fftSize = 32768;
      connect.call(this, window.__tap);
    }
    return connect.call(this, target, ...rest);
  };
});
await page.goto(url);
await page.waitForFunction(() => window.__zone);
const report = await page.evaluate(async () => {
  const g = window.__zone;
  cancelAnimationFrame(g.raf);
  const { sound } = g;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  sound.unlock();
  await wait(800);
  const level = async (label, before) => {
    before?.();
    const until = performance.now() + 700;
    while (performance.now() < until) { sound.update(); await wait(50); }
    const data = new Float32Array(window.__tap.fftSize);
    window.__tap.getFloatTimeDomainData(data);
    let peak = 0, sum = 0;
    for (const v of data) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    return `${label}: пік ${peak.toFixed(3)}, середнє ${Math.sqrt(sum / data.length).toFixed(4)}`;
  };
  const lines = [];
  lines.push(await level('вітер'));
  lines.push(await level('клацання слабке', () => setTimeout(() => sound.tick(0.1), 400)));
  lines.push(await level('клацання сильне', () => setTimeout(() => sound.tick(1), 400)));
  lines.push(await level('затвор', () => setTimeout(() => sound.shutter(), 400)));
  sound.setLife(1);
  await wait(3000);
  lines.push(await level('живе місто'));
  lines.push(await level('живе місто далі'));

  const { PLACES } = await import('/src/features/zone/locations/index.ts');
  const seen = [];
  for (let i = 0; i < 6; i += 1) {
    const place = PLACES[i % PLACES.length];
    g.engine.leave();
    g.settle(await place.load(() => {}));
    g.step(0.02);
    seen.push(`${place.id} ${JSON.stringify(g.engine.memory)}`);
  }
  lines.push("пам'ять після кожного переїзду:", ...seen);
  return lines;
});
console.log(report.join('\n'));
await browser.close();
process.exit(0);
