// Що пульт знає про сховище: чого бракує і де зараз гра. Чисті функції.
import { CASES } from '../content/cases';
import { GUIDE_PHOTO } from '../content/source';
import { CAPTION_ONLY, FRAME_STAGE, type Desk, type Stage } from '../content/vault';
import { isClosed } from '../core/journey';
import { parseProgress } from '../core/save';
import { FINALE, PLACES } from '../locations';

export const STAGES = [
  { stage: 1, pass: 'morning', name: 'Ранок' },
  { stage: 2, pass: 'session', name: 'Фотосесія' },
  { stage: 3, pass: 'supper', name: 'Вечеря' },
] as const;

/** Стільки слів лягає на картку разом із фото навіть на невеликому екрані. */
export const CAPTION_FITS = 160;

export interface Slot {
  readonly id: string;
  readonly stage: Stage;
  readonly title: string;
  readonly where: string;
}

export const SLOTS: readonly Slot[] = Object.entries(FRAME_STAGE).map(([id, stage]) => {
  if (id === 'lab-developer') return { id, stage, title: 'Плівка з конверта: ви двоє', where: 'Фотоательє. З плівки, де двоє без облич, проступає ваше фото' };
  if (id === 'word-pet') return { id, stage, title: 'Пароль з елементів', where: 'Щит керування. Як ти її звеш, хімічними символами через пропуск, наприклад Ni Ca' };
  const place = PLACES.find(({ targets }) => targets.includes(id));
  if (place) return { id, stage, title: CASES[place.id].findings[id]!.title, where: CASES[place.id].place };
  if (id === 'own-frame') return { id, stage, title: 'Її власний кадр', where: 'Фото додається в грі, тут лише підпис' };
  if (id === GUIDE_PHOTO) return { id, stage, title: 'Справжня провідниця', where: 'Фінал: картка після її прощання' };
  if (id === 'word-praise') return { id, stage, title: 'Фраза під портретами', where: 'Вона під кожним портретом місяця на КПП. Коротко, без імені' };
  if (id === 'word-date') return { id, stage, title: 'Дата двох', where: 'Код шухляди у квартирі. Чотири цифри: день і місяць, з якого ви разом' };
  if (id.startsWith('kin-')) return { id, stage, title: `Рідні ${id.replace('kin-', '')}`, where: 'Стенд на КПП: її рідні, краще на давніх фото. У підписі лише хто це: мама, брати, сестра, дідусь чи бабуся. Хто саме на цьому місці, вже вписано' };
  return { id, stage, title: `Кадр із кювети ${id.replace('roll-', '')}`, where: 'Проявляється тертям у темній кімнаті' };
});

/** Чого ще бракує, словами, у порядку сторінки. Порожньо — усе готово. */
export function missing({ frames, letter, progress, stage }: Desk): readonly string[] {
  const of = (id: string) => frames.find((frame) => frame.id === id);
  const photos = SLOTS.filter(({ id }) => !CAPTION_ONLY.includes(id) && !of(id)?.path).length;
  const captions = SLOTS.filter(({ id }) => !of(id)?.caption).length;
  const formula = letter ? Object.values(letter.formula) : [];
  return [
    ...(photos ? [`Фото: ще ${photos}`] : []),
    ...(captions ? [`Підписи: ще ${captions}`] : []),
    ...(letter && letter.greeting && letter.lines.length > 0 && letter.sign ? [] : ['Лист не дописано']),
    ...(formula.length > 0 && formula.every(Boolean) ? [] : ['Формулу парфуму не дописано']),
    // Проби власника лишають слід: без цього гра почалась би з середини.
    ...(progress === null ? [] : ['У сховищі лежить прогрес: перед показом його стирають']),
    ...(stage === 0 ? [] : ['Етапи відкрито з пульта: перед показом їх зачиняють']),
  ];
}

/** Де гра зараз; null — ще не починали. */
export function whereabouts(progress: unknown): { readonly place: string; readonly closed: number; readonly of: number; readonly letter: boolean } | null {
  if (progress === null || progress === undefined) return null;
  const read = parseProgress(JSON.stringify(progress));
  const place = [...PLACES, FINALE].find(({ id }) => id === read.place);
  return {
    place: place ? CASES[place.id].place : 'ще на порозі',
    closed: PLACES.filter((stop) => isClosed(stop, read)).length,
    of: PLACES.length,
    letter: read.letter,
  };
}

/** Абзаци розділяє порожній рядок; один перенос лишається всередині абзацу. */
export const paragraphs = (text: string): readonly string[] => text.split(/\n\s*\n/).map((one) => one.trim()).filter(Boolean);
