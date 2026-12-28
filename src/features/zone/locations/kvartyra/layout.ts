// Квартира в числах: п'ятий поверх панельного будинку. Планування типове, а не
// обміряне; кімнати складено за фото чотирьох різних квартир. x — на схід, z — на
// південь (туди дивляться вікна), метри; нуль — південна стіна вітальні. Місця
// точок і знахідок — у `places.json`, спільному з `tools/zone_assets/kvartyra.py`.
import { EYE, spot } from '../plan';
import { roomsOf } from '../rooms';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const NOTICE = 'kva-notice';
export const RECIPE = 'kva-recipe';
export const DRESSER = 'kva-dresser';

const { points, posts, notice, recipe, dresser, cat, sun } = places;

export const POINTS: readonly Viewpoint[] = [
  { id: 'entry', label: 'Передпокій', at: spot(points.entry, EYE), facing: spot(notice, 1.45), links: ['kitchen', 'living'], post: spot(posts.entry, 0) },
  { id: 'kitchen', label: 'Кухня', at: spot(points.kitchen, EYE), facing: spot(recipe, 1.4), links: ['entry'], post: spot(posts.kitchen, 0) },
  { id: 'living', label: 'Вітальня', at: spot(points.living, EYE), facing: spot(cat, 1.05), links: ['entry', 'bedroom'], post: spot(posts.living, 0) },
  { id: 'bedroom', label: 'Спальня', at: spot(points.bedroom, EYE), facing: spot(dresser, 0.9), links: ['living'], post: spot(posts.bedroom, 0) },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: NOTICE, kind: 'clue', at: spot(notice, 1.5), reach: 5, sees: ['entry'], origin: spot(notice, 1.2), spread: 6.6 },
  { id: RECIPE, kind: 'clue', at: spot(recipe, 1.5), reach: 4, sees: ['kitchen'], origin: spot(recipe, 1.2), spread: 7.5 },
  { id: DRESSER, kind: 'artefact', at: spot(dresser, dresser[2]! + 0.14), reach: 4, sees: ['bedroom'], origin: spot(dresser, 0.8), spread: 440 },
];

export const SUN = { x: sun[0]!, y: sun[2]!, z: -sun[1]! } as const;

const { roomAt, doorways } = roomsOf(places);
export { roomAt, doorways };
