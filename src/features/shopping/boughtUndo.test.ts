import { describe, expect, it } from 'vitest';
import type { ShoppingItemRow } from '@/types';
import { createItemQueue, restoredRow, undoableItem } from './boughtUndo';

const row = (id: number, bought: boolean): ShoppingItemRow => ({
  id, title: `Товар ${id}`, qty: null, category: 'Інше', bought, created_by: 1,
  bought_by: bought ? 1 : null, bought_at: null, created_at: '2026-12-22T10:00:00Z',
});

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}
const flush = () => new Promise((done) => setTimeout(done, 0));

describe('що можна повернути (ADR-0273)', () => {
  it('лише товар, який у списку досі куплений', () => {
    expect(undoableItem([row(1, true), row(2, false)], 1)?.id).toBe(1);
    expect(undoableItem([row(1, false)], 1), 'не записалось або вже повернули').toBeNull();
    expect(undoableItem([row(2, true)], 1), 'видалив партнер').toBeNull();
    expect(undoableItem([row(1, true)], null)).toBeNull();
  });
});

describe('черга записів одного товару', () => {
  it('«повернути» чекає, доки «куплено» дійде до бази', async () => {
    const enqueue = createItemQueue();
    const bought = deferred();
    const log: string[] = [];
    void enqueue(1, async () => { await bought.promise; log.push('куплено'); });
    const undo = enqueue(1, async () => { log.push('повернуто'); });
    await flush();
    expect(log).toEqual([]);
    bought.resolve();
    await undo;
    expect(log).toEqual(['куплено', 'повернуто']);
  });

  it('невдалий запис не блокує наступного й лишається помилкою', async () => {
    const enqueue = createItemQueue();
    const first = enqueue(1, async () => { throw new Error('немає мережі'); });
    const second = enqueue(1, async () => {});
    await expect(first).rejects.toThrow('немає мережі');
    await expect(second).resolves.toBeUndefined();
  });

  it('різні товари одне одного не чекають', async () => {
    const enqueue = createItemQueue();
    void enqueue(1, () => deferred().promise);
    await expect(enqueue(2, async () => {})).resolves.toBeUndefined();
  });
});

describe('повернення видаленого (ADR-0279)', () => {
  const removed = { id: 7, title: 'Сир', qty: '200 г', category: 'Інше', bought: false, created_by: 2, bought_by: null, bought_at: null, created_at: '2026-12-20T10:00:00Z' } as ShoppingItemRow;

  it('повертає той самий товар, мовчки для Telegram', () => {
    expect(restoredRow(removed, 1)).toEqual({
      title: 'Сир', qty: '200 г', category: 'Інше', created_by: 1, notify: false,
      bought: false, bought_by: null, bought_at: null, batch_id: null, batch_size: null,
    });
  });

  it('видалене з «Куплено» повертається купленим', () => {
    const bought = { ...removed, bought: true, bought_by: 2, bought_at: '2026-12-21T10:00:00Z' };
    expect(restoredRow(bought, 1)).toMatchObject({ bought: true, bought_by: 2, bought_at: '2026-12-21T10:00:00Z' });
  });
});
