// Реактор: на білій стіні червоний смайлик, перед стіною диван, на дивані той, хто все
// про тебе знає. Смайлику чогось бракує — і невидимий пензлик це домальовує.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import type { Stage } from '../stage';
import { ease, part, shadow, stand, type Egg, type Sculpted } from './model';

type Point = readonly [u: number, v: number];

/** Мазок пензля: стрічка рваної ширини, вершини йдуть у тому порядку, як її ведуть. */
class Brush {
  private readonly position: number[] = [];
  private readonly rng = createRng(61);

  stroke(points: readonly Point[], width: number): this {
    const sides = points.map(([x, y], i) => {
      const [ax, ay] = points[Math.max(0, i - 1)]!, [bx, by] = points[Math.min(points.length - 1, i + 1)]!, long = Math.hypot(bx - ax, by - ay) || 1;
      const end = Math.min(1, 0.45 + 0.75 * Math.sin((i / (points.length - 1)) * Math.PI)), w = (width / 2) * end;
      const a = w * between(this.rng, 0.82, 1.12), b = w * between(this.rng, 0.82, 1.12), nx = -(by - ay) / long, ny = (bx - ax) / long;
      return [[x + nx * a, y + ny * a], [x - nx * b, y - ny * b]] as const;
    });
    for (let i = 1; i < sides.length; i += 1) {
      const [a, b] = sides[i - 1]!, [c, d] = sides[i]!;
      for (const [x, y] of [a, b, c, c, b, d]) this.position.push(x!, y!, 0);
    }
    return this;
  }

  arc([x, y]: Point, [rx, ry]: Point, from: number, to: number, width: number, steps = 44): this {
    return this.stroke(Array.from({ length: steps + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / steps;
      return [x + Math.cos(a) * rx * (1 + 0.02 * Math.sin(i * 1.7)), y + Math.sin(a) * ry * (1 + 0.02 * Math.cos(i * 1.3))] as const;
    }), width);
  }

  build([r, g, b]: readonly [number, number, number]): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry(), count = this.position.length / 3;
    const fill = (size: number, value: (i: number) => number) => new THREE.BufferAttribute(new Float32Array(count * size).map((_, i) => value(i)), size);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', fill(3, (i) => (i % 3 === 2 ? 1 : 0)));
    geometry.setAttribute('uv', fill(2, (i) => (this.position[Math.floor(i / 2) * 3 + (i % 2)]! * 0.7)));
    geometry.setAttribute('aTint', fill(4, (i) => [r, g, b, 0][i % 4]!));
    geometry.setAttribute('aLight', fill(2, () => 0));
    return geometry;
  }
}

const RED = [0.21, 0.008, 0.007] as const, TEAL = [0.012, 0.22, 0.23] as const;
/** Де на стіні середина смайлика: нижче сьогоднішньої труби й поміж колишніх вікон. */
const WALL = { x: 29.82, y: 3.95, z: -80.3 } as const;
const SIZE = 0.78;
const TAPS = 0.6, THINKS = 2.6, TOAST = 3, DRAWS = 3.4, DONE = 9.4, SHRUGS = 9.8, CALM = 12.4;

export function reader(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  // ── Стіна ──
  const wall = stand(stage, WALL, -Math.PI / 2), smile = new THREE.Group();
  wall.add(smile);
  const paint = { epoch: 'then', map: stage.grain, flat: true, double: true } as const;
  const { PI } = Math;
  stage.dressed(new Brush().arc([0, 0], [2.3, 2.35], PI * 0.62, PI * 2.66, 0.34, 72).stroke([[-0.72, 1.12], [-0.76, 0.8], [-0.72, 0.42]], 0.4).stroke([[0.74, 1.16], [0.70, 0.8], [0.75, 0.46]], 0.4).arc([0, 0.05], [1.4, 1.35], PI * 1.10, PI * 1.92, 0.32, 40).build(RED), paint, smile);
  const rng = createRng(18), drips = ([[-0.74, 0.4], [0.75, 0.45], [-1.2, -0.68], [-0.45, -1.2], [0.2, -1.28], [0.95, -0.95], [-1.72, -1.5], [-0.8, -2.2], [0.35, -2.3], [1.3, -1.95], [2.05, -1.0]] as const).map(([x, y]) => {
    const drop = new THREE.Group();
    drop.position.set(x, y, 0.01);
    smile.add(drop);
    stage.dressed(new Brush().stroke([[0, 0.08], [0.01, -0.2], [0, -0.6], [0.01, -1]], between(rng, 0.09, 0.15)).build(RED), paint, drop);
    return { drop, long: between(rng, 0.4, 1.15) };
  });
  // Що домалюють: вуха, ніс, язик, вуса й підпис лапою. Колір — бірюзовий, як один відомий нашийник.
  const extra = new Brush();
  for (const s of [-1, 1]) extra.stroke([[s * 1.0, 2.05], [s * 1.35, 3.0], [s * 1.75, 3.55], [s * 2.0, 2.75], [s * 2.05, 1.35]], 0.22).stroke([[s * 1.45, 2.15], [s * 1.68, 2.9], [s * 1.8, 1.9]], 0.16);
  extra.arc([0, 0.1], [0.2, 0.13], 0, PI * 2.1, 0.24, 16).stroke([[0, -0.02], [0, -0.55]], 0.09);
  extra.stroke([[0.25, -1.25], [0.2, -1.75], [0.5, -2.02], [0.85, -1.75], [0.85, -1.18]], 0.17).stroke([[0.53, -1.3], [0.53, -1.75]], 0.08);
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) extra.stroke([[s * 0.55, -0.2 - k * 0.14], [s * 1.5, -0.05 - k * 0.24]], 0.06);
  // Лапа — ліворуч: праворуч її заступає щогла.
  extra.arc([-3.0, -1.75], [0.17, 0.13], 0, PI * 2.1, 0.26, 16);
  for (const [x, y] of [[-0.34, 0.22], [-0.12, 0.42], [0.12, 0.42], [0.34, 0.22]] as const) extra.arc([-3.0 + x, -1.75 + y], [0.04, 0.05], 0, PI * 2.1, 0.12, 8);
  const drawn = new THREE.Group(), lines = extra.build(TEAL), whole = lines.getAttribute('position').count;
  drawn.position.z = 0.02;
  wall.add(drawn);
  stage.dressed(lines, paint, drawn);

  // ── Диван ──
  const group = stand(stage, at, yaw), sitter = new THREE.Group();
  group.add(sitter);
  part(stage, pack, 'couch', group);
  shadow(stage, group, 3, 1.7);
  // Гомілки — перед диваном, а не в ньому; стопи на підлозі.
  sitter.position.set(-0.38, -0.40, 0.04);
  part(stage, pack, 'reader/body', sitter);
  const cup = part(stage, pack, 'reader/arm-r', sitter), free = part(stage, pack, 'reader/arm-l', sitter), tap = part(stage, pack, 'reader/tap', sitter);

  return {
    id: 'rea-smile',
    update({ time }, since) {
      const fresh = ease(since, 0, 2.4);
      for (const { drop, long } of drips) drop.scale.y = long * (0.45 + fresh * 0.75);
      const pen = Math.min(1, Math.max(0, (since - DRAWS) / (DONE - DRAWS)));
      lines.setDrawRange(0, Math.floor((whole * pen) / 6) * 6);
      drawn.visible = pen > 0;
      // Домалювали — і весь кругляк задоволено хитнувся.
      const pleased = ease(since, DONE, DONE + 0.3) * (1 - ease(since, DONE + 1.6, DONE + 2.4));
      wall.rotation.z = Math.sin(since * 9) * 0.05 * pleased;
      wall.scale.setScalar(SIZE * (1 + Math.sin(ease(since, DONE, DONE + 0.5) * PI) * 0.06));

      const taps = ease(since, TAPS, TAPS + 0.6) * (1 - ease(since, THINKS, THINKS + 0.6)), toast = ease(since, TOAST, TOAST + 0.7) * (1 - ease(since, DRAWS + 1.6, DRAWS + 2.2));
      const shrug = ease(since, SHRUGS, SHRUGS + 0.4) * (1 - ease(since, CALM - 0.7, CALM)), sip = since < 0 || since > CALM ? Math.max(0, Math.sin(time * 0.55) - 0.72) * 3.4 : 0;
      cup.rotation.set(-0.72 * Math.min(1, sip) - 0.35 * toast, 0.25 * Math.min(1, sip), -0.30 * toast - 0.25 * shrug);
      // Палець до скроні: «я не ясновидець, я просто уважний».
      tap.visible = taps > 0.4;
      free.visible = !tap.visible;
      free.rotation.set(-0.9 * taps - 0.5 * shrug, 0, 0.7 * taps + 0.35 * shrug);
      tap.rotation.set(0.5 * (1 - taps), 0, 0.35 * (1 - taps) + Math.max(0, Math.sin(since * 11)) * 0.09 * taps);
      sitter.rotation.set(-0.04 + Math.sin(time * 0.9) * 0.006, 0, 0);
    },
  };
}
