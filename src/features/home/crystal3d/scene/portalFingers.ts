// ============================================================
// Пальці на полотні: хто з них крутить, а хто міняє відстань (ADR-0298).
// ------------------------------------------------------------
// Один палець крутить, два — наближають. Після щипка поворот чекає, поки
// піднімуться всі: інакше розведення пальців кидало б острів убік.
//
// НЕПІДНЯТИЙ ПАЛЕЦЬ. Телефон інколи не каже, що палець пішов: жест забрала
// оболонка (Telegram, система). Лічильник, який вірить лише «піднято»,
// після цього назавжди бачить два пальці замість одного — герой не
// крутиться, а одним пальцем їздить відстань. Тому новий дотик сам
// перевіряє старі: перший палець торкання (`primary`) означає, що інших
// немає, а палець, про якого давно не чути, забувається. Якщо він насправді
// лежав нерухомо, то повертається, щойно ворухнеться, і щипок працює далі.
//
// Модуль чистий: час приходить аргументом, тож застрягання перевіряє тест.
// ============================================================

/** Скільки мовчазний палець ще вважається притиснутим, с. */
export const FINGER_FORGOTTEN_AFTER = 1.5;

export interface Finger {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Коли про нього чули востаннє, с. */
  readonly seen: number;
}

export interface FingersState {
  readonly down: readonly Finger[];
  /** Був щипок: поворот чекає, поки піднімуться всі. */
  readonly pinched: boolean;
  /** Забуті за мовчанням: може, лежать нерухомо, а може, давно пішли. */
  readonly forgotten: readonly number[];
}

export const NO_FINGERS: FingersState = { down: [], pinched: false, forgotten: [] };

/** Палець торкнувся. `primary` — браузер каже, що це єдиний палець на екрані. */
export function fingerDown(state: FingersState, finger: Finger, primary: boolean): FingersState {
  if (primary) return { ...NO_FINGERS, down: [finger] };
  const others = state.down.filter((other) => other.id !== finger.id);
  const heard = others.filter((other) => finger.seen - other.seen <= FINGER_FORGOTTEN_AFTER);
  const silent = others.filter((other) => !heard.includes(other)).map((other) => other.id);
  return {
    down: [...heard, finger],
    pinched: heard.length > 0,
    forgotten: [...state.forgotten.filter((id) => id !== finger.id), ...silent],
  };
}

export interface FingerMove {
  readonly state: FingersState;
  /** На скільки пікселів повернути; `null` — цей рух не крутить. */
  readonly turn: { readonly dx: number; readonly dy: number } | null;
  /** У скільки разів зблизились пальці: понад 1 — далі від героя. */
  readonly spread: number;
}

export function fingerMove(state: FingersState, finger: Finger): FingerMove {
  const last = state.down.find((other) => other.id === finger.id);
  if (last === undefined) {
    if (!state.forgotten.includes(finger.id)) return { state, turn: null, spread: 1 };
    const back = {
      down: [...state.down, finger],
      pinched: true,
      forgotten: state.forgotten.filter((id) => id !== finger.id),
    };
    return { state: back, turn: null, spread: 1 };
  }
  const down = state.down.map((other) => (other.id === finger.id ? finger : other));
  const next = { ...state, down };
  if (down.length === 1) {
    return {
      state: next,
      turn: state.pinched ? null : { dx: finger.x - last.x, dy: finger.y - last.y },
      spread: 1,
    };
  }
  if (down.length !== 2) return { state: next, turn: null, spread: 1 };
  const before = gap(state.down);
  const after = gap(down);
  return { state: next, turn: null, spread: before > 1 && after > 1 ? before / after : 1 };
}

export function fingerUp(state: FingersState, id: number): FingersState {
  const down = state.down.filter((finger) => finger.id !== id);
  return down.length === 0
    ? NO_FINGERS
    : { ...state, down, forgotten: state.forgotten.filter((other) => other !== id) };
}

function gap(fingers: readonly Finger[]): number {
  const [a, b] = fingers;
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
}
