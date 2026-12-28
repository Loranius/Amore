// Відбитки в дзеркалах трюмо (ADR-0303, «Квартира»): знімає їх сама гра.
// node scripts/live/zone-mirror.mjs <тека для PNG>
// Камера стоїть по той бік скла, рамка дзеркала — її кадр, а площина дзеркала —
// ближня межа, тож стіна позаду нього в кадр не лізе. Гравчиня стоїть у точці,
// тому один знімок на точку й на час точний, а телефон не малює кімнату двічі.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const out = process.argv[2];
if (!out) throw new Error('zone-mirror: куди класти знімки?');
mkdirSync(out, { recursive: true });
const raw = gunzipSync(readFileSync('src/features/zone/locations/kvartyra/assets/kva.bin'));
const { mirrors } = JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0)).toString());
const { url } = await serveZone(Number(process.env.ZONE_PORT ?? 5199), 'demo&debug&q=0');
const browser = await chromium.launch({ executablePath: resolveChromium(), args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 400, height: 820 }, serviceWorkers: 'block' });
page.on('pageerror', (error) => { throw error; });
await page.goto(url);
await page.waitForFunction(() => window.__zone, null, { timeout: 20000 });
const shots = await page.evaluate(async (mirrors) => {
  const g = window.__zone;
  g.progress = { ...g.progress, met: true, briefed: ['dytiatky', 'lis', 'kivsh', 'pripyat', 'kvartyra'], memories: ['dyt-permit', 'dyt-report', 'dyt-kit', 'lis-leaflet', 'lis-waybill', 'lis-cream', 'kiv-notice', 'kiv-card', 'kiv-laser', 'pripyat-poster', 'pripyat-receipt', 'pripyat-bouquet'] };
  g.setMode('explore');
  await g.travel('kvartyra');
  const { engine, location } = g;
  const { renderer, scene, camera, materials: { uniforms } } = engine;
  engine.render = () => undefined;
  // Провідниця рухається, тож у нерухомому відбитку її не буде.
  for (const child of location.root.children.slice(0, 2)) child.visible = false;
  const V = camera.position.constructor;
  const eye = location.points.find(({ id }) => id === 'bedroom').at;
  const SIZES = [[384, 832], [288, 832], [288, 832]];
  const result = [];
  camera.updateProjectionMatrix = () => undefined;
  camera.matrixAutoUpdate = false;
  for (const lens of [false, true]) {
    for (const [i, quad] of mirrors.entries()) {
      const [a, b, , d] = quad.map((p) => new V(...p));
      const right = b.clone().sub(a).normalize(), up = d.clone().sub(a).normalize(), face = right.clone().cross(up);
      const from = new V(eye.x, eye.y, eye.z);
      const away = from.clone().sub(a).dot(face);
      const behind = from.clone().addScaledVector(face, -2 * away);
      // Звідти скло видно навиворіт: праворуч там, де в нас ліворуч.
      const x = right.clone().negate(), z = face.clone().negate();
      camera.matrix.makeBasis(x, up, z).setPosition(behind);
      camera.matrixWorld.copy(camera.matrix);
      camera.matrixWorldInverse.copy(camera.matrix).invert();
      camera.matrixWorldAutoUpdate = false;
      const near = away, l = b.clone().sub(behind).dot(x), r = a.clone().sub(behind).dot(x), low = a.clone().sub(behind).dot(up), top = d.clone().sub(behind).dot(up);
      camera.projectionMatrix.makePerspective(l, r, top, low, near, 620);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const [w, h] = SIZES[i];
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      uniforms.uResolution.value.set(w, h);
      uniforms.uDim.value = 1;
      uniforms.uLens.value = lens ? 1 : 0;
      location.pose(lens);
      renderer.setScissorTest(false);
      // Зерно плівки стрибає щокадру: дванадцять знімків поспіль його згладжують.
      for (let k = 0; k < 12; k += 1) {
        uniforms.uTime.value = 20 + k / 12;
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
        result.push({ name: `${lens ? 'then' : 'now'}-${i}-${k}`, data: renderer.domElement.toDataURL('image/png').split(',')[1] });
      }
    }
  }
  return result;
}, mirrors);
for (const { name, data } of shots) writeFileSync(`${out}/${name}.png`, Buffer.from(data, 'base64'));
console.log('знято', shots.length);
await browser.close();
process.exit(0);
