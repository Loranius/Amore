// Рудий ліс у числах: смуга між дорогою Чорнобиль — Прип'ять і колією до станції
// Янів. Початок координат — 30.0770° сх. д., 51.3848° пн. ш.; x — на схід, z — на
// південь, метри. Місця точок і знахідок — у `places.json`, спільному з
// `tools/zone_assets/lis.py`.
import { EYE, spot } from '../plan';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const LEAFLET = 'lis-leaflet';
export const WAYBILL = 'lis-waybill';
export const CREAM = 'lis-cream';

export const POINTS: readonly Viewpoint[] = [
  { id: 'shoulder', label: 'Узбіччя', at: spot(places.points.shoulder, EYE), facing: spot([-20, -19], 2.3), links: ['board'] },
  { id: 'board', label: 'Біля таблички', at: spot(places.points.board, EYE), facing: spot(places.board, 1.2), links: ['shoulder', 'glade'], via: { shoulder: [{ x: -9.3, z: 26.4 }] } },
  { id: 'glade', label: 'Галявина', at: spot(places.points.glade, EYE), facing: spot(places.warning, 1.8), links: ['board', 'rails', 'grove'], via: { rails: [{ x: -21.5, z: -7 }], grove: [{ x: -25, z: -7.5 }] } },
  { id: 'rails', label: 'Біля колії', at: spot(places.points.rails, EYE), facing: spot([-44, 60], 1.6), links: ['glade', 'grove'] },
  { id: 'grove', label: 'Березовий гай', at: spot(places.points.grove, EYE), facing: spot([-29.4, 58.6], 1.8), links: ['glade', 'rails', 'stump'], via: { rails: [{ x: -27.1, z: -45 }], stump: [{ x: -26.4, z: -60 }] } },
  { id: 'stump', label: 'Галявинка з пеньком', at: spot(places.points.stump, EYE), facing: spot(places.cream, 0.9), links: ['grove'] },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: LEAFLET, kind: 'clue', at: spot(places.board, 0.62), reach: 7, origin: spot(places.board, 1), spread: 19 },
  { id: WAYBILL, kind: 'clue', at: spot(places.post, 0.9), reach: 7, origin: spot(places.post, 1), spread: 19 },
  { id: CREAM, kind: 'artefact', at: spot(places.cream, places.cream[2]! + 0.36), reach: 7, origin: spot(places.cream, 1), spread: 460 },
];

export const SUN = { x: places.sun[0]!, y: places.sun[2]!, z: -places.sun[1]! } as const;
export const GROUND = { x: places.ground.x, z: -places.ground.y, size: places.ground.size } as const;
