// Коридор зі «слоновою ногою» в числах: x — від західної стіни до східної, на
// плані y — з глухого краю на північ. Гравець іде з півночі до самої ноги.
// Спільне з `tools/zone_assets/noha.py` — у `places.json`.
import { EYE, spot } from '../plan';
import type { PhotoTarget, Viewpoint } from '../types';
import places from './places.json';

export const CARD = 'noh-card';
export const RECIPE = 'noh-recipe';
export const CREAM = 'noh-cream';

const { points, posts, notice, manual, box, jar, foot } = places;

const card = spot(notice, 1.55);
const recipe = spot(manual, 1.5);
const cream = spot(box, jar + 0.12);

export const POINTS: readonly Viewpoint[] = [
  { id: 'mouth', label: 'Початок коридору', at: spot(points.mouth, EYE), facing: card, links: ['pipes'], post: spot(posts.mouth, 0) },
  { id: 'pipes', label: 'Під трубами', at: spot(points.pipes, EYE), facing: spot([2.9, 8], 1.7), links: ['mouth', 'stairs'], post: spot(posts.pipes, 0) },
  { id: 'stairs', label: 'Друга колона', at: spot(points.stairs, EYE), facing: recipe, links: ['pipes', 'foot'], post: spot(posts.stairs, 0) },
  { id: 'foot', label: 'Перед «ногою»', at: spot(points.foot, EYE), facing: spot(foot.at, 0.9), links: ['stairs', 'side'], post: spot(posts.foot, 0) },
  { id: 'side', label: 'Збоку від «ноги»', at: spot(points.side, EYE), facing: spot(foot.at, 0.8), links: ['foot'], post: spot(posts.side, 0) },
];

export const TARGETS: readonly PhotoTarget[] = [
  { id: CARD, kind: 'clue', at: card, reach: 4.4, sees: ['mouth'], origin: spot(notice, 1.2), spread: 6.6 },
  { id: RECIPE, kind: 'clue', at: recipe, reach: 4.4, sees: ['stairs'], origin: spot(manual, 1.2), spread: 6.6 },
  { id: CREAM, kind: 'artefact', at: cream, reach: 4.4, sees: ['foot'], origin: cream, spread: 60 },
];
