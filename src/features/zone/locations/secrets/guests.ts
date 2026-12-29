// Спільне фото: коли на секретній плівці всі кадри, ті, кого зняли, приходять на
// площу. Стають перед колесом, махають, а посередині лишають місце на двох.
// Набори чималі, тож їдуть сюди лише до того, хто справді знайшов усіх.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { loadPack } from '../../render/assets';
import { plate } from '../papers';
import { paper, type Stage } from '../stage';
import type { FrameState } from '../types';
import vanUrl from './assets/van.bin?url';
import forestUrl from './assets/forest.bin?url';
import yardUrl from './assets/yard.bin?url';
import boardUrl from './assets/board.bin?url';
import corridorUrl from './assets/corridor.bin?url';
import studioUrl from './assets/studio.bin?url';
import { FACES, pixels } from './board';
import { ease, Model, part, person, shadow, stand, type Sculpted } from './model';

export interface Guests {
  /** `since` — скільки секунд світить велике світло; до нього стоять у сутінку. */
  update(frame: FrameState, since: number): void;
}

const FILES = { van: vanUrl, forest: forestUrl, yard: yardUrl, board: boardUrl, corridor: corridorUrl, studio: studioUrl } as const;
type Packs = Readonly<Record<keyof typeof FILES, Sculpted>>;

export async function loadGuests(): Promise<Packs> {
  const names = Object.keys(FILES) as (keyof typeof FILES)[];
  const packs = await Promise.all(names.map((name) => loadPack<Sculpted['header']>(FILES[name])));
  return Object.fromEntries(names.map((name, i) => [name, packs[i]!])) as unknown as Packs;
}

const NIGHT = { guest: true } as const;
const CRATE = { wide: 1.15, high: 0.46, deep: 0.36 } as const;
const CHEER = 1.4, STRIKE = 3.2;

export function gather(stage: Stage, packs: Packs, at: Spot, yaw: number, words: string): Guests {
  const group = stand(stage, at, yaw);
  const { van, forest, yard, board, corridor, studio } = packs;
  const place = (x: number, z: number, turn: number, size: number) => {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = turn;
    root.scale.setScalar(size);
    group.add(root);
    return root;
  };

  // ── Люди: зліва кухарі, справа пара з листівки й гість із громом ──
  const elder = person(stage, van, 'elder', group, [-1.02, -0.55, 0.14, 1], NIGHT), junior = person(stage, van, 'junior', group, [-1.72, -0.2, 0.24, 1], NIGHT);
  const soldier = person(stage, studio, 'soldier', group, [1.62, -0.45, -0.18, 1], NIGHT), doctor = person(stage, studio, 'doctor', group, [1.0, -0.2, -0.08, 0.95], NIGHT);
  const thunder = person(stage, yard, 'thunder', group, [2.42, -0.8, -0.3, 1.08], NIGHT), cape = part(stage, yard, 'thunder/cape', thunder.root, NIGHT);
  part(stage, yard, 'hammer', thunder.armR, NIGHT).position.set(-0.17, -0.84, 0.26);

  // ── Робот ──
  const android = place(-2.5, -0.35, 0.34, 1);
  part(stage, board, 'android/body', android, NIGHT);
  const head = part(stage, board, 'android/head', android, NIGHT), claw = part(stage, board, 'android/arm-r', android, NIGHT);
  part(stage, board, 'android/arm-l', android, NIGHT);
  shadow(stage, android, 1.05, 1.05);
  const face = new THREE.Group();
  face.position.set(0, 0.191, 0.126);
  head.add(face);
  stage.dressed(pixels(FACES.hearts, 0xff8a7a), { epoch: 'then', map: stage.white, flat: true, lamps: 0 }, face);

  // ── Осел ──
  const donkey = place(-1.75, 1.05, 0.95, 0.9);
  part(stage, forest, 'donkey/body', donkey, NIGHT);
  const neck = part(stage, forest, 'donkey/neck', donkey, NIGHT), tail = part(stage, forest, 'donkey/tail', donkey, NIGHT);
  for (const leg of ['fr', 'fl', 'br', 'bl']) part(stage, forest, `donkey/${leg}`, donkey, NIGHT);
  shadow(stage, donkey, 0.9, 1.6);

  // ── Ящик із табличкою: на ньому колеги, над ним — місце на двох ──
  const crate = new Model();
  crate.box(0x9a6b3c, [CRATE.wide, CRATE.high, CRATE.deep], { at: [0, CRATE.high / 2, 0] });
  for (const y of [0.05, CRATE.high - 0.05]) crate.soft(0x7b5430, [CRATE.wide + 0.05, 0.08, CRATE.deep + 0.05], 0.015, { at: [0, y, 0] });
  const low = place(0, 0.95, 0, 1);
  stage.dressed(crate.build(), { epoch: 'then', map: stage.grain, flat: true, ...NIGHT }, low);
  shadow(stage, low, 1.6, 0.8);
  const sign = plate(words, '#f6efdc', '#3b2c20', 880, 240);
  stage.textures.push(sign);
  stage.dressed(paper(1.0, 0.273, { x: 0, y: CRATE.high / 2, z: CRATE.deep / 2 + 0.03 }, [0, 0, 0]), { epoch: 'then', map: sign, flat: true, ...NIGHT }, low);
  const small = (['grave', 'merry'] as const).map((name, i) => {
    const root = place(i ? 0.38 : -0.38, 0.95, i ? -0.2 : 0.2, 0.38);
    part(stage, studio, `${name}/body`, root, NIGHT);
    const limbs = ['head', 'tail', 'arm-r', 'arm-l', 'leg-r', 'leg-l'].map((limb) => part(stage, studio, `${name}/${limb}`, root, NIGHT));
    return { root, head: limbs[0]!, tail: limbs[1]!, arm: limbs[i ? 2 : 3]! };
  });

  // ── Вона теж прийшла. Стала окремо й, звісно, спиною ──
  const sister = place(0.05, -3.4, Math.PI, 1);
  part(stage, corridor, 'sister/body', sister, NIGHT);
  part(stage, corridor, 'sister/head', sister, NIGHT);
  shadow(stage, sister, 1.15, 1.05);

  const target = new THREE.Vector3();
  return {
    update({ time, eye }, since) {
      const cheer = ease(since, CHEER, CHEER + 0.6), wave = (phase: number) => Math.sin(time * 6.5 + phase) * 0.28 * cheer;
      junior.armR.rotation.set(-2.6 * cheer, 0, -0.25 * cheer + wave(0));
      elder.armL.rotation.set(-0.5 * cheer, 0, 0.2 * cheer);
      soldier.armR.rotation.set(-0.12, 0, -0.05);
      soldier.armL.rotation.set(-2.5 * cheer, 0, 0.2 * cheer + wave(1.7));
      doctor.armR.rotation.set(-2.45 * cheer, 0, -0.25 * cheer + wave(3.1));
      claw.rotation.set(-2.5 * cheer, 0, -0.3 * cheer + wave(4.4));
      head.rotation.set(0, Math.sin(time * 0.8) * 0.15, Math.sin(time * 1.6) * 0.08);

      const raised = ease(since, STRIKE - 0.8, STRIKE);
      thunder.armR.rotation.set(-2.75 * raised, 0, -0.1 * raised);
      thunder.armL.rotation.set(-0.12, 0, 0.12);
      cape.rotation.set(0.18 + Math.sin(time * 2.2) * 0.08, 0, Math.sin(time * 1.4) * 0.05);

      neck.rotation.set(Math.sin(time * 2.6) * 0.1 - 0.12 * cheer, -0.5 + Math.sin(time * 0.7) * 0.15, 0);
      tail.rotation.set(0, 0, Math.sin(time * 5) * 0.35);
      small.forEach(({ root, head: face, tail: brush, arm }, i) => {
        root.position.y = CRATE.high + Math.max(0, Math.sin(time * 7 + i * 1.6)) * 0.05 * cheer;
        face.rotation.set(-0.08, Math.sin(time * 1.3 + i * 2) * 0.2, 0);
        brush.rotation.z = Math.sin(time * 4 + i) * 0.2;
        arm.rotation.set(-1.5 * cheer, 0, (i ? -1 : 1) * 0.2 * cheer + wave(i * 2));
      });

      // Хоч звідки глянь — спиною.
      group.updateWorldMatrix(true, false);
      group.worldToLocal(target.set(eye.x, 0, eye.z));
      sister.rotation.y = Math.atan2(target.x - sister.position.x, target.z - sister.position.z) + Math.PI + Math.sin(time * 0.4) * 0.03;
    },
  };
}
