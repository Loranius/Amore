// ============================================================
// Діорама — палітри й м'яке світло (ADR-0220).
// ------------------------------------------------------------
// Еталон — Tap Tap Fish AbyssRium: пастельні пласкі грані, світло
// «обгортає» предмет (half-Lambert) замість різкої тіні, ледь помітні
// сходинки тону між гранями, м'яке сяйво по силуету, тло — градієнт із
// сяйвом за предметом. Один шматок GLSL для обох видів, щоб кристал і
// дерево були з однієї гри.
// ============================================================

import type { DayPart } from '@/lib/dayPart';

export type DioramaSpecies = 'crystal' | 'tree';

export interface DioramaPalette {
  /** Земля під предметом: нею темніє контактна тінь. */
  ground: string;
  /** Частинки світла довкола. */
  mote: string;
  moteStrength: number;
}

/* Небо, гори й воду описує `lake/lakePalette.ts` (ADR-0282). */
export const DIORAMA_PALETTES: Record<DioramaSpecies, Record<DayPart, DioramaPalette>> = {
  crystal: {
    morning: { ground: '#9b9574', mote: '#fff0b8', moteStrength: 0.5 },
    day: { ground: '#93947f', mote: '#ffffff', moteStrength: 0.35 },
    evening: { ground: '#9a8260', mote: '#ffd08a', moteStrength: 0.55 },
    night: { ground: '#3f5243', mote: '#f3d3a2', moteStrength: 0.6 },
  },
  tree: {
    morning: { ground: '#879f54', mote: '#fff0b8', moteStrength: 0.5 },
    day: { ground: '#7f9f5c', mote: '#ffffff', moteStrength: 0.35 },
    evening: { ground: '#878a48', mote: '#ffd08a', moteStrength: 0.55 },
    night: { ground: '#435a3c', mote: '#f3d3a2', moteStrength: 0.6 },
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
 *     іде в холодну синь, а не в сірий, як у мальованих діорамах;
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
    c *= mix(vec3(0.82, 0.92, 1.05), vec3(1.06, 1.0, 0.92), smoothstep(0.25, 0.85, wrap));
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
 * Висота кадру діорами — стала (ADR-0291). Камера стоїть, а росте герой:
 * спершу він нижчий за ліс на березі, з роками вищий, під двадцять сягає гір.
 * Раніше кадр ріс разом із предметом, камера відступала, і на екрані кристал
 * чотирьох років і двадцяти був майже одного зросту.
 */
export const DIORAMA_FRAME_HEIGHT = 1.7;
