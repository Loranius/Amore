// ============================================================
// Місце в архіві після «назад» (ADR-0251): відкривши спогад і
// повернувшись, пара опиняється там, де була, а не на початку року.
// ============================================================
const PLACE_KEY = 'amore:memories-place';

/** Сховище може бути недоступне або зіпсоване — тоді місця просто немає. */
export function readGalleryPlace(storage: Pick<Storage, 'getItem'> | null): number | null {
  try {
    const raw = storage?.getItem(PLACE_KEY);
    const id = raw ? Number(raw) : Number.NaN;
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}

/** Пишеться сам спогад, а не пікселі: повернутий екран міг стати іншим. */
export function writeGalleryPlace(storage: Pick<Storage, 'setItem'> | null, momentId: number): void {
  try {
    storage?.setItem(PLACE_KEY, String(momentId));
  } catch {
    // Повне чи заборонене сховище коштує лише відновлення місця.
  }
}
