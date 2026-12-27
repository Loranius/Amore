// Проходження «Зони» самими дотиками (ADR-0303). Падає, якщо якийсь крок не настав.
// Дві незалежні половини — їх можна запускати водночас:
//   node scripts/live/zone-play.mjs walk    від титулу до колеса, перезавантаження в дорозі
//   node scripts/live/zone-play.mjs photo   від колеса: знімок, хвиля, перезавантаження, під колесо
// Кадри — .live/zone/play-*.png
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = `${ROOT}.live/zone`;
const PART = process.argv[2];
if (PART !== 'walk' && PART !== 'photo') throw new Error('zone-play: walk чи photo');
const PORT = PART === 'walk' ? 5197 : 5195;
mkdirSync(OUT, { recursive: true });
const server = await serveZone(PORT);
const { url } = server;
const browser = await chromium.launch({
  executablePath: resolveChromium(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 393, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

const mode = (name) => page.waitForFunction((m) => document.querySelector('.zone-hud')?.dataset.mode === m, name, { timeout: 45000 });
const shot = async (name) => { await page.screenshot({ path: `${OUT}/play-${name}.png` }); console.log('✓', name); };
const tap = (selector) => page.locator(selector).tap({ timeout: 15000 });
const dragBy = async (dx, dy) => {
  await page.mouse.move(196, 330);
  await page.mouse.down();
  for (let i = 1; i <= 8; i += 1) await page.mouse.move(196 + (dx * i) / 8, 330 + (dy * i) / 8);
  await page.waitForTimeout(140);
  await page.mouse.up();
};
const talkThrough = async () => {
  while (await page.locator('.zone-speech[data-kind=talk].on').count()) {
    await tap('.zone-speech-next');
    await page.waitForTimeout(80);
  }
};

async function walk() {
  await page.goto(url);
  await mode('title');
  await page.waitForTimeout(900);
  await shot('1-title');
  await tap('.zone-start');
  await mode('talk');
  await page.waitForTimeout(800);
  await shot('2-dog');
  await talkThrough();
  await mode('explore');
  await page.waitForTimeout(400);
  await shot('3-explore');

  // Кадр навмання — не поразка.
  await tap('.zone-camera');
  await mode('camera');
  await dragBy(-150, 60);
  await tap('.zone-camera');
  await page.waitForTimeout(800);
  await shot('4-empty-shot');
  await tap('.zone-lower');
  await mode('explore');
  await dragBy(150, -60);

  for (const label of ['Алея', 'Перед колесом']) {
    await tap(`.zone-hotspot[aria-label="Перейти: ${label}"]`);
    await mode('walk');
    await mode('explore');
  }
  await page.reload();
  await mode('title');
  await tap('.zone-start');
  await mode('explore');
  const point = await page.evaluate(() => window.__zone.point.id);
  if (point !== 'wheel') throw new Error(`після перезавантаження стоїмо в ${point}, а не біля колеса`);
  await page.waitForTimeout(1500);
  await shot('5-wheel-quiet');
}

async function photo() {
  await page.addInitScript(() => {
    localStorage.getItem('zone:progress:v1') ?? localStorage.setItem('zone:progress:v1', JSON.stringify({ version: 1, met: true, point: 'wheel', memories: [], sound: true }));
  });
  await page.goto(url);
  await mode('title');
  await tap('.zone-start');
  await mode('explore');
  await tap('.zone-camera');
  await mode('camera');
  for (let i = 0; i < 12 && (await page.locator('.zone-hud[data-framing=locked]').count()) === 0; i += 1) await dragBy(0, 28);
  await page.waitForSelector('.zone-hud[data-framing=locked]', { timeout: 3000 });
  await page.waitForTimeout(400);
  await shot('6-locked');
  await tap('.zone-camera');
  await mode('print');
  await page.waitForTimeout(1500);
  await shot('7-print-shot');
  await page.waitForTimeout(4500);
  await shot('8-print-memory');
  await tap('.zone-print-done');
  await mode('walk');
  await page.waitForFunction(() => (window.__zone.awakening.get('square-wheel') ?? 0) > 0.3, null, { timeout: 45000 });
  await shot('9-wave');
  await mode('talk');
  await talkThrough();
  await mode('explore');
  await page.waitForTimeout(500);
  await shot('10-alive');

  await page.reload();
  await mode('title');
  await page.waitForTimeout(900);
  await shot('11-resume');
  await tap('.zone-start');
  await mode('explore');
  await tap('.zone-hotspot[aria-label="Перейти: Під колесом"]');
  await mode('walk');
  await mode('explore');
  await page.waitForTimeout(900);
  await shot('12-under');
}

try {
  await (PART === 'walk' ? walk() : photo());
} catch (error) {
  errors.push(error.message, server.log());
  await page.screenshot({ path: `${OUT}/play-failed-${PART}.png` });
}
await browser.close();
if (errors.length > 0) {
  console.error('✗ проходження зламалось:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`Половину «${PART}» пройдено.`);
process.exit(0);
