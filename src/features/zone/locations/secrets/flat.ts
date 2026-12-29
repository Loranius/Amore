// Квартира: троє з-під плінтуса дражнять кота, а за вікном п'ятого поверху хтось усміхається.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { plate, sheet } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, part, person, stand, type Egg, type Sculpted } from './model';

const LEGS = ['fr', 'fl', 'br', 'bl'] as const;
/** Кімната сонця надвір не бачить: ліплене тут тихіше, ніж у дворі. */
const INSIDE = { paint: [0.8, 0.76, 0.7] } as const;
const SMALL = 0.18, CAT = 0.25;
/** Підвіконня й кіт на ньому. */
const SILL = 0.865, BED = new THREE.Vector3(0.62, SILL, -0.03);
/** Коло погоні килимом і щілина під батареєю. */
const RUG = { x: 0.32, z: -0.92, wide: 0.72, deep: 0.36 } as const, HOLE = new THREE.Vector3(0.5, 0, -0.2);
const SNEEZE = 1.5, DOWN = 2.1, CHASE = 2.9, SPEED = 2.7, HIDES = 9.2, SITS = 10.3, BACK = 13, SLEEPS = 14.2;

const lap = (angle: number, wide = 1): readonly [number, number] => [RUG.x + Math.cos(angle) * RUG.wide * wide, RUG.z + Math.sin(angle) * RUG.deep * wide];

export function chase(stage: Stage, pack: Sculpted, sleeping: THREE.BufferGeometry): Egg {
  const room = stand(stage, { x: 0, y: 0, z: 0 }, 0);
  const sleeper = new THREE.Group();
  sleeper.position.copy(BED);
  room.add(sleeper);
  stage.dressed(sleeping.translate(-BED.x, -BED.y, -BED.z), { epoch: 'then', map: stage.white, lit: true, flat: true, double: true }, sleeper);

  const crew = ([
    // Малий лоскоче пір'їною, опецьок сміється збоку, довготелесий танцює в кота на спині.
    { name: 'imp', post: [0.335, SILL, -0.115], turn: 1.35, size: 1 },
    { name: 'tub', post: [0.955, SILL, -0.09], turn: -2.5, size: 1.06 },
    { name: 'pole', post: [0.68, SILL + 0.155, 0.0], turn: Math.PI, size: 0.96 },
  ] as const).map(({ name, post, turn, size }, i) => {
    const root = new THREE.Group();
    root.scale.setScalar(SMALL * size);
    room.add(root);
    part(stage, pack, `${name}/body`, root, INSIDE);
    const [armR, armL, legR, legL] = ['arm-r', 'arm-l', 'leg-r', 'leg-l'].map((limb) => part(stage, pack, `${name}/${limb}`, root, INSIDE)) as [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
    return { root, armR, armL, legR, legL, post, turn, i };
  });
  const feather = new Model().rod(0xf3ead2, 0.008, 0.014, 0.9, { at: [0, 0.45, 0] }, 5);
  for (let i = 0; i < 9; i += 1) for (const side of [-1, 1]) feather.put(new THREE.CircleGeometry(0.1 - i * 0.006, 8), i % 2 ? 0xe7f0f2 : 0x9fc4cc, { at: [side * 0.055, 0.32 + i * 0.066, 0], turn: [0, 0, side * -0.7], scale: [0.5, 1.15, 1] });
  const quill = new THREE.Group();
  quill.position.set(0.24, 0.0, 0.12);
  quill.rotation.set(1.15, 0, -0.35);
  stage.dressed(feather.build(false), { epoch: 'then', map: stage.white, flat: true, double: true }, quill);
  crew[0]!.armL.add(quill);

  const cat = new THREE.Group();
  cat.scale.setScalar(CAT);
  room.add(cat);
  part(stage, pack, 'tabby/body', cat, INSIDE);
  const neck = part(stage, pack, 'tabby/neck', cat, INSIDE), tail = part(stage, pack, 'tabby/tail', cat, INSIDE);
  const legs = LEGS.map((name) => part(stage, pack, `tabby/${name}`, cat, INSIDE));

  const spot = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  const place = (body: THREE.Object3D, x: number, y: number, z: number, heading: number) => {
    body.position.set(x, y, z);
    body.rotation.set(0, heading, 0);
  };
  return {
    id: 'kva-cat',
    update({ time }, since) {
      const over = since > SLEEPS, awake = since > SNEEZE && !over;
      sleeper.visible = !awake;
      // Лоскочуть — кіт уві сні пирхає.
      const twitch = since < 0 ? Math.max(0, Math.sin(time * 1.3) - 0.8) * 0.5 : ease(since, 0.2, SNEEZE);
      sleeper.scale.set(1, 1 + Math.sin(time * 1.6) * 0.015 + twitch * 0.05, 1);
      sleeper.rotation.z = Math.sin(time * 38) * 0.012 * twitch;

      for (const { root, armR, armL, legR, legL, post, turn, i } of crew) {
        root.visible = since < HIDES + 0.75 + i * 0.12 || (over && i === 2);
        if (!root.visible) continue;
        const beat = Math.sin(time * (i === 2 ? 7 : 5) + i * 2);
        if (since < SNEEZE || over) {
          place(root, post[0], post[1] + (i === 1 ? 0 : Math.abs(beat) * 0.012), post[2], turn + (i === 2 ? beat * 0.35 : 0));
          armR.rotation.set(i === 1 ? beat * 0.2 : beat * 0.7, 0, 0);
          armL.rotation.set(i === 0 ? Math.sin(time * 11) * 0.22 : -beat * 0.7, 0, 0);
          legR.rotation.x = i === 2 ? beat * 0.4 : 0;
          legL.rotation.x = i === 2 ? -beat * 0.4 : 0;
          continue;
        }
        // Підстрибнули з переляку, зіскочили — і колами.
        const t = since - SNEEZE - i * 0.12, angle = 1.2 + i * 0.42 + Math.max(0, since - DOWN) * SPEED;
        const leap = ease(t, 0.35, 1), [x, z] = lap(angle), [nx, nz] = lap(angle + 0.05);
        const home = ease(since, HIDES + i * 0.12, HIDES + 0.7 + i * 0.12);
        from.set(post[0], post[1], post[2]);
        spot.set(x, 0.005, z).lerp(HOLE, home);
        to.copy(from).lerp(spot, leap);
        const hop = Math.sin(Math.min(1, Math.max(0, t / 0.35)) * Math.PI) * 0.09 + Math.sin(leap * Math.PI) * 0.16 + Math.abs(Math.sin(since * 15 + i)) * 0.018 * leap;
        const ahead = home > 0 ? Math.atan2(HOLE.x - x, HOLE.z - z) : Math.atan2(nx - x, nz - z);
        place(root, to.x, to.y + hop, to.z, leap > 0 ? ahead : turn);
        root.rotation.x = 0.28 * leap;
        const kick = Math.sin(since * 30 + i * 2) * 1.15 * leap;
        legR.rotation.x = kick;
        legL.rotation.x = -kick;
        // Руки вгору: біжать і верещать.
        armR.rotation.set(-0.7 + Math.sin(since * 21 + i) * 0.4, 0, 0);
        armL.rotation.set(-0.7 - Math.sin(since * 21 + i) * 0.4, 0, 0);
      }
      quill.visible = since < SNEEZE;

      cat.visible = awake;
      if (!awake) return;
      const jump = ease(since, DOWN + 0.35, CHASE + 0.1), stop = ease(since, HIDES + 0.5, SITS), back = ease(since, BACK, BACK + 0.8);
      const angle = 1.2 - 0.95 + Math.max(0, since - DOWN) * SPEED, [x, z] = lap(angle, 1.06), [nx, nz] = lap(angle + 0.05, 1.06);
      // Щойно прокинувся: горбиком на підвіконні, лицем у кімнату.
      from.set(BED.x - 0.02, SILL, -0.12);
      to.set(x, 0, z).lerp(spot.set(HOLE.x, 0, HOLE.z - 0.28), stop);
      const pop = Math.sin(Math.min(1, (since - SNEEZE) / 0.4) * Math.PI) * 0.09;
      spot.copy(from).lerp(to, jump * (1 - back));
      const heading = Math.atan2(nx - x, nz - z), run = jump * (1 - stop);
      place(cat, spot.x, spot.y + pop + Math.sin(jump * Math.PI) * 0.1 + Math.sin(back * Math.PI) * 0.22 + Math.abs(Math.sin(since * 9)) * 0.03 * run, spot.z, run > 0.02 ? heading : stop > 0 && back < 0.5 ? 0 : Math.PI);
      const gallop = Math.sin(since * 18);
      cat.rotation.x = gallop * 0.12 * run + 0.10 * stop * (1 - back);
      legs.forEach((leg, i) => { leg.rotation.x = Math.sin(since * 18 + (i < 2 ? 0 : 2.4) + (i % 2) * 0.35) * 0.85 * run; });
      // Сидить над щілиною й лапою туди: ну вийдіть.
      const poke = stop * (1 - back) * ease(since, SITS, SITS + 0.3);
      legs[0]!.rotation.x -= poke * (0.7 + Math.sin(since * 10) * 0.45);
      neck.rotation.set(0.35 * poke, Math.sin(since * 2.6) * 0.3 * poke, 0);
      tail.rotation.set(-0.5 * run, 0, Math.sin(since * (run > 0.5 ? 16 : 5)) * 0.25);
    },
  };
}

/** Кам'яний кружок із різьбою: коло, шлях і око посередині. */
const carved = (lit: boolean): THREE.CanvasTexture => sheet(256, 256, (c) => {
  c.fillStyle = lit ? '#e2a950' : '#8d8371';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = lit ? '#fff3c4' : '#3a342a';
  c.lineWidth = 9;
  c.lineCap = 'round';
  for (const r of [104, 58]) {
    c.beginPath();
    c.arc(128, 128, r, 0, Math.PI * 2);
    c.stroke();
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    c.beginPath();
    c.moveTo(128 + Math.cos(a) * 58, 128 + Math.sin(a) * 58);
    c.lineTo(128 + Math.cos(a + 0.34) * 104, 128 + Math.sin(a + 0.34) * 104);
    c.stroke();
  }
  c.beginPath();
  c.ellipse(128, 128, 36, 20, 0, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(128, 128, 9, 0, Math.PI * 2);
  c.stroke();
});

const LEANS = 1.6, KNOCKS = 2.2, LIGHTS = 3.6, OFFENDED = 5, BOWS = 6.4, SINKS = 8, LOOKS = 12, LEFT = 16;
/** Де в нього поперек: кланяється він звідси, а не від п'ят. */
const HIP = 0.98;

/**
 * Гість за шибкою. `group` стоїть лицем до кімнати; скло й підвіконня — попереду, і
 * жодним рухом він крізь них не проходить (`flat.test.ts` рахує кожну вершину).
 */
export function visitor(stage: Stage, pack: Sculpted, group: THREE.Object3D): { readonly root: THREE.Group; pose(time: number, since: number): void } {
  const { root, armR, armL } = person(stage, pack, 'caller', group, [0, 0, 0, 1.03], { paint: [1.12, 1.0, 0.86] });
  return {
    root,
    pose(time, since) {
      root.visible = since < LEFT;
      if (!root.visible) return;
      const near = ease(since, 0.3, LEANS) * (1 - ease(since, LIGHTS + 0.2, OFFENDED)), away = ease(since, LIGHTS + 0.2, OFFENDED), bow = ease(since, OFFENDED + 0.4, BOWS) * (1 - ease(since, BOWS + 0.5, SINKS));
      const down = ease(since, SINKS, SINKS + 2.6), again = ease(since, LOOKS, LOOKS + 1.2) * (1 - ease(since, LOOKS + 2.8, LEFT));
      const lean = 0.03 + near * 0.1 + bow * 0.55;
      // Опускається рівно, як у ліфті. Ліфта за вікном нема. Потім ще визирне: самі очі й капелюх.
      root.position.set(
        Math.sin(time * 0.5) * 0.015,
        -2.4 * down + 1.72 * again + HIP * (1 - Math.cos(lean)),
        near * 0.33 - away * 0.12 - HIP * Math.sin(lean),
      );
      // Кухня від нього трохи збоку: дивиться він не прямо, а на того, хто з фотоапаратом.
      root.rotation.set(lean, 0.28, Math.sin(time * 0.8) * 0.02 - near * 0.05);
      // Махає повільно й рівно, стукає пальцем у шибку.
      const knock = ease(since, KNOCKS - 0.3, KNOCKS) * (1 - ease(since, LIGHTS - 0.3, LIGHTS));
      armL.rotation.set(-0.1 - 0.15 * knock - Math.max(0, Math.sin(time * 9)) * 0.2 * knock + 0.45 * bow, 0, Math.sin(time * 1.7) * 0.22 * (1 - knock));
      armR.rotation.set(0.45 * near - 0.3 * bow, 0, 0.35 * bow);
    },
  };
}

/** Дуже ввічливий гість. П'ятий поверх. Талісман каже «ні». */
export function caller(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  const guest = visitor(stage, pack, group);

  // Висить на вікні з нашого боку; `z` тут — у кімнату.
  const charm = new THREE.Group();
  charm.position.set(at.x - 3.2, 2.3, at.z + 0.13);
  group.add(charm);
  const dull = carved(false), bright = carved(true), note = plate('Зайду пізніше. Дуже чекаю', '#f3ecd8', '#2c241c', 1024, 170);
  stage.textures.push(dull, bright, note);
  const disc = () => {
    const face = new THREE.CylinderGeometry(0.105, 0.105, 0.022, 30);
    return new Model().put(face, 0xffffff, { at: [0, -0.33, 0], turn: [Math.PI / 2, 0, 0] }).build(false);
  };
  stage.dressed(new Model().rod(0x5a4330, 0.004, 0.004, 0.26, { at: [0, -0.13, 0] }, 5).ball(0x9a3324, 0.014, { at: [0, -0.2, 0] }).ball(0xd3b35a, 0.011, { at: [0, -0.165, 0] }).rod(0x5a4330, 0.003, 0.003, 0.1, { at: [-0.03, -0.5, 0] }, 4).rod(0x5a4330, 0.003, 0.003, 0.12, { at: [0.03, -0.51, 0] }, 4).ball(0x9a3324, 0.012, { at: [-0.03, -0.55, 0] }).ball(0xd3b35a, 0.012, { at: [0.03, -0.57, 0] }).build(false), { epoch: 'then', map: stage.white, flat: true }, charm);
  const cold = new THREE.Group(), warm = new THREE.Group();
  charm.add(cold, warm);
  stage.dressed(disc(), { epoch: 'then', map: dull, flat: true }, cold);
  stage.dressed(disc(), { epoch: 'then', map: bright, flat: true, lamps: 0 }, warm);
  const slip = new THREE.Group();
  group.add(slip);
  stage.dressed(paper(0.42, 0.07, { x: at.x - 3.56, y: 1.16, z: at.z + 0.03 }, [0, 0, 0.05]), { epoch: 'then', map: note, flat: true, double: true }, slip);

  return {
    id: 'kva-guest',
    update({ time }, since) {
      const lit = ease(since, LIGHTS, LIGHTS + 0.5);
      cold.visible = lit < 0.5;
      warm.visible = lit >= 0.5;
      const swing = ease(since, KNOCKS, LIGHTS) * (1 - ease(since, SINKS, SINKS + 3));
      charm.rotation.z = Math.sin(time * 1.1) * 0.03 + Math.sin(time * 9) * 0.10 * swing;
      warm.scale.setScalar(1 + Math.sin(time * 5) * 0.03 * swing);
      slip.visible = since > SINKS + 1.5;
      guest.pose(time, since);
    },
  };
}
