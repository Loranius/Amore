// Дитятки: старий будинок на колесах, де варять крем. Кузов, смуги й двоє
// кухарів у жовтому — власні; з комина йде лише блакитне.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { plate, sheet } from '../papers';
import { mounted, paper, type Stage } from '../stage';
import { ease, Model, person, shadow, stand, type Egg, type Sculpted } from './model';

const BEIGE = 0xd9cba8, DARK = 0x1d2224, STEEL = 0xa9b0b0, RUBBER = 0x222224, WOOD = 0x8a6238, CREAM = 0x46b4f2;
/** Кузов збоку, метри: довгий, плаский, з майже прямовисним лобом. */
const SIDE = [[-3.15, 0.62], [-3.2, 2.78], [-3.05, 2.95], [2.5, 2.98], [2.78, 2.82], [3.12, 1.72], [3.2, 1.2], [3.2, 0.62]] as const;
const HALF = 1.12, LONG = 6.4, LOW = 0.62, TALL = 2.36;

/** Борт: гофрований метал, три смуги навскоси, вікна зі шторками, іржа під швами. */
function flank(): THREE.Texture {
  const k = 1024 / LONG;
  return sheet(1024, 384, (c) => {
    const x = (m: number) => (m + LONG / 2) * k, y = (m: number) => 384 - (m - LOW) * k;
    c.fillStyle = '#d9cba8';
    c.fillRect(0, 0, 1024, 384);
    for (let row = 0; row < 384; row += 9) {
      c.fillStyle = row % 18 ? 'rgb(255 250 232 / .16)' : 'rgb(70 52 30 / .11)';
      c.fillRect(0, row, 1024, 3);
    }
    // Смуги біжать понад колесами й злітають до даху ззаду.
    ([['#6b3f22', 0], ['#c2702c', 0.17], ['#e3b04b', 0.3]] as const).forEach(([color, up], i) => {
      c.strokeStyle = color;
      c.lineWidth = [22, 13, 8][i]!;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(x(3.3), y(1.18 + up));
      c.lineTo(x(-1.3), y(1.18 + up));
      c.lineTo(x(-2.3 + up * 0.4), y(3.1));
      c.stroke();
    });
    for (const [left, bottom, w, h] of [[-2.05, 1.78, 0.95, 0.62], [-0.75, 1.78, 0.8, 0.62], [1.25, 1.78, 0.85, 0.62]] as const) {
      c.fillStyle = '#8d8a80';
      c.fillRect(x(left) - 6, y(bottom + h) - 6, w * k + 12, h * k + 12);
      c.fillStyle = '#1b2326';
      c.fillRect(x(left), y(bottom + h), w * k, h * k);
      c.fillStyle = '#a8713c';
      for (let i = 0; i < 4; i += 1) for (const side of [0, 1]) c.fillRect(x(left) + (side ? w * k - 10 - i * 8 : i * 8 + 2), y(bottom + h) + 3, 6, h * k - 4 - i * 9);
      c.fillStyle = 'rgb(190 220 230 / .16)';
      c.beginPath();
      c.moveTo(x(left + w * 0.45), y(bottom + h));
      c.lineTo(x(left + w * 0.7), y(bottom + h));
      c.lineTo(x(left + w * 0.45), y(bottom));
      c.lineTo(x(left + w * 0.2), y(bottom));
      c.fill();
    }
    for (const [at, from, long] of [[-2.9, 2.5, 60], [-2.05, 1.72, 34], [-1.1, 1.72, 42], [0.05, 1.7, 26], [1.3, 1.72, 38], [2.1, 1.72, 28], [2.75, 2.5, 70]] as const) {
      const g = c.createLinearGradient(0, y(from), 0, y(from) + long);
      g.addColorStop(0, 'rgb(112 58 22 / .55)');
      g.addColorStop(1, 'rgb(112 58 22 / 0)');
      c.fillStyle = g;
      c.fillRect(x(at), y(from), 7, long);
    }
    const dirt = c.createLinearGradient(0, 300, 0, 384);
    dirt.addColorStop(0, 'rgb(86 62 36 / 0)');
    dirt.addColorStop(1, 'rgb(86 62 36 / .55)');
    c.fillStyle = dirt;
    c.fillRect(0, 300, 1024, 84);
  });
}

function outline(): THREE.Shape {
  return new THREE.Shape(SIDE.map(([x, y]) => new THREE.Vector2(x, y)));
}

/** Плаский борт із малюнком, що лягає рівно на кузов. */
function skin(side: 1 | -1): THREE.BufferGeometry {
  const shape = new THREE.ShapeGeometry(outline());
  const { position, uv } = shape.attributes as Record<string, THREE.BufferAttribute>;
  for (let i = 0; i < position!.count; i += 1) uv!.setXY(i, position!.getX(i) / LONG + 0.5, (position!.getY(i) - LOW) / TALL);
  const geometry = mounted(shape, { x: 0, y: 0, z: 0 }, [0, 0, 0]);
  if (side < 0) {
    const { index } = geometry;
    for (let i = 0; i < index!.count; i += 3) {
      const a = index!.getX(i);
      index!.setX(i, index!.getX(i + 1));
      index!.setX(i + 1, a);
    }
    geometry.computeVertexNormals();
  }
  return geometry.translate(0, 0, side * (HALF + 0.005));
}

export function creamVan(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const body = new Model()
    .put(new THREE.ExtrudeGeometry(outline(), { depth: HALF * 2 - 0.12, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3 }), BEIGE, { at: [0, 0, -HALF + 0.06] })
    .box(DARK, [6, 0.24, 1.9], { at: [0, 0.54, 0] })
    // Лоб: дві шибки, решітка, фари, бампер.
    .box(DARK, [0.03, 0.96, 0.92], { at: [2.99, 2.24, -0.49], turn: [0, 0, 0.3] }).box(DARK, [0.03, 0.96, 0.92], { at: [2.99, 2.24, 0.49], turn: [0, 0, 0.3] })
    .box(0x6b3f22, [0.03, 0.17, 2.2], { at: [3.26, 1.52, 0] }).box(0xc2702c, [0.03, 0.08, 2.2], { at: [3.26, 1.38, 0] })
    .box(DARK, [0.04, 0.3, 1.1], { at: [3.25, 1.04, 0] })
    .soft(STEEL, [0.2, 0.22, 2.34], 0.07, { at: [3.3, 0.62, 0] }).soft(STEEL, [0.2, 0.2, 2.3], 0.07, { at: [-3.28, 0.62, 0] })
    // Дах: кондиціонер, люк, бляшаний комин із дашком, драбинка ззаду.
    .soft(0xe6dcc0, [0.95, 0.26, 0.8], 0.09, { at: [0.9, 3.12, 0] }).soft(0xe6dcc0, [0.6, 0.1, 0.6], 0.04, { at: [-0.5, 3.04, 0] })
    .rod(STEEL, 0.13, 0.13, 0.95, { at: [-1.7, 3.4, 0.25] }, 16).rod(STEEL, 0.17, 0.17, 0.07, { at: [-1.7, 3.05, 0.25] }, 16).cone(STEEL, 0.26, 0.16, { at: [-1.7, 4.06, 0.25] }, 16)
    // Відчинені двері, а за ними — блакитне сяйво.
    .box(0x0f1c26, [0.78, 1.78, 0.03], { at: [0.62, 1.62, HALF + 0.01] })
    .box(CREAM, [0.62, 1.05, 0.02], { at: [0.62, 1.82, HALF + 0.026], glow: 0.55 }).box(0x12303f, [0.62, 0.05, 0.03], { at: [0.62, 1.56, HALF + 0.034] })
    .box(BEIGE, [0.05, 1.8, 0.78], { at: [1.04, 1.62, HALF + 0.38], turn: [0, -0.18, 0] }).box(DARK, [0.06, 0.5, 0.42], { at: [1.04, 2.1, HALF + 0.38], turn: [0, -0.18, 0] })
    .box(STEEL, [0.72, 0.05, 0.3], { at: [0.62, 0.62, HALF + 0.18] }).box(STEEL, [0.72, 0.05, 0.3], { at: [0.62, 0.34, HALF + 0.42] });
  for (const z of [-0.42, 0.42]) body.rod(STEEL, 0.02, 0.02, 2, { at: [-3.32, 2, z * 0.5 - 0.6] }, 6);
  for (let i = 0; i < 6; i += 1) body.rod(STEEL, 0.016, 0.016, 0.42, { at: [-3.32, 1.15 + i * 0.32, -0.6], turn: [Math.PI / 2, 0, 0] }, 6);
  for (const z of [-0.82, 0.82]) {
    body.box(0xfff0c8, [0.05, 0.2, 0.3], { at: [3.26, 1.04, z], glow: 0.3 }).box(0xd9542f, [0.05, 0.24, 0.14], { at: [-3.24, 1.1, z * 1.18], glow: 0.12 })
      .rod(STEEL, 0.015, 0.015, 0.3, { at: [2.86, 2.1, z * 1.52], turn: [1.2 * Math.sign(z), 0, 0] }, 6).soft(DARK, [0.08, 0.36, 0.2], 0.03, { at: [2.86, 2.02, z * 1.7] });
    for (const x of [-1.75, 2.15]) {
      body.rod(0x0e1012, 0.52, 0.52, 0.06, { at: [x, 0.62, z * 1.31], turn: [Math.PI / 2, 0, 0] }, 22)
        .rod(RUBBER, 0.41, 0.41, 0.3, { at: [x, 0.41, z * 1.2], turn: [Math.PI / 2, 0, 0] }, 24).rod(STEEL, 0.21, 0.21, 0.32, { at: [x, 0.41, z * 1.2], turn: [Math.PI / 2, 0, 0] }, 18).rod(DARK, 0.07, 0.07, 0.34, { at: [x, 0.41, z * 1.2], turn: [Math.PI / 2, 0, 0] }, 12);
    }
  }
  // Сині діжки, розкладний стіл, лоток баночок і скло.
  for (const [x, z] of [[-2.7, 1.75], [-2.05, 1.95]] as const) {
    body.rod(0x1f5f9c, 0.29, 0.29, 0.88, { at: [x, 0.44, z] }, 22);
    for (const y of [0.05, 0.44, 0.84]) body.ring(0x2a76bd, 0.29, 0.018, { at: [x, y, z], turn: [Math.PI / 2, 0, 0] });
  }
  body.box(0xb9bfbf, [1.5, 0.04, 0.62], { at: [2.1, 0.84, 2.1] });
  for (const [x, z] of [[1.42, 1.86], [2.78, 1.86], [1.42, 2.34], [2.78, 2.34]] as const) body.rod(STEEL, 0.018, 0.018, 0.84, { at: [x, 0.42, z] }, 6);
  for (let i = 0; i < 10; i += 1) {
    const x = 1.5 + (i % 5) * 0.15, z = 2 + Math.floor(i / 5) * 0.17;
    body.rod(CREAM, 0.058, 0.058, 0.1, { at: [x, 0.91, z], glow: 0.12 }, 14).rod(0xf3efe2, 0.062, 0.062, 0.03, { at: [x, 0.975, z] }, 14);
  }
  body.ball(CREAM, 0.13, { at: [2.45, 0.99, 2.05], glow: 0.4 }).rod(0xcfe6ee, 0.035, 0.05, 0.18, { at: [2.45, 1.18, 2.05] }, 12)
    .cone(CREAM, 0.12, 0.2, { at: [2.7, 0.96, 2.2], glow: 0.35 }, 18).rod(0xcfe6ee, 0.028, 0.03, 0.14, { at: [2.7, 1.1, 2.2] }, 12);

  const group = stand(stage, at, yaw);
  const white = { epoch: 'then', map: stage.white, flat: true } as const;
  stage.dressed(body.build(), white, group);
  const side = flank(), sign = plate('ВАРИМО КРЕМ', '#e3b04b', '#3a2413', 1024, 190), note = plate('Не стукати, збивається', '#f3ecd8', '#2c241c', 900, 150);
  stage.textures.push(side, sign, note);
  for (const way of [1, -1] as const) stage.dressed(skin(way), { epoch: 'then', map: side, flat: true }, group);
  stage.dressed(paper(1.3, 0.24, { x: 2.1, y: 0.62, z: 2.42 }, [0, 0, 0.02]), { epoch: 'then', map: sign, flat: true }, group);
  stage.dressed(paper(0.62, 0.1, { x: 1.62, y: 1.62, z: HALF + 0.02 }, [0, 0, 0.03]), { epoch: 'then', map: note, flat: true }, group);
  shadow(stage, group, 7.6, 3.4);

  // Старший роздивляється колбу проти світла, молодший мішає в діжці.
  const elder = person(stage, pack, 'elder', group, [0.72, 2.55, 0.12, 1.02]), junior = person(stage, pack, 'junior', group, [-0.72, 2.6, 0.2, 0.93]);
  const flask = new Model().ball(CREAM, 0.085, { at: [-0.03, -0.36, 0.42], glow: 0.5 }).rod(0xd8edf4, 0.024, 0.032, 0.15, { at: [-0.03, -0.24, 0.42] }, 12);
  stage.dressed(flask.build(false), white, elder.armL);
  const paddle = new Model().rod(WOOD, 0.018, 0.02, 1.05, { at: [0.12, -0.62, 0.45], turn: [0.16, 0, 0.12] }, 8);
  stage.dressed(paddle.build(false), white, junior.armR);
  const vat = new Model().rod(0x1f5f9c, 0.29, 0.27, 0.62, { at: [0, 0.31, 0.62] }, 22).ring(0x2a76bd, 0.29, 0.02, { at: [0, 0.62, 0.62], turn: [Math.PI / 2, 0, 0] }).rod(CREAM, 0.27, 0.27, 0.02, { at: [0, 0.6, 0.62], glow: 0.3 }, 22);
  stage.dressed(vat.build(), white, junior.root);

  const flue = new THREE.Vector3(-1.7, 4.15, 0.25).applyEuler(group.rotation).add(group.position);
  stage.steam(Array.from({ length: 11 }, (_, i) => ({ at: [flue.x, flue.y, flue.z] as const, size: 1.05, seed: i / 11 })));
  return {
    id: 'dyt-van',
    update({ time }, since) {
      // Помітили фотоапарат: руки вгору, а тоді старший просто піднімає колбу за знайомство.
      const caught = ease(since, 0.3, 0.8), calm = ease(since, 5, 6.2), hands = caught * (1 - calm);
      const work = 1 - caught, stir = time * 2.6;
      elder.armR.rotation.set(-1.75 * hands, 0, -0.12 * hands);
      elder.armL.rotation.set(-(0.5 + Math.sin(time * 0.7) * 0.12) * work - 1.55 * hands - 0.42 * calm, 0, 0.12 * hands);
      elder.root.rotation.y = 0.12 + Math.sin(time * 0.35) * 0.12 * work;
      junior.armR.rotation.set(-0.1 * work + Math.sin(stir) * 0.07 * work - 0.05 * calm - 1.6 * hands, Math.cos(stir) * 0.16 * work, 0);
      junior.armL.rotation.set(Math.sin(stir) * 0.06 * work - 1.75 * hands - (1.5 + Math.sin(time * 6) * 0.22) * calm, 0, 0.15 * hands + 0.4 * calm);
      junior.root.rotation.z = Math.sin(stir) * 0.018 * work;
      junior.root.position.y = Math.max(0, Math.sin((since - 0.3) * 6)) * 0.12 * (since > 0.3 && since < 0.82 ? 1 : 0);
    },
  };
}
