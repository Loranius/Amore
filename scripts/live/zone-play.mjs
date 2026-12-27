// Проходження «Зони» самими дотиками (ADR-0303). Падає, якщо якийсь крок не настав.
// Дві незалежні половини; без аргументу йдуть водночас, на одному сервері — двох vite
// на один проєкт замок збірника не пускає.
//   node scripts/live/zone-play.mjs walk    від титулу до першого доказу, перезавантаження в дорозі
//   node scripts/live/zone-play.mjs photo   від парку: другий доказ, букет, хвиля, перезавантаження
// Кадри — .live/zone/play-*.png
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = `${ROOT}.live/zone`;
const PARTS = process.argv[2] ? [process.argv[2]] : ['walk', 'photo'];
if (PARTS.some((part) => part !== 'walk' && part !== 'photo')) throw new Error('zone-play: walk, photo або нічого');
mkdirSync(OUT, { recursive: true });
const server = await serveZone(5197);
const { url } = server;
const browser = await chromium.launch({
  executablePath: resolveChromium(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'],
});

/** Одна половина — своя вкладка зі своєю пам'яттю. Повертає помилки. */
async function play(part) {
  const page = await browser.newPage({ viewport: { width: 393, height: 740 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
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

  /** Роззирається пальцем, доки ціль не стане посередині — як людина за стрілкою. */
  const turnTo = async (find, done) => {
    for (let i = 0; i < 30 && !(await done()); i += 1) {
      const [dx, dy] = await page.evaluate(([source]) => {
        const g = window.__zone, t = new Function('g', `return ${source}`)(g), dx = t.x - g.eye.x, dz = t.z - g.eye.z;
        const yaw = Math.atan2(-dx, -dz) - g.look.yaw, pitch = Math.atan2(t.y - g.eye.y, Math.hypot(dx, dz)) - g.look.pitch;
        const k = 1 / g.engine.radiansPerPixel;
        const clamp = (v) => Math.max(-150, Math.min(150, v));
        return [clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * k), clamp(pitch * k)];
      }, [find]);
      await dragBy(dx, dy);
    }
  };
  const go = async (label) => {
    const spot = page.locator(`.zone-hotspot[aria-label="Перейти: ${label}"]`);
    const inView = async () => {
      const box = await spot.boundingBox().catch(() => null);
      return box !== null && box.x > -20 && box.x + box.width < 413;
    };
    await turnTo(`g.location.points.find((p) => p.label === ${JSON.stringify(label)}).at`, async () => (await spot.count()) > 0 && inView());
    await tap(`.zone-hotspot[aria-label="Перейти: ${label}"]`);
    await mode('walk');
    await mode('explore');
  };
  /** Знімає так, як це робила б людина: підняти, навести за стрілкою, натиснути. */
  const photograph = async (name) => {
    await tap('.zone-camera');
    await mode('camera');
    await turnTo('g.target().at', async () => (await page.locator('.zone-hud[data-framing=locked]').count()) > 0);
    await page.waitForSelector('.zone-hud[data-framing=locked]', { timeout: 5000 });
    await page.waitForTimeout(400);
    await shot(`${name}-locked`);
    await tap('.zone-camera');
    await mode('print');
  };
  const caseSays = async (expected) => {
    const count = await page.locator('.zone-case-open b').textContent();
    if (count !== expected) throw new Error(`у справі ${count}, а мало бути ${expected}`);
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
    await dragBy(-120, 60);
    await tap('.zone-camera');
    await page.waitForTimeout(800);
    await shot('4-empty-shot');
    await tap('.zone-lower');
    await mode('explore');
    await dragBy(160, -60);

    await go('Сходи «Енергетика»');
    await photograph('5-poster');
    await page.waitForTimeout(1200);
    await shot('6-poster-print');
    await tap('.zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('1/3');

    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    const point = await page.evaluate(() => window.__zone.point.id);
    if (point !== 'terrace') throw new Error(`після перезавантаження стоїмо в ${point}, а не на сходах`);
    await caseSays('1/3');
    // Погляд уже повернуто на дорогу до парку.
    await go('Під колонадою');
    await page.waitForTimeout(600);
    await shot('7-arcade');
    await go('Алея до парку');
    await go('Вхід у парк');
    await page.waitForTimeout(600);
    await shot('8-park');
  }

  async function photo() {
    await page.addInitScript(() => {
      localStorage.getItem('zone:progress:v1') ?? localStorage.setItem('zone:progress:v1', JSON.stringify({ version: 1, met: true, point: 'gate', memories: ['pripyat-poster'], sound: true }));
    });
    await page.goto(url);
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await go('Автодром');
    await photograph('9-receipt');
    await tap('.zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await go('Перед колесом');
    await go('Під колесом');
    await photograph('10-bouquet');
    await page.waitForTimeout(5500);
    await shot('11-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await page.waitForFunction(() => (window.__zone.awakening.get('pripyat-bouquet') ?? 0) > 0.35, null, { timeout: 45000 });
    await shot('12-wave');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await tap('.zone-case-open');
    await mode('case');
    await page.waitForTimeout(500);
    await shot('13-case');
    await tap('.zone-case-back');
    await mode('explore');

    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await caseSays('3/3');
    await page.waitForTimeout(700);
    await shot('14-alive');
  }

  try {
    await (part === 'walk' ? walk() : photo());
    if (errors.length === 0) console.log(`Половину «${part}» пройдено.`);
  } catch (error) {
    errors.push(`${part}: ${error.message}`, server.log());
    await page.screenshot({ path: `${OUT}/play-failed-${part}.png` });
  }
  return errors;
}

const errors = (await Promise.all(PARTS.map(play))).flat();
await browser.close();
if (errors.length > 0) {
  console.error('✗ проходження зламалось:\n' + errors.join('\n'));
  process.exit(1);
}
process.exit(0);
