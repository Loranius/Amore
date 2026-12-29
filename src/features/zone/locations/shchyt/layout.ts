// Блочний щит керування в числах. Нуль — середина дуги щита; x — праворуч уздовж
// зали, z — від панелей до глухої стіни, метри. Кут — від середини щита
// праворуч, градуси. Спільне з `tools/zone_assets/shchyt.py` — у `places.json`.
import type { Spot } from '../../core/look';
import { EYE, spot } from '../plan';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const ORDER = 'shc-order';
export const JOURNAL = 'shc-journal';
export const REMOTE = 'shc-remote';

const { points, posts, notice, desk, consoles, map, arc } = places;
const rad = (angle: number): number => (angle * Math.PI) / 180;

/** Місце на дузі: кут, відстань від її середини, висота. */
export const onArc = (angle: number, r: number, y: number): Spot => ({ x: Math.sin(rad(angle)) * r, y, z: -Math.cos(rad(angle)) * r });

/** Журнал спирається на похилу панель пульта: нахил аркуша й місце його середини. */
const lean = Math.atan2(desk.slope, desk.top - desk.back);
const up = 0.31;
const out = 0.03;
export const journal = {
  size: [0.5, 0.65],
  at: onArc(places.journal, consoles[1]![2]! + desk.deep + up * Math.sin(lean) - out * Math.cos(lean), desk.back + up * Math.cos(lean) + out * Math.sin(lean)),
  turn: [-lean, -rad(places.journal), 0.03],
} as const;

const remote = onArc(places.remote[0]!, consoles[2]![2]! + places.remote[1]!, desk.front + 0.13);
const board = onArc((map[0]! + map[1]!) / 2, arc.r, 2.2);

/** Уся дуга в перспективі: так її знімали з порога. */
const sweep = onArc(4, arc.r, 2);

export const POINTS: readonly Viewpoint[] = [
  { id: 'door', label: 'Вхід на щит', at: spot(points.door, EYE), facing: sweep, links: ['map'], post: spot(posts.door, 0) },
  { id: 'map', label: 'Мнемотабло', at: spot(points.map, EYE), facing: board, links: ['door', 'chief'], post: spot(posts.map, 0) },
  { id: 'chief', label: 'Місце начальника зміни', at: spot(points.chief, EYE), facing: onArc(-12, arc.r, 2), links: ['map', 'middle'], post: spot(posts.chief, 0) },
  { id: 'middle', label: 'Другий пульт', at: spot(points.middle, EYE), facing: journal.at, links: ['chief', 'third'], post: spot(posts.middle, 0) },
  { id: 'third', label: 'Третій пульт', at: spot(points.third, EYE), facing: remote, links: ['middle', 'end'], post: spot(posts.third, 0) },
  { id: 'end', label: 'Дальній край щита', at: spot(points.end, EYE), facing: { ...board, y: 1.6 }, links: ['third'], post: spot(posts.end, 0) },
];

export const TARGETS: readonly PhotoTarget[] = [
  // Середина плями — між пультом і щитом: від журналу вона щита лише торкалась, і край рвався на клапті.
  { id: ORDER, kind: 'clue', at: spot(notice, 1.55), reach: 5, sees: ['door'], origin: spot(notice, 1.2), spread: 6.6 },
  { id: JOURNAL, kind: 'clue', at: journal.at, reach: 4.4, sees: ['middle'], origin: onArc(places.journal, 12.5, 1.7), spread: 6.6 },
  { id: REMOTE, kind: 'artefact', at: remote, reach: 4, sees: ['third'], origin: remote, spread: 60 },
];
