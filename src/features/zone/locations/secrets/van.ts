// Дитятки: фургон, де варять крем. Свій: бірюзовий, із прилавком і бляшаним комином.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { plate } from '../papers';
import { paper, type Stage } from '../stage';
import { Model, shadow, stand, type Egg } from './model';

const CREAM = 0xf0e4c6, SEA = 0x3f8f8c, DARK = 0x23282a, STEEL = 0xa9b0b0, RUBBER = 0x26262a, WOOD = 0x9a6b3e;
const JARS = [0xe08a3c, 0xd9584a, 0x4f9d8f, 0xe9c65a, 0xb9743a] as const;

export function creamVan(stage: Stage, at: Spot, yaw: number): Egg {
  const body = new Model()
    .soft(SEA, [4.7, 1.05, 2], 0.24, { at: [0, 0.98, 0] })
    .soft(CREAM, [4.5, 1.35, 1.92], 0.34, { at: [-0.06, 1.98, 0] })
    .box(CREAM, [4.72, 0.07, 2.03], { at: [0, 1.36, 0] })
    // Кабіна дивиться праворуч.
    .soft(DARK, [0.5, 0.62, 1.6], 0.12, { at: [2.02, 2.02, 0], turn: [0, 0, 0.14] })
    .soft(DARK, [0.72, 0.56, 1.96], 0.1, { at: [1.52, 2.02, 0] })
    .soft(STEEL, [0.16, 0.2, 2.06], 0.06, { at: [2.36, 0.62, 0] })
    .soft(STEEL, [0.16, 0.2, 2.06], 0.06, { at: [-2.36, 0.62, 0] })
    // Віконце продавця.
    .box(DARK, [1.9, 0.78, 0.06], { at: [-0.62, 2.02, 0.95] })
    .box(0xf4b45c, [1.72, 0.1, 0.05], { at: [-0.62, 2.34, 0.97], glow: 0.7 })
    .box(WOOD, [2.1, 0.07, 0.46], { at: [-0.62, 1.58, 1.16] })
    .rod(STEEL, 0.13, 0.15, 1.05, { at: [-1.6, 3.05, -0.3] })
    .cone(STEEL, 0.27, 0.2, { at: [-1.6, 3.7, -0.3] }, 14)
    .soft(CREAM, [0.8, 0.22, 0.7], 0.08, { at: [0.5, 2.74, 0] });
  for (const side of [-0.52, 0.52]) body.ball(0xffe3a0, 0.15, { at: [2.33, 1.05, side * 1.3], scale: [0.5, 1, 1], glow: 0.35 });
  for (const x of [-1.45, 1.45]) {
    for (const z of [-0.92, 0.92]) {
      body.rod(RUBBER, 0.4, 0.4, 0.26, { at: [x, 0.4, z], turn: [Math.PI / 2, 0, 0] }, 20)
        .rod(CREAM, 0.2, 0.2, 0.28, { at: [x, 0.4, z], turn: [Math.PI / 2, 0, 0] }, 16);
    }
  }
  // Маркіза: смуга кремова, смуга коралова, край хвилею.
  for (let i = 0; i < 8; i += 1) {
    const x = -1.62 + i * 0.286, color = i % 2 ? CREAM : 0xd9644a;
    body.box(color, [0.286, 0.04, 0.92], { at: [x, 2.42, 1.36], turn: [0.32, 0, 0] })
      .rod(color, 0.143, 0.143, 0.03, { at: [x, 2.27, 1.8], turn: [Math.PI / 2, 0, 0] }, 14);
  }
  for (const x of [-1.72, 0.48]) body.rod(STEEL, 0.02, 0.02, 0.95, { at: [x, 1.9, 1.52], turn: [-0.72, 0, 0] }, 6);
  // Прилавок: баночки, колба, казанок.
  JARS.forEach((color, i) => {
    body.rod(color, 0.075, 0.075, 0.13, { at: [-1.42 + i * 0.19, 1.68, 1.18], glow: 0.05 }).rod(DARK, 0.08, 0.08, 0.035, { at: [-1.42 + i * 0.19, 1.76, 1.18] });
  });
  body.ball(0x4fd0b8, 0.13, { at: [-0.3, 1.73, 1.16], glow: 0.45 }).rod(STEEL, 0.04, 0.05, 0.16, { at: [-0.3, 1.91, 1.16] })
    .ball(0xf28a4a, 0.1, { at: [0, 1.7, 1.2], glow: 0.45 }).rod(STEEL, 0.03, 0.04, 0.13, { at: [0, 1.84, 1.2] });
  // Табуретки й діжка для тих, хто чекає.
  for (const [x, z] of [[-1.35, 2.35], [0.1, 2.5]] as const) {
    body.rod(0xd9644a, 0.2, 0.19, 0.09, { at: [x, 0.5, z] }).rod(STEEL, 0.03, 0.03, 0.46, { at: [x, 0.24, z] }, 6).rod(STEEL, 0.16, 0.18, 0.04, { at: [x, 0.03, z] });
  }
  body.rod(WOOD, 0.27, 0.25, 0.72, { at: [1.05, 0.36, 1.5] }, 14).rod(DARK, 0.275, 0.275, 0.05, { at: [1.05, 0.55, 1.5] }, 14);

  const group = stand(stage, at, yaw);
  stage.dressed(body.build(), { epoch: 'then', map: stage.white, flat: true }, group);
  const sign = plate('ВАРИМО КРЕМ', '#d9644a', '#fff3d8', 1024, 190), note = plate('Не стукати, збивається', '#f3ecd8', '#2c241c', 900, 150);
  stage.textures.push(sign, note);
  stage.dressed(paper(2.1, 0.4, { x: -0.62, y: 2.78, z: 0.99 }, [-0.12, 0, 0]), { epoch: 'then', map: sign, flat: true }, group);
  stage.dressed(paper(0.96, 0.16, { x: -0.62, y: 1.26, z: 1.035 }, [0, 0, 0.02]), { epoch: 'then', map: note, flat: true }, group);
  shadow(stage, group, 6.2, 3.4);
  const flue = new THREE.Vector3(-1.6, 3.75, -0.3).applyEuler(group.rotation).add(group.position);
  stage.steam(Array.from({ length: 9 }, (_, i) => ({ at: [flue.x, flue.y, flue.z] as const, size: 0.95, seed: i / 9 })));
  return { id: 'dyt-van' };
}
