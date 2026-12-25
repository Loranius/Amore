// ============================================================
// PageHeader — одні двері на всі модулі (ADR-0046, ADR-0279).
// ------------------------------------------------------------
// Назва, рядок стану й одна дія «додати» — завжди квадрат праворуч угорі.
// До цього порталу додавання жило в чотирьох різних місцях: плавуча
// кнопка, кнопка з підписом, смуга внизу, рядок у списку.
//
// Головна винятком: там двері — новина.
// ============================================================
import type { ReactNode } from 'react';
import { PlusIcon } from '@/components/icons/UiIcon';
import './pageHeader.css';

export interface PageHeaderProps {
  /** Назва модуля словом пари — «Спогади», а не «Галерея». */
  title: string;
  /** Рядок стану під назвою: скільки всього, від якого року, що далі. */
  meta?: ReactNode;
  /** Друга, тиха дія поруч: карта, вибір міста. */
  action?: ReactNode;
  /** Додати нове. `label` — повна назва дії для читача екрана. */
  add?: { label: string; onClick: () => void; disabled?: boolean };
}

export function PageHeader({ title, meta, action, add }: PageHeaderProps) {
  return (
    <header className="page-head">
      <div className="page-head__text">
        <h1 className="page-head__title">{title}</h1>
        {meta && <p className="page-head__meta">{meta}</p>}
      </div>
      {(action || add) && (
        <div className="page-head__action">
          {action}
          {add && (
            <button
              type="button"
              className="page-head__add"
              aria-label={add.label}
              title={add.label}
              disabled={add.disabled}
              onClick={add.onClick}
            >
              <PlusIcon size={22} />
            </button>
          )}
        </div>
      )}
    </header>
  );
}
