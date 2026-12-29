import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { readPack } from '../../render/assets';
import { SECRETS_AT } from '../../story/secrets';
import type { Stage } from '../stage';
import { visitor } from './flat';
import type { Sculpted } from './model';

/** Скло, зовнішній край підвіконня й боки прорізу: `window` у `tools/zone_assets/kvartyra.py`. */
const GLASS = 0.16, LEDGE = 0.36, SILL = 0.92, WALL = 0.3, OPENING = [2.72, 3.92] as const;

describe('гість за кухонним вікном', () => {
  it('жодним рухом не проходить крізь скло, підвіконня й стіну', () => {
    const raw = gunzipSync(readFileSync(new URL('./assets/flat.bin', import.meta.url)));
    const pack = readPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer) as Sculpted;
    const stage = { grain: null, dressed: (geometry: THREE.BufferGeometry, _: unknown, parent: THREE.Object3D) => parent.add(new THREE.Mesh(geometry)), shade: () => undefined } as unknown as Stage;
    const { base, yaw } = SECRETS_AT.kvartyra!.find(({ id }) => id === 'kva-guest')!;
    const group = new THREE.Group();
    group.position.set(base.x, base.y, base.z);
    group.rotation.y = yaw;
    const guest = visitor(stage, pack, group), at = new THREE.Vector3();
    const broken: string[] = [];
    let nearest = Infinity;
    for (let since = -1; since < 16; since += 0.1) {
      // Кожну мить — у чотирьох фазах похитування: воно йде за годинником, а не за сценкою.
      for (let phase = 0; phase < 4; phase += 1) {
        guest.pose(phase * 0.9 + since, since);
        group.updateMatrixWorld(true);
        guest.root.traverse((part) => {
          if (!(part instanceof THREE.Mesh)) return;
          const { position } = (part.geometry as THREE.BufferGeometry).attributes;
          for (let i = 0; i < position!.count; i += 3) {
            at.fromBufferAttribute(position!, i).applyMatrix4(part.matrixWorld);
            nearest = Math.min(nearest, at.z);
            const inWall = at.z < WALL && (at.x < OPENING[0] || at.x > OPENING[1]);
            if (at.z < GLASS || (at.z < LEDGE && at.y < SILL && at.x < OPENING[1]) || inWall) broken.push(`${since.toFixed(1)}: ${at.toArray().map((v) => v.toFixed(2)).join(' ')}`);
          }
        });
      }
    }
    expect(broken.slice(0, 5)).toEqual([]);
    // І таки дістає до шибки: інакше не стукає, а махає здалеку.
    expect(nearest).toBeLessThan(GLASS + 0.08);
  });
});
