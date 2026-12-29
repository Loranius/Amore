import { describe, expect, it } from 'vitest';
import type { Desk } from '../content/vault';
import { CAPTION_ONLY, FRAME_STAGE } from '../content/vault';
import { EMPTY_PROGRESS } from '../core/save';
import { PLACES } from '../locations';
import { missing, paragraphs, SLOTS, whereabouts } from './desk';
import { qrCells } from './qr';

const full: Desk = {
  stage: 0, progress: null, progressAt: null,
  frames: Object.keys(FRAME_STAGE).map((id) => ({ id, caption: 'так', path: CAPTION_ONLY.includes(id) ? null : id, url: null })),
  letter: { greeting: 'а', lines: ['б'], sign: 'в', formula: { name: 'г', top: 'ґ', heart: 'д', base: 'е' } },
};

describe('пульт', () => {
  it('має місце для кожного кадру, і кожне названо', () => {
    expect(SLOTS.map(({ id }) => id)).toEqual(Object.keys(FRAME_STAGE));
    expect(SLOTS.every(({ title, where }) => title && where)).toBe(true);
    expect(new Set(SLOTS.map(({ title }) => title)).size).toBe(SLOTS.length);
  });

  it('каже, чого бракує, і мовчить, коли все є', () => {
    expect(missing(full)).toEqual([]);
    const frames = full.frames.map((frame) => (frame.id === 'roll-2' ? { ...frame, path: null, caption: '' } : frame));
    expect(missing({ ...full, frames })).toEqual(['Фото: ще 1', 'Підписи: ще 1']);
    expect(missing({ ...full, letter: null })).toHaveLength(2);
    expect(missing({ ...full, letter: { ...full.letter!, formula: { ...full.letter!.formula, base: '' } } })).toEqual(['Формулу парфуму не дописано']);
  });

  it('нагадує про сліди проб: чужий прогрес і відкриті етапи', () => {
    expect(missing({ ...full, progress: EMPTY_PROGRESS, stage: 2 })).toHaveLength(2);
  });

  it('показує, де гра зараз', () => {
    expect(whereabouts(null)).toBeNull();
    const [first, second] = PLACES;
    expect(whereabouts({ ...EMPTY_PROGRESS, place: second!.id, memories: first!.targets })).toMatchObject({ closed: 1, of: PLACES.length, letter: false });
    expect(whereabouts(EMPTY_PROGRESS)!.place).toBe('ще на порозі');
  });

  it('абзаци — за порожнім рядком', () => {
    expect(paragraphs('Раз\nдва\n\n\n Три ')).toEqual(['Раз\nдва', 'Три']);
  });

  it('код має білі поля з чотирьох клітинок', () => {
    const cells = qrCells('https://example.test/zone.html#k=abcdefghijklmnopqrstuv');
    expect(cells.length).toBe(cells[0]!.length);
    expect([...cells.slice(0, 4), ...cells.slice(-4)].flat().some(Boolean)).toBe(false);
    expect(cells[4]!.slice(4, 11).every(Boolean)).toBe(true);
  });
});
