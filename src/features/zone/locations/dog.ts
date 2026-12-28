// Провідниця: чорна коргі з рудими пасмами на шиї й бейджем. Тіло виліплено наперед
// (`tools/zone_assets/dog.py`), рухається вона кодом. Вона єдина кольорова в
// тихому місті — за нею і йдеш.
import * as THREE from 'three';
import { shortestAngle } from '../core/look';
import { loadPack, type Pack } from '../render/assets';
import dogUrl from './assets/dog.bin?url';
import type { FrameState } from './types';

/** Суглоби стоячи, метри. Ті самі точки, від яких ліпились частини. */
const HIP = { y: 0.185, z: -0.165 };
const NECK = { y: 0.090, z: 0.330 };
const SHOULDER = { x: 0.058, y: -0.015, z: 0.285 };
const THIGH = { x: 0.064, y: 0.172, z: -0.165 };
const KNEE = { y: -0.080, z: 0 };
const EAR = { x: 0.058, y: 0.186, z: 0.050 };
/** Праве вухо висить, ліве трохи відстовбурчене. */
const EAR_LIFT = [0, 0.12] as const;
const EYE = { x: 0.0385, y: 0.1535, z: 0.1330 };

/** Трохи більша за справжню: на екрані телефона її має бути видно за десять кроків. */
const SIZE = 1.5;
const TROT_SPEED = 2.6;
/** Нахил тулуба, коли вона сидить. */
const SITTING = 0.5;

export const loadDog = (): Promise<Pack> => loadPack(dogUrl);

interface Flat {
  readonly x: number;
  readonly z: number;
}

export class Dog {
  readonly root = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly body = new THREE.Group();
  /** Тримає шию рівно, хоч як нахилене тіло; голова повертається вже від неї. */
  private readonly nape = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly front: THREE.Group[] = [];
  private readonly rear: { readonly upper: THREE.Group; readonly lower: THREE.Group }[] = [];
  private readonly ears: THREE.Object3D[] = [];
  private readonly lids: THREE.Object3D[] = [];

  private sit = 1;
  private stride = 0;
  private headYaw = 0;
  private headPitch = 0;
  /** Решта дороги після `destination`: двері за дверима. */
  private ahead: Flat[] = [];
  private destination: { x: number; z: number } | null = null;
  /** Радість: хвіст пришвидшується, коли щось ожило. */
  joy = 0;

  constructor(pack: Pack, material: THREE.Material) {
    const shapes = new Map(pack.header.meshes.map(({ name }) => [name, pack.geometry(name)]));
    this.geometries.push(...shapes.values());
    const part = (name: string, parent: THREE.Object3D): THREE.Mesh => {
      const mesh = new THREE.Mesh(shapes.get(name)!, material);
      // Частини дрібні й завжди разом: відсікати їх поодинці дорожче, ніж малювати.
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    };

    this.root.add(this.body);
    part('body', this.body);
    this.nape.position.set(0, NECK.y, NECK.z);
    this.neck.rotation.order = 'YXZ';
    this.nape.add(this.neck);
    this.body.add(this.nape);
    part('neck', this.neck);
    for (const [i, side] of [-1, 1].entries()) {
      const ear = part(i === 0 ? 'ear-right' : 'ear-left', this.neck);
      ear.position.set(side * EAR.x, EAR.y, EAR.z);
      ear.rotation.z = side * EAR_LIFT[i]!;
      this.ears.push(ear);
      const lid = part('lid', this.neck);
      lid.position.set(side * EYE.x, EYE.y, EYE.z);
      lid.visible = false;
      this.lids.push(lid);
    }
    this.tail.position.set(0, 0.088, -0.112);
    this.body.add(this.tail);
    part('tail', this.tail);

    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
      part(side < 0 ? 'front-right' : 'front-left', leg);
      this.front.push(leg);
      this.body.add(leg);

      const upper = new THREE.Group();
      upper.position.set(side * THIGH.x, THIGH.y, THIGH.z);
      part('thigh', upper);
      const lower = new THREE.Group();
      lower.position.set(0, KNEE.y, KNEE.z);
      part('shin', lower);
      upper.add(lower);
      this.rear.push({ upper, lower });
      this.root.add(upper);
    }
    this.root.scale.setScalar(SIZE);
    this.applyPose(0);
  }

  get position(): THREE.Vector3 {
    return this.root.position;
  }

  /** `via` — куди завернути дорогою: у квартирі йдуть крізь двері, а не навпростець. */
  goTo(x: number, z: number, instant: boolean, via: readonly Flat[] = []): void {
    this.ahead = [];
    if (instant) {
      this.root.position.set(x, 0, z);
      this.destination = null;
      this.sit = 1;
      return;
    }
    const [first, ...rest] = [...via, { x, z }];
    this.destination = first!;
    this.ahead = rest;
  }

  update(frame: FrameState): void {
    const { dt, time, eye } = frame;
    let moving = false;
    let facing = Math.atan2(eye.x - this.root.position.x, eye.z - this.root.position.z);
    if (this.destination) {
      const dx = this.destination.x - this.root.position.x;
      const dz = this.destination.z - this.root.position.z;
      const left = Math.hypot(dx, dz);
      const step = TROT_SPEED * dt;
      if (left <= step) {
        this.root.position.set(this.destination.x, 0, this.destination.z);
        this.destination = this.ahead.shift() ?? null;
        moving = this.destination !== null;
        if (moving) facing = this.root.rotation.y;
      } else if (this.sit < 0.35) {
        moving = true;
        facing = Math.atan2(dx, dz);
        this.root.position.x += (dx / left) * step;
        this.root.position.z += (dz / left) * step;
      }
    }
    const wantsSit = this.destination === null ? 1 : 0;
    this.sit += (wantsSit - this.sit) * (1 - Math.exp(-dt * 6));
    this.root.rotation.y += shortestAngle(this.root.rotation.y, facing) * (1 - Math.exp(-dt * 7));
    // Лапи короткі, тож дріботить вона частіше за довгоногого пса.
    this.stride = moving ? this.stride + dt * 15 : this.stride * Math.exp(-dt * 8);
    this.joy = Math.max(0, this.joy - dt * 0.12);

    // Голова стежить за гравчинею.
    const headHeight = 0.72;
    const toEye = Math.hypot(eye.x - this.root.position.x, eye.z - this.root.position.z);
    const yawToEye = shortestAngle(this.root.rotation.y, Math.atan2(eye.x - this.root.position.x, eye.z - this.root.position.z));
    const watch = moving ? 0.25 : 1;
    const targetYaw = Math.max(-0.9, Math.min(0.9, yawToEye)) * watch;
    const targetPitch = Math.max(-0.6, Math.min(0.5, -Math.atan2(eye.y - headHeight, toEye))) * watch;
    const ease = 1 - Math.exp(-dt * 5);
    this.headYaw += (targetYaw - this.headYaw) * ease;
    this.headPitch += (targetPitch - this.headPitch) * ease;
    this.applyPose(time);
  }

  private applyPose(time: number): void {
    const s = this.sit;
    const tilt = -SITTING * s;
    const breath = Math.sin(time * 2.1) * 0.0025;
    const swing = Math.sin(this.stride) * 0.62 * (1 - s);
    const bounce = Math.abs(Math.sin(this.stride)) * 0.014 * (1 - s);

    const drop = 0.098 * s;
    this.body.position.set(0, HIP.y - drop + bounce + breath, HIP.z);
    // На бігу круп ледь погойдується — без цього коргі не коргі.
    this.body.rotation.set(tilt, 0, Math.sin(this.stride) * 0.05 * (1 - s));

    // Передні стоять рівно, хоч як нахилене тіло. Сидячи вони під грудьми довші: шерсть ховає стик.
    const reach = 1 + 0.15 * s;
    this.front.forEach((leg, i) => {
      leg.rotation.x = -tilt + (i === 0 ? swing : -swing);
      leg.scale.y = reach;
    });
    this.rear.forEach(({ upper, lower }, i) => {
      const step = i === 0 ? -swing : swing;
      upper.position.y = THIGH.y - drop * 0.45 + bounce;
      upper.position.z = THIGH.z + 0.012 * s;
      upper.rotation.set(-1.18 * s + step, 0, (i === 0 ? -1 : 1) * 0.20 * s);
      lower.rotation.x = 1.18 * s + Math.max(0, -step) * 0.7;
    });

    this.nape.rotation.x = -tilt * 0.86;
    this.neck.rotation.set(this.headPitch * 0.75 + Math.sin(time * 0.9) * 0.02, this.headYaw * 0.85, Math.sin(time * 0.43) * 0.07);
    const wag = 7 + this.joy * 10;
    this.tail.rotation.set(-tilt * 0.8, Math.sin(time * wag) * (0.42 + this.joy * 0.35), 0);
    // Вухо інколи смикається, очі кліпають.
    const twitch = Math.max(0, Math.sin(time * 0.71) - 0.965) * 9;
    this.ears[1]!.rotation.z = EAR_LIFT[1] + twitch;
    const blink = Math.sin(time * 1.13) > 0.988 || Math.sin(time * 0.47 + 2) > 0.994;
    for (const lid of this.lids) lid.visible = blink;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
  }
}
