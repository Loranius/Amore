// Щит керування: домашній робот, якого вимкнули з розетки. Він прокидається, вітається
// й показує вилку: вона в нього в руці. Лягти спати назад він не згоден.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import type { Stage } from '../stage';
import { ease, Model, part, shadow, stand, type Egg, type Sculpted } from './model';

const LINE = 0.35, BLINKS = 1.3, SMILES = 2.3, ROLLS = 3, ARRIVED = 4.6, WAVES = 5, SHOWS = 7.6, PUZZLED = 8.6, LOVES = 11.2, CALM = 13.6;
/** На скільки виїжджає до нас. */
const RIDE = 0.55;
const GLOW = 0x9ff2e4;

/** Обличчя з великих пікселів: `rows` — рядки зверху вниз, `#` світиться. */
export function pixels(rows: readonly string[], color = GLOW): THREE.BufferGeometry {
  const model = new Model(), step = 0.0245, wide = rows[0]!.length;
  rows.forEach((row, y) => [...row].forEach((dot, x) => {
    if (dot === '#') model.box(color, [step * 0.9, step * 0.9, 0.004], { at: [(x - (wide - 1) / 2) * step, ((rows.length - 1) / 2 - y) * step, 0], glow: 1 });
  }));
  return model.build(false);
}

export const FACES = {
  line: ['#############'],
  dots: ['..#.......#..', '.............', '.............', '.............', '.............', '...#######...', '.............'],
  smile: ['.##.......##.', '.##.......##.', '.............', '.............', '.#.........#.', '..#.......#..', '...#######...'],
  wink: ['.##..........', '.##......####', '.............', '.............', '.#.........#.', '..#.......#..', '...#######...'],
  puzzled: ['.##.......##.', '.##.......##.', '.............', '.....###.....', '.....#.#.....', '.....###.....', '.............'],
  hearts: ['#.#.......#.#', '###.......###', '.#.........#.', '.............', '.#.........#.', '..#.......#..', '...#######...'],
} as const;
type Face = keyof typeof FACES;

export function android(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw), root = new THREE.Group();
  group.add(root);
  part(stage, pack, 'android/body', root);
  const head = part(stage, pack, 'android/head', root), armR = part(stage, pack, 'android/arm-r', root), armL = part(stage, pack, 'android/arm-l', root);
  shadow(stage, root, 1.05, 1.05);
  const screen = Object.entries(FACES).map(([name, rows]) => {
    const face = new THREE.Group();
    face.position.set(0, 0.191, 0.126);
    head.add(face);
    stage.dressed(pixels(rows, name === 'hearts' ? 0xff8a7a : GLOW), { epoch: 'then', map: stage.white, flat: true, lamps: 0 }, face);
    return { name: name as Face, face };
  });

  return {
    id: 'shc-robot',
    update({ time, eye }, since) {
      const awake = ease(since, BLINKS, SMILES), ride = ease(since, ROLLS, ARRIVED);
      root.position.set(0, Math.sin(time * 2) * 0.002 * awake, ride * RIDE);
      // Колеса старі: їде — підтрушує.
      const rolling = ride * (1 - ride) * 4;
      root.rotation.set(Math.sin(since * 23) * 0.008 * rolling, 0, Math.sin(since * 31) * 0.010 * rolling);

      const wave = ease(since, WAVES, WAVES + 0.5) * (1 - ease(since, SHOWS - 0.8, SHOWS - 0.2)), shows = ease(since, SHOWS, SHOWS + 0.7) * (1 - ease(since, LOVES + 1, CALM)), lost = ease(since, PUZZLED, PUZZLED + 0.4) * (1 - ease(since, LOVES - 0.4, LOVES));
      armR.rotation.set(-2.5 * wave - 0.55 * lost, 0, -0.35 * wave + Math.sin(since * 8) * 0.32 * wave - 0.35 * lost);
      armL.rotation.set(-1.15 * shows + Math.sin(since * 5) * 0.05 * shows, 0, 0.12 * shows);

      // Відтепер голова потроху обертається за нами, де б ми не стояли.
      root.updateWorldMatrix(true, false);
      const seen = root.worldToLocal(new THREE.Vector3(eye.x, eye.y, eye.z)), turn = THREE.MathUtils.clamp(Math.atan2(seen.x, seen.z), -1.35, 1.35);
      const look = shows * (1 - lost) * ease(since, SHOWS + 0.2, SHOWS + 0.7);
      head.rotation.set(0.42 * (1 - awake) + 0.24 * look, turn * awake * (1 - look) + 0.5 * look, Math.sin(time * 0.9) * 0.03 * awake + 0.22 * lost);

      const blink = Math.sin(time * 0.7) > 0.985;
      const face: Face | null = since < LINE ? null : since < BLINKS ? 'line' : since < SMILES ? 'dots' : blink ? 'wink' : since < PUZZLED ? 'smile' : since < LOVES - 0.3 ? 'puzzled' : since < CALM ? 'hearts' : 'smile';
      for (const { name, face: shown } of screen) shown.visible = name === face;
      // Промінь спершу тремтить уздовж екрана, як у старому телевізорі.
      if (face === 'line') screen[0]!.face.position.y = 0.191 + Math.sin(since * 17) * 0.05;
    },
  };
}
