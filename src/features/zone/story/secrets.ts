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
    secret('lis-hut', -18.7, -39.9, 1.8, [-25, -50], 15, ['grove'], 0.12),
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
    rumour: 'Над полем за КПП блакитний дим. Хто це варить?',
    said: [
      'Двоє в жовтому, фургон посеред поля, і дим блакитний. Спокійно. Там варять крем. Лише крем. Я перевіряла, двічі.',
      'Старший каже, чистота продукту майже стовідсоткова. А той, що в шапці, каже: «Наука, так!» І підморгнув.',
    ],
  },
  'lis-hut': {
    title: 'Чиєсь болото',
    rumour: 'У березовому гаю живе той, хто дуже хоче, щоб його не знайшли. Озирнись.',
    said: [
      'Дім у пні, болото, табличка «Не турбувати. Зовсім». І з вікна хтось дивиться. Ой. Уже не дивиться.',
      'Осел каже, що вони друзі. З вікна кажуть, що ні. Ходімо тихенько: він добрий, просто як цибуля. Шарами.',
    ],
  },
  'lis-duel': {
    title: 'Вічна суперечка',
    rumour: 'Недалеко від таблички гарчать і зітхають. Двоє з’ясовують, на кого вона дивилась.',
    said: [
      'Вовк і блідий! Знов б’ються. Одне й те саме щовечора: «Вона дивилась на мене». «Ні, на мене».',
      'О, помітили фотоапарат. Блідий одразу на сонце, бо іскрить. Чим мажеться, не каже. А я за вовка. Ми, певно, родичі.',
    ],
  },
  'kiv-hammer': {
    title: 'Молот гідності',
    rumour: 'На колишньому дворі лежить річ, об яку надірвав спину не один агент. Кажуть, по неї ще прилетять.',
    said: [
      'Написано: «Підніме лише гідна». Агент К. пробував тричі. Я пробувала зубами.',
      'Стривай. Ти його тільки сфотографувала, а він піднявся. Ой, гримить! Дивись угору!',
      'Рудий, бородатий, у плащі. Забрав, ще й подякував. А волосся бачила? Я спитаю, який у нього бальзам.',
    ],
  },
  'kiv-car': {
    title: 'Тест-драйв',
    rumour: 'Навпроти гаражів завели мотор. Двоє з пакетами ловлять попутку.',
    said: [
      'Кабріолет із бантом! І двоє з пакетами. Умова проста: підвезеш — отримаєш купон на одяг. Я б за купон і до Києва довезла.',
      'Сіли! Поїхали! Стривайте, а купон?.. Гаразд, запишу на агента К.',
    ],
  },
};

/** Піктограми плівки в полі 48×32: та сама форма світла й темна. */
export const SECRET_SHAPES: Readonly<Record<string, string>> = {
  'dyt-van': '<path d="M4 9h31l5 9v7H4zM10 12v4h6v-4zM19 12v4h6v-4z" fill-rule="evenodd"/><circle cx="12" cy="26" r="3.2"/><circle cx="33" cy="26" r="3.2"/><path d="M9 5h3v4H9z"/><circle cx="14" cy="3.6" r="1.9"/><circle cx="18.5" cy="2.4" r="1.4"/>',
  'lis-hut': '<path d="M9 14Q11 5 24 5t15 9l-3 1 1 8 5 5H6l5-5 1-8zM17 27h6v-7q-3-3-6 0zM30 16a3 3 0 1 0 .1 0z" fill-rule="evenodd"/><path d="M32 1h4l-1 7h-4z"/>',
  'lis-duel': '<path d="M3 18l3-5h11l3-6 2 3 5 2-1 3-5 1-2 5v8h-3v-7H9l-1 7H5v-8z"/><path d="M33 29l1-10-5-1v-2l5-3q-1-6 3-6t3 6l3 3v7l-1 6z"/>',
  'kiv-hammer': '<path d="M15 14h18v9H15zM22 5h4v9h-4z"/><path d="M9 29q3-6 15-6t15 6z"/><path d="M38 2l-5 7h3l-3 6 7-8h-3z"/>',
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
