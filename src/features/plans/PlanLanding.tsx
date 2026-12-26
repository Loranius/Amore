// ============================================================
// «Коли?» — поле днів для задуму (ADR-0287).
// ------------------------------------------------------------
// Квиток, який затиснули в колоді, їде за пальцем і лягає на день. Дні,
// коли обоє вільні за «Графіком», видно одразу: саме з них і обирають.
// Без перетягування — те саме поле й дотик по дню.
// ============================================================
import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '@/components/icons/UiIcon';
import { DAYS_UA, MONTHS_UA_SHORT, formatDateUA } from '@/features/_shared/month';
import { useSharedDaysOff } from '@/features/schedule/useSharedDaysOff';
import { landingDays } from './planLanding';
import type { PlanRow } from '@/types';

export interface HeldTicket {
  x: number;
  y: number;
  /** День під пальцем. */
  over: string | null;
  /** Ліг на день: квиток стискається в клітинку. */
  landed: { x: number; y: number } | null;
}

/** День під точкою екрана; минулі дні задуму не приймають. */
export function landingDayAt(x: number, y: number): { iso: string; cell: Element } | null {
  const cell = document.elementFromPoint(x, y)?.closest('[data-landing]');
  if (!(cell instanceof HTMLButtonElement) || cell.disabled) return null;
  return { iso: cell.dataset.landing!, cell };
}

export function PlanLanding({ idea, plans, held, onPick, onClose }: {
  idea: PlanRow;
  plans: readonly PlanRow[];
  /** `null` — поле відкрили кнопкою, обирають дотиком. */
  held: HeldTicket | null;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const { data: daysOff } = useSharedDaysOff();
  const days = useMemo(() => landingDays(plans, daysOff ?? []), [plans, daysOff]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isHeld = held !== null;

  useEffect(() => {
    if (isHeld) return undefined;
    const before = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [isHeld, onClose]);

  return createPortal(
    <div className="pl" role="dialog" aria-modal="true" aria-label={`Коли: ${idea.title}`} data-held={isHeld || undefined}>
      <div className="pl-inner">
        <header className="pl-head">
          <div>
            <h2>Коли?</h2>
            <p>{idea.title}</p>
          </div>
          <button ref={closeRef} type="button" className="page-head__tool" aria-label="Закрити" onClick={onClose}><CloseIcon size={22} /></button>
        </header>
        <div className="pl-grid">
          {DAYS_UA.map((name) => <span key={name} className="pl-dow" aria-hidden="true">{name}</span>)}
          {days.map((day) => (
            <button
              key={day.iso}
              type="button"
              className="pl-day"
              data-landing={day.iso}
              data-free={day.bothFree || undefined}
              data-over={held?.over === day.iso || undefined}
              aria-current={day.isToday ? 'date' : undefined}
              aria-label={[formatDateUA(day.iso), day.bothFree ? 'обоє вільні' : '', day.hasPlan ? 'вже є план' : ''].filter(Boolean).join(', ')}
              disabled={day.past}
              onClick={() => onPick(day.iso)}
            >
              <b>{day.day}</b>
              {day.month !== null && <i>{MONTHS_UA_SHORT[day.month]}</i>}
              {day.hasPlan && <span className="pl-dot" />}
            </button>
          ))}
        </div>
        <p className="pl-legend">
          {days.some((day) => day.bothFree)
            ? <><span className="pl-key" aria-hidden="true" /> обоє вільні</>
            : 'Спільних вихідних на ці тижні в «Графіку» немає.'}
        </p>
        {!isHeld && (
          <label className="pl-other">
            <span>Інша дата</span>
            <input type="date" onChange={(event) => { if (event.target.value) onPick(event.target.value); }} />
          </label>
        )}
      </div>
      {held && (
        <div
          className="pl-ghost"
          data-landed={held.landed ? 'true' : undefined}
          style={{ transform: held.landed
            ? `translate(${held.landed.x}px, ${held.landed.y}px) translate(-50%, -50%) scale(0.16)`
            : `translate(clamp(150px, ${held.x}px, calc(100vw - 150px)), ${held.y}px) translate(-50%, 14px) rotate(-3deg)` }}
          aria-hidden="true"
        >
          {idea.title}
        </div>
      )}
    </div>,
    document.body,
  );
}
