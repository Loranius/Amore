// Перевірка телефона: `zone.html?check`. Сама проїжджає всі місця на найвищій
// якості, міряє й показує один екран, який власник фотографує й надсилає.
// Прогресу гри не чіпає, перепустки не питає, фото й слова — заглушки.
import '../ui/check.css';
import { CASES } from '../content/cases';
import * as disk from '../content/disk';
import { Refused, send } from '../content/server';
import { placeholders } from '../content/source';
import { lensOn } from '../core/lens';
import { aim, createLook } from '../core/look';
import { FULL_PACE, watchPace } from '../core/pace';
import { browserStore } from '../core/save';
import { FINALE, PLACES, type Place } from '../locations';
import type { Viewpoint, ZoneLocation } from '../locations/types';
import { Engine, type View } from '../render/engine';
import { button, element, relabel } from '../ui/dom';
import { asText, fpsOf, median, STOP, verdict, type CheckResult, type PlaceMeasure, type Trouble } from './report';

const NOTE_KEY = 'zone:check:v1';
/** Перші кадри після в'їзду ще доганяють збірку. */
const SETTLE_FRAMES = 20;
const LOOK_MS = 2000;
const COST_FRAMES = 9;

type Scene = 'plain' | 'lens' | 'wave';

const later = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/** Малює, доки `draw` не скаже «досить», і віддає проміжки між кадрами. */
function film(draw: (elapsed: number, dt: number) => boolean): Promise<readonly number[]> {
  return new Promise((resolve) => {
    const gaps: number[] = [];
    let start: number | null = null, last = 0;
    const step = (now: number) => {
      if (start === null) start = now;
      else gaps.push(now - last);
      const dt = Math.min(0.06, start === now ? 0.016 : (now - last) / 1000);
      last = now;
      if (draw(now - start, dt)) requestAnimationFrame(step);
      else resolve(gaps);
    };
    requestAnimationFrame(step);
  });
}

/** Одне місце: в'їхали, роззирнулись з усіх точок, підняли фотоапарат, пустили хвилю. */
async function visit(engine: Engine, place: Place, onLoad: (share: number) => void): Promise<PlaceMeasure> {
  const { clientWidth: width, clientHeight: height } = engine.canvas;
  engine.leave();
  const began = performance.now();
  const location: ZoneLocation = engine.enter(await place.load(onLoad));
  const load = (performance.now() - began) / 1000;
  if (location.hang) {
    const { memories, roll } = placeholders();
    await location.hang([...memories.values(), ...roll].map(({ id, photo }) => ({ id, photo })));
  }
  const lens = lensOn(width, height);
  const prize = location.targets.findIndex(({ kind }) => kind === 'artefact');
  const zone = engine.materials.uniforms.uZones.value[prize];
  let time = 0, sat: Viewpoint | null = null;
  const show = (scene: Scene, share: number, dt: number): View => {
    const { points } = location;
    const spot = Math.min(points.length - 1, Math.floor(share * points.length));
    const point = points[spot]!;
    if (point !== sat) {
      sat = point;
      location.guideTo(point.post ?? point.facing, true);
      location.arrive?.(point.id);
    }
    time += dt;
    const target = location.targets[prize];
    const life = scene === 'wave' ? share : 0;
    if (target && zone) zone.set(target.origin.x, target.origin.y, target.origin.z, life * target.spread);
    engine.materials.uniforms.uStir.value[Math.max(0, prize)] = scene === 'wave' ? 1 : 0;
    const facing = aim(point.at, point.facing);
    // На кожній точці погляд обходить повне коло: найважчий бік не сховається.
    const look = createLook(facing.yaw + (share * points.length - spot) * Math.PI * 2, facing.pitch);
    location.update({ time, dt, eye: point.at, yaw: look.yaw, life: new Map(target ? [[target.id, life]] : []) });
    const view = { eye: point.at, look, lens: scene === 'lens' ? lens : null, dim: scene === 'lens' ? 1 : 0 };
    engine.render(view, time);
    return view;
  };
  const measure = async (scene: Scene): Promise<readonly number[]> => {
    let warm = SETTLE_FRAMES;
    await film((_, dt) => { show(scene, 0, dt); warm -= 1; return warm > 0; });
    return film((elapsed, dt) => { show(scene, Math.min(0.999, elapsed / LOOK_MS), dt); return elapsed < LOOK_MS; });
  };
  const plain = await measure('plain'), raised = await measure('lens');
  // Скільки кадр коштує сам по собі: чекаємо, доки відеокарта домалює, а не на екран.
  const cost: number[] = [];
  for (let i = 0; i < COST_FRAMES; i += 1) {
    const start = performance.now();
    show('lens', i / COST_FRAMES, 0.016);
    engine.finish();
    cost.push(performance.now() - start);
  }
  const wave = prize < 0 ? null : (location.awaken(location.targets[prize]!.id), await measure('wave'));
  return {
    name: CASES[place.id].place,
    plain: fpsOf(plain), lens: fpsOf(raised), wave: wave && fpsOf(wave),
    cost: median(cost), hitch: Math.max(...plain, ...raised, ...(wave ?? [])), load,
  };
}

/** Кожна частина телефона, на яку гра спирається: працює чи ні. */
async function parts(sound: AudioContext | null): Promise<readonly Trouble[]> {
  const store = browserStore();
  const written = await disk.keepBlob('check', new Blob(['ok'], { type: 'text/plain' }));
  const back = written && (await (await disk.readBlob('check'))?.text()) === 'ok';
  await disk.forget(['check']);
  const began = performance.now();
  let server: Trouble;
  try {
    // Навмисно чужа перепустка: відмова й означає, що сховище на зв'язку.
    await send({ action: 'stage', keys: ['check'.padEnd(22, '-')] });
    server = { what: 'Сховище', ok: true };
  } catch (error) {
    server = { what: 'Сховище', ok: error instanceof Refused, note: error instanceof Refused ? `${Math.round(performance.now() - began)} мс` : 'нема зв’язку' };
  }
  return [
    { what: 'Пам’ять прогресу', ok: store !== null },
    { what: 'Пам’ять фото', ok: back },
    { what: 'Звук', ok: sound?.state === 'running' && sound.currentTime > 0, note: sound?.state ?? 'нема' },
    server,
  ];
}

function describe(engine: Engine): readonly string[] {
  const probe = element('i', 'check-insets');
  document.body.append(probe);
  const { paddingTop, paddingBottom } = getComputedStyle(probe);
  probe.remove();
  const browser = /(CriOS|FxiOS|Version|Chrome)\/([\d.]+)/.exec(navigator.userAgent);
  const name = { CriOS: 'Chrome', FxiOS: 'Firefox', Version: 'Safari', Chrome: 'Chrome' }[browser?.[1] ?? ''] ?? 'Браузер';
  const { geometries, textures } = engine.memory;
  return [
    `${name} ${browser?.[2] ?? '?'}, екран ${window.innerWidth}×${window.innerHeight} ×${window.devicePixelRatio}, поля ${parseInt(paddingTop, 10)}/${parseInt(paddingBottom, 10)}`,
    `Після всіх місць у пам’яті: ${geometries} форм, ${textures} фактур`,
  ];
}

export function openCheck(host: HTMLElement): void {
  const note = readNote();
  const intro = element('section', 'check-card');
  intro.append(
    element('h1', '', 'Перевірка телефона'),
    element('p', '', 'Близько двох хвилин. Гра сама проїде всі місця й зміряє кадри. Не згортай вкладку й не гаси екран.'),
    element('p', '', 'Якщо батарейка вгорі екрана жовта, спершу вимкни економію заряду: Параметри, Акумулятор.'),
    ...(note ? [element('p', 'check-bad', `Минулого разу сторінка закрилась на місці «${note}». Якщо не ти її закривав, то їй забракло пам’яті.`)] : []),
    button('check-go', 'Почати', 'Почати', () => {
      intro.remove();
      void run(host);
    }),
  );
  host.replaceChildren(intro);
}

const readNote = (): string | null => browserStore()?.getItem(NOTE_KEY) ?? null;

async function run(host: HTMLElement): Promise<void> {
  // Обидва — просто з дотику: інакше Safari не дасть ні звуку, ні світла екрана.
  const sound = typeof AudioContext === 'undefined' ? null : new AudioContext();
  void sound?.resume().catch(() => undefined);
  // У режимі економії Safari тут відмовляє; тоді екран тримає лише власник.
  const light = await navigator.wakeLock?.request('screen').catch(() => null);
  const store = browserStore();
  const canvas = element('canvas', 'zone-canvas');
  const status = element('p', 'check-status', 'Слухаю ритм телефона…');
  host.replaceChildren(canvas, status);
  let hidden = false, lost = false;
  const away = () => { if (document.hidden) hidden = true; };
  document.addEventListener('visibilitychange', away);
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); lost = true; });
  try {
    const rhythm = watchPace();
    await later(1200);
    const pace = rhythm.stop();
    const engine = new Engine({ canvas, level: 0, lockLevel: true });
    engine.resize(host.clientWidth, host.clientHeight);
    const places: PlaceMeasure[] = [];
    // `?check=lis,final` — лише ці місця: так перевіряють саму перевірку.
    const only = new URLSearchParams(window.location.search).get('check');
    const route = [...PLACES, FINALE].filter(({ id }) => !only || only.split(',').includes(id));
    for (const [i, place] of route.entries()) {
      const { place: name } = CASES[place.id];
      status.textContent = `${i + 1} з ${route.length} · ${name}`;
      store?.setItem(NOTE_KEY, name);
      places.push(await visit(engine, place, () => undefined));
      if (lost) throw new Error(`відеокарта відмовила на місці «${name}»`);
      if (hidden) throw new Error('екран гас або вкладку згортали');
    }
    engine.leave();
    const result: CheckResult = { pace, places, parts: await parts(sound) };
    showResult(host, result, describe(engine));
    engine.dispose();
  } catch (error) {
    console.error('[zone] перевірка стала', error);
    const card = element('section', 'check-card');
    card.append(
      element('h1', '', 'Перевірка зупинилась'),
      element('p', '', `${error instanceof Error ? error.message : String(error)} (${status.textContent})`),
      button('check-go', 'Ще раз', 'Ще раз', () => window.location.reload()),
    );
    host.replaceChildren(card);
  } finally {
    store?.removeItem(NOTE_KEY);
    document.removeEventListener('visibilitychange', away);
    void light?.release().catch(() => undefined);
    void sound?.close().catch(() => undefined);
  }
}

function showResult(host: HTMLElement, result: CheckResult, about: readonly string[]): void {
  const { good, title, advice } = verdict(result);
  const card = element('section', `check-card check-result${good ? ' is-good' : ''}`);
  const table = element('table', '');
  const row = (cells: readonly string[], tag: 'td' | 'th', slow = false) => {
    const line = table.insertRow();
    line.className = slow ? 'is-slow' : '';
    for (const cell of cells) line.append(element(tag, '', cell));
  };
  row(['', 'пішки', 'фото', 'хвиля', 'мс', 'стоп'], 'th');
  const enough = result.pace > FULL_PACE ? 27 : 54;
  for (const p of result.places) row([p.name, `${p.plain}`, `${p.lens}`, p.wave === null ? '–' : `${p.wave}`, p.cost.toFixed(1), `${Math.round(p.hitch)}`], 'td', Math.min(p.plain, p.lens, p.wave ?? 999) < enough || p.hitch > STOP);
  const copy = button('check-go', 'Скопіювати', 'Скопіювати', () => {
    navigator.clipboard.writeText(asText(result, about)).then(() => relabel(copy, 'Скопійовано'), () => relabel(copy, 'Не вийшло, зроби знімок екрана'));
  });
  card.append(
    element('h1', '', title), element('p', '', advice), table,
    element('p', 'check-parts', [
      result.parts.map(({ what, ok, note }) => `${what}: ${ok ? 'так' : 'ні'}${note ? ` (${note})` : ''}`).join(' · '),
      `Найдовша зупинка ${Math.round(Math.max(...result.places.map(({ hitch }) => hitch)))} мс, найдовше завантаження ${Math.max(...result.places.map(({ load }) => load)).toFixed(1)} с`,
      ...about,
    ].join('<br>')),
    copy,
  );
  host.replaceChildren(card);
}
