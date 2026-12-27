// ============================================================
// useShoppingItems — дані вкладки «Покупки» (порт shopping.js)
// ------------------------------------------------------------
// DataCache.swr → useQuery; ручні optimistic-патчі + rollback →
// useMutation (onMutate/onError/onSettled). Придушення власної луни
// realtime вже автоматичне (monkey-patch у lib/realtime).
//
// БАГ ЗІ СТАРОГО КОДУ УСУНЕНО НА РІВНІ ТИПІВ: id — строго number.
// Оптимістичні записи отримують ВІД'ЄМНИЙ тимчасовий id; жодного
// String(id)-порівняння (саме воно ламало видалення/тогл раніше).
// ============================================================
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, invokeFn } from '@/lib/supabase';
import { qk } from '@/lib/queryKeys';
import { toShoppingCategory } from '@/lib/guards';
import { useToast } from '@/providers/ToastProvider';
import { useCurrentUser } from '@/providers/AuthProvider';
import { uuidV4 } from '@/lib/entropy';
import { createItemQueue, restoredRow } from './boughtUndo';
import { templateCategory } from './shoppingTemplates';
import type {
  ShoppingItemRow,
  InsertRow,
  ParsedShoppingLine,
  ShoppingParseResponse,
} from '@/types';

type Items = ShoppingItemRow[];

const BOUGHT_MUTATION = ['shopping', 'bought'];

// ── Завантаження ─────────────────────────────────────────────
async function loadItems(): Promise<Items> {
  const { data, error } = await supabase
    .from('shopping_items')
    .select('id,title,qty,category,bought,created_by,bought_by,bought_at,created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export function useShoppingItems() {
  return useQuery({ queryKey: qk.shopping(), queryFn: loadItems });
}

// ── Парсинг вводу ────────────────────────────────────────────
/** «Молоко 2 л» → назва й кількість; число без міри лишається в назві. */
const TRAILING_QTY = /^(.*\S)\s+(\d+(?:[.,]\d+)?\s*(?:кг|мл|шт|уп|г|л)\.?)$/i;

/**
 * Розбір без ШІ. Товари ділять новий рядок і кома, крім коми між цифрами
 * («1,5 кг»). Полиця — та сама, що в шаблоні, решта йде в «Інше».
 */
export function parseInputFallback(raw: string): ParsedShoppingLine[] {
  return raw
    .split(/,(?!\d)|(?<!\d),|\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const [, name = line, qty = null] = TRAILING_QTY.exec(line) ?? [];
      return { title: name, qty, category: templateCategory(name) ?? 'Інше' };
    });
}

/** Розумний парсинг через Edge Function; null → викликач бере fallback. */
async function parseInputSmart(raw: string): Promise<ParsedShoppingLine[] | null> {
  try {
    const data: ShoppingParseResponse = await invokeFn('shopping-parse', { text: raw });
    if (!Array.isArray(data.items) || !data.items.length) return null;
    return data.items.map((i) => ({
      title: String(i.title),
      qty: i.qty ?? null,
      category: toShoppingCategory(i.category),
    }));
  } catch (e) {
    console.warn('shopping-parse недоступний, fallback', e);
    return null;
  }
}

/**
 * Розбір вводу. `withAi` — чи відкрито парі ШІ (ADR-0301): без нього список ділять
 * коми й нові рядки. Збій ШІ теж веде до простого розбору. Порожній ввід → [].
 */
export async function parseShoppingInput(raw: string, withAi: boolean): Promise<ParsedShoppingLine[]> {
  if (!raw.trim()) return [];
  const smart = withAi ? await parseInputSmart(raw) : null;
  return smart ?? parseInputFallback(raw);
}

// ── Рядки вставлення ─────────────────────────────────────────
/**
 * Рядки для одного вводу (ADR-0262). Кілька товарів отримують спільну
 * партію — `batch_id` і `batch_size`, — і бот надсилає одне повідомлення
 * списком; один товар партії не має і йде, як раніше. `notify: false` —
 * Telegram мовчить про весь ввід. `newBatchId` — звідки взяти ідентифікатор
 * партії (у застосунку — `uuidV4` з `@/lib/entropy`).
 */
export function shoppingInsertRows(
  lines: readonly ParsedShoppingLine[],
  notify: boolean,
  createdBy: number,
  newBatchId: () => string,
): InsertRow<'shopping_items'>[] {
  const batch = lines.length > 1 ? { batch_id: newBatchId(), batch_size: lines.length } : { batch_id: null, batch_size: null };
  return lines.map((l) => ({
    title: l.title,
    qty: l.qty,
    category: l.category,
    created_by: createdBy,
    notify,
    ...batch,
  }));
}

// ── Мутації ──────────────────────────────────────────────────
export function useShoppingMutations() {
  const client = useQueryClient();
  const user = useCurrentUser();
  const toast = useToast();
  const key = qk.shopping();
  const [enqueue] = useState(createItemQueue);

  const snapshot = () => client.getQueryData<Items>(key);
  const setItems = (updater: (old: Items) => Items) =>
    client.setQueryData<Items>(key, (old) => updater(old ?? []));
  const rollback = (prev: Items | undefined) => {
    if (prev) client.setQueryData<Items>(key, prev);
  };
  const settle = () => void client.invalidateQueries({ queryKey: key });

  // ДОДАВАННЯ — оптимістичні temp-рядки (від'ємний id), потім реальні з БД.
  // Сповіщення (ADR-0262): `notify: false` — Telegram мовчить; кілька товарів
  // з одного вводу несуть спільний `batch_id`, і бот шле одне повідомлення
  // списком (`supabase/functions/db-notify/shoppingRules.ts`).
  const add = useMutation({
    mutationFn: async ({ lines, notify }: { lines: ParsedShoppingLine[]; notify: boolean }) => {
      const rows: InsertRow<'shopping_items'>[] = shoppingInsertRows(lines, notify, user.id, uuidV4);
      const { error } = await supabase.from('shopping_items').insert(rows);
      if (error) throw error;
    },
    onMutate: async ({ lines }) => {
      await client.cancelQueries({ queryKey: key });
      const prev = snapshot();
      const now = new Date().toISOString();
      const temp: Items = lines.map((l, i) => ({
        id: -(Date.now() + i), // тимчасовий від'ємний id — не сплутати з реальним
        title: l.title,
        qty: l.qty,
        category: l.category,
        bought: false,
        created_by: user.id,
        bought_by: null,
        bought_at: null,
        created_at: now,
      }));
      setItems((old) => [...temp, ...old]);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      rollback(ctx?.prev);
      toast.show('Не вдалось додати товар. Спробуйте ще.');
    },
    onSettled: settle, // підтягуємо реальні id
  });

  // КУПЛЕНО / ПОВЕРНУТИ. `notify` — як стоїть перемикач у мить дії (ADR-0262):
  // тихо додане можна купити з повідомленням, і навпаки. Записи одного товару
  // йдуть чергою: «Повернути» не обжене «куплено» (ADR-0273).
  const toggleBought = useMutation({
    mutationKey: BOUGHT_MUTATION,
    mutationFn: ({ item, notify }: { item: ShoppingItemRow; notify: boolean }) => enqueue(item.id, async () => {
      const nowBought = !item.bought;
      const { error } = await supabase
        .from('shopping_items')
        .update({
          bought: nowBought,
          bought_by: nowBought ? user.id : null,
          bought_at: nowBought ? new Date().toISOString() : null,
          notify,
        })
        .eq('id', item.id);
      if (error) throw error;
    }),
    onMutate: async ({ item }) => {
      await client.cancelQueries({ queryKey: key });
      const prev = snapshot();
      const nowBought = !item.bought;
      setItems((old) =>
        old.map((i) =>
          i.id === item.id
            ? {
                ...i,
                bought: nowBought,
                bought_by: nowBought ? user.id : null,
                bought_at: nowBought ? new Date().toISOString() : null,
              }
            : i,
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      rollback(ctx?.prev);
      toast.show('Не вдалось оновити товар. Спробуйте ще.');
    },
    // Перечитує лише остання з відміток: відповідь бази між «куплено» й
    // «повернути» на мить сховала б щойно повернутий товар.
    onSettled: () => {
      if (client.isMutating({ mutationKey: BOUGHT_MUTATION }) === 1) settle();
    },
  });

  // ВИДАЛЕННЯ.
  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from('shopping_items').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: key });
      const prev = snapshot();
      setItems((old) => old.filter((i) => i.id !== id));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      rollback(ctx?.prev);
      toast.show('Не вдалось видалити товар. Спробуйте ще.');
    },
    onSettled: settle,
  });

  // ПОВЕРНЕННЯ видаленого.
  const restore = useMutation({
    mutationFn: async (item: ShoppingItemRow) => {
      const { error } = await supabase.from('shopping_items').insert(restoredRow(item, user.id));
      if (error) throw error;
    },
    onMutate: async (item) => {
      await client.cancelQueries({ queryKey: key });
      const prev = snapshot();
      setItems((old) => (old.some((i) => i.id === item.id) ? old : [item, ...old]));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      rollback(ctx?.prev);
      toast.show('Не вдалось повернути товар. Додайте його ще раз.');
    },
    onSettled: settle,
  });

  // РЕДАГУВАННЯ (назва / кількість / категорія).
  const edit = useMutation({
    mutationFn: async (patch: Pick<ShoppingItemRow, 'id' | 'title' | 'qty' | 'category'>) => {
      const { error } = await supabase
        .from('shopping_items')
        .update({ title: patch.title, qty: patch.qty, category: patch.category })
        .eq('id', patch.id);
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: key });
      const prev = snapshot();
      setItems((old) =>
        old.map((i) =>
          i.id === patch.id
            ? { ...i, title: patch.title, qty: patch.qty, category: patch.category }
            : i,
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      rollback(ctx?.prev);
      toast.show('Не вдалось зберегти зміни');
    },
    onSettled: settle,
  });

  return { add, toggleBought, remove, restore, edit };
}
