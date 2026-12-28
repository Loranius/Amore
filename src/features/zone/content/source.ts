// Особистий вміст гри. Поки що — заглушки; на етапі сховища з'явиться друга
// реалізація `ContentSource`, а гра про це не дізнається.

export interface Memory {
  readonly id: string;
  readonly photo: string;
  readonly caption: string;
}

/** Аркуш у фіналі: лист і формула парфуму. */
export interface Letter {
  readonly greeting: string;
  readonly lines: readonly string[];
  readonly sign: string;
  readonly formula: { readonly name: string; readonly top: string; readonly heart: string; readonly base: string };
}

export interface ZoneContent {
  readonly guideName: string;
  /** Спогади артефактів: ключ — знахідка. */
  readonly memories: ReadonlyMap<string, Memory>;
  /** Кадри, що чекають у темній кімнаті, по порядку. */
  readonly roll: readonly Memory[];
  /** Підпис під її власним кадром. */
  readonly ownCaption: string;
  readonly letter: Letter;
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

/** Знахідки, за якими стоїть спогад: по одній на справу. */
const ARTEFACTS = ['dyt-kit', 'lis-cream', 'kiv-laser', 'pripyat-bouquet', 'kva-dresser', 'laz-mask', 'shc-remote', 'noh-cream', 'rea-perfume', 'lab-developer'];

const placeholder = (id: string, label: string): Memory => ({ id, photo: placeholderPhoto(label), caption: 'Тут буде підпис до цього спогаду.' });

export const placeholderContent: ContentSource = {
  load: async () => ({
    guideName: 'Бася',
    memories: new Map(ARTEFACTS.map((id) => [id, placeholder(id, 'Тут буде наше фото')])),
    roll: [1, 2, 3].map((number) => placeholder(`roll-${number}`, `Кадр із кювети ${number}`)),
    ownCaption: 'Тут буде підпис до останнього кадру.',
    letter: {
      greeting: 'Тут буде звертання.',
      lines: [
        'Тут буде лист. Перший абзац, кілька рядків: місце вже є, слова ще в дорозі.',
        'Тут буде другий абзац. Лист може бути й довшим: аркуш гортається.',
      ],
      sign: 'Тут буде підпис',
      formula: {
        name: 'Назва парфуму',
        top: 'Тут будуть верхні ноти.',
        heart: 'Тут будуть ноти серця.',
        base: 'Тут будуть ноти бази.',
      },
    },
  }),
};
