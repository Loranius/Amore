// ============================================================
// Кристал v2 — модель росту, по одному ефекту на модуль (ADR-0217).
// ------------------------------------------------------------
// Уся модель — ця таблиця, і нічого поза нею:
//
//   час разом (дні)       → висота монарха; кожен дочірній росте зі своїм віком
//   роки разом            → по одному дочірньому кристалу на рік
//   спогади               → ширина монарха
//   виконані плани        → грані монарха (яруси вершини)
//   виконані бажання      → колір: кристал року — за бажаннями свого року,
//                           монарх — за останніми (ADR-0281)
//   події «Нашого шляху»  → добриво року; віхи — іскри в кристалі свого року
//   місця на мапі         → нахил кристала свого року назовні
//   переглянуте (медіа)   → внутрішнє сяйво колонії (і нічого більше)
//   спільні вихідні       → друзи-самоцвіти на острові (ADR-0237)
//   активність року       → розмір кристала свого року й глибина його кольору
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

const CRYSTAL_V2_VERSION = 'crystal-v2/2026-12-25';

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
/** Камінь без бажань: прозорий кварц, що теплішає від записів. */
const QUARTZ_HUE = 10;
/** Скільки добрива дає половину глибини кольору: кристалу року й монарху. */
const YEAR_DEPTH_HALF = 6;
const MONARCH_DEPTH_HALF = 24;
/**
 * Монарх дивиться на останні бажання, і кожне попереднє важить 0.7 від
 * наступного. Тож два нові переважують будь-яку довгу історію, а одне — ні:
 * відгук однаковий і на десятому бажанні, і на трьохсотому.
 */
const RECENT_WISHES = 8;
const RECENT_DECAY = 0.7;
/** Радіус кристала року в частках його висоти (0.2 читалось «пеньками»). */
const CHILD_SLENDERNESS = 0.16;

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
  /** 0…1: глибина року або відрив останніх бажань монарха. */
  strength: number;
  /** Усі виконані бажання: року — в кристала року, пари — в монарха. */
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
  colour: CrystalV2Colour;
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
  /** Колір монарха, а з ним сяйва, порошинок і відблиску на острові. */
  colour: CrystalV2Colour;
  children: CrystalV2Child[];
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
  const [hue, full, value] = channel ? STONES[channel] : [QUARTZ_HUE, 1, 0.92 + 0.08 * strength] as const;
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

/** Прозорий кварц: що більше записів, то тепліший. */
function quartz(depth: number): CrystalV2Colour {
  return stone(null, 0.06 + 0.32 * depth, depth, { red: 0, blue: 0, green: 0 });
}

/**
 * Кристал року: канал — у кого того року більше бажань, нічия — за
 * найновішим; глибина — від усіх записів року, тож кожен новий її додає.
 */
function yearColour(gifts: readonly Gift[], activity: number): CrystalV2Colour {
  const depth = activity / (activity + YEAR_DEPTH_HALF);
  if (gifts.length === 0) return quartz(depth);
  const counts = countGifts(gifts);
  const most = Math.max(...GIFT_ORDER.map((channel) => counts[channel]));
  const leader = [...gifts].reverse().find((gift) => counts[gift.channel] === most)!;
  return stone(leader.channel, 0.65 + 0.35 * depth, depth, counts);
}

/** Монарх: останні бажання, новіше важить більше. */
function monarchColour(gifts: readonly Gift[], activity: number): CrystalV2Colour {
  if (gifts.length === 0) return quartz(activity / (activity + MONARCH_DEPTH_HALF));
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
  const radius = 0.3 + 0.06 * Math.log1p(years) + 0.035 * Math.log1p(counts.memories);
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
  for (let k = 0; k <= lastYear; k += 1) {
    const began = anniversary(start, k);
    const age = yearsSince(began, asOf);
    if (age <= 0 && k > 0) continue;
    const mix = perYear.get(k) ?? zeroCounts();
    const activity = ACTIVITY_KINDS.reduce((sum, kind) => sum + ACTIVITY_WEIGHTS[kind] * mix[kind], 0);
    // Друза, а не монолит із камінцями: у еталоні сусіди монарха — пів
    // його висоти й більше (2026-09-28). Раніше стеля 0.55 і мала база
    // давали живій історії кристали в чверть монарха.
    const share = 0.2 + 0.1 * Math.log1p(age) + 0.05 * Math.log1p(activity);
    const childHeight = height * Math.min(0.7, Math.max(0.15, share));
    const childRadius = childHeight * CHILD_SLENDERNESS;
    const placesShare = activity > 0 ? (ACTIVITY_WEIGHTS.places * mix.places) / activity : 0;
    children.push({
      year: k,
      age: r6(age),
      activity: r6(activity),
      mix,
      height: r6(childHeight),
      radius: r6(childRadius),
      azimuth: r6(mod(k * 137.508 + (unit(seed, `child${k}:az`) - 0.5) * 20, 360)),
      // Кристал року виростає БІЛЯ НІГ монарха (його основа — 0.5 плеча) і
      // розходиться віялом, як друза в еталоні, а не стоїть окремо поруч.
      // Нахил і далі дають місця — лише віяло ширше.
      distance: r6(0.62 * radius + 0.62 * childRadius + 0.04 + 0.03 * Math.sqrt(k)),
      lean: r6(30 + 25 * placesShare),
      sparks: Math.min(5, mix.milestones),
      sides: sides(seed, `child${k}`, childRadius),
      colour: yearColour(gifts.filter((gift) => yearIndex(start, gift.day) === k), activity),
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
    colour: monarchColour(gifts, ACTIVITY_KINDS.reduce((sum, kind) => sum + ACTIVITY_WEIGHTS[kind] * counts[kind], 0)),
    children,
    // Спільні вихідні — дрібні друзи на острові (ADR-0237 §3): по одній на
    // день, до двадцяти чотирьох, щоб острів не став розсипом.
    druses: Math.min(24, counts.daysOff),
  };
}
