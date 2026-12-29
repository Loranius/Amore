// Кадри для картин у коридорі: порожнє полотно, черниця зблизька й на повен зріст, без нічого довкола.
//   node scripts/live/zone-portrait.mjs <тека>   далі — tools/zone_assets/portrait.py
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const OUT = process.argv[2];
if (!OUT) throw new Error('zone-portrait: куди класти кадри?');
mkdirSync(OUT, { recursive: true });
const { url } = await serveZone(5196);
const browser = await chromium.launch({ executablePath: resolveChromium(), args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 840, height: 1092 }, serviceWorkers: 'block' });
await page.addInitScript(() => localStorage.setItem('zone:progress:v1', JSON.stringify({ version: 1, met: true, place: 'noha', briefed: ['noha'], point: 'side', memories: [], sound: false })));
await page.goto(url);
await page.waitForFunction(() => window.__zone?.location, null, { timeout: 90000 });
const shots = await page.evaluate(() => {
  const g = window.__zone, { root } = g.location, shots = {};
  cancelAnimationFrame(g.raf);
  const eye = g.location.points.find((point) => point.id === 'side').at, nun = g.secrets.find(({ id }) => id === 'noh-nun');
  const look = { yaw: Math.atan2(eye.x - nun.at.x, eye.z - nun.at.z), pitch: 0, yawVelocity: 0, pitchVelocity: 0 };
  root.traverse((mesh) => {
    const image = mesh.material?.uniforms?.uMap?.value?.image;
    if (image instanceof HTMLCanvasElement && image.width === 420 && image.height === 546) shots.empty ??= image.toDataURL('image/png');
  });
  g.location.keep(nun.id, () => {});
  let time = 4;
  // Стільки треба, щоб вона обернулась і схилила голову.
  for (let i = 0; i < 150; i += 1) g.location.update({ time: (time += 0.05), dt: 0.05, eye, yaw: look.yaw, life: new Map() });
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    const [x, z] = [mesh.matrixWorld.elements[12], mesh.matrixWorld.elements[14]];
    if (mesh.isMesh && !(mesh.geometry.attributes.position.count > 1500 && Math.hypot(x - nun.at.x, z - nun.at.z) < 0.3)) mesh.layers.disable(0);
  });
  for (const [name, fov, pitch] of [['bust', 11, 0.015], ['full', 34, -0.13]]) {
    g.engine.camera.fov = fov;
    g.engine.camera.updateProjectionMatrix();
    g.engine.render({ eye, look: { ...look, pitch }, lens: null, dim: 0 }, time);
    shots[name] = g.engine.renderer.domElement.toDataURL('image/png');
  }
  return shots;
});
for (const name of ['empty', 'bust', 'full']) writeFileSync(`${OUT}/${name}.png`, Buffer.from(shots[name].split(',')[1], 'base64'));
await browser.close();
process.exit(0);
