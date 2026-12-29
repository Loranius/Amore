// Чи ціла провідниця: файл справжній — той самий, що їде на телефон.
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { readPack } from '../render/assets';
import { Dog } from './dog';

const FILE = 'src/features/zone/locations/assets/dog.bin';
const raw = gunzipSync(readFileSync(FILE));
const pack = readPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
const frame = (time: number) => ({ dt: 1 / 60, time, eye: new THREE.Vector3(0, 1.6, 4), yaw: 0, life: new Map<string, number>() });

const bounds = (dog: Dog) => {
  dog.root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(dog.root, true);
};

it('важить мало й має всі частини', () => {
  expect(statSync(FILE).size).toBeLessThan(750 * 1024);
  expect(pack.header.meshes.map(({ name }) => name).sort())
    .toEqual(['body', 'ear-left', 'ear-right', 'front-left', 'front-right', 'lid', 'neck', 'shin', 'tail', 'thigh']);
});

/** Середній колір масті там, де `keep`. */
const coat = (part: string, keep: (x: number, y: number, z: number) => boolean) => {
  const geometry = pack.geometry(part);
  const at = geometry.getAttribute('position'), tint = geometry.getAttribute('aTint');
  const colors: number[][] = [];
  for (let i = 0; i < at.count; i += 1) {
    if (keep(at.getX(i), at.getY(i), at.getZ(i))) colors.push([tint.getX(i), tint.getY(i), tint.getZ(i)].map((value) => (value * 2) ** 2));
  }
  expect(colors.length).toBeGreaterThan(50);
  return { colors, mean: [0, 1, 2].map((k) => colors.reduce((sum, color) => sum + color[k]!, 0) / colors.length) };
};

it('спина чорна, на шиї руді пасма, груди білі', () => {
  expect(Math.max(...coat('body', (_, y, z) => y > 0.1 && z < 0.2).mean)).toBeLessThan(0.03);
  const { colors } = coat('neck', (x, y, z) => z < 0.04 && y > 0 && y < 0.09 && Math.abs(x) > 0.05);
  const ginger = colors.filter(([r, , b]) => r! > 0.05 && r! / b! > 2.2).length / colors.length;
  expect(ginger).toBeGreaterThan(0.08);
  expect(ginger).toBeLessThan(0.7);
  expect(Math.min(...coat('body', (x, y, z) => z > 0.34 && y > 0 && y < 0.1 && Math.abs(x) < 0.03).mean)).toBeGreaterThan(0.4);
});

it('масть несиметрична: права передня лапа біла, ліва руда; кінчик хвоста білий', () => {
  const low = (_: number, y: number) => y < -0.12;
  const right = coat('front-right', low).mean, left = coat('front-left', low).mean;
  expect(right[2]! / right[0]!).toBeGreaterThan(0.75);
  expect(left[2]! / left[0]!).toBeLessThan(0.5);
  expect(Math.min(...coat('tail', (_x, _y, z) => z < -0.2).mean)).toBeGreaterThan(0.4);
  expect(Math.max(...coat('tail', (_x, _y, z) => z > -0.14).mean)).toBeLessThan(0.05);
});

it('і сидячи, і на бігу стоїть на землі, а не в ній', () => {
  const dog = new Dog(pack, new THREE.MeshBasicMaterial());
  dog.goTo(0, 0, true);
  for (let i = 0; i < 90; i += 1) dog.update(frame(i / 60) as never);
  expect(bounds(dog).min.y).toBeGreaterThan(-0.05);
  expect(bounds(dog).min.y).toBeLessThan(0.02);
  dog.goTo(0, 40, false);
  for (let i = 0; i < 120; i += 1) dog.update(frame(i / 60) as never);
  expect(dog.position.z).toBeGreaterThan(1);
  expect(bounds(dog).min.y).toBeGreaterThan(-0.05);
  expect(bounds(dog).min.y).toBeLessThan(0.05);
});

it('у квартирі біжить крізь двері, а не навпростець крізь стіну', () => {
  const dog = new Dog(pack, new THREE.MeshBasicMaterial());
  dog.goTo(0, 0, true);
  dog.goTo(4, 4, false, [{ x: 0, z: 4 }]);
  let corner = Infinity;
  for (let i = 0; i < 900; i += 1) {
    dog.update(frame(i / 60) as never);
    corner = Math.min(corner, Math.hypot(dog.position.x, dog.position.z - 4));
    // Навпростець було б через середину квадрата.
    expect(Math.hypot(dog.position.x - 2, dog.position.z - 2)).toBeGreaterThan(1.5);
  }
  expect(corner).toBeLessThan(0.05);
  expect([dog.position.x, dog.position.z]).toEqual([4, 4]);
  // Нова дорога скасовує недобігану.
  dog.goTo(0, 0, false, [{ x: 0, z: 4 }]);
  dog.goTo(1, 1, true);
  for (let i = 0; i < 60; i += 1) dog.update(frame(20 + i / 60) as never);
  expect([dog.position.x, dog.position.z]).toEqual([1, 1]);
});

it('і на спині, і вві сні лежить на землі, а не в ній; з першим кроком схоплюється', () => {
  for (const rest of ['belly', 'sleep'] as const) {
    const dog = new Dog(pack, new THREE.MeshBasicMaterial());
    dog.goTo(0, 0, true);
    dog.lie(rest);
    let lowest = Infinity;
    for (let i = 0; i < 180; i += 1) {
      dog.update(frame(i / 60) as never);
      if (i > 90) lowest = Math.min(lowest, bounds(dog).min.y);
    }
    expect(dog.asleep).toBe(rest === 'sleep');
    expect(lowest).toBeGreaterThan(-0.09);
    expect(lowest).toBeLessThan(0.04);
    dog.goTo(0, 8, false);
    for (let i = 0; i < 400; i += 1) dog.update(frame(i / 60) as never);
    expect(dog.asleep).toBe(false);
    expect(dog.position.z).toBe(8);
    expect(bounds(dog).min.y).toBeGreaterThan(-0.05);
  }
});

it('назустріч летить, а не дріботить', () => {
  const run = (joy: number) => {
    const dog = new Dog(pack, new THREE.MeshBasicMaterial());
    dog.goTo(0, 0, true);
    dog.joy = joy;
    dog.goTo(0, 40, false);
    for (let i = 0; i < 120; i += 1) dog.update(frame(i / 60) as never);
    return dog.position.z;
  };
  expect(run(1)).toBeGreaterThan(run(0) * 1.7);
});
