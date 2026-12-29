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

export type Rgb = readonly [number, number, number];

export interface Mix {
  readonly kind: 'mix';
  readonly parts: readonly { readonly id: string; readonly color: Rgb; readonly answer: number }[];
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

export type Riddle = Order | Mix | Lock | Board;

/** Що викладено на стіл: порядок, краплі, цифри або пари «висновок, доказ». */
export type Attempt = readonly string[];

export const NOTHING = '';

export function blankOf(riddle: Riddle): Attempt {
  switch (riddle.kind) {
    case 'order': return riddle.start;
    case 'mix': return riddle.parts.map(() => '0');
    case 'lock': return [...riddle.answer].map(() => '0');
    case 'board': return riddle.theses.flatMap(() => [NOTHING, NOTHING]);
  }
}

export function answerOf(riddle: Riddle): Attempt {
  switch (riddle.kind) {
    case 'order': return riddle.answer;
    case 'mix': return riddle.parts.map(({ answer }) => String(answer));
    case 'lock': return [...riddle.answer];
    case 'board': return riddle.theses.flatMap(({ answer, proof }) => [answer, proof]);
  }
}

export const isSolved = (riddle: Riddle, attempt: Attempt): boolean =>
  answerOf(riddle).every((value, i) => value === attempt[i]);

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

export const dropsIn = (attempt: Attempt): number => attempt.reduce((sum, value) => sum + Number(value), 0);

/** Колір суміші; null — ще сухо. */
export function blend({ parts }: Mix, attempt: Attempt): Rgb | null {
  const total = dropsIn(attempt);
  if (total === 0) return null;
  const channel = (k: 0 | 1 | 2) => Math.round(parts.reduce((sum, { color }, i) => sum + color[k] * Number(attempt[i]), 0) / total);
  return [channel(0), channel(1), channel(2)];
}

export type MixFault = 'dry' | 'count' | 'light' | 'dark' | 'tone';

const brightness = ([r, g, b]: Rgb): number => r * 0.3 + g * 0.59 + b * 0.11;

/** Чим суміш не схожа на зразок. */
export function mixFault(mix: Mix, attempt: Attempt): MixFault {
  const mine = blend(mix, attempt);
  if (!mine) return 'dry';
  if (dropsIn(attempt) !== dropsIn(answerOf(mix))) return 'count';
  const off = brightness(mine) - brightness(blend(mix, answerOf(mix))!);
  return Math.abs(off) < 4 ? 'tone' : off > 0 ? 'light' : 'dark';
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
