import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// Дотик по кристалу чи дереву нічого не відкриває (власник, 2026-12-26):
// хроніка починається лише з напису «Історія росту» на головній.

const SRC = join(__dirname, '../..');
const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'))
  .map((name) => join(SRC, name));

describe('вхід у хроніку росту один', () => {
  it('відкриває її лише головна, а не сцена', () => {
    const openers = files
      .filter((file) => /openChronicle\b/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file).replaceAll('\\', '/'))
      .filter((name) => !name.endsWith('chronicle/chronicleStore.ts'));
    expect(openers).toEqual(['features/home/Hero.tsx']);
  });

  it('об’єкти головної не слухають дотиків', () => {
    for (const name of ['v2/CrystalV2Scene.tsx', 'v2/CrystalHomeWorld.tsx', 'treeV2/TreeV2Scene.tsx', 'treeV2/TreeV2World.tsx']) {
      expect(readFileSync(join(SRC, 'features/home/crystal3d', name), 'utf8'), name).not.toMatch(/onClick|onPointerDown|\btap\b/);
    }
  });
});
