import { describe, expect, it } from 'vitest';
import { FINALE, PLACES } from '../locations';
import { OWN_FRAME } from '../core/darkroom';
import { GUIDE_PHOTO, placeholders } from './source';
import { CAPTION_ONLY, FRAME_STAGE, framesFor, hashOf, imageType, isKey, keyFrom, LIMITS, openedStage, passOf, readCaption, readKeys, readLetter, readProgress, readStage, STAGE_PASSES } from './vault';

const OWNER = keyFrom(new Uint8Array(16).fill(7));

describe('місця для фото', () => {
  it('ті самі, що чекає гра, і відкриваються разом зі своєю справою', () => {
    const { memories, roll } = placeholders();
    expect(Object.keys(FRAME_STAGE).filter((id) => !id.startsWith('word-') && !id.startsWith('kin-'))).toEqual([...memories.keys(), ...roll.map(({ id }) => id), OWN_FRAME, GUIDE_PHOTO]);
    expect(CAPTION_ONLY).toEqual(['word-praise', 'word-date', 'word-pet', OWN_FRAME]);
    for (const { stage, targets } of PLACES) for (const id of targets.filter((target) => memories.has(target))) expect(FRAME_STAGE[id], id).toBe(stage);
    for (const { id } of [...roll, { id: OWN_FRAME }, { id: GUIDE_PHOTO }]) expect(FRAME_STAGE[id], id).toBe(FINALE.stage);
  });

  it('невідкрите не віддають, порожнє місце лишається порожнім', () => {
    const rows = [{ id: 'rea-perfume', photo_path: 'x', caption: 'вечір' }, { id: 'lis-cream', photo_path: 'y', caption: 'ранок' }];
    expect(framesFor(0, rows)).toEqual([]);
    expect(framesFor(1, rows)).toEqual([{ id: 'dyt-kit', photo_path: null, caption: '' }, rows[1], { id: 'kiv-laser', photo_path: null, caption: '' }, { id: 'word-praise', photo_path: null, caption: '' }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `kin-${n}`, photo_path: null, caption: '' }))]);
    expect(framesFor(3, rows)).toHaveLength(24);
  });
});

describe('перепустки', () => {
  it('три етапи з однієї: різні, сталі, і жодна не є перепусткою власника', async () => {
    const passes = await Promise.all(STAGE_PASSES.map((kind) => passOf(OWNER, kind)));
    expect(new Set([OWNER, ...passes]).size).toBe(4);
    expect([OWNER, ...passes].every(isKey)).toBe(true);
    expect(await passOf(OWNER, 'morning')).toBe(passes[0]);
    expect(await hashOf(OWNER)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('пульт відкриває більше, але чужому без перепустки — нічого', () => {
    expect(openedStage([1], 0)).toBe(1);
    expect(openedStage([1], 2)).toBe(2);
    expect(openedStage([1, 3], 2)).toBe(3);
    expect(openedStage([0, 0], 3)).toBe(0);
    expect(openedStage([], 3)).toBe(0);
  });

  it('сміття в запиті не зсуває порядку', () => {
    expect(readKeys(['коротка', OWNER, 5])).toEqual(['', OWNER, '']);
    expect(readKeys('x')).toEqual([]);
    expect([readStage(2), readStage(4), readStage('1')]).toEqual([2, null, null]);
  });
});

describe('що приймає сховище', () => {
  const letter = placeholders().letter;

  it('лист — лише цілий; порожні абзаци випадають', () => {
    expect(readLetter({ ...letter, lines: [' Раз ', '', 'Два'] })?.lines).toEqual(['Раз', 'Два']);
    expect(readLetter({ ...letter, formula: { name: 'x' } })).toBeNull();
    expect(readLetter({ ...letter, greeting: 'о'.repeat(LIMITS.short + 1) })).toBeNull();
    expect(readLetter(null)).toBeNull();
  });

  it('підпис і прогрес у своїх межах', () => {
    expect(readCaption('  так  ')).toBe('так');
    expect(readCaption('о'.repeat(LIMITS.caption + 1))).toBeNull();
    expect(readProgress({ version: 1, place: 'lis' })).toEqual({ version: 1, place: 'lis' });
    expect(readProgress({ version: 2 })).toBeNull();
    expect(readProgress({ version: 1, note: 'о'.repeat(LIMITS.progress) })).toBeNull();
  });

  it('фото впізнає за байтами', () => {
    const bytes = (words: string) => new TextEncoder().encode(words);
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(imageType(bytes('RIFF....WEBPVP8 '))).toBe('image/webp');
    expect(imageType(bytes('<svg xmlns'))).toBeNull();
    expect(imageType(new Uint8Array())).toBeNull();
  });
});
