// Фотоательє з темною кімнатою в числах. Плану чи фото саме прип'ятського ательє
// не знайдено: це реконструкція. x — на схід, z — на південь (туди дивиться
// вітрина), метри. Місця точок і знахідок — у `places.json`, спільному з
// `tools/zone_assets/labor.py`.
import { EYE, spot } from '../plan';
import { roomsOf } from '../rooms';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const ORDER = 'lab-order';
export const SHEET = 'lab-sheet';
export const DEVELOPER = 'lab-developer';

const { points, posts, order, sheet, developer, sun } = places;

export const POINTS: readonly Viewpoint[] = [
  { id: 'salon', label: 'Приймальня', at: spot(points.salon, EYE), facing: spot(order, 1.45), links: ['studio'], post: spot(posts.salon, 0) },
  { id: 'studio', label: 'Знімальний куток', at: spot(points.studio, EYE), facing: spot([5.4, 2.1], 1.25), links: ['salon', 'enlarger'], post: spot(posts.studio, 0) },
  { id: 'enlarger', label: 'Темна кімната', at: spot(points.enlarger, EYE), facing: spot(sheet, 1.4), links: ['studio', 'trays'], post: spot(posts.enlarger, 0) },
  { id: 'trays', label: 'Мокрий стіл', at: spot(points.trays, EYE), facing: spot(developer, 1.1), links: ['enlarger'], post: spot(posts.trays, 0) },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: ORDER, kind: 'clue', at: spot(order, 1.5), reach: 5, sees: ['salon', 'studio'], origin: spot(order, 1.2), spread: 6.4 },
  { id: SHEET, kind: 'clue', at: spot(sheet, 1.45), reach: 4, sees: ['enlarger', 'trays'], origin: spot(sheet, 0.95), spread: 4.9 },
  { id: DEVELOPER, kind: 'artefact', at: spot(developer, developer[2]! + 0.16), reach: 4, sees: ['enlarger', 'trays'], origin: spot(developer, 0.9), spread: 360 },
];

export const SUN = { x: sun[0]!, y: sun[2]!, z: -sun[1]! } as const;

export const { doorways } = roomsOf(places);
