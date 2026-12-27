// Набір для побудови: усе в сцені — трикутники з кольором у вершині, злиті в
// кілька сіток. Без текстур і без завантажень: площа важить кілька кілобайтів
// коду, а не мегабайти моделей.
import * as THREE from 'three';
import type { Rng } from '../core/rng';

export interface Paint {
  /** Власне світло в живому світі. */
  readonly glow?: number;
  /** Амплітуда гойдання, метри. */
  readonly sway?: number;
  /** Іржа 0…1; для рослин — розмір до оживлення. */
  readonly wear?: number;
  readonly phase?: number;
}

type Vec = readonly [number, number, number];

const scratch = new THREE.Color();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const ab = new THREE.Vector3();
const ac = new THREE.Vector3();

export class Builder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly data: number[] = [];
  private readonly spins: number[] = [];
  private readonly pivots: number[] = [];
  private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  /** Як вершина рухається з колесом: [кут кабіни, 0 — стоїть, 1 — обід, 2 — кабіна]. */
  spin: readonly [number, number] = [0, 0];
  /** Звідки росте рослина. */
  pivot: Vec = [0, 0, 0];

  constructor(private readonly extras: { readonly spin?: boolean; readonly grow?: boolean } = {}) {}

  get triangles(): number {
    return this.positions.length / 9;
  }

  /** Малює `draw` у зсунутій і повернутій системі координат. */
  at(x: number, y: number, z: number, rotationY: number, draw: () => void, scale = 1): void {
    const local = new THREE.Matrix4()
      .makeRotationY(rotationY)
      .scale(new THREE.Vector3(scale, scale, scale))
      .setPosition(x, y, z);
    this.stack.push(this.top().clone().multiply(local));
    draw();
    this.stack.pop();
  }

  private top(): THREE.Matrix4 {
    return this.stack[this.stack.length - 1]!;
  }

  tri(p: Vec, q: Vec, r: Vec, color: number, paint: Paint = {}, shade = 1): void {
    const m = this.top();
    a.set(p[0], p[1], p[2]).applyMatrix4(m);
    b.set(q[0], q[1], q[2]).applyMatrix4(m);
    c.set(r[0], r[1], r[2]).applyMatrix4(m);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    ab.cross(ac);
    if (ab.lengthSq() < 1e-14) return;
    ab.normalize();
    scratch.setHex(color).multiplyScalar(shade);
    const pivot = this.extras.grow
      ? new THREE.Vector3(this.pivot[0], this.pivot[1], this.pivot[2]).applyMatrix4(m)
      : null;
    for (const v of [a, b, c]) {
      this.positions.push(v.x, v.y, v.z);
      this.normals.push(ab.x, ab.y, ab.z);
      this.colors.push(scratch.r, scratch.g, scratch.b);
      this.data.push(paint.glow ?? 0, paint.sway ?? 0, paint.wear ?? 0, paint.phase ?? 0);
      if (this.extras.spin) this.spins.push(this.spin[0], this.spin[1]);
      if (pivot) this.pivots.push(pivot.x, pivot.y, pivot.z);
    }
  }

  quad(p: Vec, q: Vec, r: Vec, s: Vec, color: number, paint: Paint = {}, shade = 1): void {
    this.tri(p, q, r, color, paint, shade);
    this.tri(p, r, s, color, paint, shade);
  }

  /** Коробка з центром унизу: `y` — рівень, на якому вона стоїть. `taper` звужує верх. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, paint: Paint = {}, taper = 1): void {
    const x0 = w / 2, z0 = d / 2, x1 = x0 * taper, z1 = z0 * taper;
    const v = (sx: number, sz: number, top: boolean): Vec =>
      [x + sx * (top ? x1 : x0), y + (top ? h : 0), z + sz * (top ? z1 : z0)];
    this.quad(v(-1, 1, false), v(1, 1, false), v(1, 1, true), v(-1, 1, true), color, paint);
    this.quad(v(1, -1, false), v(-1, -1, false), v(-1, -1, true), v(1, -1, true), color, paint);
    this.quad(v(1, 1, false), v(1, -1, false), v(1, -1, true), v(1, 1, true), color, paint);
    this.quad(v(-1, -1, false), v(-1, 1, false), v(-1, 1, true), v(-1, -1, true), color, paint);
    this.quad(v(-1, 1, true), v(1, 1, true), v(1, -1, true), v(-1, -1, true), color, paint);
    this.quad(v(-1, -1, false), v(1, -1, false), v(1, 1, false), v(-1, 1, false), color, paint);
  }

  /** Брус або конус між двома точками. */
  beam(from: Vec, to: Vec, radius: number, sides: number, color: number, paint: Paint = {}, endRadius = radius): void {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const axis = end.clone().sub(start).normalize();
    const ref = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = ref.cross(axis).normalize();
    const v = axis.clone().cross(u);
    const ring = (center: THREE.Vector3, r: number, i: number): Vec => {
      const angle = ((i + 0.5) / sides) * Math.PI * 2;
      const cos = Math.cos(angle) * r, sin = Math.sin(angle) * r;
      return [
        center.x + u.x * cos + v.x * sin,
        center.y + u.y * cos + v.y * sin,
        center.z + u.z * cos + v.z * sin,
      ];
    };
    for (let i = 0; i < sides; i += 1) {
      const p = ring(start, radius, i), q = ring(start, radius, i + 1);
      const r = ring(end, endRadius, i + 1), s = ring(end, endRadius, i);
      this.quad(p, q, r, s, color, paint);
      if (endRadius > 0.02) this.tri(s, r, [end.x, end.y, end.z], color, paint);
      if (radius > 0.02) this.tri(q, p, [start.x, start.y, start.z], color, paint);
    }
  }

  /** Грудка: икосаедр із пом'ятими вершинами — крона, кущ, камінь. */
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, paint: Paint, rng: Rng, rough = 0.22, detail = 1): void {
    const source = new THREE.IcosahedronGeometry(1, detail);
    const attribute = source.getAttribute('position');
    // Спільні вершини граней мусять зсуватись однаково, інакше грудка трісне.
    const moved = new Map<string, number>();
    const point = (i: number): Vec => {
      const px = attribute.getX(i), py = attribute.getY(i), pz = attribute.getZ(i);
      const key = `${px.toFixed(3)},${py.toFixed(3)},${pz.toFixed(3)}`;
      let k = moved.get(key);
      if (k === undefined) {
        k = 1 - rough / 2 + rng() * rough;
        moved.set(key, k);
      }
      return [x + px * rx * k, y + py * ry * k, z + pz * rz * k];
    };
    for (let i = 0; i < attribute.count; i += 3) {
      this.tri(point(i), point(i + 1), point(i + 2), color, paint, 0.86 + rng() * 0.28);
    }
    source.dispose();
  }

  /**
   * Тіло з перерізів: кожен — центр, півширина й піввисота. Колір вибирає
   * `paintAt` за номером грані навколо (0 — праворуч, далі вгору) і перерізом.
   */
  loft(
    rings: readonly { readonly at: Vec; readonly w: number; readonly h: number }[],
    sides: number,
    colorAt: (side: number, ring: number) => number,
    axis: 'z' | 'y' = 'z',
  ): void {
    const vertex = (ring: number, i: number): Vec => {
      const r = rings[ring]!;
      const angle = (i / sides) * Math.PI * 2;
      const cos = Math.cos(angle) * r.w, sin = Math.sin(angle) * r.h;
      return axis === 'z'
        ? [r.at[0] + cos, r.at[1] + sin, r.at[2]]
        : [r.at[0] + cos, r.at[1], r.at[2] - sin];
    };
    for (let ring = 0; ring < rings.length - 1; ring += 1) {
      for (let i = 0; i < sides; i += 1) {
        this.quad(vertex(ring, i), vertex(ring, i + 1), vertex(ring + 1, i + 1), vertex(ring + 1, i), colorAt(i, ring));
      }
    }
    const last = rings.length - 1;
    for (let i = 0; i < sides; i += 1) {
      this.tri(vertex(0, i + 1), vertex(0, i), rings[0]!.at, colorAt(i, 0));
      this.tri(vertex(last, i), vertex(last, i + 1), rings[last]!.at, colorAt(i, last - 1));
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('aData', new THREE.Float32BufferAttribute(this.data, 4));
    if (this.extras.spin) geometry.setAttribute('aSpin', new THREE.Float32BufferAttribute(this.spins, 2));
    if (this.extras.grow) geometry.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.pivots, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** Плями тіні під предметами — одна сітка на всю локацію. */
export class ContactBuilder {
  private readonly positions: number[] = [];
  private readonly discs: number[] = [];

  add(x: number, z: number, rx: number, rz = rx, rotation = 0): void {
    const cos = Math.cos(rotation), sin = Math.sin(rotation);
    const corner = (u: number, v: number) => {
      const px = u * rx, pz = v * rz;
      this.positions.push(x + px * cos + pz * sin, 0.012, z - px * sin + pz * cos);
      this.discs.push(u, v);
    };
    corner(-1, -1); corner(-1, 1); corner(1, 1);
    corner(-1, -1); corner(1, 1); corner(1, -1);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('aDisc', new THREE.Float32BufferAttribute(this.discs, 2));
    return geometry;
  }
}

export interface Halo {
  readonly at: Vec;
  readonly color: number;
  /** Метри. */
  readonly size: number;
  readonly power: number;
  readonly phase: number;
  readonly spin?: readonly [number, number];
  readonly drifting?: boolean;
}

export function haloGeometry(halos: readonly Halo[], withSpin: boolean): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const data: number[] = [];
  const spins: number[] = [];
  for (const halo of halos) {
    positions.push(...halo.at);
    scratch.setHex(halo.color);
    colors.push(scratch.r, scratch.g, scratch.b);
    data.push(halo.size, halo.phase, halo.power, halo.drifting ? 1 : 0);
    spins.push(...(halo.spin ?? [0, 0]));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aHalo', new THREE.Float32BufferAttribute(data, 4));
  if (withSpin) geometry.setAttribute('aSpin', new THREE.Float32BufferAttribute(spins, 2));
  return geometry;
}

/** Картки для туману й променів: центр, ширина, висота, зерно. */
export function cardGeometry(cards: readonly { readonly at: Vec; readonly w: number; readonly h: number; readonly seed: number }[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const centers: number[] = [];
  const data: number[] = [];
  for (const card of cards) {
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
      positions.push(x, y, 0);
      centers.push(...card.at);
      data.push(card.w, card.h, card.seed, 0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aCenter', new THREE.Float32BufferAttribute(centers, 3));
  geometry.setAttribute('aCard', new THREE.Float32BufferAttribute(data, 4));
  return geometry;
}
