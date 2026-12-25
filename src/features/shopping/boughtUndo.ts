// ============================================================
// Повернення щойно купленого (ADR-0273) — логіка без React.
// ============================================================
import type { InsertRow, ShoppingItemRow } from '@/types';

/** Скільки «Повернути» стоїть над панеллю. */
export const UNDO_MS = 6000;

/**
 * Товар, який ще можна повернути. Береться зі списку, а не зі збереженої
 * копії: не записалось, уже повернули чи партнер видалив — рядок зникає сам.
 */
export function undoableItem(
  items: readonly ShoppingItemRow[],
  id: number | null,
): ShoppingItemRow | null {
  return items.find((item) => item.id === id && item.bought) ?? null;
}

/**
 * Рядок, яким видалене повертається. Запис у базі вже стерто, тож це новий
 * рядок із тим самим вмістом — і без повідомлення: партнер нічого не втрачав.
 */
export function restoredRow(item: ShoppingItemRow, userId: number): InsertRow<'shopping_items'> {
  return {
    title: item.title,
    qty: item.qty,
    category: item.category,
    created_by: userId,
    notify: false,
    bought: item.bought,
    bought_by: item.bought_by,
    bought_at: item.bought_at,
    batch_id: null,
    batch_size: null,
  };
}

/**
 * Черга записів на кожен товар окремо. «Повернути» натискають, поки
 * «куплено» ще летить до бази; без черги запити могли б дійти навпаки, і
 * товар лишився б купленим. Різні товари одне одного не чекають; невдалий
 * запис наступного не блокує.
 */
export function createItemQueue() {
  const tails = new Map<number, Promise<void>>();
  return function enqueue(id: number, write: () => Promise<void>): Promise<void> {
    const previous = tails.get(id);
    const run = previous ? previous.then(write, write) : write();
    tails.set(id, run);
    const release = () => { if (tails.get(id) === run) tails.delete(id); };
    run.then(release, release);
    return run;
  };
}
