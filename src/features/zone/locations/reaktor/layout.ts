// Двір із заходу від четвертого блока в числах: x — на схід, на плані y — на
// північ. Під ногами — підлога арки, а у видошукачі — асфальт того самого двору.
// Спільне з `tools/zone_assets/reaktor.py` — у `places.json`.
import { EYE, spot } from '../plan';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const LOG = 'rea-log';
export const PASSPORT = 'rea-passport';
export const PERFUME = 'rea-perfume';

const { points, posts, sampler, board, table, top } = places;

const log = spot(sampler, 1.43);
const passport = spot(board, 1.44);
const perfume = spot(table, top + 0.22);

export const POINTS: readonly Viewpoint[] = [
  { id: 'vault', label: 'Під аркою', at: spot(points.gate, EYE), facing: spot([34, 88], 24), links: ['plaza'], post: spot(posts.gate, 0) },
  { id: 'plaza', label: 'Пост проб повітря', at: spot(points.yard, EYE), facing: log, links: ['vault', 'buttress', 'annex'], post: spot(posts.yard, 0) },
  { id: 'annex', label: 'Стенд біля машзалу', at: spot(points.south, EYE), facing: passport, links: ['plaza'], post: spot(posts.south, 0) },
  { id: 'buttress', label: 'Перед західною стіною', at: spot(points.wall, EYE), facing: perfume, links: ['plaza', 'cascade'], post: spot(posts.wall, 0) },
  { id: 'cascade', label: 'Північний ріг', at: spot(points.corner, EYE), facing: spot([33, 91], 17), links: ['buttress'], post: spot(posts.corner, 0) },
];

export const TARGETS: readonly PhotoTarget[] = [
  // Острівці малі: блок мусить лишитись під саркофагом, поки не знайдено головного.
  { id: LOG, kind: 'clue', at: log, reach: 7.6, sees: ['plaza'], origin: spot(sampler, 1), spread: 11 },
  { id: PASSPORT, kind: 'clue', at: passport, reach: 7.6, sees: ['annex'], origin: spot(board, 1), spread: 11 },
  { id: PERFUME, kind: 'artefact', at: perfume, reach: 7.6, sees: ['buttress'], origin: spot(table, 1), spread: 460 },
];

export const SUN = { x: places.sun[0]!, y: places.sun[2]!, z: -places.sun[1]! } as const;
