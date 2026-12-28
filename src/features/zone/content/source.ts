// Особистий вміст гри. Поки що — заглушки; на етапі сховища з'явиться друга
// реалізація `ContentSource`, а гра про це не дізнається.

export interface Memory {
  readonly id: string;
  readonly photo: string;
  readonly caption: string;
}

export interface ZoneContent {
  readonly guideName: string;
  readonly memories: ReadonlyMap<string, Memory>;
}

export interface ContentSource {
  load(): Promise<ZoneContent>;
}

/** Намальована картка на місці майбутнього фото: видно, що це заглушка. */
function placeholderPhoto(label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d7fb4"/><stop offset=".55" stop-color="#e9a07c"/><stop offset=".72" stop-color="#ffd08a"/></linearGradient></defs>
<rect width="800" height="1000" fill="url(#s)"/><circle cx="400" cy="640" r="92" fill="#fff0c4"/>
<path d="M0 720 L130 660 L260 705 L420 650 L590 715 L800 655 V1000 H0Z" fill="#5a4a5c"/>
<path d="M0 820 Q400 740 800 830 V1000 H0Z" fill="#33303f"/>
<text x="400" y="908" fill="#ffe9c9" font-family="sans-serif" font-size="42" text-anchor="middle">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const placeholderContent: ContentSource = {
  load: async () => ({
    guideName: 'Бася',
    memories: new Map([
      ['dyt-kit', {
        id: 'dyt-kit',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['lis-cream', {
        id: 'lis-cream',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['kiv-laser', {
        id: 'kiv-laser',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['pripyat-bouquet', {
        id: 'pripyat-bouquet',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['kva-dresser', {
        id: 'kva-dresser',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['laz-mask', {
        id: 'laz-mask',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['shc-remote', {
        id: 'shc-remote',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['noh-cream', {
        id: 'noh-cream',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
      ['rea-perfume', {
        id: 'rea-perfume',
        photo: placeholderPhoto('Тут буде наше фото'),
        caption: 'Тут буде підпис до цього спогаду.',
      }],
    ]),
  }),
};
