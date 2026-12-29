// Проходження «Зони» самими дотиками (ADR-0303). Падає, якщо якийсь крок не настав.
// Незалежні частини; без аргументів ідуть усі, по три водночас, на одному сервері — двох
// vite на один проєкт замок збірника не пускає.
//   node scripts/live/zone-play.mjs gate      КПП: титул, знайомство, кадр навмання, аркуш на стенді, перезавантаження в дорозі
//   node scripts/live/zone-play.mjs kit       КПП: аркуш контролю, слід і загадка портретів, пудра, хвиля, переїзд до лісу
//   node scripts/live/zone-play.mjs forest    ліс: нова справа, листівка, перезавантаження, галявина
//   node scripts/live/zone-play.mjs cream     накладна, слід і допит трьох свідків, крем, хвиля, переїзд до ківша й назад
//   node scripts/live/zone-play.mjs secrets   секретна плівка: порожня, фургон, двоє в лісі, перезавантаження
//   node scripts/live/zone-play.mjs streets   плівка фотосесії: клоун на алеї, ящики перед парком
//   node scripts/live/zone-play.mjs indoors   плівка фотосесії: гість за вікном, кіт, перезавантаження, пляма в басейні
//   node scripts/live/zone-play.mjs yard      ківш: нова справа, оголошення, перезавантаження, двір
//   node scripts/live/zone-play.mjs claw      ківш: картка складу, візитка, слід і замок, маніпула, дошка, хвиля, переїзд до Прип'яті
//   node scripts/live/zone-play.mjs walk      Прип'ять: площа, афіша, перезавантаження, дорога до парку
//   node scripts/live/zone-play.mjs dry       секрет «Лазурного» до води: гість сідає на край і чекає
//   node scripts/live/zone-play.mjs photo     Прип'ять: квитанція, букет, хвиля, допит під колесом, перезавантаження
//   node scripts/live/zone-play.mjs flat      квартира: переїзд із Прип'яті, оголошення, перезавантаження, рецепт на кухні
//   node scripts/live/zone-play.mjs dresser   квартира: вітальня, спальня, трюмо, хвиля
//   node scripts/live/zone-play.mjs pool      басейн: переїзд із квартири, правила, перезавантаження, вікна, картка косметолога
//   node scripts/live/zone-play.mjs mask      басейн: вишка, маска, хвиля, вода
//   node scripts/live/zone-play.mjs board     щит: переїзд із басейну, заявка, перезавантаження, мнемотабло, журнал зміни
//   node scripts/live/zone-play.mjs remote    щит: слід і пароль, третій пульт, пульт до лазера, хвиля, увімкнений щит
//   node scripts/live/zone-play.mjs corridor  нога: переїзд зі щита, картка, остання візитка й бейдж, перезавантаження, труби, рецепт
//   node scripts/live/zone-play.mjs jar       нога: слід, баночка крему, хвиля, цілий коридор
//   node scripts/live/zone-play.mjs arch      реактор: переїзд від ноги, журнал проб, перезавантаження, паспорт аромату
//   node scripts/live/zone-play.mjs perfume   реактор: слід і комікс, парфум, хвиля, цілий блок просто неба
//   node scripts/live/zone-play.mjs studio    лабораторія: переїзд від реактора, бланк, перезавантаження, контактний аркуш
//   node scripts/live/zone-play.mjs trays     лабораторія: слід і портрети, проявник, кадр під пальцем, хвиля, дошка
//   node scripts/live/zone-play.mjs night     секрети вечері: робот на щиті, черниця, що зникає, й картина після неї
//   node scripts/live/zone-play.mjs atelier   секрети вечері: смайлик, листівка, детективи; плівка повна
//   node scripts/live/zone-play.mjs last      ательє: останній допит, зізнання провідниці, чистий кадр
//   node scripts/live/zone-play.mjs crowd     площа: гості з повної плівки на спільному фото
//   node scripts/live/zone-play.mjs rub       темна кімната: три кадри плівки, свій кадр з файлу, перезавантаження, інший кадр
//   node scripts/live/zone-play.mjs own       темна кімната: її кадр замість портрета, переїзд на площу
//   node scripts/live/zone-play.mjs evening   площа: чистий папір, кадри на мотузках, свій кадр уже тут
//   node scripts/live/zone-play.mjs letter    площа: колесо, квиток, лист, головна думка, перезавантаження, перечитати
//   node scripts/live/zone-play.mjs door      перепустка: без неї, чужа, ранкова; фото зі сховища, копія прогресу, другий телефон
//   node scripts/live/zone-play.mjs news      етапи: ранок закрито, новини, наступний етап; без зв'язку; новий код у тій самій вкладці
//   node scripts/live/zone-play.mjs phone     перевірка телефона: два місця, таблиця, пам'ять звільнено, прогресу гри не чіпає
// Кадри — .live/zone/play-*.png
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolveChromium } from './portal.mjs';
import { serveZone } from './zone-server.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = `${ROOT}.live/zone`;
const ALL = ['gate', 'kit', 'forest', 'walk', 'cream', 'secrets', 'yard', 'claw', 'streets', 'indoors', 'dry', 'photo', 'flat', 'dresser', 'pool', 'mask', 'board', 'remote', 'corridor', 'jar', 'arch', 'perfume', 'studio', 'trays', 'night', 'atelier', 'last', 'crowd', 'rub', 'own', 'evening', 'letter', 'door', 'news', 'phone'];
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
const VAULT = [...FOOT, 'rea-log', 'rea-passport', 'rea-perfume'];
const LAB = [...VAULT, 'lab-order', 'lab-sheet', 'lab-developer'];
const CARDS = ['dyt', 'lis', 'kiv', 'pri', 'kva', 'laz', 'shc', 'noh', 'rea', 'lab'].map((place) => `${place}-agent`);
const SECRETS = ['dyt-van', 'dyt-car', 'lis-hut', 'lis-duel', 'kiv-hammer', 'kiv-car', 'pri-clown', 'pri-crates', 'kva-cat', 'kva-guest', 'laz-blob', 'shc-robot', 'noh-nun', 'rea-smile', 'lab-card', 'lab-duo'];
const TRACES = ['dyt-portraits', 'lis-note', 'kiv-exams', 'pri-path', 'kva-note', 'laz-ticket', 'shc-folder', 'noh-half', 'rea-half', 'lab-wall'];
const SOLVED = ['dyt-kin', 'lis-talk', 'kiv-yard', 'who', 'pri-path-walk', 'pri-talk', 'kva-drawer', 'laz-hour', 'late', 'shc-password', 'rea-route', 'lab-faces', 'where', 'lab-talk'];
const ROLL = ['roll-1', 'roll-2', 'roll-3'];
/** Кадр «із телефона»: фото, що вже лежить у репозиторії, або ZONE_OWN=<файл>, наприклад справжній .heic. */
const OWN = process.env.ZONE_OWN ?? `${ROOT}src/features/zone/locations/labor/assets/backdrop.webp`;
mkdirSync(OUT, { recursive: true });
// Сховище в частинах `door` і `news` грає сам сценарій: справжнього вони не чіпають.
process.env.VITE_SUPABASE_URL = 'https://vault.test';
const server = await serveZone(5197);
const { url } = server;

/** Кожна частина — свій браузер: сторінки одного браузера малює один спільний потік. Повертає помилки. */
async function play(part) {
  const browser = await chromium.launch({
    executablePath: resolveChromium(),
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 393, height: 740 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

  const mode = (name, patience = 45000) => page.waitForFunction((m) => document.querySelector('.zone-hud')?.dataset.mode === m, name, { timeout: patience });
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
    // Гак убік і назад: коротший за поріг рух гра вважала б дотиком і натиснула б те, що під пальцем.
    await page.mouse.move(208, 330);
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
    const facing = () => page.evaluate(() => window.__zone.look.yaw);
    await tap(`.zone-hotspot[aria-label="Перейти: ${label}"]`);
    await mode('walk');
    const before = await facing();
    await mode('explore');
    if (Math.abs(await facing() - before) > 0.05) throw new Error(`хода до «${label}» повернула погляд`);
  };
  /** Знімає так, як це робила б людина: підняти, навести за стрілкою, натиснути. */
  /** Саме ця ціль у рамці: дорогою до неї «Є кадр» може засвітити й візитка. */
  const locks = (what) => page.evaluate((source) => {
    const g = window.__zone;
    return g.framing(new Function('g', `return ${source}`)(g)) === 'locked';
  }, what);
  const photograph = async (name) => {
    await tap('.zone-camera');
    await mode('camera');
    await turnTo('g.target().at', () => locks('g.target()'));
    await page.waitForSelector('.zone-hud[data-framing=locked]', { timeout: 5000 });
    await page.waitForTimeout(400);
    await shot(`${name}-locked`);
    await tap('.zone-camera');
    await mode('print');
  };
  /** Слід минулого: прилад мовчить, тож навпростець до місця, про яке натякнула провідниця. */
  const uncover = async (id, name) => {
    await tap('.zone-camera');
    await mode('camera');
    await turnTo(`g.finds.find((f) => f.id === '${id}').at`, () => locks(`g.finds.find((f) => f.id === '${id}')`));
    await page.waitForTimeout(400);
    await shot(`${name}-locked`);
    await tap('.zone-camera');
    await mode('print');
    await page.waitForTimeout(5500);
    await shot(`${name}-print`);
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
  };
  const press = (label) => tap(`.zone-riddle button[aria-label="${label}"]`);
  const replied = async (words) => {
    const said = await page.locator('.zone-riddle-reply').textContent();
    if (!said.includes(words)) throw new Error(`загадка каже «${said}», а мало бути «${words}»`);
  };
  /** Дошка: хибний висновок, правильний, чужий папір, свій. Приймає сама, щойно торкнулась. */
  const settle = async (name, { wrong, reply, right, other, proof }) => {
    const paper = (title) => page.locator(`.zone-papers button[aria-label^="${title}"]`).tap();
    await press(wrong);
    await replied(reply);
    await shot(name);
    await press(right);
    await paper(other);
    await replied('він про інше');
    await page.waitForTimeout(300);
    await shot(`${name}-proof`);
    await paper(proof);
  };
  /** Відгадку прийнято: провідниця радіє, і прилад знову веде. */
  const accepted = async () => {
    await mode('talk');
    await talkThrough();
    await mode('explore');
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
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
  };

  /** Секретна плівка у «Справі»: скільки на ній уже є. */
  const film = async (expected, name) => {
    await tap('.zone-case-open');
    await mode('case');
    const count = await page.locator('.zone-film .is-taken').count();
    if (count !== expected) throw new Error(`на плівці ${count}, а мало бути ${expected}`);
    await page.locator('.zone-film').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot(name);
  };
  const snap = async (id) => {
    const which = `g.secrets.find((s) => s.id === '${id}')`;
    await tap('.zone-camera');
    await mode('camera');
    await turnTo(`${which}.at`, () => locks(which));
    await page.waitForTimeout(400);
    await shot(`s-${id}-locked`);
    await tap('.zone-camera');
    await mode('print');
    await page.waitForTimeout(3000);
    await shot(`s-${id}-print`);
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await page.waitForTimeout(500);
    await shot(`s-${id}-talk`);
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
    await caseSays('1/4');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('stand-near');
    await caseSays('1/4');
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
    await caseSays('2/4');
    if (await page.evaluate(() => window.__zone.target()) !== null) throw new Error('прилад видав слід сам');
    await go('Під навісом');
    // Три запитання: натяк, напрямок, і аж тоді прилад здається.
    for (let i = 0; i < 3; i += 1) await page.evaluate(() => window.__zone.hint(true));
    if (await page.evaluate(() => window.__zone.target()?.id) !== 'dyt-portraits') throw new Error('після трьох запитань прилад мав повести');
    await uncover('dyt-portraits', 'g7-trace');
    await mode('riddle');
    await press('Звірити стенд');
    await replied('не сходиться');
    // Відклала, перезавантажила — загадка чекає під великою кнопкою.
    await press('Подивитись ще раз довкола');
    await mode('explore');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await caseSays('3/4');
    await tap('.zone-next-case');
    await mode('riddle');
    // Було: бабуся, другий брат, дідусь / мама, брат, сестра. Має бути: дідусь, мама, другий брат / брат, сестра, бабуся.
    for (const [from, to] of [['1. Бабуся', '3. Дідусь'], ['2. Другий брат', '4. Мама'], ['3. Бабуся', '4. Другий брат'], ['4. Бабуся', '5. Брат'], ['5. Бабуся', '6. Сестра']]) {
      await press(from);
      await press(to);
    }
    await page.waitForTimeout(300);
    await shot('g7-riddle');
    await press('Звірити стенд');
    await accepted();
    await photograph('g8-kit');
    await page.waitForTimeout(5500);
    await shot('g9-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('dyt-kit', 0.35);
    await shot('g10-wave');
    await waveReaches('dyt-kit', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('4/4');
    await page.waitForTimeout(500);
    await shot('g11-next');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(900);
    await shot('g12-forest');
    await talkThrough();
    await mode('explore');
    await standsAt('shoulder');
    await caseSays('0/4');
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
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('1/4');

    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('board');
    await caseSays('1/4');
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
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await go('Галявина');
    await uncover('lis-note', 'f8-trace');
    await mode('riddle');
    await page.waitForTimeout(500);
    await shot('f8-riddle');
    const accuse = (name) => tap(`.zone-voices button[aria-label^="${name}"]`);
    await accuse('Агент К.');
    await replied('Він не бреше');
    await accuse('Гуска');
    await replied('Гуска чесна');
    await accuse('Лісник');
    await press('Лісники не бояться дощу');
    await replied('в протокол не напишеш');
    await page.waitForTimeout(300);
    await shot('f8-riddle-reason');
    await press('Даху там давно нема, він лише на фото з минулого');
    await accepted();
    await go('Березовий гай');
    await go('Галявинка з пеньком');
    await photograph('f9-cream');
    await page.waitForTimeout(5500);
    await shot('f10-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('lis-cream', 0.35);
    await shot('f11-wave');
    await waveReaches('lis-cream', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('4/4');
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
    await caseSays('0/4');
    await tap('.zone-case-open');
    await mode('case');
    await page.waitForTimeout(500);
    await shot('f14-places');
    await tap('.zone-case-places button:has-text("Рудий ліс")');
    await mode('explore');
    await standsAt('shoulder');
    await caseSays('4/4');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await caseSays('4/4');
    await page.waitForTimeout(700);
    await shot('f15-alive');
  }

  /** Секретна плівка: п'ять речей, про які прилад мовчить. Знята лишається в теперішньому й після перезавантаження. */
  async function secrets() {
    await seed({ place: 'dytiatky', briefed: ['dytiatky', 'lis', 'kivsh'], point: 'bay', memories: GRAB, finds: ['dyt-portraits', 'lis-note', 'kiv-exams', ...CARDS.slice(0, 3)], solved: ['dyt-kin', 'lis-talk', 'kiv-yard', 'k9-board'] });
    await begin();
    await mode('explore');
    await film(0, 's0-film');
    await tap('.zone-case-back');
    await mode('explore');
    await snap('dyt-van');
    await film(1, 's1-film');
    await tap('.zone-case-back');
    await mode('explore');
    await snap('dyt-car');
    await page.waitForTimeout(3000);
    await shot('s1-flight');
    await film(2, 's1-film-two');
    await tap('.zone-case-places button:has-text("Рудий ліс")');
    await mode('explore');
    await go('Біля таблички');
    await snap('lis-duel');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await film(3, 's2-film');
    await tap('.zone-case-places button:has-text("Ківш")');
    await mode('explore');
    // Дійство після знімка довге: дивимось на нього з місця, поки провідниця вже договорила.
    await go('Колишній двір');
    await go('Біля гаражів');
    await snap('kiv-car');
    await film(4, 's3-film');
  }

  /** Плівка фотосесії: усе закрито, лишилось тільки шукати. */
  const strolling = async (place, point, secrets = []) => {
    await seed({ place, briefed: ['pripyat', 'kvartyra', 'lazurnyi'], point, memories: POOL, secrets, finds: ['dyt-portraits', 'lis-note', 'kiv-exams', 'pri-path', 'kva-note', 'laz-ticket', ...CARDS.slice(0, 6)], solved: ['dyt-kin', 'lis-talk', 'kiv-yard', 'who', 'pri-path-walk', 'pri-talk', 'kva-drawer', 'laz-hour', 'late'] });
    await begin();
    await mode('explore');
  };

  async function streets() {
    await strolling('pripyat', 'alley');
    await snap('pri-clown');
    await go('Вхід у парк');
    await snap('pri-crates');
    await film(2, 's4-film');
  }

  async function indoors() {
    await strolling('kvartyra', 'kitchen', ['pri-clown', 'pri-crates']);
    await snap('kva-guest');
    await go('Передпокій');
    await go('Вітальня');
    await snap('kva-cat');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await film(4, 's5-film');
    await tap('.zone-case-places button:has-text("Лазурний")');
    await mode('explore');
    await go('Під балконом');
    await snap('laz-blob');
    await film(5, 's6-film');
  }

  /** Знайшли до того, як ожив басейн: гість сідає на край і чекає. */
  async function dry() {
    await seed({ place: 'lazurnyi', briefed: ['lazurnyi'], point: 'balcony', memories: FLAT });
    await begin();
    await mode('explore');
    await snap('laz-blob');
    await turnTo('({ x: 12.3, y: 0.7, z: 13.6 })', async () => false);
    await page.waitForTimeout(16000);
    await shot('s6-dry');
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
    await caseSays('1/4');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('lane');
    await caseSays('1/4');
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
    await seed({ place: 'kivsh', briefed: ['kivsh'], point: 'claw', memories: [...FOREST, 'kiv-notice'], finds: ['dyt-portraits', 'lis-note'], solved: ['dyt-kin', 'lis-talk'] });
    await begin();
    await mode('explore');
    await go('Біля вагончика');
    await collect('k6-card');
    await caseSays('2/4');
    // Візитка поруч: прилад про неї мовчить, а рахунок парі росте.
    await uncover('kiv-agent', 'k6-agent');
    await mode('explore');
    await tap('.zone-case-open');
    await mode('case');
    const bet = await page.locator('.zone-case-bet').textContent();
    if (!bet.includes('1 з 10')) throw new Error(`парі: ${bet}`);
    await page.waitForTimeout(400);
    await shot('k6-case');
    await tap('.zone-case-back');
    await mode('explore');
    await go('Біля ківша');
    await go('Біля гаражів');
    await uncover('kiv-exams', 'k6-trace');
    await mode('riddle');
    // Виїзд рахує сама гра, а везе палець: чотирнадцять ходів.
    const way = await page.evaluate(async () => {
      const [{ wayOut, blankOf }, { YARD }] = await Promise.all([import('/src/features/zone/story/rules.ts'), import('/src/features/zone/story/words.ts')]);
      const at = [...blankOf(YARD)].map(Number);
      return wayOut(YARD, blankOf(YARD)).map(({ car, to }) => {
        const by = to - at[car];
        at[car] = to;
        return { name: car === 0 ? 'Жовта машина' : `Машина ${car}`, across: YARD.cars[car].across, by };
      });
    });
    for (const [i, { name, across, by }] of way.entries()) {
      const box = await page.locator(`.zone-yard button[aria-label="${name}"]`).boundingBox();
      const cell = (await page.locator('.zone-yard').evaluate((yard) => yard.clientWidth)) / 6;
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + (across ? by * cell : 0), y + (across ? 0 : by * cell), { steps: 3 });
      if (i === 6) await shot('k6-riddle');
      await page.mouse.up();
      await page.waitForTimeout(220);
    }
    await accepted();
    await go('Біля ківша');
    await photograph('k7-laser');
    await page.waitForTimeout(5500);
    await shot('k8-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('kiv-laser', 0.35);
    await shot('k9-wave');
    await waveReaches('kiv-laser', 1);
    await mode('talk');
    await talkThrough();
    // Ранок закрито: дошка відкривається сама.
    await mode('riddle');
    await settle('k9-board', { wrong: 'Вони ледь знайомі', reply: 'не замішують', right: 'Він закоханий і думає, що цього не видно', other: 'Список з автошколи', proof: 'Портрети місяця' });
    await accepted();
    await caseSays('4/4');
    await page.waitForTimeout(500);
    await shot('k10-next');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(900);
    await shot('k11-arrival');
    await talkThrough();
    await mode('explore');
    await standsAt('square');
    await caseSays('0/4');
  }

  async function walk() {
    await seed({ place: 'pripyat', briefed: ['pripyat'], point: 'square', memories: GRAB });
    await begin();
    await mode('explore');
    await go('Сходи «Енергетика»');
    await photograph('5-poster');
    await page.waitForTimeout(1200);
    await shot('6-poster-print');
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('1/4');

    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('terrace');
    await caseSays('1/4');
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
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await go('Перед колесом');
    await uncover('pri-path', '9-plan');
    await mode('riddle');
    await press('Спитати провідницю');
    await replied('кутки');
    await press('Спитати провідницю');
    await press('Спитати провідницю');
    await replied('Далі сама');
    // Решту веде палець: тим самим рухом, без відриву.
    const cells = await page.evaluate(async () => {
      const [{ onward, blankOf }, { PATH }] = await Promise.all([import('/src/features/zone/story/rules.ts'), import('/src/features/zone/story/words.ts')]);
      return onward(PATH, blankOf(PATH), 99).map(Number);
    });
    const map = await page.locator('.zone-trail').boundingBox();
    const over = (cell) => [map.x + ((cell % 6) + 0.5) * (map.width / 6), map.y + (Math.floor(cell / 6) + 0.5) * (map.height / 6)];
    await page.mouse.move(...over(cells[4]));
    await page.mouse.down();
    for (const [i, cell] of cells.slice(5).entries()) {
      await page.mouse.move(...over(cell));
      if (i === 12) await shot('9-trail');
    }
    await page.mouse.up();
    await accepted();
    await go('Під колесом');
    await photograph('10-bouquet');
    await page.waitForTimeout(5500);
    await shot('11-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('pripyat-bouquet', 0.35);
    await shot('12-wave');
    await waveReaches('pripyat-bouquet', 1);
    await mode('talk');
    await talkThrough();
    // Місто закрито: до останнього кадру веде другий допит.
    await mode('riddle');
    await page.waitForTimeout(400);
    await shot('12-talk');
    const accuse = (name) => tap(`.zone-voices button[aria-label^="${name}"]`);
    await accuse('Гуска');
    await replied('Гуска знову чесна');
    await press('Подивитись ще раз довкола');
    await mode('explore');
    await tap('.zone-case-open');
    await mode('case');
    await tap('.zone-case-back');
    await mode('explore');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await tap('.zone-next-case:has-text("Допит під колесом")');
    await mode('riddle');
    await accuse('Агент К.');
    await press('Агенти вночі сплять');
    await replied('на власні очі');
    await press('У відрі півонії, а не ромашки: ти сама їх знімала');
    await accepted();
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
    await caseSays('4/4');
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
    await caseSays('1/4');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('entry');
    await go('Кухня');
    await page.waitForTimeout(600);
    await shot('q3-kitchen');
    await collect('q4-recipe');
    await caseSays('2/4');
    await go('Передпокій');
  }

  async function dresser() {
    await seed({ place: 'kvartyra', briefed: ['kvartyra'], point: 'entry', memories: [...CITY, 'kva-notice', 'kva-recipe'] });
    await begin();
    await mode('explore');
    await go('Вітальня');
    await page.waitForTimeout(600);
    await shot('q5-living');
    await uncover('kva-note', 'q5-note');
    await mode('riddle');
    await press('Відімкнути');
    await replied('');
    const code = await page.evaluate(() => window.__zone.content.date);
    for (const [i, digit] of [...code].entries()) for (let n = 0; n < Number(digit); n += 1) await tap(`.zone-dials > div:nth-child(${i + 1}) button:first-child`);
    await shot('q5-drawer');
    await press('Відімкнути');
    await accepted();
    await go('Спальня');
    await page.waitForTimeout(600);
    await shot('q6-bedroom');
    await photograph('q7-dresser');
    await page.waitForTimeout(5500);
    await shot('q8-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('kva-dresser', 0.35);
    await shot('q9-wave');
    await waveReaches('kva-dresser', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('4/4');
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
    await caseSays('1/4');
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
    await caseSays('2/4');
  }

  async function mask() {
    await seed({ place: 'lazurnyi', briefed: ['lazurnyi'], point: 'balcony', memories: [...FLAT, 'laz-rules', 'laz-card'], finds: ['pri-path', 'kva-note'], solved: ['pri-talk'] });
    await begin();
    await mode('explore');
    await go('Вхід до зали');
    await go('Під вікнами');
    await go('Скляна стіна');
    await uncover('laz-ticket', 'l4-ticket');
    await mode('riddle');
    await press('Так, це він');
    await replied('не пустила б');
    // Гортає вперед, доки не стане те, що описано; скільки разів — знає сама загадка.
    const turns = await page.evaluate(async () => {
      const { LIKENESS } = await import('/src/features/zone/story/words.ts');
      return LIKENESS.answer.map((value, i) => { const all = LIKENESS.choices[i]; return (all.indexOf(value) - all.indexOf(LIKENESS.start[i]) + all.length) % all.length; });
    });
    for (const [i, part] of ['Чуб', 'Щока', 'Сорочка', 'Руки'].entries()) for (let n = 0; n < turns[i]; n += 1) await press(`${part}: наступне`);
    await press('Так, це він');
    await replied('Щось одне не сходиться');
    for (let n = 0; n < turns[4]; n += 1) await press('Взуття: наступне');
    await shot('l4-likeness');
    await press('Так, це він');
    await accepted();
    await go('Під вікнами');
    await go('Вхід до зали');
    await go('Під балконом');
    await go('Вишка');
    await page.waitForTimeout(600);
    await shot('l5-tower');
    await photograph('l6-mask');
    await page.waitForTimeout(5500);
    await shot('l7-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('laz-mask', 0.35);
    await shot('l8-wave');
    await waveReaches('laz-mask', 1);
    await mode('talk');
    await talkThrough();
    // Фотосесію закрито: друга дошка.
    await mode('riddle');
    await settle('l8-board', { wrong: 'Передумав', reply: 'півоній', right: 'Проспав автобус', other: 'План парку від Д.', proof: 'Квиток на автобус' });
    await accepted();
    await mode('explore');
    await caseSays('4/4');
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
    await caseSays('1/4');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('door');
    await go('Мнемотабло');
    await page.waitForTimeout(600);
    await shot('s3-map');
    await go('Місце начальника зміни');
    await page.waitForTimeout(600);
    await shot('s3-chief');
    await go('Другий пульт');
    await collect('s4-journal');
    await caseSays('2/4');
  }

  async function remote() {
    await seed({ place: 'shchyt', briefed: ['shchyt'], point: 'middle', memories: [...POOL, 'shc-order', 'shc-journal'] });
    await begin();
    await mode('explore');
    await go('Третій пульт');
    await go('Дальній край щита');
    await uncover('shc-folder', 's5-folder');
    await mode('riddle');
    await press('Ввести пароль');
    await replied('порожні місця');
    const password = await page.evaluate(() => window.__zone.content.atoms);
    for (const symbol of ['K', 'S', ...password].slice(0, password.length)) await tap(`.zone-elements button[aria-label^="${symbol},"]`);
    await press('Ввести пароль');
    await replied('Не те слово');
    for (let i = 0; i < password.length; i += 1) await tap('.zone-recipe .is-set >> nth=0');
    for (const symbol of password) await tap(`.zone-elements button[aria-label^="${symbol},"]`);
    await shot('s5-password');
    await press('Ввести пароль');
    await accepted();
    await go('Третій пульт');
    await page.waitForTimeout(600);
    await shot('s5-third');
    await photograph('s6-remote');
    await page.waitForTimeout(5500);
    await shot('s7-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('shc-remote', 0.35);
    await shot('s8-wave');
    await waveReaches('shc-remote', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('4/4');
    await go('Дальній край щита');
    await page.waitForTimeout(600);
    await shot('s9-alive');
  }

  async function corridor() {
    await seed({ place: 'shchyt', briefed: ['shchyt'], point: 'third', memories: BOARD, finds: CARDS.filter((id) => id !== 'noh-agent') });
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
    await caseSays('1/4');
    // Остання з десяти візиток: парі виграно, і бейдж приносять одразу.
    await uncover('noh-agent', 'n2-agent');
    await mode('print');
    await page.waitForTimeout(900);
    await shot('n2-badge');
    await tap('.zone-print .zone-print-done');
    await mode('explore');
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
    await caseSays('2/4');
  }

  async function jar() {
    await seed({ place: 'noha', briefed: ['noha'], point: 'stairs', memories: [...BOARD, 'noh-card', 'noh-recipe'] });
    await begin();
    await mode('explore');
    await go('Під трубами');
    await uncover('noh-half', 'n4-half');
    await mode('explore');
    if (await page.evaluate(() => window.__zone.target()?.id) !== 'noh-cream') throw new Error('слід без загадки мав сам відімкнути прилад');
    await go('Друга колона');
    await go('Перед «ногою»');
    await page.waitForTimeout(600);
    await shot('n5-foot');
    await photograph('n6-cream');
    await page.waitForTimeout(5500);
    await shot('n7-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('noh-cream', 0.35);
    await shot('n8-wave');
    await waveReaches('noh-cream', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('4/4');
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
    await caseSays('1/4');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('plaza');
    await go('Стенд біля машзалу');
    await collect('r4-passport');
    await caseSays('2/4');
  }

  async function perfume() {
    await seed({ place: 'reaktor', briefed: ['reaktor'], point: 'plaza', memories: [...FOOT, 'rea-log', 'rea-passport'] });
    await begin();
    await mode('explore');
    await go('Стенд біля машзалу');
    await uncover('rea-half', 'r4-half');
    await mode('riddle');
    const line = async (names) => { for (const name of names) await press(name); };
    await line(['Великий автобус', 'Трамвай', 'Маршрутка', 'Зупинка', 'Бабусі']);
    await press('Так і було');
    await replied('папір з букета');
    await press('Великий автобус, кадр 1');
    await press('Так і було');
    await replied('порожні місця');
    await line(['Маршрутка, кадр 2', 'Зупинка, кадр 2', 'Бабусі, кадр 2', 'Великий автобус', 'Маршрутка', 'Зупинка', 'Бабусі']);
    await shot('r4-comic');
    await press('Так і було');
    await accepted();
    // Дорога до стіни одна, через пост.
    await go('Пост проб повітря');
    await go('Перед західною стіною');
    await page.waitForTimeout(600);
    await shot('r5-wall');
    await photograph('r6-perfume');
    await page.waitForTimeout(5500);
    await shot('r7-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('rea-perfume', 0.35);
    await shot('r8-wave');
    await waveReaches('rea-perfume', 1);
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await caseSays('4/4');
    await go('Північний ріг');
    await page.waitForTimeout(600);
    await shot('r9-alive');
  }

  /** Палець стирає папір смугами, як людина; кадр має проступити раніше, ніж скінчаться смуги. */
  const rubPaper = async (name) => {
    await page.waitForSelector('.zone-print.is-red', { timeout: 20000 });
    // Картка в'їжджає: зміряти папір раніше — терти повз нього.
    await page.locator('.zone-print-card').evaluate((card) => Promise.all(card.getAnimations().map((a) => a.finished)));
    const box = await page.locator('.zone-paper').boundingBox();
    const done = () => page.evaluate(() => !document.querySelector('.zone-print').classList.contains('is-red'));
    for (let row = 0; row < 12 && !(await done()); row += 1) {
      const y = box.y + box.height * (0.08 + (row % 6) * 0.17), [a, b] = row % 2 ? [0.95, 0.05] : [0.05, 0.95];
      await page.mouse.move(box.x + box.width * a, y);
      await page.mouse.down();
      for (let i = 1; i <= 8; i += 1) await page.mouse.move(box.x + box.width * (a + ((b - a) * i) / 8), y + 6 * Math.sin(i));
      await page.mouse.up();
      if (name && row === 1) await shot(`${name}-half`);
    }
    await page.waitForSelector('.zone-print.is-developed', { timeout: 20000 });
    await page.waitForTimeout(1300);
    if (name) await shot(name);
  };
  const developedIs = async (expected) => {
    const developed = await page.evaluate(() => JSON.parse(localStorage.getItem('zone:progress:v1')).developed);
    if (developed.join() !== expected.join()) throw new Error(`проявлено ${developed}, а мало бути ${expected}`);
  };
  const pick = (label) => page.locator(`.zone-own-pick:has-text("${label}") input`).setInputFiles(OWN);

  async function studio() {
    await seed({ place: 'reaktor', briefed: ['reaktor'], point: 'buttress', memories: VAULT });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('talk');
    await page.waitForTimeout(700);
    await shot('p1-dog');
    await talkThrough();
    await mode('explore');
    await standsAt('salon');
    await collect('p2-order');
    await caseSays('1/4');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('salon');
    await go('Знімальний куток');
    await page.waitForTimeout(600);
    await shot('p3-studio');
    await go('Темна кімната');
    await collect('p4-sheet');
    await caseSays('2/4');
  }

  async function trays() {
    await seed({ place: 'labor', briefed: ['labor'], point: 'enlarger', memories: [...VAULT, 'lab-order', 'lab-sheet'], finds: ['shc-folder', 'noh-half', 'rea-half'] });
    await begin();
    await mode('explore');
    await go('Знімальний куток');
    await uncover('lab-wall', 'p5-wall');
    await mode('riddle');
    for (const number of [2, 7, 9, 12]) await press(`Портрет ${number}`);
    await press('Це вона');
    await replied('Угадано: 3 з 4');
    await press('Портрет 12');
    await press('Це вона');
    await replied('рівно чотири');
    await press('Портрет 11');
    await shot('p5-faces');
    await press('Це вона');
    await accepted();
    await go('Темна кімната');
    await go('Мокрий стіл');
    await page.waitForTimeout(600);
    await shot('p5-trays');
    await photograph('p6-developer');
    await rubPaper('p7-memory');
    await tap('.zone-print .zone-print-done');
    await mode('walk');
    await waveReaches('lab-developer', 0.35);
    await shot('p8-wave');
    await waveReaches('lab-developer', 1);
    await mode('talk');
    await talkThrough();
    // Вечірні справи закрито: третя дошка, а вже за нею плівка.
    await mode('riddle');
    await settle('p9-board', { wrong: 'Переїхали жити в кабінку колеса', reply: 'мити лапи', right: 'Поїхали вдвох, своєю машиною', other: 'Курсова з шафи', proof: 'Стіна портретів' });
    await mode('talk');
    await talkThrough();
    // Дошка сама веде до останнього допиту; відкласти можна й його.
    await mode('riddle');
    await tap('.zone-riddle button:has-text("Подивитись ще раз довкола")');
    await mode('explore');
    await caseSays('4/4');
    await page.waitForTimeout(500);
    await shot('p9-next');
  }

  /** Вечір пройдено, лишилось тільки шукати. */
  const strollingLate = async (place, point, secrets) => {
    await seed({ place, briefed: ['shchyt', 'noha', 'reaktor', 'labor'], point, memories: LAB, developed: ROLL, secrets, finds: [...TRACES, ...CARDS], solved: SOLVED });
    await begin();
    await mode('explore');
  };

  async function night() {
    await strollingLate('shchyt', 'chief', SECRETS.slice(0, 11));
    await snap('shc-robot');
    await film(12, 's7-film');
    await tap('.zone-case-places button:has-text("слоновою ногою")');
    await mode('explore');
    for (const label of ['Під трубами', 'Друга колона', 'Перед «ногою»', 'Збоку від «ноги»']) await go(label);
    await snap('noh-nun');
    // Поки дивимось — обертається й стоїть лицем. Відвернулись — і в проході порожньо.
    await page.waitForTimeout(9000);
    await shot('s8-face');
    await turnTo('({ x: 1.2, y: 1.6, z: 5 })', async () => page.evaluate(() => Math.abs(Math.sin(window.__zone.look.yaw / 2)) > 0.9));
    await page.waitForTimeout(1500);
    await turnTo('({ x: 5.98, y: 1.6, z: -8.1 })', async () => false);
    await page.waitForTimeout(3000);
    await shot('s8-picture');
    await film(13, 's8-film');
  }

  async function atelier() {
    await strollingLate('reaktor', 'cascade', SECRETS.slice(0, 13));
    await snap('rea-smile');
    await film(14, 's9-film');
    await tap('.zone-case-places button:has-text("ательє")');
    await mode('explore');
    await go('Знімальний куток');
    await snap('lab-card');
    // Останній кадр плівки: провідниця кличе на площу.
    await tap('.zone-camera');
    await mode('camera');
    await turnTo("g.secrets.find((s) => s.id === 'lab-duo').at", () => locks("g.secrets.find((s) => s.id === 'lab-duo')"));
    await tap('.zone-camera');
    await mode('print');
    await page.waitForTimeout(3000);
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    for (let i = 0; !(await page.locator('.zone-speech').textContent()).includes('Усі аномалії Зони'); i += 1) {
      if (i > 12) throw new Error('плівка повна, а провідниця мовчить');
      await tap('.zone-speech-next');
      await page.waitForTimeout(80);
    }
    await shot('s10-full');
    await talkThrough();
    await mode('explore');
    await film(16, 's10-film');
  }

  async function last() {
    await seed({ place: 'labor', briefed: ['labor'], point: 'trays', memories: LAB, finds: [...TRACES, ...CARDS], solved: SOLVED.filter((id) => id !== 'lab-talk') });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('riddle');
    const accuse = (name) => tap(`.zone-voices button[aria-label^="${name}"]`);
    await accuse('Гуска');
    await replied('зізналась у півонії');
    await accuse('Робот');
    await replied('ніг нема');
    await page.waitForTimeout(300);
    await shot('p16-suspects');
    await accuse('Бася');
    await press('Від неї пахне ковбасою');
    await replied('Ковбаса не доказ');
    await page.waitForTimeout(300);
    await shot('p16-reason');
    await press('На кожному знайденому папері в кутку відбиток лапи');
    await mode('talk');
    await page.waitForTimeout(500);
    await shot('p17-confession');
    await talkThrough();
    await mode('print');
    await page.waitForTimeout(900);
    await shot('p17-blank');
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    // Допит позаду: велика кнопка тепер веде до кювети.
    await tap('.zone-next-case:has-text("Проявити кадр")');
    await mode('print');
  }

  async function crowd() {
    await seed({ place: 'final', briefed: ['final'], point: 'late', memories: LAB, developed: ROLL, later: true, secrets: SECRETS });
    await begin();
    await mode('explore');
    await go('Перед колесом');
    await turnTo('g.point.facing', async () => (await page.locator('.zone-edge.on').count()) === 0);
    await mode('talk', 150000);
    await says('Глянь, хто прийшов');
    await page.waitForTimeout(400);
    await shot('v13-crowd');
    await talkThrough();
    await mode('print');
  }

  async function rub() {
    await seed({ place: 'labor', briefed: ['labor'], point: 'trays', memories: LAB });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('print');
    await rubPaper('p10-roll');
    await tap('.zone-print .zone-print-done');
    // Другий — кнопкою, без тертя: так його проявить і та, кому важко терти.
    await tap('.zone-print-quiet:has-text("саме")');
    await page.waitForSelector('.zone-print.is-developed', { timeout: 20000 });
    await tap('.zone-print .zone-print-done');
    await developedIs(ROLL.slice(0, 2));
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await tap('.zone-next-case');
    await mode('print');
    await rubPaper();
    await tap('.zone-print .zone-print-done');
    await page.waitForSelector('.zone-own:visible', { timeout: 20000 });
    await page.waitForTimeout(500);
    await shot('p11-own');
    await pick('Камера');
    await rubPaper('p12-own');
    await developedIs([...ROLL, 'own-frame']);
    await tap('.zone-print-quiet:has-text("Інший")');
    await pick('З галереї');
    await rubPaper();
    // Перезавантаження: кадр лишився в телефоні, тож темна кімната вже веде на площу.
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await developedIs([...ROLL, 'own-frame']);
    if (!(await page.evaluate(() => window.__zone.ownUrl))) throw new Error('її кадр не пережив перезавантаження');
    await shot('p13-square');
    await tap('.zone-next-case');
    await mode('talk');
    await standsAt('evening');
    await page.waitForTimeout(900);
    await shot('p14-evening');
  }

  /** Її кадр замість вицвілого портрета, і лише тоді площа. */
  async function own() {
    await seed({ place: 'labor', briefed: ['labor'], point: 'trays', memories: LAB, developed: ROLL, finds: ['dyt-portraits'] });
    await begin();
    await mode('explore');
    await tap('.zone-next-case');
    await mode('print');
    await pick('З галереї');
    await rubPaper();
    await tap('.zone-print .zone-print-done');
    await says('Портрет місяця');
    await page.waitForTimeout(500);
    await shot('p15-portrait');
    await talkThrough();
    await page.waitForFunction(() => window.__zone?.place.id === 'final', null, { timeout: 45000 });
  }

  async function evening() {
    // Свій кадр вона відклала: на площі для нього висить чистий папір.
    await seed({ place: 'final', briefed: ['final'], point: 'evening', memories: LAB, developed: ROLL, later: true });
    await begin();
    await mode('explore');
    await page.waitForTimeout(3000);
    await shot('v1-park');
    await go('Перші кадри');
    await page.waitForTimeout(3000);
    await shot('v2-early');
    // Погляд сам не повертається: до кадрів кличе стрілка збоку.
    await page.waitForSelector('.zone-edge.on', { timeout: 5000 });
    await turnTo('g.point.facing', async () => {
      const box = await page.locator('.zone-frame >> nth=2').boundingBox({ timeout: 300 }).catch(() => null);
      return box !== null && box.x > 0 && box.x + box.width < 393;
    });
    if (await page.locator('.zone-edge.on').count()) throw new Error('кадри видно, а стрілка ще кличе');
    await tap('.zone-frame >> nth=2');
    await mode('print');
    await page.waitForTimeout(400);
    await shot('v3-frame');
    await tap('.zone-print .zone-print-done');
    await mode('explore');
    await go('Останні кадри');
    await page.waitForTimeout(3000);
    await shot('v4-late');
    // Кнопки стоять у тому порядку, в якому кадри з'являлись на екрані, тож свій шукаємо за назвою.
    const own = '.zone-frame[aria-label="Кадр: Місце для твого кадру"]';
    await turnTo("g.location.framesAt('late').at(-1).corners[0]", async () => {
      const box = await page.locator(own).boundingBox({ timeout: 300 }).catch(() => null);
      return box !== null && box.x > 0 && box.x + box.width < 393;
    });
    await tap(own);
    await mode('print');
    await pick('З галереї');
    await rubPaper('v5-own');
    await tap('.zone-print .zone-print-done');
    await mode('explore');
    await page.waitForTimeout(2500);
    await shot('v6-hung');
  }

  async function letter() {
    await seed({ place: 'final', briefed: ['final'], point: 'late', memories: LAB, developed: ROLL, later: true });
    await begin();
    await mode('explore');
    await go('Перед колесом');
    // Погляд лишився вбік від колеса: воно чекає, а кличе стрілка.
    await page.waitForSelector('.zone-edge.on', { timeout: 5000 });
    await page.waitForTimeout(2500);
    if (await page.evaluate(() => window.__zone.location.glow()) === 1) throw new Error('колесо розгорілось за спиною');
    await shot('v7-aside');
    await turnTo('g.point.facing', async () => (await page.locator('.zone-edge.on').count()) === 0);
    await page.waitForTimeout(2500);
    await shot('v7-wheel');
    // Бася чекає, доки колесо розгориться; час гри тут іде повільніше за справжній.
    await mode('talk', 150000);
    await says('Зона не завмерла');
    await shot('v8-before');
    await talkThrough();
    await mode('print');
    await page.waitForTimeout(700);
    await shot('v8-ticket');
    await tap('.zone-print .zone-print-done');
    await mode('talk');
    await talkThrough();
    await mode('letter');
    await page.waitForTimeout(700);
    await shot('v9-letter');
    // Лист довший за екран, і гортається він пальцем.
    await page.locator('.zone-formula').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot('v10-formula');
    await tap('.zone-letter .zone-print-done');
    await mode('closing');
    await page.waitForTimeout(2500);
    await shot('v11-closing');
    await tap('.zone-closing-look');
    await says('Ну, йди');
    await page.waitForTimeout(1200);
    await shot('v12-farewell');
    await talkThrough();
    // Картка справжньої провідниці; торкнись її самої — і картка вернеться.
    await mode('print');
    await page.waitForTimeout(900);
    await shot('v12-guide');
    await tap('.zone-print .zone-print-done');
    await mode('explore');
    await page.waitForTimeout(500);
    await shot('v12-free');
    await page.reload();
    await mode('title');
    await tap('.zone-start');
    await mode('explore');
    await standsAt('glow');
    await tap('.zone-next-case');
    await mode('letter');
    await tap('.zone-letter .zone-print-done');
    await mode('explore');
  }

  /** Сховище на час перевірки: те саме питання й та сама відповідь, що в `functions/zone`. */
  const KEYS = { morning: 'm'.repeat(22), session: 's'.repeat(22) };
  async function vault(target, state) {
    const bytes = readFileSync(OWN);
    await target.route('https://vault.test/**', async (route) => {
      if (state.offline) return route.abort('internetdisconnected');
      if (route.request().url().includes('/photo/')) {
        state.photos += 1;
        return route.fulfill({ body: bytes, contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' } });
      }
      const { action, keys, progress } = JSON.parse(route.request().postData());
      const passes = keys.map((key) => (key === KEYS.morning ? 1 : key === KEYS.session ? 2 : 0));
      const json = (body, status = 200) => route.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*' } });
      if (!passes.some(Boolean)) return json({ error: 'no_pass' }, 401);
      const stage = Math.max(...passes, state.desk);
      if (action === 'stage') return json({ stage });
      if (action === 'keep') { state.progress = progress; return json({ ok: true }); }
      const ids = ['dyt-kit', 'lis-cream', 'kiv-laser', ...(stage > 1 ? ['pripyat-bouquet'] : [])];
      return json({ stage, passes, owner: false, letter: null, progress: state.progress, frames: ids.map((id) => ({ id, caption: `Слова ${id}`, path: `${id}/1.webp`, url: `https://vault.test/photo/${id}` })) });
    });
    return state;
  }
  const withPass = (key) => `${url.replace('demo&', '')}${key ? `#k=${key}` : ''}`;
  const says = (words, selector = '.zone-speech-text') => page.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [selector, words], { timeout: 45000 });
  const refused = () => { for (let i = errors.length - 1; i >= 0; i -= 1) if (/401|INTERNET_DISCONNECTED/.test(errors[i])) errors.splice(i, 1); };

  async function phone() {
    await vault(page.context(), { desk: 0, progress: null, photos: 0, offline: false });
    await page.goto(url.replace('demo&', 'check=noha,final&'));
    await page.evaluate(() => localStorage.setItem('zone:progress:v1', '{"version":1,"met":true}'));
    await page.locator('.check-go').tap();
    await page.waitForSelector('.check-result, .check-card h1:has-text("зупинилась")', { timeout: 120000 });
    refused();
    await page.screenshot({ path: `${OUT}/play-x1-phone.png` });
    const said = await page.locator('.check-card').innerText();
    if (await page.locator('.check-result tr').count() !== 3) throw new Error(`перевірка телефона: ${said}`);
    for (const words of ['Пам’ять прогресу: так', 'Пам’ять фото: так', 'Сховище: так', ': 0 форм, 0 фактур']) if (!said.includes(words)) throw new Error(`нема «${words}»: ${said}`);
    const left = await page.evaluate(() => [localStorage.getItem('zone:progress:v1'), localStorage.getItem('zone:check:v1')]);
    if (left[0] !== '{"version":1,"met":true}' || left[1] !== null) throw new Error(`перевірка лишила слід: ${left}`);
    console.log('✓ x1-phone');
  }

  async function door() {
    const state = await vault(page.context(), { desk: 0, progress: null, photos: 0, offline: false });
    await page.goto(withPass(''));
    await says('Вхід за перепусткою', '.zone-fatal');
    await page.screenshot({ path: `${OUT}/play-w1-door.png` });
    await page.goto(withPass('x'.repeat(22)));
    await says('Вхід за перепусткою', '.zone-fatal');
    refused();
    await page.goto(withPass(KEYS.morning));
    await mode('title');
    await shot('w2-morning');
    if (state.photos !== 3) throw new Error(`фото привезено ${state.photos}, а відкрито три`);
    await tap('.zone-start');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await page.waitForFunction(() => window.__zone.progress.met);
    for (let i = 0; i < 40 && !state.progress?.met; i += 1) await page.waitForTimeout(250);
    if (state.progress?.place !== 'dytiatky') throw new Error('копія прогресу не доїхала');
    await tap('.zone-case-open');
    await mode('case');
    const sealed = await page.locator('.zone-case-places .is-sealed').count();
    if (sealed !== 9) throw new Error(`зачинених справ ${sealed}, а мало бути дев'ять`);
    // Код відкрили іншим браузером: на диску порожньо, а дорога продовжується.
    state.progress = { ...state.progress, place: 'lis', briefed: ['dytiatky', 'lis'], memories: GATE, point: null };
    const other = await browser.newContext({ viewport: { width: 393, height: 740 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await vault(other, state);
    const second = await other.newPage();
    await second.goto(withPass(KEYS.morning));
    await second.waitForFunction(() => window.__zone?.place.id === 'lis', null, { timeout: 45000 });
    console.log('✓ w3-second-phone');
  }

  async function news() {
    const state = await vault(page.context(), { desk: 0, progress: null, photos: 0, offline: false });
    await page.addInitScript((memories) => {
      if (localStorage.getItem('zone:progress:v1') === null) localStorage.setItem('zone:progress:v1', JSON.stringify({ version: 1, met: true, place: 'kivsh', briefed: ['dytiatky', 'lis', 'kivsh'], point: null, memories, sound: false }));
    }, GRAB);
    await page.goto(withPass(KEYS.morning));
    await tap('.zone-start');
    await mode('explore');
    await says('Чи є новини?', '.zone-next-case');
    await tap('.zone-next-case');
    await says('Ще тихо');
    await shot('w4-quiet');
    // Зв'язок зник: гра відкривається з того, що вже привезла, і чесно каже про новини.
    state.offline = true;
    const brought = state.photos;
    await page.reload();
    await tap('.zone-start');
    await mode('explore');
    await tap('.zone-next-case');
    await says('Зв’язок заблукав');
    await tap('.zone-reprint');
    await mode('print');
    await page.waitForFunction(() => document.querySelector('.zone-print-photo').src.startsWith('blob:') && document.querySelector('.zone-print-photo').naturalWidth > 0);
    await page.waitForTimeout(500);
    await shot('w5-offline-photo');
    await tap('.zone-print .zone-print-done');
    await mode('explore');
    state.offline = false;
    refused();
    if (state.photos !== brought) throw new Error('фото вантажилось удруге');
    // Етап відкрили з пульта: гра помічає сама або на запит.
    state.desk = 2;
    await tap('.zone-next-case');
    await says('Прип’яті', '.zone-next-case');
    await shot('w6-opened');
    // Інша вкладка пішла далі: повернувшись, ця перечитує, а не пише старе.
    state.desk = 0;
    await page.evaluate(() => {
      const later = JSON.parse(localStorage.getItem('zone:progress:v1'));
      localStorage.setItem('zone:progress:v1', JSON.stringify({ ...later, place: 'lis' }));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(() => window.__zone?.place.id === 'lis', null, { timeout: 45000 });
    await page.evaluate((key) => { window.location.hash = `k=${key}`; }, KEYS.session);
    await page.waitForFunction(() => window.__zone?.place.id === 'pripyat', null, { timeout: 45000 });
    await page.reload();
    await mode('title');
    if (await page.evaluate(() => window.__zone.place.id) !== 'pripyat') throw new Error('перезавантаження на титулі загубило новий код');
    await shot('w7-session');
    // А коли вже зайшли, той самий код більше нікуди не веде: гра стоїть там, де її лишили.
    await tap('.zone-start');
    await mode('talk');
    await talkThrough();
    await mode('explore');
    await page.evaluate(() => {
      const now = JSON.parse(localStorage.getItem('zone:progress:v1'));
      localStorage.setItem('zone:progress:v1', JSON.stringify({ ...now, place: 'kivsh' }));
    });
    await page.reload();
    await mode('title');
    if (await page.evaluate(() => window.__zone.place.id) !== 'kivsh') throw new Error('старий код повів удруге');
    console.log('✓ w8-landed-once');
  }

  try {
    await { gate, kit, forest, cream, secrets, streets, indoors, dry, yard, claw, walk, photo, flat, dresser, pool, mask, board, remote, corridor, jar, arch, perfume, studio, trays, night, atelier, last, crowd, rub, own, evening, letter, door, news, phone }[part]();
    if (errors.length === 0) console.log(`Частину «${part}» пройдено.`);
  } catch (error) {
    errors.push(`${part}: ${error.message}`, server.log());
    // Завислу сторінку знімок не дочекається: справжня причина має лишитись видною.
    await page.screenshot({ path: `${OUT}/play-failed-${part}.png`, timeout: 8000 }).catch(() => errors.push(`${part}: і кадру з місця збою нема`));
  } finally {
    await browser.close();
  }
  return errors;
}

// Рендер кожної частини займає ядро; одне лишаємо серверу й самому сценарію.
const LANES = Math.max(1, Math.min(3, availableParallelism() - 1));
const errors = [];
const queue = [...PARTS];
await Promise.all(Array.from({ length: LANES }, async () => {
  for (let part = queue.shift(); part; part = queue.shift()) errors.push(...(await play(part)));
}));
if (errors.length > 0) {
  console.error('✗ проходження зламалось:\n' + errors.join('\n'));
  process.exit(1);
}
process.exit(0);
