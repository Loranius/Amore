import { describe, expect, it } from 'vitest';
import { readGalleryPlace, writeGalleryPlace } from './memoriesPlace';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
};

describe('місце в архіві після «назад» (ADR-0251)', () => {
  it('збережений спогад читається назад', () => {
    const storage = memory();
    writeGalleryPlace(storage, 41);
    expect(readGalleryPlace(storage)).toBe(41);
  });

  it('старий чи зіпсований запис і відсутнє сховище — місця немає, а не падіння', () => {
    const storage = memory();
    expect(readGalleryPlace(storage)).toBeNull();
    storage.setItem('amore:memories-place', '{"top":900,"shown":24}');
    expect(readGalleryPlace(storage)).toBeNull();
    expect(readGalleryPlace(null)).toBeNull();
    expect(() => writeGalleryPlace(null, 1)).not.toThrow();
  });
});
