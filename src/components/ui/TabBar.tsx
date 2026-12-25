// ============================================================
// TabBar — вибір одного з кількох для ЛОКАЛЬНОГО стану.
// ------------------------------------------------------------
// variant="fill"   — рівна ширина, два-три пункти;
// variant="scroll" — ряд, що гортається вбік: категорії, фільтри.
// ============================================================
import type { ReactNode } from 'react';

export interface TabBarItem<T extends string = string> {
  value: T;
  label: string;
  /**
   * Мальований значок із набору.
   *
   * Приймає `ReactNode`, і колись сюди клали емодзі-рядки. Це виглядало
   * як тимчасова заглушка, яка лишилась: емодзі малює система, а не
   * портал, тож він не бере колір активної вкладки, не масштабується
   * разом із текстом і на різних платформах виглядає по-різному.
   */
  icon?: ReactNode;
  count?: number;
  disabled?: boolean;
}

export function TabBar<T extends string>({
  items,
  value,
  onChange,
  variant = 'fill',
}: {
  items: TabBarItem<T>[];
  value: T;
  onChange: (v: T) => void;
  variant?: 'fill' | 'scroll';
}) {
  return (
    <div className={variant === 'scroll' ? 'chip-row' : 'segmented'} role="tablist">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={it.value === value}
          className={variant === 'scroll' ? 'chip' : undefined}
          disabled={it.disabled}
          onClick={() => onChange(it.value)}
        >
          {it.icon && <span className="tab-icon" aria-hidden="true">{it.icon}</span>}
          {it.label}
          {it.count !== undefined && <b>{it.count}</b>}
        </button>
      ))}
    </div>
  );
}
