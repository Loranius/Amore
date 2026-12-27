// Центр Прип'яті в числах. Початок координат — вісь колеса огляду; x — на схід,
// z — на південь, метри. Місця точок і знахідок — у `places.json`: з того самого
// файлу `tools/zone_assets` прибирає рослини з дороги й розсипає пелюстки.
import type { Spot } from '../../core/look';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const EYE = 1.65;

/** План дивиться на північ, гра — на −z. */
const spot = (at: readonly number[], y: number): Spot => ({ x: at[0]!, y, z: -at[1]! });

export const POSTER = 'pripyat-poster';
export const RECEIPT = 'pripyat-receipt';
export const BOUQUET = 'pripyat-bouquet';

export const POINTS: readonly Viewpoint[] = [
  {
    id: 'square',
    label: 'Площа',
    at: spot(places.points.square, EYE),
    facing: { x: 77.6, y: 5.2, z: 189.2 },
    links: ['terrace', 'arcade'],
  },
  {
    id: 'terrace',
    label: 'Сходи «Енергетика»',
    at: spot(places.points.terrace, EYE),
    facing: { x: 70.4, y: 2.6, z: 196.6 },
    links: ['square', 'arcade'],
  },
  {
    id: 'arcade',
    label: 'Під колонадою',
    at: spot(places.points.arcade, EYE),
    facing: { x: 109, y: 4, z: 114 },
    links: ['square', 'terrace', 'alley'],
  },
  {
    id: 'alley',
    label: 'Алея до парку',
    at: spot(places.points.alley, EYE),
    facing: { x: 36, y: 6, z: 60 },
    links: ['arcade', 'gate'],
  },
  {
    id: 'gate',
    label: 'Вхід у парк',
    at: spot(places.points.gate, EYE),
    facing: { x: 0, y: 8, z: 0 },
    links: ['alley', 'cars', 'wheel'],
  },
  {
    id: 'cars',
    label: 'Автодром',
    at: spot(places.points.cars, EYE),
    facing: { x: -25, y: 0.9, z: 74.5 },
    links: ['gate', 'wheel'],
  },
  {
    id: 'wheel',
    label: 'Перед колесом',
    at: spot(places.points.wheel, EYE),
    facing: { x: 0, y: 11, z: 0 },
    links: ['gate', 'cars', 'under'],
  },
  {
    id: 'under',
    label: 'Під колесом',
    at: spot(places.points.under, EYE),
    facing: { x: 1.3, y: 2.4, z: 2 },
    links: ['wheel'],
  },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: POSTER, kind: 'clue', at: spot(places.poster, 1.25), reach: 9, origin: spot(places.poster, 1), spread: 24 },
  { id: RECEIPT, kind: 'clue', at: spot(places.car, 0.62), reach: 10, origin: spot(places.car, 1), spread: 26 },
  { id: BOUQUET, kind: 'artefact', at: spot(places.bouquet, places.bouquet[2]! + 0.5), reach: 9, origin: spot(places.bouquet, 2), spread: 520 },
];

export const SUN = { x: places.sun[0]!, y: places.sun[2]!, z: -places.sun[1]! } as const;
export const GROUND = { x: places.ground.x, z: -places.ground.y, size: places.ground.size } as const;
