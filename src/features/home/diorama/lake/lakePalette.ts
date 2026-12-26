// ============================================================
// Кольори гірського озера (ADR-0282) у чотири пори доби (ADR-0295).
// День — та сама світла сцена, ніч — та сама темна, що були темами.
// ------------------------------------------------------------
// Небо описане один раз — тут. Його малюють шейдер неба, серпанок гір і
// вода (`lakeMaterials.ts`), і те саме небо стоїть у CSS, поки сцена
// вантажиться (`lakeBackdrop` → `PortalBackdrop`). Модуль без three: він
// їде в першому пакеті порталу.
// ============================================================

import type { DayPart, DayTime } from '@/lib/dayPart';

export interface LakeSky {
  zenith: string;
  mid: string;
  horizon: string;
  /** Тепла смуга біля світила й скільки її. */
  warm: string;
  warmK: number;
  /** Напрям на місяць чи сонце; +z — до камери. */
  sun: readonly [number, number, number];
  orb: string;
  halo: number;
  stars: boolean;
}

/*
 * Світило стоїть праворуч від середини: ліворуч угорі лічильник, праворуч
 * «Історія росту», і місяць лягав на «день разом».
 */
export const LAKE_SKY: Record<DayPart, LakeSky> = {
  night: { zenith: '#05090e', mid: '#10283a', horizon: '#3f6880', warm: '#c79a78', warmK: 0.22, sun: [0.034, 0.125, -1], orb: '#fff3dc', halo: 0.1, stars: true },
  morning: { zenith: '#c6dcc4', mid: '#ffd274', horizon: '#ffe094', warm: '#ffbf38', warmK: 0.6, sun: [0.034, 0.12, -1], orb: '#ffeaa0', halo: 0.42, stars: false },
  evening: { zenith: '#5a6f5c', mid: '#dd9c58', horizon: '#ff9c4a', warm: '#ff6d26', warmK: 0.7, sun: [0.034, 0.12, -1], orb: '#ffb765', halo: 0.45, stars: false },
  day: { zenith: '#2f7fb4', mid: '#6db3d8', horizon: '#ffe0bd', warm: '#ffa468', warmK: 0.45, sun: [0.034, 0.12, -1], orb: '#ffe9bd', halo: 0.3, stars: false },
};

export const LAKE_LAND: Record<DayPart, { rock: string; rockLow: string; snow: string; deep: string; mist: string }> = {
  night: { rock: '#48606f', rockLow: '#1c3236', snow: '#c3d6e2', deep: '#0b1f2a', mist: '#56788a' },
  morning: { rock: '#6f8f92', rockLow: '#577d63', snow: '#fff0bf', deep: '#4f8478', mist: '#fff6d6' },
  evening: { rock: '#6d6f6a', rockLow: '#495c4c', snow: '#ffcf9a', deep: '#3d4a34', mist: '#ffba7a' },
  day: { rock: '#54809c', rockLow: '#3f7263', snow: '#fff6ea', deep: '#2f6a80', mist: '#ffead2' },
};

/**
 * Фарби острова. Слоти 4, 6 і 8 збігаються з `PAINT` кристала: спільні
 * пензлі (друзи, квіти) малюють ними.
 */
export const LAKE_PAINT = { stone: 0, cliff: 1, scree: 2, pine: 3, gem: 4, trunk: 5, snow: 6, wet: 7, bloom: 8, grass: 9 } as const;

/*
 * Осип під кристалом теплий: сірий камінь під рожевим чи синім світлом
 * кристала ставав бузковим.
 */
const NIGHT_PAINTS = ['#5b6a70', '#3a474d', '#6b6454', '#2c4f44', '#ffffff', '#4b3a30', '#a9bcc6', '#27343a', '#e8d3a0', '#4b6b4a'];
const DAY_PAINTS = ['#8f938b', '#6b7776', '#a3957a', '#3f7552', '#ffffff', '#6e503c', '#e9ebe6', '#465a60', '#ffe9b0', '#779c54'];

/** Висоти (синус кута над горизонтом), на яких небо переходить у наступну барву. */
export const AIR_STOPS = { mid: 0.2, zenithFrom: 0.12, zenithTo: 0.6 } as const;

type Rgb = readonly [number, number, number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const linear = (hex: string): Rgb => {
  const at = (i: number) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255);
  return [at(1), at(3), at(5)];
};
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const hexOf = (rgb: Rgb): string => `#${rgb.map((c) => Math.round(toSrgb(Math.min(1, Math.max(0, c))) * 255).toString(16).padStart(2, '0')).join('')}`;

/**
 * Світло сонця на денних фарбах: ранок легко-жовтий, вечір теплий. Острів,
 * ліс і дерево беруть ті самі фарби під тим самим світлом, тож не розходяться
 * з небом. Кристал сюди не входить: його колір — дані пари, а не світло.
 */
export const SUNLIGHT: Record<DayPart, Rgb> = {
  night: [1, 1, 1],
  morning: [1.12, 1.02, 0.74],
  day: [1, 1, 1],
  evening: [1.16, 0.84, 0.54],
};
export function underSun(hex: string, part: DayPart): string {
  if (part === 'day' || part === 'night') return hex;
  const [r, g, b] = linear(hex);
  const sun = SUNLIGHT[part];
  return hexOf([r * sun[0], g * sun[1], b * sun[2]]);
}

export const LAKE_PAINTS: Record<DayPart, readonly string[]> = {
  night: NIGHT_PAINTS,
  morning: DAY_PAINTS.map((hex) => underSun(hex, 'morning')),
  day: DAY_PAINTS,
  evening: DAY_PAINTS.map((hex) => underSun(hex, 'evening')),
};

/** Усе, чим пори різняться, крім барв. */
export interface LakeLook {
  /**
   * У скільки разів небо світліше за свої фарби. Крива ACES стискає світло-жовте
   * в беж, і ранок без цього каламутний. Гори й відбиття лишаються темнішими.
   */
  shine: number;
  /** Туман біля підніжжя гір: 1 — як удень. */
  footMist: number;
  /** Легкий туман над самою водою. */
  fog: number;
  /** Серпанок відстані: ближчий ряд, дальший, ліс. */
  haze: readonly [near: number, far: number, forest: number];
  /** Сила сонячної чи місячної доріжки. */
  path: number;
  /** Світло кристала на воді й на камені: уночі він — головна лампа. */
  glow: number;
  spill: number;
  /** Ціль дзеркала 8-бітна й обрізає все понад 1: жовтогаряче з зеленим понад 1 відбивалось би жовто-зеленим. */
  cloudLit: Rgb;
  cloudShade: Rgb;
}

export const LAKE_LOOK: Record<DayPart, LakeLook> = {
  night: { shine: 1, footMist: 1, fog: 0, haze: [0.12, 0.36, 0.1], path: 0.9, glow: 0.7, spill: 3, cloudLit: [0, 0, 0], cloudShade: [0, 0, 0] },
  morning: { shine: 1.9, footMist: 1.35, fog: 0.85, haze: [0.22, 0.42, 0.2], path: 0.85, glow: 0.3, spill: 1.1, cloudLit: [1.7, 1.45, 0.85], cloudShade: [1.05, 0.9, 0.55] },
  // Тінь хмар блакитна, а не тепла: рожеве поверх синього неба давало бузок.
  day: { shine: 1, footMist: 1, fog: 0, haze: [0.16, 0.36, 0.14], path: 0.75, glow: 0.3, spill: 1.1, cloudLit: [2.5, 2.4, 2.25], cloudShade: [0.72, 0.92, 1.06] },
  evening: { shine: 1, footMist: 0.12, fog: 0, haze: [0.1, 0.3, 0.08], path: 1.1, glow: 0.4, spill: 1.5, cloudLit: [1.7, 0.86, 0.36], cloudShade: [0.62, 0.46, 0.34] },
};

/** Сонце над гребенем і під ним: диск сходить з-за гір і за них сідає. */
const SUN_HIGH = LAKE_SKY.day.sun;
const SUN_RISE = [-0.045, 0.072, -1] as const;
const SUN_SET = [0.045, 0.05, -1] as const;

/** Напрям на світило цієї миті. Ранок кінчається там, де стоїть день, а вечір звідти починається. */
export function sunAt({ part, progress }: DayTime): readonly [number, number, number] {
  if (part === 'morning') return mix(SUN_RISE, SUN_HIGH, progress);
  if (part === 'evening') return mix(SUN_HIGH, SUN_SET, progress);
  return LAKE_SKY[part].sun;
}

const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Те саме небо, що `airAt` у шейдері, осторонь від світила. */
function airAt(part: DayPart, elevation: number): Rgb {
  const sky = LAKE_SKY[part];
  const low = mix(linear(sky.horizon), linear(sky.mid), smoothstep(0, AIR_STOPS.mid, elevation));
  return mix(low, linear(sky.zenith), smoothstep(AIR_STOPS.zenithFrom, AIR_STOPS.zenithTo, elevation));
}

/**
 * Колір сцени таким, яким його покаже екран: полотно стискає світло кривою
 * ACES (типова в R3F, числа — `tonemapping_pars_fragment` three). CSS її не
 * має, тож без цього небо під сценою було б помітно яскравішим за саму сцену.
 */
function onScreen(rgb: Rgb): string {
  const [r, g, b] = [rgb[0] / 0.6, rgb[1] / 0.6, rgb[2] / 0.6];
  const curve = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const x = curve(0.59719 * r + 0.35458 * g + 0.04823 * b);
  const y = curve(0.076 * r + 0.90834 * g + 0.01566 * b);
  const z = curve(0.0284 * r + 0.13383 * g + 0.83777 * b);
  return hexOf([
    1.60475 * x - 0.53108 * y - 0.07367 * z,
    -0.10208 * x + 1.10813 * y - 0.00605 * z,
    -0.00327 * x - 0.07276 * y + 1.07602 * z,
  ]);
}

export interface LakeBackdrop {
  sky: string;
  horizon: string;
  /** Вода, у якій лежить небо, і глибина біля нижнього краю. */
  water: string;
  deep: string;
}

/** Озеро для CSS: чотири барви згори донизу, як у кадрі головної. */
export function lakeBackdrop(part: DayPart): LakeBackdrop {
  const deep = linear(LAKE_LAND[part].deep);
  const { shine } = LAKE_LOOK[part];
  const lit = (elevation: number): Rgb => {
    const [r, g, b] = airAt(part, elevation);
    return [r * shine, g * shine, b * shine];
  };
  return {
    sky: onScreen(lit(0.17)),
    horizon: onScreen(lit(0.02)),
    water: onScreen(mix(deep, airAt(part, 0.25), 0.62)),
    deep: onScreen(mix(deep, airAt(part, 0.5), 0.5)),
  };
}
