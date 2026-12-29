// Набір, з якого складено секрети: прості форми, кожна зі своїм кольором, зварені
// в одну сітку. Файлів вони не додають, тож місце вантажиться не довше.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Spot } from '../../core/look';
import type { Pack } from '../../render/assets';
import type { Textured } from '../../render/world';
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

/** Гуркіт грози — єдиний звук, про який секрет просить гру. */
export type Thunder = () => void;

/**
 * Секрет на місці. `since` — скільки секунд тому його знято: від'ємне — ще ні,
 * нескінченність — раніше, ніж відкрили гру, тож сценка вже скінчилась.
 */
export interface Egg {
  readonly id: string;
  update?(frame: FrameState, since: number, thunder: Thunder): void;
}

/** Виліплене в `tools/zone_assets/eggs.py`: у заголовку — суглоби рухомих частин. */
export type Sculpted = Pack<{ readonly joints: Readonly<Record<string, readonly [number, number, number]>> }>;

/** Частина тіла на своєму суглобі: обертай групу — вона зігнеться там, де треба. */
export function part(stage: Stage, pack: Sculpted, name: string, parent: THREE.Object3D, dress: Partial<Textured> = {}): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...(pack.header.joints[name] ?? [0, 0, 0] as const));
  parent.add(group);
  stage.dressed(pack.geometry(name), { map: stage.grain, flat: true, ...dress, epoch: 'then' }, group);
  return group;
}

export interface Person {
  readonly root: THREE.Group;
  readonly armR: THREE.Group;
  readonly armL: THREE.Group;
  readonly legR: THREE.Group;
  readonly legL: THREE.Group;
}

/** Людина з п'яти частин, лицем до +z. */
export function person(stage: Stage, pack: Sculpted, name: string, parent: THREE.Object3D, [x, z, turn, size]: readonly [x: number, z: number, turn: number, size: number], dress: Partial<Textured> = {}): Person {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = turn;
  root.scale.setScalar(size);
  parent.add(root);
  part(stage, pack, `${name}/body`, root, dress);
  const [armR, armL, legR, legL] = (['arm-r', 'arm-l', 'leg-r', 'leg-l'] as const).map((limb) => part(stage, pack, `${name}/${limb}`, root, dress));
  shadow(stage, root, 1, 0.9);
  return { root, armR: armR!, armL: armL!, legR: legR!, legL: legL! };
}

/** Плавно від 0 до 1, поки `t` іде від `from` до `to`. */
export const ease = (t: number, from: number, to: number): number => THREE.MathUtils.smoothstep(t, from, to);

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
  stage.shade(patch(width, depth, at), parent);
}

/** Пляма тіні на землі. */
export function patch(width: number, depth: number, at: readonly [number, number] = [0, 0]): THREE.BufferGeometry {
  const x = width / 2, z = depth / 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -x, 0, -z, -x, 0, z, x, 0, z, -x, 0, -z, x, 0, z, x, 0, -z,
  ].map((v, i) => (i % 3 === 0 ? v + at[0] : i % 3 === 2 ? v + at[1] : 0.02)), 3));
  geometry.setAttribute('aDisc', new THREE.Float32BufferAttribute([-1, -1, -1, 1, 1, 1, -1, -1, 1, 1, 1, -1], 2));
  return geometry;
}
