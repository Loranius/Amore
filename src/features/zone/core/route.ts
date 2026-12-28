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

const LEG = 9;
const LONG = 22;

export interface Stride {
  /** Скільки метрів пройдено видимо. */
  readonly length: number;
  readonly cut: boolean;
}

/** Довгий перехід — початок, темрява, кінець: дев'яносто метрів пішки нудні. */
export function strideOf(distance: number): Stride {
  return distance > LONG ? { length: LEG * 2, cut: true } : { length: distance, cut: false };
}

/** Частка шляху 0…1 і темрява 0…1 після `walked` видимих метрів. */
export function strideAt(stride: Stride, distance: number, walked: number): { readonly share: number; readonly dark: number } {
  if (!stride.cut) return { share: distance > 0 ? walked / distance : 1, dark: 0 };
  const along = walked < LEG ? walked : distance - stride.length + walked;
  const dark = 1 - Math.min(1, Math.max(0, (Math.abs(walked - LEG) - 0.5) / 2.4));
  return { share: along / distance, dark: dark * dark * (3 - 2 * dark) };
}
