// ============================================================
// Favorites — пул улюблених страв (порт вкладки «Улюблені»)
// ------------------------------------------------------------
// Категорійні таби, рандом-вибір, список страв (рецепт/редагувати/
// видалити), додавання. Рецепт → перегляд/в покупки.
// ============================================================
import { useMemo, useState } from 'react';
import { useConfirm } from '@/providers/ConfirmProvider';
import { TabBar } from '@/components/ui/TabBar';
import { PencilIcon, TrashIcon } from '@/components/icons/UiIcon';
import { DISH_CATS, DISH_CAT_ORDER } from './culinaryConstants';
import { useDishes, useDishMutations } from './useDishes';
import { DishModal, RecipeModal } from './DishModal';
import type { DishRow, DishCategory } from '@/types';
import { pickOne } from '@/lib/entropy';

type CatFilter = 'all' | DishCategory;

const hasRecipe = (d: DishRow) =>
  !!(d.recipe && ((d.recipe.ingredients?.length ?? 0) || (d.recipe.steps?.length ?? 0)));

export function Favorites({ adding, onAdded }: { adding: boolean; onAdded: () => void }) {
  const { data: dishes = [], isPending } = useDishes();
  const { add, edit, remove, toShopping } = useDishMutations();
  const confirmDialog = useConfirm();

  const [cat, setCat] = useState<CatFilter>('all');
  const [rolled, setRolled] = useState<DishRow | null>(null);
  const [editing, setEditing] = useState<DishRow | null>(null);
  const [viewing, setViewing] = useState<DishRow | null>(null);

  const visible = useMemo(
    () => (cat === 'all' ? dishes : dishes.filter((d) => (d.category ?? 'other') === cat)),
    [dishes, cat],
  );

  // Порожній пул `pickOne` віддає як `null` — окрема гілка на нього була
  // б тим самим кодом удвічі.
  const roll = () => setRolled(pickOne(visible));

  const onDelete = async (id: number) => {
    if (await confirmDialog('Видалити страву?')) remove.mutate(id);
  };

  return (
    <div className="favorites">
      {/* Категорійні таби */}
      <TabBar<CatFilter>
        variant="scroll"
        value={cat}
        onChange={setCat}
        items={[
          { value: 'all', label: 'Усі', count: dishes.length },
          ...DISH_CAT_ORDER.map((key) => ({
            value: key as CatFilter,
            label: DISH_CATS[key].label,
            count: dishes.filter((d) => (d.category ?? 'other') === key).length,
          })),
        ]}
      />

      {visible.length > 0 && (
        <div className="dish-roll">
          <p className={`dish-result${rolled ? '' : ' dish-result--idle'}`} role="status">
            {rolled ? rolled.title : 'Що готуємо сьогодні?'}
          </p>
          <div className="dish-roll-actions">
            <button type="button" className="btn" onClick={roll}>{rolled ? 'Обрати іншу' : 'Обрати випадкову'}</button>
            {rolled && hasRecipe(rolled) && (
              <button type="button" className="btn btn-ghost" onClick={() => setViewing(rolled)}>Рецепт</button>
            )}
          </div>
        </div>
      )}

      {/* Список */}
      {isPending ? (
        <p className="empty-state">Завантаження…</p>
      ) : visible.length === 0 ? (
        <p className="empty-state">
          {dishes.length ? 'У цій категорії поки порожньо.' : 'Додайте страви, які любите обоє, і портал обиратиме за вас.'}
        </p>
      ) : (
        <div className="dish-list">
          {visible.map((d) => {
            const recipe = hasRecipe(d);
            return (
              <div key={d.id} className="dish-row">
                {recipe ? (
                  <button type="button" className="dish-title" onClick={() => setViewing(d)}>
                    {d.title}
                    <small>є рецепт</small>
                  </button>
                ) : <p className="dish-title">{d.title}</p>}
                <div className="dish-row-actions">
                  <button type="button" className="dish-row-btn" onClick={() => setEditing(d)} aria-label={`Редагувати: ${d.title}`}>
                    <PencilIcon size={18} />
                  </button>
                  <button type="button" className="dish-row-btn" onClick={() => onDelete(d.id)} aria-label={`Видалити: ${d.title}`}>
                    <TrashIcon size={18} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Модалки */}
      {(adding || editing) && (
        <DishModal
          dish={editing}
          onClose={() => {
            onAdded();
            setEditing(null);
          }}
          onAdd={(v) => add.mutate(v)}
          onEdit={(v) => edit.mutate(v)}
        />
      )}
      {viewing && (
        <RecipeModal
          dish={viewing}
          onClose={() => setViewing(null)}
          onToShopping={(ings) => toShopping.mutate(ings)}
        />
      )}
    </div>
  );
}
