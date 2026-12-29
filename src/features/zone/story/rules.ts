// Правила розслідування: у якому порядку відкривається місце й чи сходиться
// відгадка. Чисті функції — ні сцени, ні слів.
import { isClosed, type Stop } from '../core/journey';
import type { Progress } from '../core/save';

export interface Order {
  readonly kind: 'order';
  /** Як лежать спершу. */
  readonly start: readonly string[];
  readonly answer: readonly string[];
}

/** Рецепт: баночки по черзі, кожна один раз; решта на полиці зайві. */
export interface Recipe {
  readonly kind: 'recipe';
  readonly jars: readonly string[];
  readonly answer: readonly string[];
}

export interface Car {
  /** Уздовж ряду чи вздовж стовпчика. */
  readonly across: boolean;
  /** Котрий ряд або стовпчик. */
  readonly line: number;
  readonly length: 2 | 3;
  readonly from: number;
}

/** Майданчик: авто їздять лише вперед і назад, перше має доїхати до правого краю. */
export interface Park {
  readonly kind: 'park';
  readonly size: number;
  readonly cars: readonly Car[];
}

/** Доріжка парком: одним рухом крізь усі вільні клітинки, жодної двічі. */
export interface Trail {
  readonly kind: 'trail';
  readonly width: number;
  readonly height: number;
  /** Клітинки рахують рядами згори, зліва направо. */
  readonly trees: readonly number[];
  readonly from: number;
  readonly to: number;
}

/** Стрілки: котра була година насправді. */
export interface Clock {
  readonly kind: 'clock';
  readonly start: string;
  readonly answer: string;
}

export interface Lock {
  readonly kind: 'lock';
  readonly answer: string;
}

/** Пароль з хімічних елементів: кожен один раз. */
export interface Atoms {
  readonly kind: 'atoms';
  readonly shelf: readonly string[];
  readonly answer: readonly string[];
}

export interface Leg {
  readonly name: string;
  readonly minutes: number;
  readonly times: readonly string[];
}

/** Дорога з пересадками: устигнути на кожну, бути до `by`, а виїхати якнайпізніше. */
export interface Timetable {
  readonly kind: 'timetable';
  readonly legs: readonly Leg[];
  readonly by: string;
  readonly answer: readonly string[];
}

/** Позначити серед `count` портретів усі потрібні. */
export interface Pick {
  readonly kind: 'pick';
  readonly count: number;
  readonly answer: readonly number[];
}

/** Версія: на кожне питання — висновок і папір, який його доводить. */
export interface Board {
  readonly kind: 'board';
  readonly theses: readonly { readonly options: readonly string[]; readonly answer: string; readonly proof: string }[];
  readonly proofs: readonly string[];
}

export type Riddle = Order | Recipe | Park | Trail | Clock | Lock | Atoms | Timetable | Pick | Board;

/** Що викладено на стіл: порядок, баночки, де стоять авто, пройдені клітинки, час, цифри, символи, відправлення, номери портретів або пари «висновок, доказ». */
export type Attempt = readonly string[];

export const NOTHING = '';

export function blankOf(riddle: Riddle): Attempt {
  switch (riddle.kind) {
    case 'order': return riddle.start;
    case 'recipe':
    case 'atoms':
    case 'timetable': return riddle.answer.map(() => NOTHING);
    case 'pick': return [];
    case 'park': return riddle.cars.map(({ from }) => String(from));
    case 'trail': return [String(riddle.from)];
    case 'clock': return [riddle.start];
    case 'lock': return [...riddle.answer].map(() => '0');
    case 'board': return riddle.theses.flatMap(() => [NOTHING, NOTHING]);
  }
}

/** Те, що пересувають руками, відповіді не має: важить лише кінець. */
export function answerOf(riddle: Exclude<Riddle, Park | Trail>): Attempt {
  switch (riddle.kind) {
    case 'order':
    case 'recipe':
    case 'atoms':
    case 'timetable': return riddle.answer;
    case 'pick': return riddle.answer.map(String);
    case 'clock': return [riddle.answer];
    case 'lock': return [...riddle.answer];
    case 'board': return riddle.theses.flatMap(({ answer, proof }) => [answer, proof]);
  }
}

export const isSolved = (riddle: Riddle, attempt: Attempt): boolean =>
  riddle.kind === 'park' ? isOut(riddle, attempt)
    : riddle.kind === 'trail' ? isWalked(riddle, attempt)
    : riddle.kind === 'pick' && attempt.length !== riddle.answer.length ? false
    : answerOf(riddle).every((value, i) => value === attempt[i]);

/** Чи є що перевіряти: версію з порожніми місцями висувати рано. */
export const isWhole = (attempt: Attempt): boolean => attempt.every((value) => value !== NOTHING);

/** Перше питання дошки, де щось не тримається; −1 — усе сходиться. */
export const weakThesis = (board: Board, attempt: Attempt): number =>
  board.theses.findIndex(({ answer, proof }, i) => attempt[i * 2] !== answer || attempt[i * 2 + 1] !== proof);

export function swapped(attempt: Attempt, a: number, b: number): Attempt {
  const next = [...attempt];
  [next[a], next[b]] = [attempt[b]!, attempt[a]!];
  return next;
}

/** Що винюхала провідниця: скільки баночок на місці й скільки потрібних, але не там. */
export interface Sniff {
  readonly placed: number;
  readonly astray: number;
}

export function sniff({ answer }: Recipe, attempt: Attempt): Sniff {
  const placed = answer.filter((jar, i) => attempt[i] === jar).length;
  return { placed, astray: answer.filter((jar) => attempt.includes(jar)).length - placed };
}

// ── Майданчик ─────────────────────────────────────────────

const isOut = ({ size, cars }: Park, attempt: Attempt): boolean => Number(attempt[0]) + cars[0]!.length === size;

/** Між якими місцями авто може проїхати, нікого не зачепивши. */
export function roomFor(park: Park, attempt: Attempt, index: number): { readonly from: number; readonly to: number } {
  const taken = new Set<number>();
  park.cars.forEach(({ across, line, length }, i) => {
    if (i === index) return;
    for (let k = 0; k < length; k += 1) {
      const along = Number(attempt[i]) + k;
      taken.add(across ? line * park.size + along : along * park.size + line);
    }
  });
  const { across, line, length } = park.cars[index]!;
  const free = (along: number) => along >= 0 && along < park.size && !taken.has(across ? line * park.size + along : along * park.size + line);
  let from = Number(attempt[index]), to = from;
  while (free(from - 1)) from -= 1;
  while (free(to + length)) to += 1;
  return { from, to };
}

export interface Drive {
  readonly car: number;
  readonly to: number;
}

/** Найкоротша дорога до виїзду звідси, хід за ходом (пошук ушир). Один хід — одне авто на будь-яку відстань. */
export function wayOut(park: Park, start: Attempt): readonly Drive[] | null {
  const cameFrom = new Map<string, { readonly before: string; readonly drive: Drive } | null>([[start.join(), null]]);
  let edge: Attempt[] = [start];
  while (edge.length > 0) {
    const next: Attempt[] = [];
    for (const here of edge) {
      if (isOut(park, here)) {
        const way: Drive[] = [];
        for (let step = cameFrom.get(here.join()); step; step = cameFrom.get(step.before)) way.unshift(step.drive);
        return way;
      }
      park.cars.forEach((_, car) => {
        const { from, to } = roomFor(park, here, car);
        for (let place = from; place <= to; place += 1) {
          const moved = here.map((old, i) => (i === car ? String(place) : old));
          if (cameFrom.has(moved.join())) continue;
          cameFrom.set(moved.join(), { before: here.join(), drive: { car, to: place } });
          next.push(moved);
        }
      });
    }
    edge = next;
  }
  return null;
}

// ── Доріжка ───────────────────────────────────────────────

const roomOn = ({ width, height, trees }: Trail): number => width * height - trees.length;
const isWalked = (trail: Trail, attempt: Attempt): boolean => attempt.length === roomOn(trail) && Number(attempt.at(-1)) === trail.to;
export const leftOn = (trail: Trail, attempt: Attempt): number => roomOn(trail) - attempt.length;

const around = ({ width, height, trees }: Trail, cell: number): readonly number[] => {
  const x = cell % width;
  return [x > 0 ? cell - 1 : -1, x < width - 1 ? cell + 1 : -1, cell - width, cell + width]
    .filter((one) => one >= 0 && one < width * height && !trees.includes(one));
};

/** Палець торкнувся клітинки: далі, назад по власному сліду, або нічого. Швидкий палець перескакує, тож прямою йде сам. */
export function stepTo(trail: Trail, attempt: Attempt, cell: number): Attempt {
  const been = attempt.indexOf(String(cell));
  if (been >= 0) return attempt.slice(0, been + 1);
  const last = Number(attempt.at(-1));
  const across = Math.floor(last / trail.width) === Math.floor(cell / trail.width);
  if (last === trail.to || (!across && (cell - last) % trail.width !== 0)) return attempt;
  const by = Math.sign(cell - last) * (across ? 1 : trail.width);
  const path = [...attempt];
  for (let at = last + by; ; at += by) {
    if (trail.trees.includes(at) || path.includes(String(at)) || (at === trail.to && at !== cell)) return attempt;
    path.push(String(at));
    if (at === cell) return path;
  }
}

/** Решта дороги звідси, якщо звідси ще можна дійти. */
function restOf(trail: Trail, attempt: Attempt): readonly number[] | null {
  const all = roomOn(trail);
  const path = attempt.map(Number);
  const been = new Set(path);
  /** Чи всі непройдені ще тримаються купи: інакше далі нема куди. */
  const whole = (from: number): boolean => {
    const queue = [from], seen = new Set(queue);
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      for (const next of around(trail, at)) if (!been.has(next) && !seen.has(next)) { seen.add(next); queue.push(next); }
    }
    return seen.size === all - path.length + 1;
  };
  const go = (at: number): boolean => {
    if (path.length === all) return at === trail.to;
    if (at === trail.to || !whole(at)) return false;
    for (const next of around(trail, at)) {
      if (been.has(next)) continue;
      been.add(next);
      path.push(next);
      if (go(next)) return true;
      path.pop();
      been.delete(next);
    }
    return false;
  };
  return go(path.at(-1)!) ? path.slice(attempt.length) : null;
}

/** Підказка: відступити туди, звідки ще можна дійти, і пройти кілька кроків правильно. */
export function onward(trail: Trail, attempt: Attempt, steps: number): Attempt {
  for (let keep = attempt.length; keep > 0; keep -= 1) {
    const path = attempt.slice(0, keep), rest = restOf(trail, path);
    if (rest) return [...path, ...rest.slice(0, steps).map(String)];
  }
  return attempt;
}

// ── Стрілки ───────────────────────────────────────────────

/** `17:50` і ще десять хвилин — `18:00`; коло дванадцятигодинне лише на циферблаті. */
export function later(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number) as [number, number];
  const all = (h * 60 + m + minutes + 1440) % 1440;
  return `${String(Math.floor(all / 60)).padStart(2, '0')}:${String(all % 60).padStart(2, '0')}`;
}

// ── Дорога з пересадками ──────────────────────────────────

const minutesOf = (time: string): number => { const [h, m] = time.split(':').map(Number) as [number, number]; return h * 60 + m; };

/** Що не так із дорогою: на котру пересадку не встиг, приїхав запізно, чи дарма рано встав. null — краще не буває. */
export type Fault = { readonly kind: 'missed'; readonly leg: number } | { readonly kind: 'late' | 'early' };

export function faultIn({ legs, by, answer }: Timetable, attempt: Attempt): Fault | null {
  let ready = 0;
  for (const [leg, { minutes }] of legs.entries()) {
    const leaves = minutesOf(attempt[leg]!);
    if (leaves < ready) return { kind: 'missed', leg };
    ready = leaves + minutes;
  }
  if (ready > minutesOf(by)) return { kind: 'late' };
  return minutesOf(attempt[0]!) < minutesOf(answer[0]!) ? { kind: 'early' } : null;
}

// ── Портрети ──────────────────────────────────────────────

/** Торкнутий портрет позначено або знято; номери завжди за порядком. */
export const marked = (attempt: Attempt, item: number): Attempt =>
  (attempt.includes(String(item)) ? attempt.filter((one) => one !== String(item)) : [...attempt, String(item)]).sort((a, b) => Number(a) - Number(b));

export const rightIn = ({ answer }: Pick, attempt: Attempt): number => answer.filter((one) => attempt.includes(String(one))).length;

/** Сюжет місця: слід, якого тепер нема, і загадка, що з нього виростає. */
export interface Plot {
  readonly trace: string;
  /** null — слід говорить сам за себе. */
  readonly riddle: string | null;
}

export type Step =
  | { readonly kind: 'target'; readonly id: string }
  | { readonly kind: 'trace' | 'riddle' }
  | { readonly kind: 'done' };

/** Що зараз робити: докази, тоді слід, тоді загадка, і лише за нею артефакт. */
export function stepAt(targets: readonly { readonly id: string; readonly kind: 'clue' | 'artefact' }[], plot: Plot | null, progress: Progress): Step {
  const next = targets.find(({ id }) => !progress.memories.includes(id));
  if (!next) return { kind: 'done' };
  if (next.kind === 'clue' || !plot || (plot.riddle !== null && progress.solved.includes(plot.riddle))) return { kind: 'target', id: next.id };
  if (!progress.finds.includes(plot.trace)) return { kind: 'trace' };
  return plot.riddle === null ? { kind: 'target', id: next.id } : { kind: 'riddle' };
}

export interface BoardAt {
  readonly id: string;
  readonly stage: number;
  readonly traces: readonly string[];
}

/** Дошка, на яку вже зібрано все, а версії ще нема. Хто пройшов місця до появи сюжету, її не бачить. */
export function openBoard<B extends BoardAt>(boards: readonly B[], stops: readonly Stop[], progress: Progress): B | null {
  return boards.find(({ id, stage, traces }) =>
    !progress.solved.includes(id)
    && traces.every((trace) => progress.finds.includes(trace))
    && stops.filter((stop) => stop.stage === stage).every((stop) => isClosed(stop, progress))) ?? null;
}
