// Двір біля ківша: кувалда, яку ніхто не підніме, і машина для тест-драйву.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { plate } from '../papers';
import { paper, type Stage } from '../stage';
import { Model, shadow, stand, type Egg } from './model';

const STONE = 0xa9a294, IRON = 0x59636b, EDGE = 0x8d989f, GOLD = 0xe0a63a, LEATHER = 0x7a4a2a, RED = 0xc8453a;

/** Ковальська кувалда з соняшником на обусі. Зняли — сама піднялась. */
export function hammer(stage: Stage, concrete: THREE.Texture, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  const base = new Model().rod(0xd8d2c4, 0.62, 0.74, 0.46, { at: [0, 0.23, 0], tile: [3, 0.5] }, 8).rod(0xe6e0d2, 0.7, 0.7, 0.1, { at: [0, 0.5, 0], tile: [3, 0.2] }, 8);
  for (const [x, z, size, turn] of [[-0.95, 0.35, 0.22, 0.4], [0.9, 0.55, 0.17, 1.1], [0.75, -0.7, 0.26, 2]] as const) base.box(STONE, [size * 1.5, size, size], { at: [x, size / 2 - 0.02, z], turn: [0.2, turn, 0.15] });
  stage.dressed(base.build(), { epoch: 'then', map: concrete, flat: true }, group);

  const lifted = new THREE.Group();
  group.add(lifted);
  const tool = new Model()
    .put(new THREE.CylinderGeometry(0.17, 0.17, 0.62, 8), IRON, { at: [0, 0.17, 0], turn: [0, 0, Math.PI / 2] })
    .rod(EDGE, 0.185, 0.185, 0.07, { at: [-0.31, 0.17, 0], turn: [0, 0, Math.PI / 2] }, 8).rod(EDGE, 0.185, 0.185, 0.07, { at: [0.31, 0.17, 0], turn: [0, 0, Math.PI / 2] }, 8)
    .rod(GOLD, 0.176, 0.176, 0.05, { at: [-0.15, 0.17, 0], turn: [0, 0, Math.PI / 2] }, 8).rod(GOLD, 0.176, 0.176, 0.05, { at: [0.15, 0.17, 0], turn: [0, 0, Math.PI / 2] }, 8)
    .rod(LEATHER, 0.04, 0.045, 0.95, { at: [0, 0.76, 0] }).ball(GOLD, 0.07, { at: [0, 1.26, 0] });
  for (let i = 0; i < 6; i += 1) tool.ring(0x5a3520, 0.046, 0.012, { at: [0, 0.62 + i * 0.1, 0], turn: [Math.PI / 2 + 0.24, 0, 0] });
  for (let i = 0; i < 10; i += 1) tool.ball(GOLD, 0.03, { at: [Math.cos(i * 0.628) * 0.07, 0.17 + Math.sin(i * 0.628) * 0.07, 0.165], scale: [1, 1, 0.4] });
  tool.ball(0x4a2f1a, 0.045, { at: [0, 0.17, 0.168], scale: [1, 1, 0.5] })
    .box(RED, [0.05, 0.34, 0.012], { at: [0.05, 1.06, 0.03], turn: [0, 0, 0.3] }).box(RED, [0.05, 0.28, 0.012], { at: [-0.02, 1.08, 0.045], turn: [0, 0, -0.2] });
  stage.dressed(tool.build(false), { epoch: 'then', map: stage.white, flat: true }, lifted);

  const words = plate('Підніме лише гідна', '#e0a63a', '#2b2118', 900, 150);
  stage.textures.push(words);
  stage.dressed(paper(0.78, 0.13, { x: 0, y: 0.31, z: 0.69 }, [-0.24, 0, 0]), { epoch: 'then', map: words, flat: true }, group);
  shadow(stage, group, 2.3, 2.1);
  let up = 0;
  return {
    id: 'kiv-hammer',
    update({ time, dt }, found) {
      up += ((found ? 1 : 0) - up) * Math.min(1, dt * 0.9);
      // Доти лише здригається, ніби вагається.
      const doubt = (1 - up) * Math.max(0, Math.sin(time * 0.9) - 0.93) * 0.35;
      lifted.position.y = 0.55 + up * (0.62 + Math.sin(time * 1.4) * 0.06);
      lifted.rotation.set(0, up * time * 0.7, Math.sin(time * 40) * doubt);
    },
  };
}

/** Маленьке авто з відкритим верхом. Зняли — провезло себе туди й назад. */
export function testDrive(stage: Stage, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  const car = new THREE.Group();
  group.add(car);
  const CREAM = 0xf1e6cc, SEAT = 0x9a5a34, DARK = 0x22262a, CHROME = 0xc3c9c9;
  const body = new Model()
    .soft(RED, [3.5, 0.52, 1.5], 0.22, { at: [0, 0.62, 0] }).soft(RED, [1.15, 0.3, 1.34], 0.14, { at: [1.02, 0.86, 0] }).soft(RED, [0.95, 0.28, 1.34], 0.13, { at: [-1.18, 0.86, 0] })
    .box(CREAM, [3.44, 0.06, 1.53], { at: [0, 0.6, 0] })
    .soft(DARK, [1.5, 0.12, 1.24], 0.05, { at: [-0.1, 0.86, 0] })
    // Лобове скло в рамці й згорнутий верх.
    .box(0x9fc2c8, [0.03, 0.4, 1.16], { at: [0.52, 1.18, 0], turn: [0, 0, 0.38] })
    .box(CHROME, [0.05, 0.05, 1.26], { at: [0.44, 1.38, 0] }).box(CHROME, [0.05, 0.44, 0.05], { at: [0.52, 1.18, 0.6], turn: [0, 0, 0.38] }).box(CHROME, [0.05, 0.44, 0.05], { at: [0.52, 1.18, -0.6], turn: [0, 0, 0.38] })
    .soft(CREAM, [0.34, 0.2, 1.3], 0.09, { at: [-0.78, 1.02, 0] })
    .ring(DARK, 0.16, 0.022, { at: [0.26, 1.08, -0.32], turn: [0, Math.PI / 2, 0], scale: [1, 1, 1] })
    .soft(CHROME, [0.1, 0.12, 1.52], 0.05, { at: [1.77, 0.5, 0] }).soft(CHROME, [0.1, 0.12, 1.52], 0.05, { at: [-1.77, 0.5, 0] })
    .soft(CHROME, [0.06, 0.14, 0.62], 0.03, { at: [1.75, 0.72, 0] });
  for (const z of [-0.32, 0.32]) body.soft(SEAT, [0.44, 0.16, 0.5], 0.07, { at: [-0.16, 0.95, z] }).soft(SEAT, [0.16, 0.5, 0.5], 0.07, { at: [-0.42, 1.16, z], turn: [0, 0, 0.14] });
  for (const z of [-0.52, 0.52]) body.ball(0xffe6ac, 0.13, { at: [1.68, 0.78, z], scale: [0.6, 1, 1], glow: 0.55 }).ring(CHROME, 0.135, 0.02, { at: [1.72, 0.78, z], turn: [0, Math.PI / 2, 0] }).soft(0xe0503c, [0.06, 0.1, 0.18], 0.02, { at: [-1.74, 0.76, z], glow: 0.25 });
  // Бант на капоті: вона ж для когось.
  body.ball(GOLD, 0.07, { at: [1.0, 1.06, 0] });
  for (const side of [-1, 1]) body.ball(GOLD, 0.15, { at: [1.0, 1.1, side * 0.17], scale: [0.55, 0.62, 1.1], turn: [side * 0.4, 0, 0] });
  stage.dressed(body.build(), { epoch: 'then', map: stage.white, flat: true }, car);
  const wheels = [[1.08, 0.7], [1.08, -0.7], [-1.08, 0.7], [-1.08, -0.7]].map(([x, z]) => {
    const wheel = new THREE.Group();
    wheel.position.set(x!, 0.32, z!);
    car.add(wheel);
    const tyre = new Model().rod(0x232326, 0.32, 0.32, 0.2, { turn: [Math.PI / 2, 0, 0] }, 20).rod(CREAM, 0.21, 0.21, 0.21, { turn: [Math.PI / 2, 0, 0] }, 18).rod(CHROME, 0.1, 0.1, 0.23, { turn: [Math.PI / 2, 0, 0] }, 12);
    for (let i = 0; i < 4; i += 1) tyre.box(CHROME, [0.36, 0.035, 0.216], { turn: [0, 0, (i * Math.PI) / 4] });
    stage.dressed(tyre.build(false), { epoch: 'then', map: stage.white, flat: true }, wheel);
    return wheel;
  });
  shadow(stage, car, 4.4, 2.4);
  const cones = new Model();
  for (const [x, z] of [[-2.7, 1.5], [0, 1.9], [2.7, 1.5]] as const) cones.box(0xd9632c, [0.34, 0.04, 0.34], { at: [x, 0.02, z] }).cone(0xe8702f, 0.13, 0.5, { at: [x, 0.28, z] }, 14).rod(0xf6f0e2, 0.075, 0.095, 0.1, { at: [x, 0.3, z] }, 14);
  cones.rod(0x7a6046, 0.035, 0.035, 2, { at: [-2.4, 1, -1.35] }, 8);
  stage.dressed(cones.build(), { epoch: 'then', map: stage.white, flat: true }, group);
  const sign = plate('ТЕСТ-ДРАЙВ', '#f1e6cc', '#c8453a', 900, 260), under = plate('Гальмо праворуч від газу. Чи ні?', '#c8453a', '#fff3d8', 1024, 130);
  stage.textures.push(sign, under);
  stage.dressed(paper(1.5, 0.43, { x: -2.4, y: 1.86, z: -1.3 }, [0, 0, 0.03]), { epoch: 'then', map: sign, flat: true, double: true }, group);
  stage.dressed(paper(1.5, 0.19, { x: -2.4, y: 1.52, z: -1.3 }, [0, 0, 0.03]), { epoch: 'then', map: under, flat: true, double: true }, group);
  let drive = 0;
  return {
    id: 'kiv-car',
    update({ time, dt }, found) {
      if (!found) {
        // Мотор уже працює.
        car.position.y = Math.sin(time * 31) * 0.004;
        return;
      }
      drive = Math.min(9, drive + dt);
      const along = Math.sin((drive / 9) * Math.PI) ** 2 * 2.4;
      const rolled = car.position.x - along;
      car.position.set(along, 0, 0);
      for (const wheel of wheels) wheel.rotation.z += rolled / 0.32;
    },
  };
}
