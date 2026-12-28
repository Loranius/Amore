// Ківш у числах: грейфер на узліссі біля двору Спеціальної інженерної служби.
// Початок координат — сам ківш, 30.04738° сх. д., 51.40119° пн. ш.; x — на схід,
// z — на південь, метри. Місця точок і знахідок — у `places.json`, спільному з
// `tools/zone_assets/kivsh.py`.
import { EYE, spot } from '../plan';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const NOTICE = 'kiv-notice';
export const CARD = 'kiv-card';
export const LASER = 'kiv-laser';

/** Висота маніпули над ящиком. */
const LIFT = 0.28;

export const POINTS: readonly Viewpoint[] = [
  { id: 'lane', label: 'Лісова дорога', at: spot(places.points.lane, EYE), facing: spot(places.notice, 1.6), links: ['yard'] },
  { id: 'yard', label: 'Колишній двір', at: spot(places.points.yard, EYE), facing: spot(places.grab, 1.8), links: ['lane', 'claw', 'garage'] },
  { id: 'claw', label: 'Біля ківша', at: spot(places.points.claw, EYE), facing: spot(places.grab, 1.4), links: ['yard', 'store', 'garage'] },
  { id: 'store', label: 'Біля вагончика', at: spot(places.points.store, EYE), facing: spot(places.door, 1.5), links: ['claw'] },
  { id: 'garage', label: 'Біля гаражів', at: spot(places.points.garage, EYE), facing: spot([-29, 14], 2.2), links: ['yard', 'claw'] },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: NOTICE, kind: 'clue', at: spot(places.notice, 1.49), reach: 7, origin: spot(places.notice, 1), spread: 15 },
  // Острівець менший за звичайний: ківш мусить лишитись цілим, поки на ньому не знайдено головного.
  { id: CARD, kind: 'clue', at: spot(places.door, 1.5), reach: 7, origin: spot(places.door, 1), spread: 12 },
  { id: LASER, kind: 'artefact', at: spot(places.crate, places.crate[2]! + LIFT), reach: 7, origin: spot(places.crate, 1), spread: 460 },
];

export const SUN = { x: places.sun[0]!, y: places.sun[2]!, z: -places.sun[1]! } as const;
export const GROUND = { x: places.ground.x, z: -places.ground.y, size: places.ground.size } as const;
