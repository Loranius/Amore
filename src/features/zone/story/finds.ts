// Де в світі лежать сліди й візитки. Слід є лише в минулому: побачити його можна
// тільки крізь фотоапарат. Візитка агента висить у обох часах.
import type { PlaceId } from '../content/cases';
import type { Spot } from '../core/look';
import dytiatky from '../locations/dytiatky/places.json';
import kivsh from '../locations/kivsh/places.json';
import lis from '../locations/lis/places.json';
import reaktor from '../locations/reaktor/places.json';
import { ahead, facing } from '../locations/plan';

export interface Find {
  readonly id: string;
  readonly kind: 'trace' | 'card';
  readonly at: Spot;
  readonly size: readonly [width: number, height: number];
  readonly turn: readonly [pitch: number, yaw: number, roll: number];
  readonly reach: number;
  /** Звідки його не затуляє ніщо. */
  readonly sees: readonly string[];
}

/** Аркуш на речі `on`, лицем до точки `from`. */
const facingFrom = (on: readonly number[], from: readonly number[], y: number, step: number) => {
  const yaw = facing(on, from);
  return { at: ahead(on, yaw, y, step), yaw };
};

const well = facingFrom([17.88, 1.6], dytiatky.points.canopy, 1.34, 0.16);
const pole = facingFrom([9.8, -49], dytiatky.points.bay, 1.72, 0.2);
const shelter = facingFrom([-23.4, 7.4], lis.points.glade, 1.42, 0.13);
const palms = facingFrom([-33.4, 70.6], lis.points.stump, 0.72, 0.19);
/** Ворота й вікно вагончика стоять рівно, тож аркуш лежить на їхній площині. */
const GATE_YAW = Math.atan2(0.84, 0.54), WAGON_YAW = facing(kivsh.door, kivsh.points.store);

/** Каса біля колеса: глуха стіна поруч із віконцем. */
const KIOSK_YAW = Math.atan2(-0.84, 0.54);
const EAST = Math.PI / 2;
/** Червоний автомат біля машзалу: бік, повернутий до стенда. */
const SODA_YAW = Math.atan2(-0.97, -0.24);

export const FINDS_AT: Readonly<Partial<Record<PlaceId, readonly Find[]>>> = {
  dytiatky: [
    { id: 'dyt-portraits', kind: 'trace', at: well.at, size: [1.16, 1.45], turn: [0, well.yaw, 0.03], reach: 16, sees: ['canopy'] },
    { id: 'dyt-agent', kind: 'card', at: pole.at, size: [0.6, 0.38], turn: [0, pole.yaw, -0.06], reach: 14, sees: ['bay'] },
  ],
  lis: [
    { id: 'lis-note', kind: 'trace', at: shelter.at, size: [0.72, 0.9], turn: [0, shelter.yaw, -0.03], reach: 10, sees: ['glade'] },
    { id: 'lis-agent', kind: 'card', at: palms.at, size: [0.34, 0.215], turn: [0, palms.yaw, 0.1], reach: 7, sees: ['stump'] },
  ],
  kivsh: [
    { id: 'kiv-exams', kind: 'trace', at: ahead([-28.5, 12.7], GATE_YAW, 1.75, 0.14), size: [1.36, 1.7], turn: [0, GATE_YAW, 0.02], reach: 17, sees: ['garage'] },
    { id: 'kiv-agent', kind: 'card', at: ahead([-10.62, -12.46], WAGON_YAW, 0.98, 0.09), size: [0.36, 0.23], turn: [0, WAGON_YAW, -0.08], reach: 7, sees: ['store'] },
  ],
  pripyat: [
    { id: 'pri-path', kind: 'trace', at: { x: 12.64, y: 1.42, z: 19.92 }, size: [1.2, 1.5], turn: [0, KIOSK_YAW, 0.02], reach: 14, sees: ['wheel'] },
    { id: 'pri-agent', kind: 'card', at: { x: 38.5, y: 1.5, z: 72.6 }, size: [0.6, 0.38], turn: [0, Math.atan2(-0.08, -1), 0.05], reach: 14.5, sees: ['gate'] },
  ],
  kvartyra: [
    { id: 'kva-note', kind: 'trace', at: { x: -1.375, y: 1.52, z: -2.55 }, size: [0.4, 0.5], turn: [0, EAST, -0.03], reach: 3, sees: ['living'] },
    { id: 'kva-agent', kind: 'card', at: { x: 4.68, y: 1.62, z: -2.72 }, size: [0.26, 0.165], turn: [0, -EAST, 0.07], reach: 3.4, sees: ['kitchen'] },
  ],
  lazurnyi: [
    { id: 'laz-ticket', kind: 'trace', at: { x: 17, y: 1.52, z: 0.325 }, size: [0.36, 0.45], turn: [0, 0, 0.04], reach: 3, sees: ['windows'] },
    { id: 'laz-agent', kind: 'card', at: { x: 33.98, y: 1.52, z: 13.5 }, size: [0.3, 0.19], turn: [0, -EAST, -0.06], reach: 3.4, sees: ['tower'] },
  ],
  shchyt: [
    { id: 'shc-folder', kind: 'trace', at: { x: 7.8, y: 1.74, z: -3.43 }, size: [0.48, 0.6], turn: [0, Math.PI, -0.03], reach: 3, sees: ['end'] },
    { id: 'shc-agent', kind: 'card', at: { x: 0.02, y: 1.5, z: -4.23 }, size: [0.26, 0.165], turn: [0, Math.PI, 0.05], reach: 4, sees: ['middle'] },
  ],
  noha: [
    { id: 'noh-half', kind: 'trace', at: { x: 5.97, y: 1.62, z: -16.3 }, size: [0.56, 0.7], turn: [0, -EAST, 0.03], reach: 5, sees: ['pipes'] },
    { id: 'noh-agent', kind: 'card', at: { x: 2.7, y: 1.5, z: -23.97 }, size: [0.3, 0.19], turn: [0, 0, -0.05], reach: 3, sees: ['mouth'] },
  ],
  reaktor: [
    { id: 'rea-half', kind: 'trace', at: { x: -10.47, y: 1.3, z: -35.42 }, size: [0.52, 0.65], turn: [0, SODA_YAW, 0.02], reach: 10, sees: ['annex'] },
    { id: 'rea-agent', kind: 'card', at: { x: -12.12, y: 0.42, z: -36.67 }, size: [0.4, 0.253], turn: [0, facing([-12.2, 36.6], reaktor.points.south), 0.06], reach: 8, sees: ['annex'] },
  ],
  labor: [
    { id: 'lab-wall', kind: 'trace', at: { x: 1.36, y: 1.62, z: -4.375 }, size: [0.88, 1.1], turn: [0, 0, 0.01], reach: 3.2, sees: ['salon', 'studio'] },
    { id: 'lab-agent', kind: 'card', at: { x: 4.24, y: 1.5, z: -4.725 }, size: [0.26, 0.165], turn: [0, Math.PI, -0.07], reach: 2.4, sees: ['enlarger'] },
  ],
};
