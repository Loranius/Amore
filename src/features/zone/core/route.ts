// Дорога точками: куди ступити далі, щоб дійти до кадру. Місто велике, і
// «навпростець» — це крізь Палац культури.
import type { Spot } from './look';

export interface Stop {
  readonly id: string;
  readonly at: Spot;
  readonly links: readonly string[];
}

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export interface Route<T extends Stop> {
  /** Наступна точка; null — кадр дістає вже звідси. */
  readonly next: T | null;
  /** Метрів до кадру дорогою. */
  readonly distance: number;
}

/** Найкоротша дорога (Дейкстра) до точки, з якої дістає фотоапарат. `sees` — єдині точки, звідки кадр не затуляє стіна. */
export function routeTo<T extends Stop>(stops: readonly T[], from: string, target: Spot, reach: number, sees?: readonly string[]): Route<T> {
  const byId = new Map(stops.map((stop) => [stop.id, stop]));
  const start = byId.get(from);
  if (!start) throw new Error(`zone: no point ${from}`);
  const best = new Map<string, { readonly length: number; readonly next: T | null }>([[from, { length: 0, next: null }]]);
  const open = new Set([from]);
  while (open.size > 0) {
    const id = [...open].reduce((a, b) => (best.get(b)!.length < best.get(a)!.length ? b : a));
    open.delete(id);
    const here = byId.get(id)!;
    const { length, next } = best.get(id)!;
    const left = apart(here.at, target);
    if (left <= reach && (!sees || sees.includes(id))) return { next, distance: length + left };
    for (const link of here.links) {
      const to = byId.get(link);
      if (!to) continue;
      const total = length + apart(here.at, to.at);
      if (total >= (best.get(link)?.length ?? Infinity)) continue;
      best.set(link, { length: total, next: next ?? to });
      open.add(link);
    }
  }
  throw new Error(`zone: no way from ${from} to the target`);
}

/** Де чекає провідниця: на пів дороги до наступної точки, на крок убік від її кільця. */
export function guideSpot(from: Spot, to: Spot, ahead = 4.6, aside = 1.25): { readonly x: number; readonly z: number } {
  const length = Math.max(apart(from, to), 0.001);
  const dx = (to.x - from.x) / length, dz = (to.z - from.z) / length;
  return { x: from.x + dx * ahead - dz * aside, z: from.z + dz * ahead + dx * aside };
}

type Flat = Readonly<Pick<Spot, 'x' | 'z'>>;

export interface Path {
  readonly turns: readonly Flat[];
  readonly length: number;
}

/** Дорога між точками: пряма або через місця, де обходять дерево чи колону. */
export function pathOf(from: Flat, to: Flat, via: readonly Flat[] = []): Path {
  const turns = [from, ...via, to];
  return { turns, length: turns.slice(1).reduce((sum, turn, i) => sum + Math.hypot(turn.x - turns[i]!.x, turn.z - turns[i]!.z), 0) };
}

/** Де ми, пройшовши частку дороги 0…1. */
export function along({ turns, length }: Path, share: number): Flat {
  let left = length * share;
  for (let i = 1; i < turns.length; i += 1) {
    const a = turns[i - 1]!, b = turns[i]!;
    const leg = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= leg && leg > 0) return { x: a.x + (b.x - a.x) * (left / leg), z: a.z + (b.z - a.z) * (left / leg) };
    left -= leg;
  }
  return turns.at(-1)!;
}

const STROLL = 4.4;
const NEAR = 22;

/** Секунди на дорогу. Далеку долають бігом: сто метрів звичайним кроком нудні. */
export const walkSeconds = (length: number): number =>
  length <= NEAR ? Math.max(1.8, length / STROLL) : NEAR / STROLL + (length - NEAR) / 20;
