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

export interface Lock {
  readonly kind: 'lock';
  readonly answer: string;
}

/** Версія: на кожне питання — висновок і папір, який його доводить. */
export interface Board {
  readonly kind: 'board';
  readonly theses: readonly { readonly options: readonly string[]; readonly answer: string; readonly proof: string }[];
  readonly proofs: readonly string[];
}

export type Riddle = Order | Recipe | Park | Lock | Board;

/** Що викладено на стіл: порядок, баночки, де стоять авто, цифри або пари «висновок, доказ». */
export type Attempt = readonly string[];

export const NOTHING = '';

export function blankOf(riddle: Riddle): Attempt {
  switch (riddle.kind) {
    case 'order': return riddle.start;
    case 'recipe': return riddle.answer.map(() => NOTHING);
    case 'park': return riddle.cars.map(({ from }) => String(from));
    case 'lock': return [...riddle.answer].map(() => '0');
    case 'board': return riddle.theses.flatMap(() => [NOTHING, NOTHING]);
  }
}

/** Майданчик відповіді не має: виїхати можна по-різному. */
export function answerOf(riddle: Exclude<Riddle, Park>): Attempt {
  switch (riddle.kind) {
    case 'order':
    case 'recipe': return riddle.answer;
    case 'lock': return [...riddle.answer];
    case 'board': return riddle.theses.flatMap(({ answer, proof }) => [answer, proof]);
  }
}

export const isSolved = (riddle: Riddle, attempt: Attempt): boolean =>
  riddle.kind === 'park' ? isOut(riddle, attempt) : answerOf(riddle).every((value, i) => value === attempt[i]);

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

/** Сюжет місця: слід, якого тепер нема, і загадка, що з нього виростає. */
export interface Plot {
  readonly trace: string;
  readonly riddle: string;
}

export type Step =
  | { readonly kind: 'target'; readonly id: string }
  | { readonly kind: 'trace' | 'riddle' }
  | { readonly kind: 'done' };

/** Що зараз робити: докази, тоді слід, тоді загадка, і лише за нею артефакт. */
export function stepAt(targets: readonly { readonly id: string; readonly kind: 'clue' | 'artefact' }[], plot: Plot | null, progress: Progress): Step {
  const next = targets.find(({ id }) => !progress.memories.includes(id));
  if (!next) return { kind: 'done' };
  if (next.kind === 'clue' || !plot || progress.solved.includes(plot.riddle)) return { kind: 'target', id: next.id };
  return { kind: progress.finds.includes(plot.trace) ? 'riddle' : 'trace' };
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
