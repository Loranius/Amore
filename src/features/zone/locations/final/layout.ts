// Вечір на площі. Місто те саме, що й у «Прип'яті», тож і координати її: x — на
// схід, z — на південь, початок — вісь колеса. Місця точок, мотузок і ламп пише
// `tools/zone_assets/evening.py`: за ними ж запечено світло.
import { EYE, spot } from '../plan';
import type { HungFrame, Viewpoint } from '../types';
import places from './places.json';

/** Остання точка: тут розгортається колесо й чекає лист. */
export const LAST = 'glow';

const { points, posts, ropes } = places;
const HUB = { x: 0, y: 11.5, z: 0 } as const;

/** Середина мотузки: туди дивляться, щойно дійшли. */
const middle = (rope: readonly (readonly number[])[]) => spot(rope[3]!, 1.45);

export const POINTS: readonly Viewpoint[] = [
  { id: 'evening', label: 'Вхід у парк', at: spot(points.evening, EYE), facing: HUB, links: ['early'], post: spot(posts.evening, 0) },
  { id: 'early', label: 'Перші кадри', at: spot(points.early, EYE), facing: middle(ropes[0]!), links: ['evening', 'late'], post: spot(posts.early, 0) },
  { id: 'late', label: 'Останні кадри', at: spot(points.late, EYE), facing: middle(ropes[1]!), links: ['early', LAST], post: spot(posts.late, 0) },
  { id: LAST, label: 'Перед колесом', at: spot(points.glow, EYE), facing: HUB, links: ['late'], post: spot(posts.glow, 0) },
];

/** Де стають на спільне фото: просто перед колесом, лицем до останньої точки. */
export const CROWD = { x: 6.95, y: 0, z: 22.7 } as const;

/** Захід — за колесом, якщо дивитись від входу в парк. */
export const SUNSET = { x: -0.93, y: 0.05, z: -0.36 } as const;

export const FRAME = { width: 0.56, height: 0.70 } as const;
const COLUMNS = 5;
/** Середини кадрів у двох рядах. */
const ROWS = [1.93, 1.06] as const;
/** Скільки кадрів уміщають обидві мотузки. */
export const ROOM = COLUMNS * ROWS.length * ropes.length;

export interface Hanging {
  readonly id: string;
  /** З якої точки його видно. */
  readonly point: string;
  readonly at: { readonly x: number; readonly y: number; readonly z: number };
  /** Поворот лицем до точки. */
  readonly yaw: number;
  /** Клітинка в аркуші кадрів. */
  readonly cell: number;
}

/** Перша половина — на першій мотузці, решта — на другій: рядами, зліва направо. */
export function hangings(ids: readonly string[]): readonly Hanging[] {
  if (ids.length > ROOM) throw new Error(`zone: мотузок на ${ROOM} кадрів, а їх ${ids.length}`);
  const half = Math.max(Math.ceil(ids.length / 2), ids.length - ROOM / 2);
  return ids.map((id, cell) => {
    const second = cell >= half;
    const place = second ? cell - half : cell;
    const count = second ? ids.length - half : half;
    const top = Math.min(COLUMNS, Math.ceil(count / 2));
    const row = place < top ? 0 : 1;
    const inRow = row === 0 ? top : count - top;
    const point = second ? points.late : points.early;
    // Мотузку записано від дороги вбік, а висить вона ліворуч: її початок — праворуч для ока.
    const column = (COLUMNS - inRow) / 2 + (row === 0 ? place : place - top);
    const along = COLUMNS - 1 - column;
    const rope = ropes[second ? 1 : 0]!;
    const left = rope[Math.floor(along) + 1]!, right = rope[Math.ceil(along) + 1]!, t = along % 1;
    const x = left[0]! + (right[0]! - left[0]!) * t, z = -(left[1]! + (right[1]! - left[1]!) * t);
    return { id, point: second ? 'late' : 'early', at: { x, y: ROWS[row]!, z }, yaw: Math.atan2(point[0]! - x, -point[1]! - z), cell };
  });
}

/** Два протилежні кути картки — для ока й для пальця. */
export function cornersOf({ at, yaw }: Hanging): HungFrame['corners'] {
  const dx = Math.cos(yaw) * FRAME.width / 2, dz = -Math.sin(yaw) * FRAME.width / 2;
  return [
    { x: at.x - dx, y: at.y + FRAME.height / 2, z: at.z - dz },
    { x: at.x + dx, y: at.y - FRAME.height / 2, z: at.z + dz },
  ];
}
