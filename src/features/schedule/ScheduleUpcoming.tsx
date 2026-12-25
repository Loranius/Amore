// ============================================================
// Найближчі спільні вихідні — і що на них уже заплановано.
// ------------------------------------------------------------
// Раніше сюди дивилась таблиця `dates` із власним екраном побачень.
// Побачення переїхали в «Плани» разом із датою й підтвердженням, тож
// рядок читає плани, а кнопка веде туди ж: два місця, де заводять те
// саме, розходились би на першому ж тижні.
// ============================================================
import { ChevronRightIcon } from '@/components/icons/UiIcon';
import { MONTHS_UA_SHORT } from '@/features/_shared/month';
import type { PlanRow } from '@/types';
import { fmtLongDate } from './scheduleViewModel';

export function ScheduleUpcoming({
  sharedDates,
  plansOn,
  onSelectDate,
}: {
  sharedDates: string[];
  /** Плани, що ЗАЙМАЮТЬ цей день (`planOccupiesDate`). */
  plansOn: (iso: string) => PlanRow[];
  onSelectDate: (date: string) => void;
}) {
  if (sharedDates.length === 0) return null;

  return (
    <section aria-labelledby="sched-upcoming-title">
      <h2 className="section-title" id="sched-upcoming-title">Далі ви обоє вільні</h2>
      {sharedDates.slice(0, 3).map((date) => {
        const plan = plansOn(date)[0];
        const parsed = new Date(`${date}T12:00:00`);
        return (
          <button key={date} type="button" className="sched-upcoming-row" onClick={() => onSelectDate(date)} aria-label={`${fmtLongDate(date)}. ${plan ? plan.title : 'Планів поки немає'}`}>
            <span className="sched-upcoming-date">
              <b>{parsed.getDate()}</b>
              <i>{MONTHS_UA_SHORT[parsed.getMonth()]}</i>
            </span>
            <span className="sched-upcoming-copy">
              <b>{parsed.toLocaleDateString('uk-UA', { weekday: 'long' })}</b>
              <small>{plan ? plan.title : 'Планів поки немає'}</small>
            </span>
            <ChevronRightIcon size={18} />
          </button>
        );
      })}
    </section>
  );
}
