// Мотузки, стовпчики, прищіпки й гірлянди. Дрібного й тонкого тут багато, а
// форма проста, тож складається воно просто в грі, однією сіткою.
import * as THREE from 'three';
import type { Halo } from '../../render/builder';
import { FRAME, type Hanging } from './layout';

type Vec = readonly [x: number, y: number, z: number];
type Tint = readonly [r: number, g: number, b: number];

const WOOD: Tint = [0.30, 0.17, 0.09];
const ROPE: Tint = [0.62, 0.52, 0.36];
const WIRE: Tint = [0.05, 0.06, 0.07];
const PEG: Tint = [0.86, 0.62, 0.32];
const BULBS = [0xffc271, 0xff9a5c, 0xffe2a6, 0xffb060] as const;

/** Збирач простих тіл із кольором і лампами у вершинах. */
class Pile {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly tint: number[] = [];
  private readonly light: number[] = [];

  /** Чотирикутник проти годинникової, якщо дивитись на лице. */
  private quad(corners: readonly [Vec, Vec, Vec, Vec], tint: Tint, lamp: number): void {
    const [a, b, c, d] = corners;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize();
    for (const p of [a, b, c, a, c, d]) {
      this.position.push(...p);
      this.normal.push(n.x, n.y, n.z);
      this.tint.push(tint[0] / 2, tint[1] / 2, tint[2] / 2, 0);
      this.light.push(0.8, lamp * (0.7 + 0.3 * Math.abs(n.x + n.z * 0.4)));
    }
  }

  /** Брусок від точки до точки: стовпчик, дріт, мотузка. */
  bar(from: Vec, to: Vec, thick: number, tint: Tint, lamp: number): void {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const along = b.clone().sub(a).normalize();
    const side = new THREE.Vector3().crossVectors(along, Math.abs(along.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(thick / 2);
    const up = new THREE.Vector3().crossVectors(side, along).normalize().multiplyScalar(thick / 2);
    const corner = (end: THREE.Vector3, s: number, t: number): Vec => {
      const p = end.clone().addScaledVector(side, s).addScaledVector(up, t);
      return [p.x, p.y, p.z];
    };
    for (const [s0, t0, s1, t1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) {
      this.quad([corner(a, s1, t1), corner(a, s0, t0), corner(b, s0, t0), corner(b, s1, t1)], tint, lamp);
    }
    this.quad([corner(b, -1, -1), corner(b, 1, -1), corner(b, 1, 1), corner(b, -1, 1)], tint, lamp);
  }

  /** Спинка картки: лицем від глядача. */
  sheet(corners: readonly [Vec, Vec, Vec, Vec], tint: Tint, lamp: number): void {
    this.quad(corners, tint, lamp);
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((this.position.length / 3) * 2), 2));
    geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 4));
    geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(this.light, 2));
    return geometry;
  }
}

const POLE_TOP = 3.7;
const ROPE_TOP = 2.62;

/** Дріт провисає між стовпами; на ньому лампочки. */
function strung(pile: Pile, halos: Halo[], a: Vec, b: Vec, sag: number, bulbs: number, size: number): void {
  const at = (t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  const steps = 8;
  for (let i = 0; i < steps; i += 1) pile.bar(at(i / steps), at((i + 1) / steps), 0.016, WIRE, 0.5);
  for (let i = 0; i < bulbs; i += 1) {
    const [x, y, z] = at((i + 0.5) / bulbs);
    halos.push({ at: [x, y - 0.06, z], color: BULBS[halos.length % BULBS.length]!, size, power: 1.25, phase: halos.length * 1.7 });
  }
}

export interface Rigging {
  readonly geometry: THREE.BufferGeometry;
  readonly halos: readonly Halo[];
}

/** Гірлянди вздовж дороги й мотузки для кадрів. */
export function buildRigging(poles: readonly (readonly (readonly number[])[])[], ropes: readonly (readonly (readonly number[])[])[]): Rigging {
  const pile = new Pile();
  const halos: Halo[] = [];
  for (const row of poles) {
    for (const [i, [x, y]] of row.entries()) {
      pile.bar([x!, 0, -y!], [x!, POLE_TOP, -y!], 0.09, WOOD, 0.16);
      const next = row[i + 1];
      if (next) strung(pile, halos, [x!, POLE_TOP - 0.05, -y!], [next[0]!, POLE_TOP - 0.05, -next[1]!], 0.7, 11, 0.42);
    }
  }
  // Упоперек дороги — через один проліт, щоб колесо попереду лишалось відкритим.
  for (const i of [1, 3]) {
    const [a, b] = [poles[0]![i]!, poles[1]![i]!];
    strung(pile, halos, [a[0]!, POLE_TOP - 0.05, -a[1]!], [b[0]!, POLE_TOP - 0.05, -b[1]!], 0.45, 11, 0.42);
  }
  for (const rope of ropes) {
    for (const [x, y] of [rope[0]!, rope.at(-1)!]) pile.bar([x!, 0, -y!], [x!, ROPE_TOP, -y!], 0.075, WOOD, 0.22);
    for (const [i, [x, y]] of rope.entries()) {
      const next = rope[i + 1];
      if (!next) continue;
      for (const height of [1.93, 1.06]) {
        const over = height + FRAME.height / 2 + 0.045;
        pile.bar([x!, over, -y!], [next[0]!, over, -next[1]!], 0.014, ROPE, 0.8);
      }
      strung(pile, halos, [x!, ROPE_TOP - 0.03, -y!], [next[0]!, ROPE_TOP - 0.03, -next[1]!], 0.06, 2, 0.26);
    }
  }
  return { geometry: pile.geometry(), halos };
}

/** Аркуш кадрів: чотири на п'ять. */
export const SHEET = { columns: 5, rows: 4, width: 256, height: 320 } as const;
/** Біла облямівка картки, частка ширини. */
const BORDER = 0.055;

/** Картки одним полотном: кадр, біла облямівка довкола й дві прищіпки згори. */
export function buildCards(hangings: readonly Hanging[]): { readonly photos: THREE.BufferGeometry; readonly rims: THREE.BufferGeometry } {
  const photos: number[] = [], normals: number[] = [], uv: number[] = [];
  const pile = new Pile();
  for (const { at, yaw, cell } of hangings) {
    const right = [Math.cos(yaw), -Math.sin(yaw)] as const, front = [Math.sin(yaw), Math.cos(yaw)] as const;
    const point = (sx: number, sy: number, out: number): Vec => [at.x + right[0] * sx + front[0] * out, at.y + sy, at.z + right[1] * sx + front[1] * out];
    const w = FRAME.width / 2, h = FRAME.height / 2;
    const u = (cell % SHEET.columns) / SHEET.columns, v = 1 - Math.floor(cell / SHEET.columns) / SHEET.rows;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      photos.push(...point(sx * w, sy * h, 0.012));
      normals.push(front[0], 0, front[1]);
      uv.push(u + (sx + 1) / 2 / SHEET.columns, v - (1 - sy) / 2 / SHEET.rows);
    }
    pile.sheet([point(w, -h, 0), point(-w, -h, 0), point(-w, h, 0), point(w, h, 0)], [0.9, 0.86, 0.76], 0.12);
    for (const side of [-0.6, 0.6]) pile.bar(point(side * w, h - 0.035, 0.02), point(side * w, h + 0.075, 0.02), 0.022, PEG, 0.9);
  }
  const count = photos.length / 3;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(photos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0.5, 0.5, 0.5, 0]).flat(), 4));
  geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0.8, 0.46]).flat(), 2));
  return { photos: geometry, rims: pile.geometry() };
}

/** Одна клітинка аркуша: біла картка, у ній кадр або порожнє місце. */
export function drawCell(c: CanvasRenderingContext2D, cell: number, photo: HTMLImageElement | null): void {
  const { columns, width, height } = SHEET;
  const x = (cell % columns) * width, y = Math.floor(cell / columns) * height, rim = Math.round(width * BORDER);
  c.fillStyle = '#f7f2e6';
  c.fillRect(x, y, width, height);
  const w = width - rim * 2, h = height - rim * 2;
  if (!photo) {
    c.fillStyle = '#e4dac2';
    c.fillRect(x + rim, y + rim, w, h);
    c.fillStyle = '#a0622a';
    c.font = '700 150px "Caveat Variable"';
    c.textAlign = 'center';
    c.fillText('?', x + width / 2, y + height * 0.64);
    return;
  }
  // Як `object-fit: cover`: зайве зрізається порівну з боків. Обрізає полотно, а не
  // рамка джерела: малюнки SVG без власного розміру її розуміють по-своєму.
  const scale = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
  const dw = photo.naturalWidth * scale, dh = photo.naturalHeight * scale;
  c.save();
  c.beginPath();
  c.rect(x + rim, y + rim, w, h);
  c.clip();
  c.drawImage(photo, x + width / 2 - dw / 2, y + height / 2 - dh / 2, dw, dh);
  c.restore();
}
