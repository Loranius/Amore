// Секрети: на кожному місці сховано щось зайве для справи. Прилад про них мовчить,
// видно їх лише крізь фотоапарат, а зняті лягають на «Секретну плівку».
import { CASES, type PlaceId } from '../content/cases';
import type { Spot } from '../core/look';

export interface Secret {
  readonly id: string;
  /** Де стоїть на землі. */
  readonly base: Spot;
  readonly yaw: number;
  /** Куди наводити: середина речі. */
  readonly at: Spot;
  readonly reach: number;
  readonly sees: readonly string[];
}

export interface SecretWords {
  readonly title: string;
  /** Під темним кадром плівки: де шукати. */
  readonly rumour: string;
  /** Провідниця, коли секрет знято. */
  readonly said: readonly string[];
}

const secret = (id: string, x: number, z: number, height: number, from: readonly [x: number, z: number], reach: number, sees: readonly string[], turned = 0): Secret =>
  ({ id, base: { x, y: 0, z }, yaw: Math.atan2(from[0] - x, from[1] - z) + turned, at: { x, y: height, z }, reach, sees });

export const SECRETS_AT: Readonly<Partial<Record<PlaceId, readonly Secret[]>>> = {
  dytiatky: [secret('dyt-van', 15.7, 45.2, 1.7, [5, 37], 17, ['bay'], -0.35)],
  lis: [
    secret('lis-hut', -21.3, -37.2, 2, [-25, -50], 16, ['grove'], 0.3),
    secret('lis-duel', -8.5, 16.8, 1.2, [-13.4, 24.6], 12, ['board']),
  ],
  kivsh: [
    secret('kiv-hammer', 9.4, -18.6, 0.9, [9.5, -13.5], 8, ['yard']),
    secret('kiv-car', -10.2, -6.3, 0.9, [-14, -13], 11, ['garage'], 0.5),
  ],
};

export const SECRET_WORDS: Readonly<Record<string, SecretWords>> = {
  'dyt-van': {
    title: 'Кремова лабораторія на колесах',
    rumour: 'Пара над полем кольорова. Хто це варить?',
    said: [
      'Фургон посеред поля, і з комина йде бірюзове. Спокійно. Там варять крем. Лише крем. Я перевіряла, двічі.',
      'Кухар просив передати: він тут не заради грошей, а заради чистоти продукту. Тобі б сподобалось.',
    ],
  },
  'lis-hut': {
    title: 'Хата на болоті',
    rumour: 'У березовому гаю живе той, хто дуже хоче, щоб його не знайшли. Озирнись.',
    said: [
      'Хата, болото, табличка «Не турбувати. Зовсім». Лісник казав, що в нього дім із шарами. Я нюхала. Мох, глина, ще мох.',
      'Ходімо тихенько. Він добрий, просто не любить, коли це помічають.',
    ],
  },
  'lis-duel': {
    title: 'Вічна суперечка',
    rumour: 'Недалеко від таблички двоє триста років з’ясовують, чий це ліс.',
    said: [
      'Кудлатий і граф! Знов б’ються. Триста років одне й те саме: «Вона дивилась на мене». «Ні, на мене».',
      'О, помітили фотоапарат. Дивись, як одразу помирились. Скажу тобі по секрету: я за кудлатого.',
    ],
  },
  'kiv-hammer': {
    title: 'Кувалда гідності',
    rumour: 'На колишньому дворі лежить річ, об яку надірвав спину не один агент.',
    said: [
      'Написано: «Підніме лише гідна». Агент К. пробував тричі. Я пробувала зубами.',
      'Стривай. Ти її тільки сфотографувала, а вона піднялась. Ну от. Тепер це офіційно.',
    ],
  },
  'kiv-car': {
    title: 'Тест-драйв',
    rumour: 'Навпроти гаражів хтось завів мотор і чекає на пасажирку.',
    said: [
      'Кабріолет із бантом! І табличка «Тест-драйв». Ключі всередині. Я нічого не бачила, я взагалі дивлюсь на шишку.',
      'Поїхав! Сам! Певно, хоче, щоб його купили. Я б сіла спереду.',
    ],
  },
};

/** Піктограми плівки в полі 48×32: та сама форма світла й темна. */
export const SECRET_SHAPES: Readonly<Record<string, string>> = {
  'dyt-van': '<path d="M7 12h27q6 0 7 7v6H7z"/><circle cx="14" cy="26" r="3.4"/><circle cx="33" cy="26" r="3.4"/><path d="M12 6h3v6h-3z"/><circle cx="17" cy="4.4" r="2"/><circle cx="21" cy="3" r="1.4"/>',
  'lis-hut': '<path d="M9 15 24 5l15 10-2 2v8H11v-8z"/><path d="M31 4h4v6h-4zM6 27h36v2H6z"/><path d="M7 15h1v12H7zM41 17h1v10h-1z"/>',
  'lis-duel': '<path d="M10 29V17l-3-3 2-7 3 3h5l2 5-3 2 7-2v3l-6 3v11z"/><path d="M29 29l2-14-5 1v-2l6-3q0-5 4-5t4 5l3 18z"/>',
  'kiv-hammer': '<path d="M13 5h22v10H13zM22 15h4v11h-4z"/><path d="M15 26h18v3H15z"/>',
  'kiv-car': '<path d="M5 17q0-3 4-3h7l3-5h2l1 5h15q6 0 6 6v4H5z"/><circle cx="13" cy="24" r="4"/><circle cx="35" cy="24" r="4"/>',
};

export const FILM = {
  title: 'Секретна плівка',
  empty: 'Тут не те, що просить справа, а те, що помітила ти. Дивись крізь фотоапарат туди, куди ніхто не веде.',
  count: (found: number, all: number) => (found === all ? 'Усі кадри на місці' : `Знято ${found} з ${all}`),
  unknown: 'Ще не знято',
} as const;

/** Усі секрети в порядку справ, кожен зі своїм місцем. */
export const ALL_SECRETS: readonly { readonly id: string; readonly place: string }[] =
  (Object.keys(SECRETS_AT) as PlaceId[]).flatMap((place) => SECRETS_AT[place]!.map(({ id }) => ({ id, place: CASES[place].place })));
