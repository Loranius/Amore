// Провідник: рудий пес із бейджем. Ліпиться з перерізів, рухається кодом.
// Він єдиний кольоровий у тихому місті — за ним і йдеш.
import * as THREE from 'three';
import { shortestAngle } from '../../core/look';
import type { FrameState } from '../types';
import { Builder } from '../../render/builder';

const COAT = 0xc8813d;
const COAT_DARK = 0x6f4427;
const CREAM = 0xf3e2c0;
const NOSE = 0x1d1816;
const PINK = 0xe08078;
const STRAP = 0x2f8f86;

const HIP = { y: 0.47, z: -0.25 };
const TROT_SPEED = 2.6;

type Paint = (side: number, ring: number) => number;

function part(material: THREE.Material, draw: (b: Builder) => void): THREE.Mesh {
  const b = new Builder();
  draw(b);
  return new THREE.Mesh(b.build(), material);
}

/** Грані навколо: 8 боків, 2 — верх, 6 — низ. */
const coat: Paint = (side) => (side === 1 || side === 2 ? COAT_DARK : side === 5 || side === 6 ? CREAM : COAT);

export class Dog {
  readonly root = new THREE.Group();
  readonly meshes: THREE.Mesh[] = [];

  private readonly body = new THREE.Group();
  private readonly neck = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly front: THREE.Group[] = [];
  private readonly rear: { readonly upper: THREE.Group; readonly lower: THREE.Group }[] = [];
  private readonly ears: THREE.Mesh[] = [];
  private readonly lids: THREE.Mesh[] = [];

  private sit = 1;
  private stride = 0;
  private headYaw = 0;
  private headPitch = 0;
  private destination: { x: number; z: number } | null = null;
  /** Радість: хвіст пришвидшується, коли щось ожило. */
  joy = 0;

  constructor(private readonly material: THREE.Material) {
    this.body.position.set(0, HIP.y, HIP.z);
    this.root.add(this.body);

    this.body.add(this.keep(part(material, (b) => {
      b.loft([
        { at: [0, 0.03, -0.13], w: 0.05, h: 0.07 },
        { at: [0, 0.03, -0.08], w: 0.115, h: 0.13 },
        { at: [0, 0.03, 0.05], w: 0.132, h: 0.148 },
        { at: [0, 0.045, 0.22], w: 0.118, h: 0.128 },
        { at: [0, 0.04, 0.38], w: 0.142, h: 0.172 },
        { at: [0, 0.05, 0.50], w: 0.132, h: 0.168 },
        { at: [0, 0.07, 0.57], w: 0.075, h: 0.10 },
      ], 8, coat);
    })));

    // ── Шия й голова ──
    this.neck.position.set(0, 0.13, 0.49);
    this.body.add(this.neck);
    this.neck.add(this.keep(part(material, (b) => {
      b.loft([
        { at: [0, -0.08, -0.05], w: 0.10, h: 0.12 },
        { at: [0, 0.08, 0.02], w: 0.088, h: 0.10 },
        { at: [0, 0.17, 0.07], w: 0.08, h: 0.085 },
      ], 8, (side) => (side === 1 || side === 2 ? COAT_DARK : side >= 4 && side <= 7 ? CREAM : COAT));
      // Череп → морда.
      b.loft([
        { at: [0, 0.225, -0.035], w: 0.055, h: 0.06 },
        { at: [0, 0.235, 0.01], w: 0.098, h: 0.092 },
        { at: [0, 0.232, 0.095], w: 0.098, h: 0.088 },
        { at: [0, 0.205, 0.155], w: 0.062, h: 0.060 },
        { at: [0, 0.192, 0.235], w: 0.046, h: 0.043 },
        { at: [0, 0.192, 0.268], w: 0.030, h: 0.028 },
      ], 8, (side, ring) => {
        if (ring >= 3) return side === 1 || side === 2 ? COAT : CREAM;
        if (side >= 5 && side <= 6) return CREAM;
        return side === 1 || side === 2 ? (ring < 2 ? COAT_DARK : COAT) : COAT;
      });
      b.box(0, 0.196, 0.268, 0.042, 0.032, 0.026, NOSE, {}, 0.8);
      for (const side of [-1, 1]) {
        b.box(side * 0.056, 0.238, 0.118, 0.030, 0.034, 0.030, NOSE, {}, 0.75);
        b.box(side * 0.050, 0.258, 0.137, 0.009, 0.009, 0.008, 0xffffff);
        // Світлі «брови» роблять вираз уважним.
        b.box(side * 0.046, 0.283, 0.104, 0.034, 0.012, 0.026, CREAM);
      }
      b.box(0, 0.138, 0.205, 0.034, 0.014, 0.075, PINK);
    })));
    for (const side of [-1, 1]) {
      const ear = this.keep(part(material, (b) => {
        // Праве вухо стоїть, ліве навпіл зламане — вічно чимось здивований.
        if (side > 0) {
          b.beam([0, 0, 0], [0.012, 0.135, -0.012], 0.045, 4, COAT_DARK, {}, 0.004);
        } else {
          b.beam([0, 0, 0], [-0.012, 0.075, 0], 0.045, 4, COAT_DARK, {}, 0.032);
          b.beam([-0.012, 0.072, 0], [-0.052, 0.03, 0.055], 0.034, 4, COAT, {}, 0.004);
        }
      }));
      ear.position.set(side * 0.062, 0.30, 0.005);
      this.ears.push(ear);
      this.neck.add(ear);
      const lid = this.keep(part(material, (b) => b.box(0, 0, 0, 0.036, 0.040, 0.032, COAT)));
      lid.position.set(side * 0.057, 0.236, 0.119);
      lid.visible = false;
      this.lids.push(lid);
      this.neck.add(lid);
    }

    // ── Нашийник і бейдж ──
    const badge = this.keep(part(material, (b) => {
      b.beam([0, 0.03, 0.0], [0, 0.065, 0.013], 0.108, 10, STRAP, {}, 0.106);
      for (const side of [-1, 1]) b.beam([side * 0.075, 0.03, 0.09], [side * 0.012, -0.035, 0.205], 0.008, 4, STRAP);
      b.at(0, -0.165, 0.205, 0, () => {
        b.box(0, 0, 0, 0.115, 0.135, 0.012, 0xfdfaf0);
        b.box(0, 0.105, 0.003, 0.116, 0.031, 0.012, 0xe8683a);
        b.box(-0.028, 0.035, 0.004, 0.040, 0.052, 0.012, COAT_DARK);
        b.box(0.026, 0.072, 0.004, 0.044, 0.009, 0.012, 0x4b4b4b);
        b.box(0.026, 0.054, 0.004, 0.044, 0.007, 0.012, 0x9a9a92);
        b.box(0.026, 0.038, 0.004, 0.034, 0.007, 0.012, 0x9a9a92);
        b.box(0, 0.013, 0.004, 0.092, 0.010, 0.012, STRAP);
      });
    }));
    this.neck.add(badge);

    // ── Хвіст: бублик угору ──
    this.tail.position.set(0, 0.10, -0.11);
    this.body.add(this.tail);
    this.tail.add(this.keep(part(material, (b) => {
      b.loft([
        { at: [0, 0, 0], w: 0.034, h: 0.034 },
        { at: [0, 0.11, -0.10], w: 0.046, h: 0.046 },
        { at: [0, 0.23, -0.115], w: 0.052, h: 0.052 },
        { at: [0, 0.32, -0.05], w: 0.040, h: 0.040 },
        { at: [0, 0.345, 0.03], w: 0.012, h: 0.012 },
      ], 6, (_side, ring) => (ring >= 2 ? CREAM : COAT), 'z');
    })));

    // ── Лапи ──
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.082, 0.0, 0.42);
      leg.add(this.keep(part(material, (b) => {
        b.beam([0, 0.05, 0], [0, -0.20, 0.005], 0.070, 6, COAT, {}, 0.044);
        b.beam([0, -0.19, 0.005], [0, -0.44, 0.01], 0.044, 6, CREAM, {}, 0.038);
        b.box(0, -0.468, 0.028, 0.092, 0.055, 0.125, CREAM, {}, 0.80);
      })));
      this.front.push(leg);
      this.body.add(leg);

      const upper = new THREE.Group();
      upper.position.set(side * 0.088, HIP.y - 0.01, HIP.z - 0.01);
      upper.add(this.keep(part(material, (b) => {
        b.beam([0, 0.09, -0.01], [0, -0.08, 0.0], 0.070, 7, COAT, {}, 0.104);
        b.beam([0, -0.08, 0.0], [0, -0.22, 0.0], 0.104, 7, COAT, {}, 0.050);
      })));
      const lower = new THREE.Group();
      lower.position.set(0, -0.20, 0);
      lower.add(this.keep(part(material, (b) => {
        b.beam([0, 0.02, 0], [0, -0.23, 0], 0.050, 6, COAT, {}, 0.036);
        b.box(0, -0.262, 0.028, 0.092, 0.055, 0.135, CREAM, {}, 0.80);
      })));
      upper.add(lower);
      this.rear.push({ upper, lower });
      this.root.add(upper);
    }
    this.root.scale.setScalar(1.22);
    this.applyPose(0);
  }

  private keep(mesh: THREE.Mesh): THREE.Mesh {
    mesh.material = this.material;
    this.meshes.push(mesh);
    return mesh;
  }

  get position(): THREE.Vector3 {
    return this.root.position;
  }

  goTo(x: number, z: number, instant: boolean): void {
    if (instant) {
      this.root.position.set(x, 0, z);
      this.destination = null;
      this.sit = 1;
      return;
    }
    this.destination = { x, z };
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
        this.destination = null;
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
    this.stride = moving ? this.stride + dt * 11 : this.stride * Math.exp(-dt * 8);
    this.joy = Math.max(0, this.joy - dt * 0.12);

    // Голова стежить за гравчинею.
    const headHeight = 1.0;
    const toEye = Math.hypot(eye.x - this.root.position.x, eye.z - this.root.position.z);
    const yawToEye = shortestAngle(this.root.rotation.y, Math.atan2(eye.x - this.root.position.x, eye.z - this.root.position.z));
    const watch = moving ? 0.25 : 1;
    const targetYaw = Math.max(-0.9, Math.min(0.9, yawToEye)) * watch;
    const targetPitch = -Math.atan2(eye.y - headHeight, toEye) * watch;
    const ease = 1 - Math.exp(-dt * 5);
    this.headYaw += (targetYaw - this.headYaw) * ease;
    this.headPitch += (targetPitch - this.headPitch) * ease;
    this.applyPose(time);
  }

  private applyPose(time: number): void {
    const s = this.sit;
    const tilt = -0.92 * s;
    const breath = Math.sin(time * 2.1) * 0.006;
    const swing = Math.sin(this.stride) * 0.55 * (1 - s);
    const swingBack = Math.sin(this.stride + Math.PI) * 0.55 * (1 - s);
    const bounce = Math.abs(Math.sin(this.stride)) * 0.035 * (1 - s);

    const drop = 0.315 * s;
    this.body.position.set(0, HIP.y - drop + bounce + breath, HIP.z);
    this.body.rotation.x = tilt;

    // Передні стоять рівно, хоч як нахилене тіло.
    this.front.forEach((leg, i) => {
      leg.rotation.x = -tilt + (i === 0 ? swing : swingBack);
      leg.scale.y = 1 + 0.09 * s;
    });
    this.rear.forEach(({ upper, lower }, i) => {
      const step = i === 0 ? swingBack : swing;
      upper.position.y = HIP.y - 0.01 - drop * 1.02 + bounce;
      upper.rotation.x = 0.16 * (1 - s) - 1.52 * s + step;
      upper.rotation.z = (i === 0 ? -1 : 1) * 0.16 * s;
      lower.rotation.x = -0.18 * (1 - s) + 1.50 * s + Math.max(0, -step) * 0.7;
    });

    this.neck.rotation.set(-tilt + this.headPitch * 0.75 + Math.sin(time * 0.9) * 0.02, this.headYaw * 0.85, Math.sin(time * 0.43) * 0.07);
    const wag = 5.5 + this.joy * 9;
    this.tail.rotation.set(-tilt * 0.55, 0, Math.sin(time * wag) * (0.20 + this.joy * 0.35));
    // Вухо інколи смикається, очі кліпають.
    const twitch = Math.max(0, Math.sin(time * 0.71) - 0.965) * 9;
    this.ears[1]!.rotation.z = -twitch;
    const blink = Math.sin(time * 1.13) > 0.988 || Math.sin(time * 0.47 + 2) > 0.994;
    for (const lid of this.lids) lid.visible = blink;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
  }
}
