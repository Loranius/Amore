// ============================================================
// Кристал v2 — модель росту, по одному ефекту на модуль (ADR-0217).
// ------------------------------------------------------------
// Уся модель — ця таблиця, і нічого поза нею:
//
//   час разом (дні)       → висота монарха; кожен дочірній росте зі своїм віком
//   роки разом            → по одному дочірньому кристалу на рік
//   спогади               → ширина монарха й вінчик самоцвітів біля підніжжя
//   виконані плани        → грані монарха (яруси вершини)
//   виконані бажання      → один колір на всю колонію, за останніми бажаннями
//                           (ADR-0293)
//   події «Нашого шляху»  → добриво року; віхи — іскри в кристалі свого року
//   місця на мапі         → нахил кристала свого року назовні
//   переглянуте (медіа)   → внутрішнє сяйво колонії (і нічого більше)
//   спільні вихідні       → друзи-самоцвіти на острові (ADR-0237)
//   активність року       → висота й товщина кристала свого року
//                           (ADR-0291: рік читається розміром)
//
// Будова (ADR-0293): усі кристали ростуть променями з одного кореня. Головний
// стоїть прямо, роки розходяться навколо нього, корінь закриває вінчик.
//
// Той самий запис живе в Python (`tools/crystal_twin/crystal_twin/model.py`);
// звірка — `model.test.ts` проти `tools/crystal_twin/golden/*.json`. Правка
// тут без правки там упаде на звірці, і навпаки.
//
// Догми власника тримаються за побудовою: час — головна валюта (порожня
// історія росте щороку), ніщо не меншає, а власне тіло кристала минулого
// року залежить лише від подій того року й від свого віку.
// ============================================================
import {
  DAYS_PER_YEAR,
  anniversary,
  dayNumber,
  daysBetween,
  parseDay,
  yearIndex,
  yearsSince,
  type CivilDay,
} from './calendar';
import { unit } from './hash';

const CRYSTAL_V2_VERSION = 'crystal-v2/2026-12-27';

const SIDES = 6;

export const ACTIVITY_KINDS = [
  'memories', 'plans', 'wishes', 'events', 'milestones', 'places', 'media', 'daysOff',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
export type ActivityCounts = Record<ActivityKind, number>;

/**
 * Вага подій року в «добриві» кристала свого року.
 *
 * Медіа — нуль: переглянуте вносять оптом, і в справжньому архіві всі 185
 * записів мають дати червня–вересня 2026. Рік роздувався б фільмами, яких
 * того року не дивились; медіа дає лише сяйво (сумою).
 */
export const ACTIVITY_WEIGHTS: ActivityCounts = {
  memories: 1,
  plans: 2,
  wishes: 2,
  events: 1,
  milestones: 2,
  places: 1.5,
  media: 0,
  daysOff: 0.25,
};

export type GiftChannel = 'red' | 'blue' | 'green';
const GIFT_ORDER: readonly GiftChannel[] = ['red', 'blue', 'green'];
/**
 * Камені каналів (ADR-0281): відтінок, насиченість, світлота. Кристал завжди
 * одного з цих кольорів, а не суміші: сіре й цитринове недосяжні за побудовою.
 */
const STONES: Record<GiftChannel, readonly [number, number, number]> = {
  red: [350, 0.66, 1],
  blue: [204, 0.66, 1],
  green: [158, 0.6, 0.94],
};
/**
 * Камінь без бажань — чистий прозорий кварц із ледь холодним тоном (ADR-0291).
 * Тепліший, що густішав від записів, читався брудним бежем.
 */
const QUARTZ_HUE = 200;
/** Скільки добрива дає половину глибини тону, поки бажань немає. */
const QUARTZ_DEPTH_HALF = 24;
/**
 * Колонія дивиться на останні бажання, і кожне попереднє важить 0.7 від
 * наступного. Тож два нові переважують будь-яку довгу історію, а одне — ні:
 * відгук однаковий і на десятому бажанні, і на трьохсотому.
 */
const RECENT_WISHES = 8;
const RECENT_DECAY = 0.7;
/** Скільки добрива дає рокові половину багатства (див. `yearRichness`). */
const YEAR_RICH_HALF = 30;
/**
 * Кристал року не довший за цю частку монарха. Три чверті, а не дві третини
 * (ADR-0293): справжній суперник робить друзу друзою, а лідера тримає нахил —
 * вістря нахиленого року однаково стоїть нижче.
 */
export const CHILD_HEIGHT_CAP = 0.78;

/**
 * Багатство року 0…1 (ADR-0291) — спільна міра кристала й дерева. Насичується
 * плавно й без стелі: сотий запис року видно слабше за перший, але видно.
 * До того рік упирався в стелю на сорока записах, і насичений рік був того
 * самого зросту, що й тихий.
 */
export function yearRichness(activity: number): number {
  const a = Math.max(0, activity);
  return a / (a + YEAR_RICH_HALF);
}

/**
 * Розмір кристала року: скільки дав вік (`grown`), а скільки — записи року.
 * Окремо від моделі, бо «Історія росту» (ADR-0299) питає те саме про рік БЕЗ
 * записів — і мусить отримати відповідь тієї ж формули.
 */
export function crystalYearSize(monarch: number, activity: number, age: number): { height: number; radius: number; grown: number; capped: boolean } {
  const rich = yearRichness(activity);
  const grown = 0.55 + 0.45 * (1 - Math.exp(-age / 0.8));
  const free = (2.2 + 0.3 * monarch) * (0.44 + 0.54 * rich) * grown;
  const cap = CHILD_HEIGHT_CAP * monarch;
  const height = Math.min(cap, free);
  return { height, radius: height * (0.12 + 0.045 * rich), grown, capped: free > cap };
}

/** Напрямок кристала з кореня колонії, градуси. */
interface Ray {
  azimuth: number;
  lean: number;
}

/** Найменший і найбільший власний нахил року; місця додають до `PLACES_LEAN`. */
const LEAN_FROM = 22;
const LEAN_SPREAD = 12;
const LEAN_LAST = 62;
export const PLACES_LEAN = 10;
/** Кут між сусідніми променями: два самоцвіти стоять поруч, а не один в одному. */
const RAY_GAP = 24;

const radians = (deg: number) => (deg * Math.PI) / 180;

/** Косинус кута між променями, округлений однаково з Python. */
function rayCos(a: Ray, b: Ray): number {
  const [la, lb] = [radians(a.lean), radians(b.lean)];
  return r6(Math.cos(la) * Math.cos(lb) + Math.sin(la) * Math.sin(lb) * Math.cos(radians(a.azimuth - b.azimuth)));
}

/**
 * Куди росте кристал нового року (ADR-0293). Усі роки виходять з одного
 * кореня, як у справжній друзі, тож тіснота вирішується кутом, а не відступом:
 * рік хиляється далі, поки не стане вільно. Коли в його бік місця вже немає,
 * бере найвільніший напрямок.
 *
 * Залежить лише від дати пари й номера року — ні записи, ні час місця не міняють.
 */
function rayOfYear(seed: string, k: number, taken: readonly Ray[]): Ray {
  const azimuth = mod(k * 137.508 + (unit(seed, `child${k}:az`) - 0.5) * 20, 360);
  const nearest = (ray: Ray) => taken.reduce((most, other) => Math.max(most, rayCos(ray, other)), -1);
  const enough = r6(Math.cos(radians(RAY_GAP)));
  for (let lean = LEAN_FROM + LEAN_SPREAD * unit(seed, `child${k}:lean`); lean <= LEAN_LAST; lean += 2) {
    if (nearest({ azimuth, lean }) <= enough) return { azimuth, lean };
  }
  let best: Ray = { azimuth, lean: LEAN_LAST };
  let closest = nearest(best);
  for (let lean = LEAN_FROM; lean <= LEAN_LAST; lean += 4) {
    for (let turn = 0; turn < 360; turn += 8) {
      const ray = { azimuth: turn, lean };
      const near = nearest(ray);
      if (near < closest) { best = ray; closest = near; }
    }
  }
  return best;
}

/**
 * Вінчик біля підніжжя (ADR-0293): короткі самоцвіти лежать навколо кореня й
 * закривають місце, звідки ростуть кристали. Чотири є завжди — це тіло
 * колонії, а не дані; решту, до дев'яти, додають спогади.
 */
const ROSETTE_FROM = 4;
const ROSETTE_MOST = 9;

function rosetteOf(seed: string, height: number, root: number, memories: number): CrystalV2Gem[] {
  const count = Math.min(ROSETTE_MOST, ROSETTE_FROM + Math.floor(0.7 * Math.log2(1 + memories)));
  return Array.from({ length: count }, (_, i) => {
    const u = (tag: string) => unit(seed, `rosette${i}:${tag}`);
    const length = height * (0.2 + 0.08 * u('h'));
    const radius = length * (0.27 + 0.06 * u('r'));
    return {
      azimuth: r6(mod(64 + i * 137.508 + (u('az') - 0.5) * 24, 360)),
      lean: r6(56 + 16 * u('lean')),
      height: r6(length),
      radius: r6(radius),
      distance: r6(0.5 * root),
      sides: sides(seed, `rosette${i}`, radius),
    };
  });
}

export interface CrystalV2Snapshot {
  startDate: string;
  asOf: string;
  partners: { red?: number | null; blue?: number | null };
  memories?: readonly { id: number; date: string | null }[];
  plans?: readonly { id: number; date: string | null }[];
  wishes?: readonly {
    id: number;
    date: string | null;
    isShared?: boolean | null;
    ownerId?: number | null;
    fulfilledById?: number | null;
  }[];
  events?: readonly { id: number; date: string | null; isMilestone?: boolean | null }[];
  places?: readonly { id: number; date: string | null }[];
  media?: readonly { id: number; date: string | null }[];
  daysOff?: readonly string[];
}

export interface CrystalV2Colour {
  hue: number;
  saturation: number;
  /** Чиї бажання дали колір; `null` — бажань не було, камінь прозорий. */
  channel: GiftChannel | null;
  /** 0…1: відрив останніх бажань; без бажань — глибина кварцу. */
  strength: number;
  /** Усі виконані бажання пари. */
  gifts: Record<GiftChannel, number>;
  rgb: [number, number, number];
}

export interface CrystalV2Child {
  year: number;
  age: number;
  activity: number;
  mix: ActivityCounts;
  height: number;
  radius: number;
  azimuth: number;
  distance: number;
  lean: number;
  sparks: number;
  sides: [number, number][];
}

/** Короткий самоцвіт вінчика біля підніжжя. */
export interface CrystalV2Gem {
  azimuth: number;
  lean: number;
  height: number;
  radius: number;
  distance: number;
  sides: [number, number][];
}

export interface CrystalV2Model {
  version: string;
  startDate: string;
  asOf: string;
  days: number;
  years: number;
  counts: ActivityCounts;
  monarch: {
    height: number;
    radius: number;
    tiers: number;
    tierHeights: number[];
    apex: [number, number];
    sides: [number, number][];
    glow: number;
  };
  /** Один колір на все: кристали, сяйво, порошинки, відблиск на острові (ADR-0293). */
  colour: CrystalV2Colour;
  children: CrystalV2Child[];
  rosette: CrystalV2Gem[];
  /** Друзи-самоцвіти на острові — спільні вихідні (ADR-0237). */
  druses: number;
}

/** Округлення, однакове з Python: floor(x·10⁶ + ½) / 10⁶. */
export function r6(x: number): number {
  return Math.floor(x * 1e6 + 0.5) / 1e6;
}

/** Залишок як у Python: завжди невід'ємний. */
function mod(x: number, m: number): number {
  return ((x % m) + m) % m;
}

function zeroCounts(): ActivityCounts {
  return { memories: 0, plans: 0, wishes: 0, events: 0, milestones: 0, places: 0, media: 0, daysOff: 0 };
}

interface Dated {
  kind: ActivityKind;
  day: CivilDay;
}

export function datedItems(snapshot: CrystalV2Snapshot, start: CivilDay, asOf: CivilDay): Dated[] {
  const items: Dated[] = [];
  const from = dayNumber(start);
  const to = dayNumber(asOf);
  const add = (kind: ActivityKind, text: string | null | undefined) => {
    if (!text) return;
    const day = parseDay(text);
    const at = dayNumber(day);
    // До початку стосунків — не історія пари: у «Нашому шляху» лежать дні
    // народження батьків (1963, 1971), і вони лягали б у перший рік.
    if (at >= from && at <= to) items.push({ kind, day });
  };
  for (const row of snapshot.memories ?? []) add('memories', row.date);
  for (const row of snapshot.plans ?? []) add('plans', row.date);
  for (const row of snapshot.wishes ?? []) add('wishes', row.date);
  for (const row of snapshot.events ?? []) {
    add('events', row.date);
    if (row.isMilestone) add('milestones', row.date);
  }
  for (const row of snapshot.places ?? []) add('places', row.date);
  for (const row of snapshot.media ?? []) add('media', row.date);
  for (const text of snapshot.daysOff ?? []) add('daysOff', text);
  return items;
}

export function giftChannel(
  wish: NonNullable<CrystalV2Snapshot['wishes']>[number],
  partners: CrystalV2Snapshot['partners'],
): GiftChannel {
  const owner = wish.ownerId ?? null;
  const giver = wish.fulfilledById ?? null;
  if (wish.isShared || owner === null || giver === null || owner === giver) return 'green';
  if (giver === partners.red) return 'red';
  if (giver === partners.blue) return 'blue';
  return 'green';
}

function hsvToRgb(hue: number, saturation: number, value: number): [number, number, number] {
  const h = mod(hue, 360) / 60;
  const sector = Math.floor(h);
  const f = h - sector;
  const p = value * (1 - saturation);
  const q = value * (1 - saturation * f);
  const t = value * (1 - saturation * (1 - f));
  const table: [number, number, number][] = [
    [value, t, p], [q, value, p], [p, value, t],
    [p, q, value], [t, p, value], [value, p, q],
  ];
  const [r, g, b] = table[mod(sector, 6)]!;
  return [r6(r), r6(g), r6(b)];
}

interface Gift {
  channel: GiftChannel;
  day: CivilDay;
}

/** Виконані бажання від найстарішого; того самого дня — за номером запису. */
function giftsInOrder(
  wishes: NonNullable<CrystalV2Snapshot['wishes']>,
  partners: CrystalV2Snapshot['partners'],
  start: CivilDay,
  asOf: CivilDay,
): Gift[] {
  const from = dayNumber(start);
  const to = dayNumber(asOf);
  return wishes
    .flatMap((wish) => (wish.date ? [{ id: wish.id, channel: giftChannel(wish, partners), day: parseDay(wish.date) }] : []))
    .filter(({ day }) => dayNumber(day) >= from && dayNumber(day) <= to)
    .sort((a, b) => dayNumber(a.day) - dayNumber(b.day) || a.id - b.id);
}

function countGifts(gifts: readonly Gift[]): Record<GiftChannel, number> {
  const counts: Record<GiftChannel, number> = { red: 0, blue: 0, green: 0 };
  for (const gift of gifts) counts[gift.channel] += 1;
  return counts;
}

function stone(
  channel: GiftChannel | null,
  saturationShare: number,
  strength: number,
  gifts: Record<GiftChannel, number>,
): CrystalV2Colour {
  const [hue, full, value] = channel ? STONES[channel] : [QUARTZ_HUE, 1, 0.93 + 0.04 * strength] as const;
  const saturation = full * saturationShare;
  return {
    hue: r6(hue),
    saturation: r6(saturation),
    channel,
    strength: r6(strength),
    gifts,
    rgb: hsvToRgb(hue, saturation, value),
  };
}

/** Прозорий кварц: що більше записів, то ледь густіший тон. */
function quartz(depth: number): CrystalV2Colour {
  return stone(null, 0.02 + 0.05 * depth, depth, { red: 0, blue: 0, green: 0 });
}

/** Колір колонії: останні бажання, новіше важить більше. */
function colonyColour(gifts: readonly Gift[], activity: number): CrystalV2Colour {
  if (gifts.length === 0) return quartz(activity / (activity + QUARTZ_DEPTH_HALF));
  const recent = gifts.slice(-RECENT_WISHES).reverse();
  const weight: Record<GiftChannel, number> = { red: 0, blue: 0, green: 0 };
  let w = 1;
  let total = 0;
  for (const gift of recent) {
    weight[gift.channel] += w;
    total += w;
    w *= RECENT_DECAY;
  }
  const ranked = [...GIFT_ORDER].sort(
    (a, b) => weight[b] - weight[a] || GIFT_ORDER.indexOf(a) - GIFT_ORDER.indexOf(b),
  );
  // Одне бажання за всю історію — ще не вся історія: повна сила приходить з кількома.
  const trust = recent.length / (recent.length + 1);
  const strength = ((weight[ranked[0]!] - weight[ranked[1]!]) / total) * trust;
  return stone(ranked[0]!, 0.68 + 0.32 * strength, strength, countGifts(gifts));
}

/** Шість вертикальних граней: кут і відстань кожної — трохи свої. */
function sides(seed: string, tag: string, radius: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < SIDES; i += 1) {
    const angle = i * 60 + (unit(seed, `${tag}:a${i}`) - 0.5) * 14;
    const reach = radius * (0.86 + 0.28 * unit(seed, `${tag}:r${i}`));
    out.push([r6(angle), r6(reach)]);
  }
  return out;
}

export function buildCrystalV2Model(snapshot: CrystalV2Snapshot): CrystalV2Model {
  const startText = snapshot.startDate;
  const start = parseDay(startText);
  const asOf = parseDay(snapshot.asOf);
  const partners = snapshot.partners ?? {};
  const seed = startText.slice(0, 10);

  const days = Math.max(0, daysBetween(start, asOf));
  const years = days / DAYS_PER_YEAR;
  const items = datedItems(snapshot, start, asOf);

  const counts = zeroCounts();
  for (const item of items) counts[item.kind] += 1;

  // ── Монарх ────────────────────────────────────────────────
  const height = 1.4 + 1.25 * Math.log1p(years);
  // Ширина — спогади, але й час додає трохи: без цього порожня історія
  // давала стовп 3.9:1 — той «рожевий стовп», на який власник скаржився.
  // Стрункіше, ніж спершу (власник, 2026-09-28: «кристал занадто
  // громіздкий»): 0.40 + 0.10·ln + 0.06·ln давало живій історії 2.1:1.
  // Час додає ширини й рівно, рік за роком (ADR-0291): висота сповільнюється,
  // і з самим логарифмом кристал на двадцять років ставав стовпом 4:1. Тепер
  // пропорція тримається біля 3:1 від четвертого року до сорокового.
  // Спогади додають трохи менше, ніж в ADR-0291: решту їхнього сліду несе вінчик.
  const radius = 0.3 + 0.06 * Math.log1p(years) + 0.012 * years + 0.022 * Math.log1p(counts.memories);
  const tiers = 1 + Math.min(3, Math.floor(Math.log2(1 + counts.plans)));
  const tip = radius * 1.28; // ~52°: кут кварцової вершини, а не пропорція тіла
  const weights = Array.from({ length: tiers }, (_, j) => 0.8 + 0.4 * unit(seed, `monarch:tier${j}`));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const tierHeights = weights.map((w) => r6((tip * w) / totalWeight));
  const apex: [number, number] = [
    r6((unit(seed, 'monarch:apex:x') - 0.5) * 0.16 * radius),
    r6((unit(seed, 'monarch:apex:z') - 0.5) * 0.16 * radius),
  ];
  const glow = 0.18 + 0.4 * (1 - Math.exp(-counts.media / 40));

  // ── Дочірні: по одному на рік ─────────────────────────────
  const lastYear = dayNumber(asOf) >= dayNumber(start) ? yearIndex(start, asOf) : 0;
  const perYear = new Map<number, ActivityCounts>();
  for (const item of items) {
    const k = yearIndex(start, item.day);
    const mix = perYear.get(k) ?? zeroCounts();
    mix[item.kind] += 1;
    perYear.set(k, mix);
  }

  const gifts = giftsInOrder(snapshot.wishes ?? [], partners, start, asOf);
  const children: CrystalV2Child[] = [];
  const rays: Ray[] = [];
  for (let k = 0; k <= lastYear; k += 1) {
    const began = anniversary(start, k);
    const age = yearsSince(began, asOf);
    if (age <= 0 && k > 0) continue;
    const mix = perYear.get(k) ?? zeroCounts();
    const activity = ACTIVITY_KINDS.reduce((sum, kind) => sum + ACTIVITY_WEIGHTS[kind] * mix[kind], 0);
    // Один рік — один самоцвіт (ADR-0291, вибір власника): насичений рік
    // високий і товстий, тихий — короткий і тонкий. Більшість зросту
    // набирається за перший рік, далі — разом із монархом.
    const { height: childHeight, radius: childRadius } = crystalYearSize(height, activity, age);
    const placesShare = activity > 0 ? (ACTIVITY_WEIGHTS.places * mix.places) / activity : 0;
    const ray = rayOfYear(seed, k, rays);
    rays.push(ray);
    children.push({
      year: k,
      age: r6(age),
      activity: r6(activity),
      mix,
      height: r6(childHeight),
      radius: r6(childRadius),
      azimuth: r6(ray.azimuth),
      // Стопа — під головним кристалом: корінь у всіх один.
      distance: r6(0.4 * radius + 0.3 * childRadius),
      lean: r6(ray.lean + PLACES_LEAN * placesShare),
      sparks: Math.min(5, mix.milestones),
      sides: sides(seed, `child${k}`, childRadius),
    });
  }

  return {
    version: CRYSTAL_V2_VERSION,
    startDate: seed,
    asOf: snapshot.asOf.slice(0, 10),
    days,
    years: r6(years),
    counts,
    monarch: {
      height: r6(height),
      radius: r6(radius),
      tiers,
      tierHeights,
      apex,
      sides: sides(seed, 'monarch', radius),
      glow: r6(glow),
    },
    colour: colonyColour(gifts, ACTIVITY_KINDS.reduce((sum, kind) => sum + ACTIVITY_WEIGHTS[kind] * counts[kind], 0)),
    children,
    rosette: rosetteOf(seed, height, radius, counts.memories),
    // Спільні вихідні — дрібні друзи на острові (ADR-0237 §3): по одній на
    // день, до двадцяти чотирьох, щоб острів не став розсипом.
    druses: Math.min(24, counts.daysOff),
  };
}
