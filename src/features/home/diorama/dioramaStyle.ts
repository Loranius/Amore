// ============================================================
// Діорама — палітри й м'яке світло (ADR-0220).
// ------------------------------------------------------------
// Еталон — Tap Tap Fish AbyssRium: пастельні пласкі грані, світло
// «обгортає» предмет (half-Lambert) замість різкої тіні, ледь помітні
// сходинки тону між гранями, м'яке сяйво по силуету, тло — градієнт із
// сяйвом за предметом. Один шматок GLSL для всіх трьох видів, щоб кристал,
// дерево й риф були з однієї гри.
// ============================================================

export type DioramaSpecies = 'crystal' | 'tree' | 'reef';

export interface DioramaPalette {
  /** Тло: зеніт, низ, сяйво за предметом. */
  top: string;
  bottom: string;
  glow: string;
  /** Молочна смуга посередині неба (лише дерево — «небесний сад»). */
  milk?: string;
  /** Острівець: верхівка й скеля під нею. */
  ground: string;
  cliff: string;
  /** Частинки світла довкола. */
  mote: string;
  moteStrength: number;
  /**
   * Далекі зорі в тлі (ADR-0242), 0…1. Лише кристал — «святилище в
   * магічному небі»; небо дерева денне, риф — під водою.
   */
  stars?: number;
}

/*
 * Небо одне на всі види (ADR-0279): ніч у горах і ранок у горах, ті самі дві
 * теми, що й портал. Верх — під чорнилом шапки, низ сходить у ґрунт.
 */
const NIGHT = { top: '#0c1216', bottom: '#2a3a44', glow: '#5d5a52' };
const MORNING = { top: '#cfe0e8', bottom: '#f3ece0', glow: '#fff6e4' };

export const DIORAMA_PALETTES: Record<DioramaSpecies, Record<'light' | 'dark', DioramaPalette>> = {
  crystal: {
    light: { ...MORNING, ground: '#a9bd94', cliff: '#8d9aa0', mote: '#ffffff', moteStrength: 0.35 },
    dark: { ...NIGHT, ground: '#3f5243', cliff: '#2b353b', mote: '#f3d3a2', moteStrength: 0.6, stars: 0.6 },
  },
  tree: {
    light: { ...MORNING, ground: '#a3bf80', cliff: '#9a8a76', mote: '#ffffff', moteStrength: 0.35 },
    dark: { ...NIGHT, ground: '#435a3c', cliff: '#3a352f', mote: '#f3d3a2', moteStrength: 0.6, stars: 0.6 },
  },
  reef: {
    light: { ...MORNING, ground: '#cfc4a6', cliff: '#94928c', mote: '#ffffff', moteStrength: 0.35 },
    dark: { ...NIGHT, ground: '#46505a', cliff: '#30363c', mote: '#f3d3a2', moteStrength: 0.6 },
  },
};

/**
 * М'яке світло діорами. `dioramaShade(base, n, view)`:
 *   * half-Lambert: тіньовий бік не йде в чорне, а лишається пастельним;
 *   * легкі сходинки тону (35% до трьох рівнів) — грані читаються гранями,
 *     але без різкого контрасту;
 *   * сяйво по силуету — тією ж барвою, трохи до білого.
 *
 * Світло й тінь (власник, 2026-10-04: «покращ візуально сцени усіх
 * об'єктів, додай світло і тіні»):
 *   * тепле світло, прохолодна тінь — освітлений бік трохи теплішає, тіньовий
 *     іде в ліловий, а не в сірий, як у мальованих діорамах;
 *   * зворотний бік глибший (до 0.74), але ніколи не чорний;
 *   * широкий м'який відблиск лише на освітленому боці: залежить від
 *     погляду, тож рухається з камерою, а не лежить сталою плямою.
 * Потрібні uniform-и `uKey` (vec3) і `uAmbient` (float).
 */
export const DIORAMA_SHADE = /* glsl */ `
  vec3 dioramaShade(vec3 base, vec3 n, vec3 view) {
    float ndl = dot(n, uKey);
    float wrap = ndl * 0.5 + 0.5;
    float band = mix(wrap, floor(wrap * 3.0 + 0.5) / 3.0, 0.35);
    vec3 c = base * (uAmbient * 0.94 + (1.18 - uAmbient * 0.94) * band);
    c *= mix(vec3(0.84, 0.88, 1.1), vec3(1.06, 1.0, 0.92), smoothstep(0.25, 0.85, wrap));
    c *= mix(0.74, 1.0, smoothstep(0.05, 0.5, wrap));
    vec3 h = normalize(uKey + view);
    float spec = pow(max(0.0, dot(n, h)), 28.0) * 0.16 * step(0.0, ndl);
    c += mix(base, vec3(1.0), 0.6) * spec;
    float rim = pow(1.0 - max(0.0, dot(n, view)), 3.0);
    return c + mix(base, vec3(1.0), 0.4) * rim * 0.3;
  }
`;

/**
 * Радіус острівця — ОДИН для всіх трьох видів (власник: «острів рифу й
 * дерева зрівняй в один розмір з островом кристала, щоб усе виглядало
 * органічно»). Більшим він стає лише тоді, коли предметові на ньому
 * забракло місця (`need` — скільки просить сам вид), тож з роками острів
 * росте разом із тим, що на ньому стоїть, а не за примхою виду.
 */
const DIORAMA_ISLAND_RADIUS = 1.3;

export function dioramaIslandRadius(need: number): number {
  return Math.max(DIORAMA_ISLAND_RADIUS, Number.isFinite(need) ? need : 0);
}

/**
 * Висота кадру діорами — теж одна на всі види. Камера кадрує за висотою
 * предмета, тож низький риф і молоде дерево знімались ближче за кристал, і
 * однакові острівці виглядали різними. Окремо кадр росте лише тоді, коли
 * предмет з роками переріс спільну висоту.
 */
const DIORAMA_FRAME_HEIGHT = 1.7;

export function dioramaFrameHeight(own: number): number {
  return Math.max(DIORAMA_FRAME_HEIGHT, Number.isFinite(own) ? own : 0);
}
