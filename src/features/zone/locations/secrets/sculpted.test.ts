import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readPack } from '../../render/assets';

const load = (name: string) => {
  const file = readFileSync(new URL(`./assets/${name}.bin`, import.meta.url));
  const raw = gunzipSync(file);
  return { bytes: file.byteLength, pack: readPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer) };
};

/** Скільки тисяч трикутників і мегабайтів дозволено набору: понад це секрети важчі за саме місце. */
const LIMITS = { van: [30, 0.5], agent: [40, 0.4], forest: [85, 1.8], yard: [95, 1.3], city: [60, 0.9], flat: [70, 1.4], pool: [20, 0.3], board: [15, 0.3], corridor: [14, 0.2], wall: [25, 0.5], studio: [90, 1.7] } as const;

describe('ліплені секрети', () => {
  it.each(Object.entries(LIMITS))('%s вкладається в межу', (name, [thousands, megabytes]) => {
    const { bytes, pack } = load(name);
    const triangles = pack.header.meshes.reduce((sum, mesh) => sum + mesh.indices / 3, 0);
    expect(triangles).toBeGreaterThan(1000);
    expect(triangles).toBeLessThan(thousands * 1000);
    expect(bytes).toBeLessThan(megabytes * 1024 * 1024);
  });

  it('у сітках нема зламаних чисел', () => {
    for (const name of Object.keys(LIMITS)) {
      const { pack } = load(name);
      for (const { name: id } of pack.header.meshes) {
        const { array } = pack.geometry(id).getAttribute('position');
        expect(array.every(Number.isFinite), `${name}: ${id}`).toBe(true);
      }
    }
  });
});
