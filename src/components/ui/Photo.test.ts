import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Тест дивиться в текст навмисно: рантайм тут — браузер і полотно, а
// `vitest.config.ts` бере лише `.test.ts` у середовищі `node`. Сама черга
// «файл → мініатюра → кеш» перевірена поведінкою в `lib/photoStore.test.ts`.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const PHOTO = read('./Photo.tsx');
const SHRINK = read('../../lib/photoShrink.ts');

describe('<Photo>', () => {
  it('не перехоплює `onError`: подія означає «фото не буде», а не «мініатюра впала»', () => {
    // Бульбашка вішліста на цю подію переходить до наступного фото, а потім
    // до порожньої кульки. Проміжна невдача лишала її порожньою назавжди.
    expect(PHOTO).not.toMatch(/onError\s*=/);
  });

  it('декодує асинхронно за замовчуванням, а `rest` може це перевизначити', () => {
    expect(PHOTO).toMatch(/decoding="async"\s*\n\s*\{\.\.\.rest\}/);
  });
});

describe('зменшення на пристрої', () => {
  it('декодує одразу в потрібну ширину, а не в повний растр', () => {
    expect(SHRINK).toContain('resizeWidth: width');
  });

  it('просить ОДНУ сторону: дві вбивають пропорції', () => {
    // Виміряно в Chromium на знімку 200×100: обидві по 64 → 64×64, сама
    // ширина → 64×32 (ADR-0203).
    expect(SHRINK).not.toContain('resizeHeight:');
  });

  it('орієнтація задана явно, а не залежить від версії браузера', () => {
    expect(SHRINK).toContain("imageOrientation: 'from-image'");
  });
});
