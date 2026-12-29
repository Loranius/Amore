// Набір, з якого складено секрети: прості форми, кожна зі своїм кольором, зварені
// в одну сітку. Файлів вони не додають, тож місце вантажиться не довше.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Spot } from '../../core/look';
import type { FrameState } from '../types';
import type { Stage } from '../stage';

type Vec = readonly [x: number, y: number, z: number];

export interface Placed {
  readonly at?: Vec;
  readonly turn?: Vec;
  readonly scale?: Vec;
  /** Сяйво, 0…1: вікно, лампа, жарина. */
  readonly glow?: number;
  /** Скільки разів фактура лягає вздовж. */
  readonly tile?: readonly [number, number];
}

/** Секрет на місці. `found` — його вже знято, тепер він може поводитись інакше. */
export interface Egg {
  readonly id: string;
  update?(frame: FrameState, found: boolean): void;
}

export class Model {
  private readonly parts: THREE.BufferGeometry[] = [];

  put(shape: THREE.BufferGeometry, color: number, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], glow = 0, tile = [1, 1] }: Placed = {}): this {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    const place = new THREE.Object3D();
    place.position.set(...at);
    place.rotation.set(...turn, 'YXZ');
    place.scale.set(...scale);
    place.updateMatrix();
    geometry.applyMatrix4(place.matrix);
    const { r, g, b } = new THREE.Color(color);
    const count = geometry.attributes.position!.count;
    const tint = new Float32Array(count * 4);
    // Тон лежить удвічі тихіший: шейдер його подвоює.
    for (let i = 0; i < count; i += 1) tint.set([r / 2, g / 2, b / 2, glow], i * 4);
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tint, 4));
    geometry.setAttribute('aLight', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const uv = geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < count; i += 1) uv.setXY(i, uv.getX(i) * tile[0], uv.getY(i) * tile[1]);
    this.parts.push(geometry);
    return this;
  }

  box(color: number, size: Vec, placed?: Placed): this {
    return this.put(new THREE.BoxGeometry(...size), color, placed);
  }

  /** Коробка з круглими краями: кузов, подушка, лампа. */
  soft(color: number, size: Vec, radius: number, placed?: Placed): this {
    return this.put(new RoundedBoxGeometry(...size, 2, radius), color, placed);
  }

  rod(color: number, top: number, bottom: number, height: number, placed?: Placed, sides = 12): this {
    return this.put(new THREE.CylinderGeometry(top, bottom, height, sides), color, placed);
  }

  ball(color: number, radius: number, placed?: Placed): this {
    return this.put(new THREE.SphereGeometry(radius, 16, 11), color, placed);
  }

  cone(color: number, radius: number, height: number, placed?: Placed, sides = 9): this {
    return this.put(new THREE.ConeGeometry(radius, height, sides), color, placed);
  }

  ring(color: number, radius: number, tube: number, placed?: Placed): this {
    return this.put(new THREE.TorusGeometry(radius, tube, 8, 20), color, placed);
  }

  /** Хутро: пасма від центра `at`, усі злегка вниз. */
  fur(colors: readonly number[], at: Vec, radii: Vec, count: number, length: number, rng: () => number): this {
    const up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3(), turn = new THREE.Quaternion(), euler = new THREE.Euler();
    for (let i = 0; i < count; i += 1) {
      const y = 1 - (2 * (i + 0.5)) / count, flat = Math.sqrt(1 - y * y), a = i * 2.39996;
      way.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
      const root: Vec = [at[0] + way.x * radii[0], at[1] + way.y * radii[1], at[2] + way.z * radii[2]];
      way.y -= 0.9 + rng() * 0.5;
      euler.setFromQuaternion(turn.setFromUnitVectors(up, way.normalize()), 'YXZ');
      const size = length * (0.75 + rng() * 0.5);
      this.put(new THREE.ConeGeometry(size * 0.3, size, 4, 1, true), colors[i % colors.length]!, { at: root, turn: [euler.x, euler.y, euler.z] });
    }
    return this;
  }

  /** `grounded` — біля землі темніше: сонця під річчю нема, а карти світла в неї теж. */
  build(grounded = true): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    if (!grounded) return merged;
    const { position, aTint } = merged.attributes as Record<string, THREE.BufferAttribute>;
    for (let i = 0; i < position!.count; i += 1) {
      const shade = 0.55 + 0.45 * Math.min(1, Math.max(0, position!.getY(i) / 0.7));
      aTint!.setXYZ(i, aTint!.getX(i) * shade, aTint!.getY(i) * shade, aTint!.getZ(i) * shade);
    }
    return merged;
  }
}

/** Де стоїть річ: група в минулому. Її не ріжуть ні хвиля, ні латки. */
export function stand(stage: Stage, { x, y, z }: Spot, yaw: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  stage.root.add(group);
  return group;
}

/** М'яка тінь під річчю. */
export function shadow(stage: Stage, parent: THREE.Object3D, width: number, depth: number, at: readonly [number, number] = [0, 0]): void {
  const x = width / 2, z = depth / 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -x, 0, -z, -x, 0, z, x, 0, z, -x, 0, -z, x, 0, z, x, 0, -z,
  ].map((v, i) => (i % 3 === 0 ? v + at[0] : i % 3 === 2 ? v + at[1] : 0.02)), 3));
  geometry.setAttribute('aDisc', new THREE.Float32BufferAttribute([-1, -1, -1, 1, 1, 1, -1, -1, 1, 1, 1, -1], 2));
  stage.shade(geometry, parent);
}
