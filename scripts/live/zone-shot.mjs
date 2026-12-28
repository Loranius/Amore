// Живі кадри «Зони» (ADR-0303). Кадри — у .live/zone/ (не в git).
// node scripts/live/zone-shot.mjs [phone|wide] "<ім'я>:<код>||<ім'я>:<код>"
//   код виконується в сторінці, `g` — гра (`window.__zone`); порожній — просто кадр.
// Час тут іде повільно (SwiftShader), тож про FPS ці кадри не кажуть нічого.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = `${ROOT}.live/zone`;
const PORT = Number(process.env.ZONE_PORT ?? 5198);
mkdirSync(OUT, { recursive: true });
const server = await serveZone(PORT, `demo&debug&q=${process.env.ZONE_Q ?? '4'}`);
const { url } = server;
const device = process.argv[2] ?? 'phone';
const viewport = device === 'wide' ? { width: 1280, height: 800 } : { width: 393, height: 740 };
const browser = await chromium.launch({
  executablePath: resolveChromium(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport, deviceScaleFactor: Number(process.env.ZONE_DPR ?? 1), hasTouch: device !== 'wide', serviceWorkers: 'block' });
let failed = false;
page.on('pageerror', (error) => { failed = true; console.log('PAGEERROR', error.message); });
page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') { failed ||= message.type() === 'error'; console.log(message.type(), message.text().slice(0, 1500)); } });
await page.goto(url);
await page.waitForFunction(() => window.__zone, null, { timeout: 20000 });
for (const scenario of (process.argv[3] ?? 'title:').split('||')) {
  const cut = scenario.indexOf(':');
  const name = scenario.slice(0, cut), code = scenario.slice(cut + 1);
  if (code) await page.evaluate((source) => new Function('g', `return (async () => { ${source} })()`)(window.__zone), code);
  await page.waitForTimeout(Number(process.env.ZONE_SETTLE ?? 700));
  await page.screenshot({ path: `${OUT}/${device}-${name}.png` });
  console.log('shot', name, await page.locator('.zone-debug').textContent());
}
await browser.close();
process.exit(failed ? 1 : 0);
