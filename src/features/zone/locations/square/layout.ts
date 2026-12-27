// Площа в числах: де що стоїть і звідки на неї дивляться. Окремо від
// геометрії, щоб тест міг перевірити, що пройти й зняти справді можна.
import type { PhotoTarget, Viewpoint } from '../types';

export const EYE = 1.62;

export const WHEEL = { x: 0, y: 11.2, z: -34, radius: 8.8, cabins: 20 } as const;

export const WHEEL_MEMORY = 'square-wheel';

const wheelFace = { x: WHEEL.x, y: WHEEL.y - 1.2, z: WHEEL.z };

export const POINTS: readonly Viewpoint[] = [
  {
    id: 'gate',
    label: 'Край площі',
    at: { x: 0.6, y: EYE, z: 27 },
    facing: { x: 0, y: 3.4, z: -34 },
    links: ['alley'],
    guide: { x: 1.5, z: 22.3 },
  },
  {
    id: 'alley',
    label: 'Алея',
    at: { x: -1.4, y: EYE, z: 11 },
    facing: { x: 0, y: 5, z: -34 },
    links: ['gate', 'wheel'],
    guide: { x: -2.6, z: 5.6 },
  },
  {
    id: 'wheel',
    label: 'Перед колесом',
    at: { x: 0.9, y: EYE, z: -2.5 },
    facing: { x: 0, y: 6, z: -34 },
    links: ['alley', 'under'],
    guide: { x: 2.4, z: -9.2 },
  },
  {
    id: 'under',
    label: 'Під колесом',
    at: { x: -4.4, y: EYE, z: -22.5 },
    facing: { x: 1, y: 11, z: -34 },
    links: ['wheel'],
    guide: { x: -2.2, z: -26.4 },
    after: WHEEL_MEMORY,
  },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: WHEEL_MEMORY, at: wheelFace, reach: 34, origin: { x: 0, y: 6, z: -34 }, spread: 150 },
];

/** Ліхтарі двома рядами: алея веде око до колеса. */
export const LAMPS: readonly { readonly x: number; readonly z: number }[] = [-22, -11, 0, 11, 22].flatMap((z) => [
  { x: -6.2, z },
  { x: 6.2, z },
]);

export const TREES: readonly { readonly x: number; readonly z: number; readonly size: number }[] = [
  { x: -11.5, z: 16, size: 1.1 }, { x: 12, z: 18.5, size: 1.25 }, { x: -13.5, z: 4.5, size: 1.35 },
  { x: 11.4, z: 5, size: 1 }, { x: -11, z: -7, size: 1.05 }, { x: 13.2, z: -8.5, size: 1.4 },
  { x: -15.5, z: -19, size: 1.5 }, { x: 15.5, z: -22, size: 1.2 }, { x: -19, z: -36, size: 1.7 },
  { x: 19.5, z: -38, size: 1.6 }, { x: -9.5, z: 30, size: 1.2 }, { x: 10, z: 31.5, size: 1.1 },
  { x: -21, z: 12, size: 1.5 }, { x: 21.5, z: 9, size: 1.45 }, { x: 22, z: -14, size: 1.3 },
  { x: -23, z: -4, size: 1.4 }, { x: -12, z: -49, size: 1.5 }, { x: 12.5, z: -50, size: 1.6 },
  { x: 3.5, z: -54, size: 1.4 }, { x: -4.5, z: -55, size: 1.25 },
];
