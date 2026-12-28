// Кадри артефактів самою грою: ними обклеєно плівку й відбитки в лабораторії (ADR-0303).
//   node scripts/live/zone-frames.mjs <тека> [місце…]
// Кожен — 480×600, крізь об'єктив, із точки, звідки артефакт знімають; поле зору вужче, щоб він був великий.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const [out, ...only] = process.argv.slice(2);
if (!out) throw new Error('zone-frames: куди класти кадри?');
/** Місце, артефакт, поле зору в градусах. */
const FRAMES = [
  ['dytiatky', 'dyt-kit', 26], ['lis', 'lis-cream', 26], ['kivsh', 'kiv-laser', 30], ['pripyat', 'pripyat-bouquet', 26], ['kvartyra', 'kva-dresser', 40],
  ['lazurnyi', 'laz-mask', 26], ['shchyt', 'shc-remote', 30], ['noha', 'noh-cream', 26], ['reaktor', 'rea-perfume', 26],
];
/** Краєвиди для стін ательє: місце, точка, куди дивитись і поле зору; без напрямку — туди, куди дивиться точка. */
const VIEWS = [
  ['pripyat', 'gate', 46], ['lis', 'rails', 58], ['lazurnyi', 'clock', 60], ['dytiatky', 'north', 52], ['reaktor', 'buttress', 60],
];
mkdirSync(out, { recursive: true });
const { url, close } = await serveZone(5196);
const browser = await chromium.launch({
  executablePath: resolveChromium(),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'],
});
for (const [place, target, fov, view = false] of [...FRAMES, ...VIEWS.map((shot) => [...shot, true])]) {
  if (only.length > 0 && !only.includes(place)) continue;
  const page = await browser.newPage({ viewport: { width: 393, height: 740 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await page.addInitScript((id) => localStorage.setItem('zone:progress:v1', JSON.stringify({ version: 1, met: true, place: id, briefed: [id], point: null, memories: [], sound: false })), place);
  await page.goto(`${url}?demo&debug&q=0`);
  await page.waitForFunction(() => window.__zone?.location, null, { timeout: 90000 });
  const photo = await page.evaluate(([id, degrees, wide]) => {
    const g = window.__zone, { targets, points } = g.location;
    const stand = wide ? points.find((p) => p.id === id) : null, t = stand ? { at: stand.facing } : targets.find((x) => x.id === id);
    const near = (p) => Math.hypot(p.at.x - t.at.x, p.at.z - t.at.z);
    const from = stand ? stand.at : points.filter((p) => !t.sees || t.sees.includes(p.id)).sort((a, b) => near(a) - near(b))[0].at;
    // Провідниця в кадрі зайва.
    g.location.guideTo({ x: from.x * 2 - t.at.x, z: from.z * 2 - t.at.z }, true);
    g.engine.camera.fov = degrees;
    g.engine.camera.updateProjectionMatrix();
    const lens = { x: 20, y: (740 - 353 * 1.25) / 2, width: 353, height: 353 * 1.25 };
    const look = { yaw: Math.atan2(from.x - t.at.x, from.z - t.at.z), pitch: Math.atan2(t.at.y - from.y, near({ at: from })), yawVelocity: 0, pitchVelocity: 0 };
    g.location.update({ time: 4, dt: 0.016, eye: from, life: new Map() });
    return g.engine.capture({ eye: from, look, lens, dim: 1 }, 4, 480).toDataURL('image/png');
  }, [target, fov, view]);
  writeFileSync(`${out}/${target}.png`, Buffer.from(photo.split(',')[1], 'base64'));
  console.log('✓', target);
  await page.close();
}
await browser.close();
await close?.();
process.exit(0);
