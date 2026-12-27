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
const frame = (time: number) => ({ dt: 1 / 60, time, eye: new THREE.Vector3(0, 1.6, 4), life: new Map<string, number>() });

const bounds = (dog: Dog) => {
  dog.root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(dog.root, true);
};

it('важить мало й має всі частини', () => {
  expect(statSync(FILE).size).toBeLessThan(600 * 1024);
  expect(pack.header.meshes.map(({ name }) => name).sort())
    .toEqual(['body', 'ear', 'front', 'lid', 'neck', 'shin', 'tail', 'thigh']);
});

it('спина чорна, шия руда', () => {
  const mean = (part: string, keep: (x: number, y: number, z: number) => boolean) => {
    const geometry = pack.geometry(part);
    const at = geometry.getAttribute('position'), tint = geometry.getAttribute('aTint');
    const sum = [0, 0, 0];
    let count = 0;
    for (let i = 0; i < at.count; i += 1) {
      if (!keep(at.getX(i), at.getY(i), at.getZ(i))) continue;
      [tint.getX(i), tint.getY(i), tint.getZ(i)].forEach((value, k) => { sum[k]! += (value * 2) ** 2; });
      count += 1;
    }
    expect(count).toBeGreaterThan(50);
    return sum.map((value) => value / count);
  };
  const back = mean('body', (_, y, z) => y > 0.1 && z < 0.2);
  expect(Math.max(...back)).toBeLessThan(0.04);
  const nape = mean('neck', (_, y, z) => z < 0 && y > 0 && y < 0.08);
  expect(nape[0]!).toBeGreaterThan(0.2);
  expect(nape[0]! / nape[2]!).toBeGreaterThan(4);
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
