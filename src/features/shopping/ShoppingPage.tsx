// ============================================================
// ShoppingPage — спільний список покупок.
// ------------------------------------------------------------
// Активне — один щільний список, упорядкований за категоріями (ADR-0272).
// Дотик по квадрату — «куплено», дотик по назві — змінити чи видалити; обидва
// можна повернути. Поле вводу стоїть над доком і не їде з прокруткою:
// списком користуються в магазині однією рукою.
// ============================================================
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { SHOPPING_CATEGORIES } from '@/app/constants';
import {
  BagIcon,
  BellIcon,
  BellOffIcon,
  BoxIcon,
  CheckIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  LayersIcon,
  PlusIcon,
  RefreshIcon,
  StarIcon,
  TrashIcon,
} from '@/components/icons/UiIcon';
import {
  BottleIcon, DumbbellIcon, FishIcon, FruitIcon, LipstickIcon, MeatIcon,
  PenIcon, PlateIcon, ShoppingBagIcon, SpongeIcon, ToiletriesIcon, VegetableIcon,
} from '@/components/icons/ShopIcon';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAiAccess } from '@/features/ai/aiAccess';
import { useUsersMap } from '@/features/_shared/useUsers';
import {
  useShoppingItems,
  useShoppingMutations,
  parseShoppingInput,
} from './useShoppingItems';
import { EditItemModal } from './EditItemModal';
import { UNDO_MS, undoableItem } from './boughtUndo';
import { readShoppingNotify, writeShoppingNotify } from './shoppingNotify';
import {
  TEMPLATE_GROUPS,
  listedKeys,
  templateKey,
  type TemplateGroup,
  type TemplateItem,
} from './shoppingTemplates';
import './shopping.css';
import type { ShoppingItemRow, ShoppingCategory } from '@/types';

/**
 * Значок полиці шаблона.
 *
 * Іконки, не емодзі: власник обрав це ще в чорновику модуля. Категорії
 * списку нижче поки лишились емодзі — їхня заміна потребує дванадцяти нових
 * значків і чекає на свій захід (ADR-0032).
 */
const TEMPLATE_GROUP_ICONS: Record<TemplateGroup['id'], ReactNode> = {
  food: <BagIcon size={15} />,
  home: <BoxIcon size={15} />,
  treats: <StarIcon size={15} />,
};

/*
 * Категорія = мальований значок + колір.
 *
 * Значок стоїть у лівому полі біля першого товару своєї категорії й
 * сам каже її очима (ADR-0272), тож він мальований і бере колір категорії
 * через `currentColor`; емодзі кольору не бере (ADR-0054).
 * Набір власний (`ShopIcon`), а не позичений: «Посуд» —
 * тарілка, а не каструля з кулінарії (ADR-0054).
 */
const CATEGORY_VISUALS: Record<string, { icon: ReactNode }> = {
  Овочі: { icon: <VegetableIcon size={18} /> },
  Фрукти: { icon: <FruitIcon size={18} /> },
  "М'ясо": { icon: <MeatIcon size={18} /> },
  Морепродукти: { icon: <FishIcon size={18} /> },
  Напої: { icon: <BottleIcon size={18} /> },
  Побут: { icon: <SpongeIcon size={18} /> },
  Посуд: { icon: <PlateIcon size={18} /> },
  Гігієна: { icon: <ToiletriesIcon size={18} /> },
  Косметика: { icon: <LipstickIcon size={18} /> },
  Канцелярія: { icon: <PenIcon size={18} /> },
  Спорт: { icon: <DumbbellIcon size={18} /> },
  Інше: { icon: <ShoppingBagIcon size={18} /> },
};

const COMPLETE_ANIMATION_MS = 430;

function categoryVisual(category: string) {
  return CATEGORY_VISUALS[category] ?? CATEGORY_VISUALS['Інше']!;
}

export function ShoppingPage() {
  const {
    data: items = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useShoppingItems();
  const { add, toggleBought, remove, restore, edit } = useShoppingMutations();
  const { isClosed: aiClosed } = useAiAccess();
  const usersMap = useUsersMap();
  const authorName = (id: number | null) => (id !== null && usersMap[id]) || 'Хтось';

  const [input, setInput] = useState('');
  // Сповіщати в Telegram (ADR-0262) — вибір цього пристрою, пам'ятається між
  // візитами; без сховища — типово так, як було досі.
  const [notify, setNotify] = useState(readShoppingNotify);
  const switchNotify = () => setNotify((current) => {
    const next = !current;
    writeShoppingNotify(next);
    return next;
  });
  const [adding, setAdding] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [editing, setEditing] = useState<ShoppingItemRow | null>(null);
  const [completingIds, setCompletingIds] = useState<Set<number>>(() => new Set());
  const completionTimers = useRef(new Map<number, number>());
  // Остання відмітка, яку ще можна повернути (ADR-0273). Об'єкт, а не id:
  // повторна відмітка того самого товару починає відлік заново.
  const [lastBought, setLastBought] = useState<{ id: number } | null>(null);
  const [lastRemoved, setLastRemoved] = useState<ShoppingItemRow | null>(null);

  useEffect(() => {
    if (!lastBought) return;
    const timer = window.setTimeout(() => setLastBought(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [lastBought]);

  useEffect(() => {
    if (!lastRemoved) return;
    const timer = window.setTimeout(() => setLastRemoved(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [lastRemoved]);

  const removeItem = (item: ShoppingItemRow) => {
    remove.mutate(item.id);
    setLastBought(null);
    setLastRemoved(item);
  };

  useEffect(() => () => {
    completionTimers.current.forEach((timer) => window.clearTimeout(timer));
    completionTimers.current.clear();
  }, []);

  const active = useMemo(() => items.filter((item) => !item.bought), [items]);
  const bought = useMemo(
    () =>
      items
        .filter((item) => item.bought)
        .sort(
          (a, b) =>
            new Date(b.bought_at ?? 0).getTime() - new Date(a.bought_at ?? 0).getTime(),
        ),
    [items],
  );

  // Фіксований порядок від Edge Function + невідомі легасі-категорії в кінці.
  const grouped = useMemo(() => {
    const byCategory = new Map<string, ShoppingItemRow[]>();
    for (const item of active) {
      const category = item.category || 'Інше';
      const rows = byCategory.get(category) ?? [];
      rows.push(item);
      byCategory.set(category, rows);
    }
    const extra = [...byCategory.keys()].filter(
      (category) => !SHOPPING_CATEGORIES.includes(category as ShoppingCategory),
    );
    const order = [...SHOPPING_CATEGORIES, ...extra];
    return order
      .map((category) => ({ category, rows: byCategory.get(category) ?? [] }))
      .filter((group) => group.rows.length > 0);
  }, [active]);

  const submitAdd = async () => {
    if (!input.trim() || adding) return;
    setAdding(true);
    try {
      const lines = await parseShoppingInput(input, !aiClosed);
      if (lines.length) {
        add.mutate({ lines, notify });
        setInput('');
      }
    } finally {
      setAdding(false);
    }
  };

  const toggleItem = (item: ShoppingItemRow) => {
    if (item.bought) {
      toggleBought.mutate({ item, notify });
      return;
    }
    if (completionTimers.current.has(item.id)) return;

    setCompletingIds((current) => {
      const next = new Set(current);
      next.add(item.id);
      return next;
    });

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      completionTimers.current.delete(item.id);
      setCompletingIds((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
      toggleBought.mutate({ item, notify });
      setLastRemoved(null);
      setLastBought({ id: item.id });
    }, reduceMotion ? 40 : COMPLETE_ANIMATION_MS);

    completionTimers.current.set(item.id, timer);
  };

  const undoable = undoableItem(items, lastBought?.id ?? null);
  const undoBought = (item: ShoppingItemRow) => {
    setLastBought(null);
    toggleBought.mutate({ item, notify });
  };

  // Що вже лежить в активному списку — щоб полиця не давала додати друге
  // молоко мовчки. Порівняння по канонічному ключу: «молоко» з поля вводу і
  // «Молоко» з полиці — та сама покупка.
  const listed = useMemo(() => listedKeys(active.map((item) => item.title)), [active]);

  const addFromTemplate = (item: TemplateItem) => {
    if (listed.has(templateKey(item.title))) return;
    add.mutate({ lines: [{ title: item.title, qty: null, category: item.category }], notify });
  };

  return (
    <section className="shopping shopping-page">
      <PageHeader
        title="Покупки"
        meta={isPending || isError ? undefined : active.length === 0 ? 'Усе куплено' : `${active.length} купити`}
        action={(
          // Вимкнено — партнер не отримає повідомлення ні про додане, ні про куплене (ADR-0262).
          <button
            type="button"
            className="page-head__tool"
            onClick={switchNotify}
            aria-pressed={notify}
            aria-label="Сповіщати партнера в Telegram"
            title={notify ? 'Партнер отримує повідомлення в Telegram' : 'Без повідомлень у Telegram'}
          >
            {notify ? <BellIcon size={22} /> : <BellOffIcon size={22} />}
          </button>
        )}
      />

      <div className="shopping-body">
      {isPending ? (
        <ShoppingSkeleton />
      ) : isError ? (
        <section className="shopping-state shopping-state--error" role="alert">
          <h2>Список не завантажився</h2>
          <p>Перевірте з’єднання та спробуйте ще раз.</p>
          <button type="button" className="btn" disabled={isFetching} onClick={() => void refetch()}>
            <RefreshIcon size={17} />
            {isFetching ? 'Оновлюю…' : 'Спробувати ще'}
          </button>
        </section>
      ) : active.length === 0 ? (
        <section className="shopping-state shopping-state--empty">
          <h2>Купувати нічого</h2>
          <p>Напишіть покупки в полі внизу через кому або візьміть готові з полиці ліворуч від нього.</p>
        </section>
      ) : (
        <div className="shopping-list" role="group" aria-label="Потрібно купити">
          {grouped.map(({ category, rows }) => {
            const visual = categoryVisual(category);
            return (
              <section key={category} className="shopping-group">
                <h2 className="sr-only">{category}</h2>
                {rows.map((item, index) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    mark={index === 0 ? visual.icon : undefined}
                    completing={completingIds.has(item.id)}
                    authorName={authorName}
                    onToggle={() => toggleItem(item)}
                    onEdit={() => setEditing(item)}
                  />
                ))}
              </section>
            );
          })}
        </div>
      )}

      {bought.length > 0 && (
        <>
          <button
            type="button"
            className="fold-row shopping-archive"
            aria-expanded={archiveOpen}
            onClick={() => setArchiveOpen((open) => !open)}
          >
            <span>Куплено</span>
            <b>{bought.length}</b>
            <ChevronRightIcon size={18} />
          </button>
          {archiveOpen && bought.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              bought
              authorName={authorName}
              onToggle={() => toggleItem(item)}
              onDelete={() => removeItem(item)}
            />
          ))}
        </>
      )}
      </div>

      {/* Полиця стоїть ПЕРЕД полем: док притиснутий до низу, і нижче неї місця немає. */}
      <div className="shopping-dock">
        {/* Обгортка стоїть завжди: читалка озвучує лише зміну всередині вже наявної `status`. */}
        <div className="shopping-undo-slot" role="status">
          {undoable && (
            <UndoBar key={`b${undoable.id}`} label="Куплено" title={undoable.title} onUndo={() => undoBought(undoable)} />
          )}
          {lastRemoved && (
            <UndoBar
              key={`r${lastRemoved.id}`}
              label="Видалено"
              title={lastRemoved.title}
              onUndo={() => { restore.mutate(lastRemoved); setLastRemoved(null); }}
            />
          )}
        </div>

        {templateOpen && (
          <TemplateShelf listed={listed} onPick={addFromTemplate} onClose={() => setTemplateOpen(false)} />
        )}

        <div className="shopping-composer">
          <button
            type="button"
            className="shopping-shelf-open"
            onClick={() => setTemplateOpen((open) => !open)}
            aria-expanded={templateOpen}
            aria-controls="shopping-template-shelf"
            aria-label="Базові покупки"
            title="Базові покупки"
          >
            <LayersIcon size={22} />
          </button>
          <textarea
            id="shopping-input"
            name="input"
            className="shopping-input"
            rows={1}
            aria-label="Що купити"
            placeholder="Молоко, хліб, 2 яблука"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void submitAdd();
              }
            }}
            disabled={adding}
          />
          <button
            type="button"
            className="shopping-send"
            onClick={() => void submitAdd()}
            disabled={adding || !input.trim()}
            aria-label={adding ? 'Розкладаю за категоріями' : 'Додати в список'}
          >
            {adding ? <DotsGlyph /> : <ArrowUpIcon size={22} />}
          </button>
        </div>
      </div>

      {editing && (
        <EditItemModal
          item={editing}
          onClose={() => setEditing(null)}
          onDelete={() => removeItem(editing)}
          onSave={(patch) => edit.mutate(patch)}
        />
      )}
    </section>
  );
}

function UndoBar({ label, title, onUndo }: { label: string; title: string; onUndo: () => void }) {
  return (
    <div className="shopping-undo">
      <span>{label}: <strong>{title}</strong></span>
      <button type="button" onClick={onUndo}>Повернути</button>
    </div>
  );
}

/** Три крапки очікування — тим самим значком, що й решта кнопки. */
function DotsGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <circle cx="4" cy="10" r="1.6" />
      <circle cx="10" cy="10" r="1.6" />
      <circle cx="16" cy="10" r="1.6" />
    </svg>
  );
}

interface TemplateShelfProps {
  listed: ReadonlySet<string>;
  onPick: (item: TemplateItem) => void;
  onClose: () => void;
}

/**
 * Полиця шаблона — базові товари, вже розкладені по полицях.
 *
 * Розкладка задана даними, а не розміткою: власник просив, щоб «вся продукція
 * там вже розсортована по категоріям», і саме `TEMPLATE_GROUPS` каже, що де
 * лежить. Компонент їх лише малює.
 *
 * Дотик по товару додає його одразу — жодного проміжного кроку, як і просив
 * власник. Товар, який уже в списку, підписаний і не реагує: додати друге
 * молоко можна полем вводу, але не мовчазним повторним дотиком.
 */
function TemplateShelf({ listed, onPick, onClose }: TemplateShelfProps) {
  return (
    <section className="shopping-shelf" id="shopping-template-shelf" aria-label="Шаблон покупок">
      <header className="shopping-shelf-head">
        <strong>Базові покупки</strong>
        <button type="button" onClick={onClose} aria-label="Згорнути шаблон">
          <ChevronDownIcon size={16} />
        </button>
      </header>

      <div className="shopping-shelf-scroll">
        {TEMPLATE_GROUPS.map((group) => (
          <section key={group.id} className="shopping-shelf-group">
            <h3>
              <span aria-hidden="true">{TEMPLATE_GROUP_ICONS[group.id]}</span>
              {group.title}
            </h3>
            <div className="shopping-shelf-items">
              {group.items.map((item) => {
                const already = listed.has(templateKey(item.title));
                return (
                  <button
                    key={item.title}
                    type="button"
                    className={`shopping-shelf-item${already ? ' shopping-shelf-item--listed' : ''}`}
                    onClick={() => onPick(item)}
                    disabled={already}
                    aria-label={already ? `${item.title} — уже в списку` : `Додати ${item.title}`}
                  >
                    <span aria-hidden="true">
                      {already ? <CheckIcon size={13} /> : <PlusIcon size={13} />}
                    </span>
                    {item.title}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}

interface ItemRowProps {
  item: ShoppingItemRow;
  /** Значок категорії — лише біля першого товару своєї групи. */
  mark?: ReactNode;
  bought?: boolean;
  completing?: boolean;
  authorName: (id: number | null) => string;
  onToggle: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function ItemRow({ item, mark, bought = false, completing = false, authorName, onToggle, onEdit, onDelete }: ItemRowProps) {
  const text = (
    <>
      <strong>{item.title}</strong>
      {bought && <small>{authorName(item.bought_by)}</small>}
    </>
  );
  return (
    <article
      className={`shopping-item${bought ? ' shopping-item--bought' : ''}${completing ? ' shopping-item--completing' : ''}`}
      aria-busy={completing || undefined}
    >
      <button
        type="button"
        className={`shopping-check${bought || completing ? ' shopping-check--on' : ''}`}
        onClick={onToggle}
        disabled={completing}
        aria-label={bought ? `Повернути «${item.title}» в список` : `Куплено: «${item.title}»`}
      >
        {(bought || completing) && <CheckIcon size={18} />}
      </button>
      {onEdit ? (
        <button type="button" className="shopping-item-info" onClick={onEdit} disabled={completing} aria-label={`Змінити «${item.title}»`}>
          {text}
        </button>
      ) : <div className="shopping-item-info">{text}</div>}
      <span className="shopping-item-qty">{item.qty}</span>
      {onDelete ? (
        <button type="button" className="shopping-delete" onClick={onDelete} aria-label={`Видалити «${item.title}»`}>
          <TrashIcon size={18} />
        </button>
      ) : <span className="shopping-item-mark" aria-hidden="true">{mark}</span>}
    </article>
  );
}

function ShoppingSkeleton() {
  return (
    <div className="shopping-list shopping-skeleton" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

