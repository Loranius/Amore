// Рудий ліс: хата лісника на болоті й двоє, що ніяк не поділять галявину.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import { plate, sheet } from '../papers';
import { paper, type Stage } from '../stage';
import { Model, shadow, stand, type Egg } from './model';

const MOSS = [0x4a5c2c, 0x586a30, 0x3e4f28] as const;

/** Хата на палях: криве все, крім вікна. Комусь дуже добре самому. */
export function swampHut(stage: Stage, bark: THREE.Texture, wood: THREE.Texture, at: Spot, yaw: number): Egg {
  const rng = createRng(61);
  const group = stand(stage, at, yaw);
  // Колоди: зруб три на два з половиною, на палях.
  const logs = new Model();
  for (let row = 0; row < 8; row += 1) {
    const y = 0.78 + row * 0.24, r = between(rng, 0.125, 0.14), lean = between(rng, -0.02, 0.02);
    for (const z of [-1.2, 1.2]) logs.rod(0xb09a80, r, r, 3.3 + between(rng, -0.12, 0.2), { at: [0, y, z], turn: [0, lean, Math.PI / 2], tile: [1, 2] }, 9);
    for (const x of [-1.4, 1.4]) logs.rod(0xa38c72, r, r, 2.8 + between(rng, -0.1, 0.16), { at: [x, y + 0.12, 0], turn: [Math.PI / 2, 0, lean], tile: [1, 2] }, 9);
  }
  for (const [x, z] of [[-1.3, 1.1], [1.3, 1.1], [-1.3, -1.1], [1.3, -1.1]] as const) logs.rod(0x7d6a56, 0.12, 0.15, 0.95, { at: [x, 0.35, z], turn: [between(rng, -0.1, 0.1), 0, between(rng, -0.1, 0.1)] }, 8);
  stage.dressed(logs.build(), { epoch: 'then', map: bark, flat: true, paint: [2.5, 2.3, 2] }, group);
  // Дошки: дах, двері, ґанок, містки.
  const boards = new Model();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i += 1) {
      boards.box(0x8d7658, [0.44, 0.07, 2.15 + between(rng, -0.08, 0.16)], { at: [-1.72 + i * 0.43, 3.08 + between(rng, -0.03, 0.03), side * 0.83], turn: [side * 0.66, 0, between(rng, -0.025, 0.025)], tile: [0.4, 1.6] });
    }
  }
  for (const x of [-1.42, 1.42]) boards.put(gable(), 0x86704f, { at: [x, 2.66, 0], turn: [0, Math.PI / 2, 0], scale: [1.32, 1, 1] });
  boards.box(0x8a3f2a, [0.86, 1.62, 0.09], { at: [-0.55, 1.62, 1.33], turn: [0, 0, 0.03], tile: [0.6, 1] })
    .box(0x9a8262, [3.1, 0.08, 1], { at: [0, 0.72, 1.85], tile: [2, 0.6] });
  for (let i = 0; i < 4; i += 1) boards.box(0x9a8262, [1.05 + between(rng, -0.1, 0.1), 0.06, 0.34], { at: [-0.5 + between(rng, -0.06, 0.06), 0.56 - i * 0.15, 2.6 + i * 0.42], turn: [0, between(rng, -0.12, 0.12), 0], tile: [0.8, 0.3] });
  stage.dressed(boards.build(), { epoch: 'then', map: wood, flat: true, double: true, paint: [2.3, 2, 1.7] }, group);
  // Решта: мох, вікно, комин, рогіз, латаття, ліхтар.
  const rest = new Model()
    .rod(0x2f2a22, 0.36, 0.36, 0.08, { at: [0.72, 1.86, 1.33], turn: [Math.PI / 2, 0, 0] }, 20)
    .rod(0xffc46a, 0.29, 0.29, 0.1, { at: [0.72, 1.86, 1.335], turn: [Math.PI / 2, 0, 0], glow: 0.75 }, 20)
    .box(0x2f2a22, [0.6, 0.04, 0.05], { at: [0.72, 1.86, 1.4] }).box(0x2f2a22, [0.04, 0.6, 0.05], { at: [0.72, 1.86, 1.4] })
    .ball(0xd8a24a, 0.05, { at: [-0.24, 1.6, 1.41] })
    .rod(0x5a564f, 0.15, 0.17, 0.9, { at: [0.95, 3.75, -0.5], turn: [0, 0, -0.16] }).rod(0x5a564f, 0.15, 0.15, 0.5, { at: [1.12, 4.3, -0.5], turn: [0, 0, 0.28] })
    .box(0x3a3128, [0.05, 0.5, 0.05], { at: [1.45, 2.4, 1.45] }).ball(0xffb347, 0.1, { at: [1.45, 2.06, 1.5], glow: 1 })
    .put(new THREE.CircleGeometry(1, 26), 0x26382f, { at: [0.4, 0.025, 1.9], turn: [-Math.PI / 2, 0, 0], scale: [3.1, 2.4, 1] });
  for (let i = 0; i < 58; i += 1) {
    const side = i % 2 ? 1 : -1, down = between(rng, 0.05, 1.6);
    rest.put(new THREE.IcosahedronGeometry(between(rng, 0.09, 0.22), 1), MOSS[i % 3]!, { at: [between(rng, -1.8, 1.8), 3.74 - down * 0.78, side * down], turn: [side * 0.66, 0, 0], scale: [1.4, 0.4, 1.1] });
  }
  for (let i = 0; i < 22; i += 1) {
    const turn = between(rng, -0.5, 3.6), x = 0.4 + Math.cos(turn) * 3 * between(rng, 0.86, 1), z = 1.9 + Math.sin(turn) * 2.3 * between(rng, 0.86, 1), tall = between(rng, 0.8, 1.45);
    if (Math.abs(x + 0.5) < 0.8) continue;
    rest.rod(0x64783a, 0.012, 0.02, tall, { at: [x, tall / 2, z], turn: [between(rng, -0.09, 0.09), 0, between(rng, -0.09, 0.09)] }, 5);
    if (i % 2) rest.rod(0x5a3a22, 0.036, 0.036, 0.2, { at: [x, tall, z] }, 7);
  }
  for (let i = 0; i < 9; i += 1) rest.put(new THREE.CircleGeometry(between(rng, 0.14, 0.26), 11, 0.4, 5.6), MOSS[i % 3]!, { at: [between(rng, 0.6, 3.2), 0.04, between(rng, 2.4, 4)], turn: [-Math.PI / 2, 0, between(rng, 0, 6)] });
  stage.dressed(rest.build(false), { epoch: 'then', map: stage.white, flat: true, double: true }, group);
  const sign = plate('НЕ ТУРБУВАТИ. ЗОВСІМ', '#8d6b45', '#f6ecd2', 1024, 230);
  stage.textures.push(sign);
  const post = new Model().rod(0x7a6046, 0.045, 0.055, 1.2, { at: [-1.75, 0.6, 3.5], turn: [0, 0, 0.07] }, 8);
  stage.dressed(post.build(), { epoch: 'then', map: bark, flat: true }, group);
  stage.dressed(paper(1.5, 0.34, { x: -1.79, y: 1.12, z: 3.57 }, [0, 0, 0.07]), { epoch: 'then', map: sign, flat: true, double: true }, group);
  shadow(stage, group, 4.6, 4);
  return { id: 'lis-hut' };
}

/** Сорочка в клітинку. */
function plaid(): THREE.Texture {
  const cloth = sheet(64, 64, (c) => {
    c.fillStyle = '#b23a2c';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = 'rgb(38 22 20 / .55)';
    c.fillRect(0, 0, 26, 64);
    c.fillRect(0, 0, 64, 26);
    c.fillStyle = '#e8d9b4';
    c.fillRect(43, 0, 3, 64);
    c.fillRect(0, 43, 64, 3);
  });
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping;
  return cloth;
}

/** Трикутник під дахом. */
function gable(): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-1, 0), new THREE.Vector2(1, 0), new THREE.Vector2(0, 1.02)]);
  return new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
}

/** Кудлатий і плащ. Доки їх не зняли, наскакують одне на одного; зняли — позують. */
export function duel(stage: Stage, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  const rng = createRng(29);
  const beast = new THREE.Group(), count = new THREE.Group();
  group.add(beast, count);

  // Кудлатий: сірий, у картатій сорочці, з якої виріс.
  const fur = [0x6a5f55, 0x82766a, 0x4d453e] as const;
  const wolf = new Model();
  wolf.ball(fur[0], 0.42, { at: [0, 1.32, 0], scale: [0.95, 1.15, 0.85] })
    .ball(fur[1], 0.3, { at: [0.08, 0.84, 0], scale: [1, 0.8, 0.9] })
    .ball(fur[1], 0.27, { at: [0.2, 1.86, 0], scale: [1.05, 0.95, 0.9] }).cone(fur[1], 0.15, 0.42, { at: [0.5, 1.8, 0], turn: [0, 0, -1.65] }, 8)
    .ball(0x1c1a18, 0.055, { at: [0.71, 1.81, 0] }).box(0xf4ecd8, [0.16, 0.05, 0.13], { at: [0.55, 1.71, 0] });
  for (const z of [-0.14, 0.14]) wolf.cone(fur[2], 0.1, 0.32, { at: [0.12, 2.18, z * 1.15], turn: [z, 0, 0.18] }, 5).ball(0xffb52e, 0.035, { at: [0.43, 1.92, z * 0.8], glow: 0.8 });
  wolf.fur(fur, [0, 1.42, 0], [0.38, 0.42, 0.34], 110, 0.2, rng).fur(fur, [0.13, 1.87, 0], [0.26, 0.24, 0.23], 64, 0.14, rng)
    .fur(fur, [-0.02, 0.86, 0], [0.24, 0.2, 0.25], 30, 0.14, rng).fur(fur, [-0.03, 0.26, 0.2], [0.07, 0.12, 0.07], 14, 0.1, rng).fur(fur, [-0.03, 0.26, -0.2], [0.07, 0.12, 0.07], 14, 0.1, rng)
    .fur(fur, [-0.62, 1.1, 0], [0.26, 0.22, 0.12], 34, 0.18, rng);
  for (const z of [-0.2, 0.2]) wolf.rod(0x3f4a5a, 0.14, 0.1, 0.5, { at: [0, 0.58, z] }).rod(fur[0], 0.09, 0.07, 0.36, { at: [-0.05, 0.24, z], turn: [0, 0, 0.2] }).soft(fur[2], [0.36, 0.12, 0.2], 0.05, { at: [0.06, 0.06, z] });
  for (let i = 0; i < 5; i += 1) wolf.ball(fur[i % 3]!, 0.12 - i * 0.012, { at: [-0.4 - i * 0.11, 0.9 + i * 0.09, 0] });
  stage.dressed(wolf.build(), { epoch: 'then', map: stage.white, flat: true }, beast);
  const shirt = plaid();
  stage.textures.push(shirt);
  stage.dressed(new Model().ball(0xffffff, 0.42, { at: [0, 1.13, 0], scale: [1.06, 0.84, 1], tile: [3, 1.5] }).build(false), { epoch: 'then', map: shirt, flat: true }, beast);
  const claws = [-1, 1].map((side) => limb(stage, beast, [0.1, 1.55, side * 0.38], new Model()
    .rod(fur[0], 0.11, 0.09, 0.55, { at: [0.26, 0, 0], turn: [0, 0, Math.PI / 2] }).rod(fur[1], 0.09, 0.07, 0.42, { at: [0.66, 0.08, 0], turn: [0, 0, Math.PI / 2 + 0.35] }).ball(fur[2], 0.12, { at: [0.88, 0.16, 0] })
    .fur(fur, [0.24, 0, 0], [0.26, 0.09, 0.09], 24, 0.13, rng).fur(fur, [0.62, 0.08, 0], [0.24, 0.08, 0.08], 22, 0.12, rng)
    .cone(0xf4ecd8, 0.025, 0.13, { at: [0.99, 0.22, -0.05], turn: [0, 0, -1.2] }, 5).cone(0xf4ecd8, 0.025, 0.13, { at: [1, 0.18, 0.02], turn: [0, 0, -1.4] }, 5).cone(0xf4ecd8, 0.025, 0.13, { at: [0.98, 0.13, 0.07], turn: [0, 0, -1.6] }, 5)));

  // Граф: високий, блідий, плащ із коралевою підкладкою, лаковані черевики.
  const lord = new Model()
    .put(new THREE.CylinderGeometry(0.24, 0.62, 1.5, 18, 1, true, Math.PI * 0.62, Math.PI * 1.36), 0x23262e, { at: [0, 0.92, 0], turn: [0, Math.PI / 2, 0] })
    .put(new THREE.CylinderGeometry(0.22, 0.59, 1.48, 18, 1, true, Math.PI * 0.62, Math.PI * 1.36), 0xb03a30, { at: [0.02, 0.92, 0], turn: [0, Math.PI / 2, 0] })
    .soft(0x2c3038, [0.28, 0.72, 0.42], 0.1, { at: [0, 1.3, 0] }).box(0xf2ece0, [0.05, 0.42, 0.16], { at: [0.13, 1.42, 0] }).soft(0xb03a30, [0.06, 0.08, 0.17], 0.02, { at: [0.17, 1.6, 0] })
    .ball(0xe9e2d6, 0.18, { at: [0.02, 1.93, 0], scale: [0.92, 1.2, 0.86] }).ball(0x17181c, 0.185, { at: [-0.03, 2.0, 0], scale: [0.98, 1.02, 0.95] }).cone(0x17181c, 0.09, 0.15, { at: [0.12, 2.03, 0], turn: [0, 0, -2.5] }, 5)
    .cone(0xe9e2d6, 0.035, 0.1, { at: [0.2, 1.92, 0], turn: [0, 0, -1.7] }, 6);
  for (const z of [-0.12, 0.12]) {
    lord.rod(0x23262e, 0.08, 0.07, 0.9, { at: [0, 0.5, z] }).soft(0x111216, [0.34, 0.1, 0.13], 0.045, { at: [0.08, 0.05, z] })
      .cone(0xb03a30, 0.2, 0.42, { at: [-0.05, 1.78, z * 1.9], turn: [z * 4, 0, 0.35] }, 4).ball(0xd8452f, 0.024, { at: [0.17, 1.97, z * 0.6], glow: 0.7 })
      .cone(0xffffff, 0.012, 0.05, { at: [0.17, 1.815, z * 0.3], turn: [Math.PI, 0, 0] }, 4).cone(0xe9e2d6, 0.04, 0.12, { at: [0, 1.98, z * 1.4], turn: [z * 5, 0, 0] }, 5);
  }
  stage.dressed(lord.build(), { epoch: 'then', map: stage.white, flat: true, double: true }, count);
  const sleeves = [-1, 1].map((side) => limb(stage, count, [0.02, 1.6, side * 0.26], new Model()
    .rod(0x2c3038, 0.07, 0.075, 0.66, { at: [0.3, 0, 0], turn: [0, 0, Math.PI / 2] }).rod(0xf2ece0, 0.06, 0.06, 0.08, { at: [0.65, 0, 0], turn: [0, 0, Math.PI / 2] }).ball(0xe9e2d6, 0.07, { at: [0.75, 0, 0], scale: [1.3, 0.8, 1] })));
  shadow(stage, beast, 1.3, 1.1);
  shadow(stage, count, 1.2, 1.1);

  let peace = 0;
  return {
    id: 'lis-duel',
    update({ time, dt }, found) {
      peace += ((found ? 1 : 0) - peace) * Math.min(1, dt * 2.5);
      const war = 1 - peace;
      // Удар за ударом: один наскакує, другий відхиляється, тоді навпаки.
      const beat = time * 2.1, strike = Math.max(0, Math.sin(beat)) ** 3 * war, answer = Math.max(0, -Math.sin(beat)) ** 3 * war;
      const circle = Math.sin(time * 0.3) * 0.5 * war;
      group.rotation.y = yaw + circle;
      beast.position.set(-0.95 + strike * 0.42 - answer * 0.22 + peace * 0.35, Math.abs(Math.sin(beat)) * 0.05 * war, 0);
      count.position.set(0.95 - answer * 0.42 + strike * 0.24 - peace * 0.42, answer * 0.16, 0);
      // Для кадру обоє обертаються до фотоапарата.
      beast.rotation.set(0, -peace * 1.25, -strike * 0.24 + answer * 0.2);
      count.rotation.set(0, Math.PI + peace * 1.25, -answer * 0.2 + strike * 0.24);
      claws.forEach((arm, i) => { arm.rotation.z = war * (0.15 + strike * (i ? 1.5 : 1) - 0.7 * answer) + peace * (i ? -0.9 : 1.1 + Math.sin(time * 5) * 0.25); });
      sleeves.forEach((arm, i) => { arm.rotation.z = war * (0.1 + answer * (i ? 0.9 : 1.4) - 0.5 * strike) + peace * (i ? 0.9 + Math.sin(time * 4 + 1) * 0.25 : -1.1); });
    },
  };
}

function limb(stage: Stage, body: THREE.Object3D, at: readonly [number, number, number], model: Model): THREE.Group {
  const arm = new THREE.Group();
  arm.position.set(...at);
  body.add(arm);
  stage.dressed(model.build(false), { epoch: 'then', map: stage.white, flat: true }, arm);
  return arm;
}
