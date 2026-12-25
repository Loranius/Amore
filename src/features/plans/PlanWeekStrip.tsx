// ============================================================
// Смуга тижня: сім днів, крапка там, де щось є. Дотик розгортає місяць.
// ============================================================
import type { ReactNode } from 'react';
import { WEEKDAYS_SHORT, type WeekDay } from './planStage';

export function PlanWeekStrip({ days, open, onToggle, children }: {
  days: readonly WeekDay[];
  open: boolean;
  onToggle: () => void;
  /** Місяць — показується замість днів, коли смугу розгорнуто. */
  children: ReactNode;
}) {
  return (
    <section className="pf-week" aria-label={open ? 'Місяць' : 'Цей тиждень'}>
      {open ? <div className="pf-week-month">{children}</div> : (
        <button type="button" className="pf-week-toggle" aria-expanded={false} onClick={onToggle}>
          <span className="pf-week-days">
            {days.map((day) => (
              <span
                key={day.iso}
                className="pf-week-day"
                aria-current={day.isToday ? 'date' : undefined}
                aria-label={[
                  `${WEEKDAYS_SHORT[day.weekday]} ${day.day}`,
                  day.hasPlan ? 'є план' : '',
                  day.hasEvent ? 'є подія' : '',
                ].filter(Boolean).join(', ')}
              >
                <i aria-hidden="true">{WEEKDAYS_SHORT[day.weekday]}</i>
                <b aria-hidden="true">{day.day}</b>
                <span className="pf-week-dot" data-on={day.hasPlan || day.hasEvent || undefined} aria-hidden="true" />
              </span>
            ))}
          </span>
        </button>
      )}
    </section>
  );
}
