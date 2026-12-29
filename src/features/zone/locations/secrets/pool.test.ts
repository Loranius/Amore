import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { readPack } from '../../render/assets';
import type { Stage } from '../stage';
import type { Sculpted } from './model';
import { ooze } from './pool';

const RIM = 5.78;

/** Гість у залі без малювання: `at()` — де він стоїть уздовж дороги від стіни до води; null — його не видно. */
function hall() {
  const raw = gunzipSync(readFileSync(new URL('./assets/pool.bin', import.meta.url)));
  const pack = readPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer) as Sculpted;
  const root = new THREE.Group();
  const stage = {
    root, grain: null, white: null,
    dressed: (geometry: THREE.BufferGeometry, _: unknown, parent: THREE.Object3D) => parent.add(new THREE.Mesh(geometry)),
    shade: () => undefined,
  } as unknown as Stage;
  let water = false, time = 0;
  const egg = ooze(stage, pack, { x: 0, y: 0, z: 0 }, 0, RIM, -1.8, () => water);
  // Гість — єдиний, кого збільшено до 1,12.
  const guest = root.children[0]!.children.find((child) => child.scale.y === 1.12)!;
  return {
    fill: () => { water = true; },
    play(from: number, seconds: number) {
      for (let t = 0; t < seconds; t += 0.05) egg.update!({ time: (time += 0.05), dt: 0.05, eye: { x: 0, y: 1.6, z: 3 }, yaw: 0, life: new Map() }, from + t, () => undefined);
    },
    at: () => (guest.visible ? guest.position.z : null),
  };
}

describe('гість басейну', () => {
  it('у порожню ванну не стрибає: чекає на краю, доки не дійде вода', () => {
    const pool = hall();
    pool.play(0, 40);
    expect(pool.at()).toBeGreaterThan(RIM - 0.5);
    expect(pool.at()).toBeLessThan(RIM);
    pool.fill();
    pool.play(40, 4);
    expect(pool.at()).toBeGreaterThan(RIM + 1);
    pool.play(44, 10);
    expect(pool.at()).toBeNull();
  });

  it('після перезавантаження сидить там, де сидів, а з водою його вже нема', () => {
    const dry = hall();
    dry.play(Infinity, 5);
    expect(dry.at()).toBeLessThan(RIM);
    const wet = hall();
    wet.fill();
    wet.play(Infinity, 5);
    expect(wet.at()).toBeNull();
  });

  it('у повний басейн стрибає одразу', () => {
    const pool = hall();
    pool.fill();
    pool.play(0, 14);
    expect(pool.at()).toBeGreaterThan(RIM + 1);
  });
});
