import { normalizeWorldPath } from './worldRegions';

// ============================================================
// Де стоїть пара відносно озера (ADR-0297).
// ------------------------------------------------------------
//   hero    — Головна: герой на весь екран.
//   shore   — розділ: аркуш піднявся, герой стоїть смугою над ним.
//   ground  — сторінка всередині розділу або «Спогади»: аркуш до верху.
//   outside — свій світ («Наш шлях», гра): озера там немає.
//
// Виводиться з адреси й більше ні з чого: пряме посилання дає той самий
// вигляд, що й дотик по доку.
// ============================================================

export type WorldStage = 'hero' | 'shore' | 'ground' | 'outside';

const SHORE: ReadonlySet<string> = new Set([
  '/wishlist', '/plans', '/shopping', '/schedule', '/media',
  '/culinary', '/whereto', '/sizes', '/favorites',
]);
const OUTSIDE: ReadonlySet<string> = new Set(['/journey', '/game']);

export function worldStageForRoute(pathname: string): WorldStage {
  const path = normalizeWorldPath(pathname);
  if (path === '/') return 'hero';
  if (SHORE.has(path)) return 'shore';
  return OUTSIDE.has(path) ? 'outside' : 'ground';
}

/**
 * Аркуш піднімається, коли йдуть від героя, і тоне, коли повертаються. Між
 * розділом і сторінкою всередині нього він лише накриває смугу (`climb`) або
 * відкриває її (`settle`).
 */
export type Crossing = 'rise' | 'sink' | 'climb' | 'settle' | null;

export function crossing(from: WorldStage, to: WorldStage): Crossing {
  if (from === to || from === 'outside' || to === 'outside') return null;
  if (from === 'hero') return 'rise';
  if (to === 'hero') return 'sink';
  return to === 'ground' ? 'climb' : 'settle';
}

/** Скільки живе сторінка, з якої йдуть. Стільки ж тривають анімації в `pageStage.css`. */
export const CROSSING_MS = { rise: 460, sink: 400 } as const;

/** За скільки камера точно стала: далі кадр смуги стоїть, телефон відпочиває. */
export const SHORE_ARRIVAL_MS = 1600;
