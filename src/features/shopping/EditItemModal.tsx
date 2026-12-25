// ============================================================
// EditItemModal — редагування товару.
// ------------------------------------------------------------
// Назва, кількість і категорія лишаються тим самим контрактом; змінена
// лише подача форми як компактного мобільного bottom sheet.
// ============================================================
import { useState } from 'react';
import { SHOPPING_CATEGORIES } from '@/app/constants';
import { toShoppingCategory } from '@/lib/guards';
import { ModalClose } from '@/components/ui/ModalClose';
import { useModal } from '@/components/ui/useModal';
import type { ShoppingItemRow, ShoppingCategory } from '@/types';

interface EditItemModalProps {
  item: ShoppingItemRow;
  onClose: () => void;
  onDelete: () => void;
  onSave: (patch: Pick<ShoppingItemRow, 'id' | 'title' | 'qty' | 'category'>) => void;
}

export function EditItemModal({ item, onClose, onDelete, onSave }: EditItemModalProps) {
  const { overlayProps, sheetRef } = useModal<HTMLElement>({ onClose });
  const [title, setTitle] = useState(item.title);
  const [qty, setQty] = useState(item.qty ?? '');
  const [category, setCategory] = useState<ShoppingCategory>(toShoppingCategory(item.category));

  const categories: ShoppingCategory[] = SHOPPING_CATEGORIES.includes(item.category)
    ? [...SHOPPING_CATEGORIES]
    : [...SHOPPING_CATEGORIES, item.category];

  const save = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    onSave({ id: item.id, title: cleanTitle, qty: qty.trim() || null, category });
    onClose();
  };

  return (
    <div
      className="modal-overlay"
      {...overlayProps}
    >
      <section
        ref={sheetRef}
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shopping-edit-title"
      >
        <ModalClose onClose={onClose} />
        <h2 id="shopping-edit-title">Товар</h2>

        <form
          className="shopping-edit-form"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label className="form-field">
            <span>Назва</span>
            <input
              id="shopping-item-title"
              name="title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              autoFocus
            />
          </label>

          <label className="form-field">
            <span>Кількість або примітка</span>
            <input
              id="shopping-item-qty"
              name="qty"
              type="text"
              placeholder="Наприклад, 2 л або десяток"
              value={qty}
              onChange={(event) => setQty(event.target.value)}
            />
          </label>

          <label className="form-field">
            <span>Категорія</span>
            <select
              id="shopping-item-category"
              name="category"
              value={category}
              onChange={(event) => setCategory(toShoppingCategory(event.target.value))}
            >
              {categories.map((itemCategory) => (
                <option key={itemCategory} value={itemCategory}>
                  {itemCategory}
                </option>
              ))}
            </select>
          </label>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost shopping-remove" onClick={() => { onDelete(); onClose(); }}>
              Видалити
            </button>
            <button type="submit" className="btn" disabled={!title.trim()}>
              Зберегти
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
