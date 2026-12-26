// ============================================================
// Політ крізь спогади: де на екрані стоїть кожен кадр (ADR-0286).
// ------------------------------------------------------------
// Рік написаний унизу, і фото підіймаються з нього: найближче — велике й
// ціле, наступні — менші, нижче, по черзі ліворуч і праворуч. Палець іде
// вгору, кадр разом із ним: виростає, минає й тане.
//
// Прокрутка справжня, браузерна: інерція, клавіші й повернення «назад»
// працюють самі. Звідси ж беруться лише числа, тож їх видно тестові.
// ============================================================

/** Скільки спогадів видно попереду. Далі вони менші за літеру. */
export const FLIGHT_AHEAD = 5;

/** Як швидко кадр меншає з глибиною: наступний — 0.6 переднього. */
const RECEDE = 0.66;
/** Пройдений кадр зникає, відлетівши на таку частку кроку. */
const GONE = 0.7;

export interface FlightLayout {
  stageWidth: number;
  stageHeight: number;
  /** Кадр у фокусі. */
  width: number;
  height: number;
  /** Місце шапки згори й року знизу. */
  headRoom: number;
  floor: number;
  /** Скільки прокрутки коштує один спогад. */
  step: number;
  /** Системне «менше руху»: рівна стрічка без глибини. */
  flat: boolean;
}

export interface FlightPose {
  /** Від середини сцени. */
  x: number;
  /** Центр кадру від верху сцени. */
  y: number;
  scale: number;
  rotate: number;
  opacity: number;
  /** Наскільки кадр ще в тіні, 0…1. */
  shade: number;
}

const HEAD_ROOM = 104;
const YEAR_ROOM = 92;
/** Скільки під переднім кадром лишається тим, що підіймаються. */
const BELOW_SHARE = 0.27;
const PRINT_RATIO = 1.24;

export function flightLayout(stageWidth: number, stageHeight: number, flat = false): FlightLayout {
  const floor = stageHeight - YEAR_ROOM;
  const room = floor - HEAD_ROOM;
  const height = Math.round(Math.min(room * (1 - BELOW_SHARE), (stageWidth - 72) * PRINT_RATIO, 560));
  return {
    stageWidth,
    stageHeight,
    width: Math.round(height / PRINT_RATIO),
    height,
    headRoom: HEAD_ROOM,
    floor,
    step: flat ? height + 24 : Math.round(Math.max(170, height * 0.52)),
    flat,
  };
}

export function flightPose(depth: number, side: 1 | -1, layout: FlightLayout): FlightPose {
  const focusY = layout.headRoom + layout.height / 2;
  if (layout.flat) {
    return { x: 0, y: focusY + depth * layout.step, scale: 1, rotate: 0, opacity: 1, shade: 0 };
  }
  if (depth < 0) {
    const passed = Math.min(1, -depth / GONE);
    return {
      x: -side * passed * layout.width * 0.12,
      y: focusY - passed * layout.height * 0.95,
      scale: 1 + passed * 0.22,
      rotate: -side * passed * 3,
      // Непрозорий, доки не звільнив місце: крізь нього не має читатись сусід.
      opacity: 1 - passed ** 3,
      shade: 0,
    };
  }
  const scale = 1 / (1 + depth * RECEDE);
  const away = Math.min(1, depth);
  // Низ кадру прямує до року: уся стопа сходиться туди, звідки підіймається.
  const bottom = layout.floor - (layout.floor - layout.headRoom - layout.height) * scale ** 1.6;
  // Де сцена широка, стопа розходиться віялом, а не ховається за переднім.
  const spread = Math.max(layout.width * 0.52, Math.min(layout.stageWidth * 0.36, layout.width * 1.25));
  return {
    x: side * away * spread * scale ** 1.25,
    y: bottom - (layout.height * scale) / 2,
    scale,
    rotate: side * away * 4,
    opacity: Math.min(1, Math.max(0, FLIGHT_AHEAD - depth)),
    shade: Math.min(0.72, depth * 0.3),
  };
}

export function trackHeight(count: number, layout: FlightLayout): number {
  return layout.stageHeight + Math.max(0, count - 1) * layout.step;
}

/** Дробовий спогад під прокруткою. */
export function flightIndex(scrollTop: number, layout: FlightLayout, count: number): number {
  return Math.min(Math.max(0, count - 1), Math.max(0, scrollTop / layout.step));
}

/** Які спогади зараз малювати: [від, до). */
export function flightWindow(index: number, count: number): [number, number] {
  return [Math.max(0, Math.floor(index) - 1), Math.min(count, Math.ceil(index) + FLIGHT_AHEAD + 1)];
}

// ── Карусель років ──────────────────────────────────────────

/** Положення стрічки років під пальцем: праворуч — у минуле (власник). */
export function dialPosition(start: number, dx: number, card: number, count: number): number {
  const raw = start - dx / card;
  const last = count - 1;
  if (raw < 0) return -0.45 * (1 - 1 / (1 - raw));
  if (raw > last) return last + 0.45 * (1 - 1 / (1 + raw - last));
  return raw;
}

export interface DialPose { transform: string; shade: number; z: number }

/** Картка року за `away` кроків від пальця; `calm` — без нахилу й глибини. */
export function dialPose(away: number, card: number, calm = false): DialPose {
  const far = Math.min(1.6, Math.abs(away));
  const turn = calm ? '' : ` rotateY(${(away * -26).toFixed(2)}deg) scale(${(1 - far * 0.12).toFixed(4)})`;
  return {
    transform: `translate3d(${(away * card).toFixed(2)}px, 0, 0)${turn}`,
    shade: far * 0.45,
    z: 100 - Math.round(Math.abs(away) * 10),
  };
}

export function dialStop(position: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.round(position)));
}
