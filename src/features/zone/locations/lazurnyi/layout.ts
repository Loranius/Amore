// Басейн «Лазурний» у числах. Обрис будівлі — з OpenStreetMap, усередині — за
// фото 1996 року й сучасними. x — уздовж ванни, від мілкого краю до вишки, z — від
// скляної стіни до глухої, метри; нуль — кут мілкого краю, підлога бортика.
// Спільне з `tools/zone_assets/lazurnyi.py` — у `places.json`.
import { EYE, spot } from '../plan';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const RULES = 'laz-rules';
export const CARD = 'laz-card';
export const MASK = 'laz-mask';

const { points, posts, notice, recipe, mask, clock, tower, pool, sun, way } = places;

export const POINTS: readonly Viewpoint[] = [
  { id: 'foyer', label: 'Вхід до зали', at: spot(points.foyer, EYE), facing: spot(notice, 1.6), links: ['clock', 'balcony'], post: spot(posts.foyer, 0) },
  { id: 'clock', label: 'Під вікнами', at: spot(points.clock, EYE), facing: spot(tower.high, 1.4), links: ['foyer', 'windows'], post: spot(posts.clock, 0) },
  { id: 'windows', label: 'Скляна стіна', at: spot(points.windows, EYE), facing: spot(clock, 1.6), links: ['clock'], post: spot(posts.windows, 0) },
  { id: 'balcony', label: 'Під балконом', at: spot(points.balcony, EYE), facing: spot(recipe, 1.45), links: ['foyer', 'tower'], post: spot(posts.balcony, 0) },
  { id: 'tower', label: 'Вишка', at: spot(points.tower, EYE), facing: spot(mask, 1.2), links: ['balcony'], post: spot(posts.tower, 0) },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: RULES, kind: 'clue', at: spot(notice, 1.55), reach: 5, sees: ['foyer'], origin: spot(notice, 1.2), spread: 7 },
  { id: CARD, kind: 'clue', at: spot(recipe, 1.5), reach: 5.2, sees: ['balcony'], origin: spot(recipe, 1.2), spread: 7.5 },
  { id: MASK, kind: 'artefact', at: spot(mask, mask[2]! + 0.12), reach: 4.4, sees: ['tower'], origin: spot(mask, 1), spread: 440 },
];

export const SUN = { x: sun[0]!, y: sun[2]!, z: -sun[1]! } as const;

type Flat = { readonly x: number; readonly z: number };

/** Чи йде навпростець крізь ванну. */
export function crossesPool(from: Flat, to: Flat): boolean {
  const [x0, y0, x1, y1] = pool as [number, number, number, number];
  for (let i = 0; i <= 100; i += 1) {
    const x = from.x + ((to.x - from.x) * i) / 100, y = -(from.z + ((to.z - from.z) * i) / 100);
    if (x > x0 && x < x1 && y > y0 && y < y1) return true;
  }
  return false;
}

/** Провідниця не плаває: за вишку вона йде довкола рогу ванни. */
export function around(from: Flat, to: Flat): readonly Flat[] {
  return crossesPool(from, to) ? [{ x: way[0]!, z: -way[1]! }] : [];
}
