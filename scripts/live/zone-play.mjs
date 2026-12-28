// Проходження «Зони» самими дотиками (ADR-0303). Падає, якщо якийсь крок не настав.
// Незалежні частини; без аргументів ідуть по дві водночас, на одному сервері — двох
// vite на один проєкт замок збірника не пускає.
//   node scripts/live/zone-play.mjs gate      КПП: титул, знайомство, кадр навмання, аркуш на стенді, перезавантаження в дорозі
//   node scripts/live/zone-play.mjs kit       КПП: аркуш контролю, пудра, хвиля, переїзд до лісу
//   node scripts/live/zone-play.mjs forest    ліс: нова справа, листівка, перезавантаження, галявина
//   node scripts/live/zone-play.mjs cream     накладна, крем, хвиля, переїзд до ківша й назад
//   node scripts/live/zone-play.mjs yard      ківш: нова справа, оголошення, перезавантаження, двір
//   node scripts/live/zone-play.mjs claw      ківш: картка складу, маніпула, хвиля, переїзд до Прип'яті
//   node scripts/live/zone-play.mjs walk      Прип'ять: площа, афіша, перезавантаження, дорога до парку
//   node scripts/live/zone-play.mjs photo     Прип'ять: квитанція, букет, хвиля, перезавантаження
//   node scripts/live/zone-play.mjs flat      квартира: переїзд із Прип'яті, оголошення, перезавантаження, рецепт на кухні
//   node scripts/live/zone-play.mjs dresser   квартира: вітальня, спальня, трюмо, хвиля
//   node scripts/live/zone-play.mjs pool      басейн: переїзд із квартири, правила, перезавантаження, вікна, картка косметолога
//   node scripts/live/zone-play.mjs mask      басейн: вишка, маска, хвиля, вода
//   node scripts/live/zone-play.mjs board     щит: переїзд із басейну, заявка, перезавантаження, мнемотабло, журнал зміни
//   node scripts/live/zone-play.mjs remote    щит: третій пульт, пульт до лазера, хвиля, увімкнений щит
//   node scripts/live/zone-play.mjs corridor  нога: переїзд зі щита, картка, перезавантаження, труби, рецепт
//   node scripts/live/zone-play.mjs jar       нога: баночка крему, хвиля, цілий коридор
//   node scripts/live/zone-play.mjs arch      реактор: переїзд від ноги, журнал проб, перезавантаження, паспорт аромату
//   node scripts/live/zone-play.mjs perfume   реактор: парфум, хвиля, цілий блок просто неба
// Кадри — .live/zone/play-*.png
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = `${ROOT}.live/zone`;
const ALL = ['gate', 'kit', 'forest', 'walk', 'cream', 'yard', 'claw', 'photo', 'flat', 'dresser', 'pool', 'mask', 'board', 'remote', 'corridor', 'jar', 'arch', 'perfume'];
const PARTS = process.argv.length > 2 ? process.argv.slice(2) : ALL;
if (PARTS.some((part) => !ALL.includes(part))) throw new Error(`zone-play: ${ALL.join(', ')} або нічого`);
/** Закрита перша справа: без неї далі не пускають. */
const GATE = ['dyt-permit', 'dyt-report', 'dyt-kit'];
const FOREST = [...GATE, 'lis-leaflet', 'lis-waybill', 'lis-cream'];
const GRAB = [...FOREST, 'kiv-notice', 'kiv-card', 'kiv-laser'];
const CITY = [...GRAB, 'pripyat-poster', 'pripyat-receipt', 'pripyat-bouquet'];
const FLAT = [...CITY, 'kva-notice', 'kva-recipe', 'kva-dresser'];
const POOL = [...FLAT, 'laz-rules', 'laz-card', 'laz-mask'];
const BOARD = [...POOL, 'shc-order', 'shc-journal', 'shc-remote'];
const FOOT = [...BOARD, 'noh-card', 'noh-recipe', 'noh-cream'];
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
  const shot = async (name) => {
    await page.screenshot({ path: `${OUT}/play-${name}.png` });
    // Playwright гортає все, що гортається, аби дістати накриту кнопку; людина так не вміє.
    const moved = await page.evaluate(() => document.querySelector('.zone-hud').getBoundingClientRect().top);
    if (moved !== 0) throw new Error(`${name}: екран з'їхав на ${moved}`);
    console.log('✓', name);
  };
  // Перший дотик після завантаження чекає, доки програмний рендер намалює першу сцену:
  // наодинці це 5 с, удвох бувало понад 15. Терпіння те саме, що й у `mode`.
  const tap = (selector) => page.locator(selector).tap({ timeout: 45000 });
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
  /** Хвиля йде за часом гри, а він тут повільний: чекаємо, доки вона росте, і падаємо, лише коли стала. */
  const waveReaches = async (id, share) => {
    for (let last = -1; ;) {
      const life = await page.evaluate((target) => window.__zone.awakening.get(target) ?? 0, id);
      if (life >= share) return;
      if (life <= last) throw new Error(`хвиля «${id}» стала на ${life}`);
      last = life;
      await page.waitForTimeout(2500);
    }
  };
  const caseSays = async (expected) => {
    const count = await page.locator('.zone-case-open b').textContent();
    if (count !== expected) throw new Error(`у справі ${count}, а мало бути ${expected}`);
  };

  /** Починає не з початку: прогрес, з яким сюди справді приходять. */
  const seed = (progress) => page.addInitScript((saved) => {
    localStorage.getItem('zone:progress:v1') ?? localStorage.setItem('zone:progress:v1', saved);
  }, JSON.stringify({ version: 1, met: true, sound: true, ...progress }));
  const begin = async () => {
    await page.goto(url);
    await mode('title');
    await tap('.zone-start');
  };
  const standsAt = async (expected) => {
    const point = await page.evaluate(() => window.__zone.point.id);
    if (point !== expected) throw new Error(`стоїмо в ${point}, а мали б у ${expected}`);
  };

  /** Кадр, відбиток і розмова після нього: далі знову можна роззиратись. */
  const collect = async (name) => {
    await photograph(name);
    await page.waitForTimeout(1200);
    await shot(`${name}-print`);
    await tap('.zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
  };

  async function gate() {
    await page.goto(url);
    await mode('title');
    await page.waitForTimeout(900);
    await shot('g1-title');
    await tap('.zone-start');
    await mode('talk');
    await page.waitForTimeout(800);
    await shot('g2-dog');
    await talkThrough();
    await mode('explore');
    await standsAt('bay');
    await page.waitForTimeout(400);
    await shot('g3-explore');

    // Кадр навмання — не поразка.
    await tap('.zone-camera');
    await mode('camera');
    await dragBy(-120, 60);
    await tap('.zone-camera');
    await page.waitForTimeout(800);
    await shot('g4-empty-shot');
    await tap('.zone-lower');
    await mode('explore');
    await dragBy(160, -60);

    await go('Перед шлагбаумом');
    await go('Біля стенда');
    await collect('g5-permit');
    await caseSays('1/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('stand-near');
    await caseSays('1/3');
    await go('Перед шлагбаумом');
    await go('Під навісом');
    await page.waitForTimeout(600);
    await shot('g6-canopy');
  }

  async function kit() {
    await seed({ place: 'dytiatky', briefed: ['dytiatky'], point: 'canopy', memories: ['dyt-permit'] });
    await begin();
    await mode('explore');
    await go('Дозиметричний контроль');
    await collect('g7-report');
    await go('Під навісом');
    await photograph('g8-kit');
    await page.waitForTimeout(5500);
    await shot('g9-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('dyt-kit', 0.35);
    await shot('g10-wave');
    await waveReaches('dyt-kit', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await page.waitForTimeout(500);
    await shot('g11-next');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(900);
    await shot('g12-forest');
    await talkThrough();
    await mode('explore');
    await standsAt('shoulder');
    await caseSays('0/3');
  }

  async function forest() {
    await seed({ place: 'lis', briefed: ['dytiatky'], point: 'shoulder', memories: GATE });
    await begin();
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await page.waitForTimeout(400);
    await shot('f3-explore');

    await go('Біля таблички');
    await photograph('f5-leaflet');
    await page.waitForTimeout(1200);
    await shot('f6-leaflet-print');
    await tap('.zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('1/3');

    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('board');
    await caseSays('1/3');
    await go('Галявина');
    await page.waitForTimeout(600);
    await shot('f7-glade');
    await go('Біля колії');
  }

  async function cream() {
    await seed({ place: 'lis', briefed: ['lis'], point: 'glade', memories: [...GATE, 'lis-leaflet'] });
    await begin();
    await mode('explore');
    await go('Біля колії');
    await photograph('f8-waybill');
    await tap('.zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await go('Березовий гай');
    await go('Галявинка з пеньком');
    await photograph('f9-cream');
    await page.waitForTimeout(5500);
    await shot('f10-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('lis-cream', 0.35);
    await shot('f11-wave');
    await waveReaches('lis-cream', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await page.waitForTimeout(500);
    await shot('f12-next');

    // Переїзд: нова локація, нова справа, і назад — уже без повторної розмови.
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(900);
    await shot('f13-arrival');
    await talkThrough();
    await mode('explore');
    await standsAt('lane');
    await caseSays('0/3');
    await tap('.zone-case-open');
    await mode('case');
    await page.waitForTimeout(500);
    await shot('f14-places');
    await tap('.zone-case-places button:has-text("Рудий ліс")');
    await mode('explore');
    await standsAt('shoulder');
    await caseSays('3/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await caseSays('3/3');
    await page.waitForTimeout(700);
    await shot('f15-alive');
  }

  async function yard() {
    await seed({ place: 'kivsh', briefed: ['lis'], point: 'lane', memories: FOREST });
    await begin();
    await mode('talk');
    await page.waitForTimeout(700);
    await shot('k1-dog');
    await talkThrough();
    await mode('explore');
    await collect('k2-notice');
    await caseSays('1/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('lane');
    await caseSays('1/3');
    await go('Колишній двір');
    await page.waitForTimeout(600);
    await shot('k3-yard');
    await go('Біля гаражів');
    await page.waitForTimeout(600);
    await shot('k4-garages');
    await go('Біля ківша');
    await page.waitForTimeout(600);
    await shot('k5-grab');
  }

  async function claw() {
    await seed({ place: 'kivsh', briefed: ['kivsh'], point: 'claw', memories: [...FOREST, 'kiv-notice'] });
    await begin();
    await mode('explore');
    await go('Біля вагончика');
    await collect('k6-card');
    await caseSays('2/3');
    await go('Біля ківша');
    await photograph('k7-laser');
    await page.waitForTimeout(5500);
    await shot('k8-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('kiv-laser', 0.35);
    await shot('k9-wave');
    await waveReaches('kiv-laser', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await page.waitForTimeout(500);
    await shot('k10-next');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(900);
    await shot('k11-arrival');
    await talkThrough();
    await mode('explore');
    await standsAt('square');
    await caseSays('0/3');
  }

  async function walk() {
    await seed({ place: 'pripyat', briefed: ['pripyat'], point: 'square', memories: GRAB });
    await begin();
    await mode('explore');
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
    await standsAt('terrace');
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
    // Запис із часів, коли локація була одна: місця він не називає.
    await seed({ point: 'gate', memories: ['pripyat-poster'] });
    await begin();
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
    await waveReaches('pripyat-bouquet', 0.35);
    await shot('12-wave');
    await waveReaches('pripyat-bouquet', 1);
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

  async function flat() {
    await seed({ place: 'pripyat', briefed: ['pripyat'], point: 'wheel', memories: CITY });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(700);
    await shot('q1-dog');
    await talkThrough();
    await mode('explore');
    await standsAt('entry');
    await collect('q2-notice');
    await caseSays('1/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('entry');
    await go('Кухня');
    await page.waitForTimeout(600);
    await shot('q3-kitchen');
    await collect('q4-recipe');
    await caseSays('2/3');
    await go('Передпокій');
  }

  async function dresser() {
    await seed({ place: 'kvartyra', briefed: ['kvartyra'], point: 'entry', memories: [...CITY, 'kva-notice', 'kva-recipe'] });
    await begin();
    await mode('explore');
    await go('Вітальня');
    await page.waitForTimeout(600);
    await shot('q5-living');
    await go('Спальня');
    await page.waitForTimeout(600);
    await shot('q6-bedroom');
    await photograph('q7-dresser');
    await page.waitForTimeout(5500);
    await shot('q8-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('kva-dresser', 0.35);
    await shot('q9-wave');
    await waveReaches('kva-dresser', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await go('Вітальня');
    await page.waitForTimeout(600);
    await shot('q10-alive');
  }

  async function pool() {
    await seed({ place: 'kvartyra', briefed: ['kvartyra'], point: 'bedroom', memories: FLAT });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(700);
    await shot('l1-dog');
    await talkThrough();
    await mode('explore');
    await standsAt('foyer');
    await collect('l2-rules');
    await caseSays('1/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('foyer');
    await go('Під вікнами');
    await page.waitForTimeout(600);
    await shot('l3-windows');
    await go('Вхід до зали');
    await go('Під балконом');
    await collect('l4-card');
    await caseSays('2/3');
  }

  async function mask() {
    await seed({ place: 'lazurnyi', briefed: ['lazurnyi'], point: 'balcony', memories: [...FLAT, 'laz-rules', 'laz-card'] });
    await begin();
    await mode('explore');
    await go('Вишка');
    await page.waitForTimeout(600);
    await shot('l5-tower');
    await photograph('l6-mask');
    await page.waitForTimeout(5500);
    await shot('l7-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('laz-mask', 0.35);
    await shot('l8-wave');
    await waveReaches('laz-mask', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await go('Під балконом');
    await page.waitForTimeout(600);
    await shot('l9-alive');
  }

  async function board() {
    await seed({ place: 'lazurnyi', briefed: ['lazurnyi'], point: 'tower', memories: POOL });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(700);
    await shot('s1-dog');
    await talkThrough();
    await mode('explore');
    await standsAt('door');
    await collect('s2-order');
    await caseSays('1/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('door');
    await go('Мнемотабло');
    await page.waitForTimeout(600);
    await shot('s3-map');
    await go('Другий пульт');
    await collect('s4-journal');
    await caseSays('2/3');
  }

  async function remote() {
    await seed({ place: 'shchyt', briefed: ['shchyt'], point: 'middle', memories: [...POOL, 'shc-order', 'shc-journal'] });
    await begin();
    await mode('explore');
    await go('Третій пульт');
    await page.waitForTimeout(600);
    await shot('s5-third');
    await photograph('s6-remote');
    await page.waitForTimeout(5500);
    await shot('s7-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('shc-remote', 0.35);
    await shot('s8-wave');
    await waveReaches('shc-remote', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await go('Дальній край щита');
    await page.waitForTimeout(600);
    await shot('s9-alive');
  }

  async function corridor() {
    await seed({ place: 'shchyt', briefed: ['shchyt'], point: 'third', memories: BOARD });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(700);
    await shot('n1-dog');
    await talkThrough();
    await mode('explore');
    await standsAt('mouth');
    await collect('n2-card');
    await caseSays('1/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('mouth');
    await go('Під трубами');
    await page.waitForTimeout(600);
    await shot('n3-pipes');
    await go('Друга колона');
    await collect('n4-recipe');
    await caseSays('2/3');
  }

  async function jar() {
    await seed({ place: 'noha', briefed: ['noha'], point: 'stairs', memories: [...BOARD, 'noh-card', 'noh-recipe'] });
    await begin();
    await mode('explore');
    await go('Перед «ногою»');
    await page.waitForTimeout(600);
    await shot('n5-foot');
    await photograph('n6-cream');
    await page.waitForTimeout(5500);
    await shot('n7-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('noh-cream', 0.35);
    await shot('n8-wave');
    await waveReaches('noh-cream', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await go('Збоку від «ноги»');
    await page.waitForTimeout(600);
    await shot('n9-alive');
  }

  async function arch() {
    await seed({ place: 'noha', briefed: ['noha'], point: 'foot', memories: FOOT });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(700);
    await shot('r1-dog');
    await talkThrough();
    await mode('explore');
    await standsAt('vault');
    await shot('r2-vault');
    await go('Пост проб повітря');
    await collect('r3-log');
    await caseSays('1/3');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('plaza');
    await go('Стенд біля машзалу');
    await collect('r4-passport');
    await caseSays('2/3');
  }

  async function perfume() {
    await seed({ place: 'reaktor', briefed: ['reaktor'], point: 'plaza', memories: [...FOOT, 'rea-log', 'rea-passport'] });
    await begin();
    await mode('explore');
    await go('Перед західною стіною');
    await page.waitForTimeout(600);
    await shot('r5-wall');
    await photograph('r6-perfume');
    await page.waitForTimeout(5500);
    await shot('r7-memory');
    await tap('.zone-print-done');
    await mode('walk');
    await waveReaches('rea-perfume', 0.35);
    await shot('r8-wave');
    await waveReaches('rea-perfume', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('3/3');
    await go('Північний ріг');
    await page.waitForTimeout(600);
    await shot('r9-alive');
  }

  try {
    await { gate, kit, forest, cream, yard, claw, walk, photo, flat, dresser, pool, mask, board, remote, corridor, jar, arch, perfume }[part]();
    if (errors.length === 0) console.log(`Частину «${part}» пройдено.`);
  } catch (error) {
    errors.push(`${part}: ${error.message}`, server.log());
    // Завислу сторінку знімок не дочекається: справжня причина має лишитись видною.
    await page.screenshot({ path: `${OUT}/play-failed-${part}.png`, timeout: 8000 }).catch(() => errors.push(`${part}: і кадру з місця збою нема`));
  }
  return errors;
}

// По дві: чотири програмні рендери водночас самі себе душать.
const errors = [];
for (let i = 0; i < PARTS.length; i += 2) errors.push(...(await Promise.all(PARTS.slice(i, i + 2).map(play))).flat());
await browser.close();
if (errors.length > 0) {
  console.error('✗ проходження зламалось:\n' + errors.join('\n'));
  process.exit(1);
}
process.exit(0);
