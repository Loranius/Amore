// ============================================================
// Кольори гірського озера (ADR-0282): ніч і ранок у горах, ті самі дві
// теми, що й портал (ADR-0279).
// ------------------------------------------------------------
// Небо описане один раз — тут. Його малюють шейдер неба, серпанок гір і
// вода (`lakeMaterials.ts`), і те саме небо стоїть у CSS, поки сцена
// вантажиться (`lakeBackdrop` → `PortalBackdrop`). Модуль без three: він
// їде в першому пакеті порталу.
// ============================================================

export type LakeTheme = 'light' | 'dark';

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
export const LAKE_SKY: Record<LakeTheme, LakeSky> = {
  dark: { zenith: '#05090e', mid: '#10283a', horizon: '#3f6880', warm: '#c79a78', warmK: 0.22, sun: [0.034, 0.125, -1], orb: '#fff3dc', halo: 0.1, stars: true },
  light: { zenith: '#2f7fb4', mid: '#6db3d8', horizon: '#ffe0bd', warm: '#ffa468', warmK: 0.45, sun: [0.034, 0.12, -1], orb: '#ffe9bd', halo: 0.3, stars: false },
};

export const LAKE_LAND: Record<LakeTheme, { rock: string; rockLow: string; snow: string; deep: string; mist: string }> = {
  dark: { rock: '#48606f', rockLow: '#1c3236', snow: '#c3d6e2', deep: '#0b1f2a', mist: '#56788a' },
  light: { rock: '#54809c', rockLow: '#3f7263', snow: '#fff6ea', deep: '#2f6a80', mist: '#ffead2' },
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
export const LAKE_PAINTS: Record<LakeTheme, readonly string[]> = {
  dark: ['#5b6a70', '#3a474d', '#6b6454', '#2c4f44', '#ffffff', '#4b3a30', '#a9bcc6', '#27343a', '#e8d3a0', '#4b6b4a'],
  light: ['#8f938b', '#6b7776', '#a3957a', '#3f7552', '#ffffff', '#6e503c', '#e9ebe6', '#465a60', '#ffe9b0', '#779c54'],
};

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
const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Те саме небо, що `airAt` у шейдері, осторонь від світила. */
function airAt(theme: LakeTheme, elevation: number): Rgb {
  const sky = LAKE_SKY[theme];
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
  return `#${[
    1.60475 * x - 0.53108 * y - 0.07367 * z,
    -0.10208 * x + 1.10813 * y - 0.00605 * z,
    -0.00327 * x - 0.07276 * y + 1.07602 * z,
  ].map((c) => Math.round(toSrgb(Math.min(1, Math.max(0, c))) * 255).toString(16).padStart(2, '0')).join('')}`;
}

export interface LakeBackdrop {
  sky: string;
  horizon: string;
  /** Вода, у якій лежить небо, і глибина біля нижнього краю. */
  water: string;
  deep: string;
}

/** Озеро для CSS: чотири барви згори донизу, як у кадрі головної. */
export function lakeBackdrop(theme: LakeTheme): LakeBackdrop {
  const deep = linear(LAKE_LAND[theme].deep);
  return {
    sky: onScreen(airAt(theme, 0.17)),
    horizon: onScreen(airAt(theme, 0.02)),
    water: onScreen(mix(deep, airAt(theme, 0.25), 0.62)),
    deep: onScreen(mix(deep, airAt(theme, 0.5), 0.5)),
  };
}
