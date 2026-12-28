// КПП «Дитятки» у числах: в'їзд до зони на дорозі Київ — Чорнобиль. Початок
// координат — 30.1219° сх. д., 51.1181° пн. ш.; x — на схід, z — на південь,
// метри. Місця точок і знахідок — у `places.json`, спільному з
// `tools/zone_assets/dytiatky.py`.
import { EYE, spot } from '../plan';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const PERMIT = 'dyt-permit';
export const REPORT = 'dyt-report';
export const KIT = 'dyt-kit';

export const POINTS: readonly Viewpoint[] = [
  { id: 'bay', label: 'Узбіччя біля зупинки', at: spot(places.points.bay, EYE), facing: spot([1.4, 4], 3), links: ['barrier'] },
  { id: 'barrier', label: 'Перед шлагбаумом', at: spot(places.points.barrier, EYE), facing: spot([-1, 8], 3.1), links: ['bay', 'stand-near', 'canopy'] },
  { id: 'stand-near', label: 'Біля стенда', at: spot(places.points.stand, EYE), facing: spot(places.stand, 1.5), links: ['barrier'] },
  { id: 'canopy', label: 'Під навісом', at: spot(places.points.canopy, EYE), facing: spot([0, 40], 2.2), links: ['barrier', 'dose'] },
  { id: 'dose', label: 'Дозиметричний контроль', at: spot(places.points.dose, EYE), facing: spot(places.sheet, 1.6), links: ['canopy', 'north'] },
  { id: 'north', label: 'Дорога на північ', at: spot(places.points.north, EYE), facing: spot([2.4, 120], 2.4), links: ['dose'] },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: PERMIT, kind: 'clue', at: spot(places.stand, 1.3), reach: 7, origin: spot(places.stand, 1), spread: 19 },
  { id: REPORT, kind: 'clue', at: spot(places.sheet, 1.45), reach: 7, origin: spot(places.sheet, 1), spread: 19 },
  { id: KIT, kind: 'artefact', at: spot(places.kit, places.kit[2]! + 0.24), reach: 7, origin: spot(places.kit, 1), spread: 460 },
];

export const SUN = { x: places.sun[0]!, y: places.sun[2]!, z: -places.sun[1]! } as const;
export const GROUND = { x: places.ground.x, z: -places.ground.y, size: places.ground.size } as const;
