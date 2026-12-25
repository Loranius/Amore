// ============================================================
// Панель одного дня графіка: хто вихідний і що на нього заплановано.
// ------------------------------------------------------------
// Плани приходять із модуля «Плани», а не з колишньої таблиці `dates`.
// Тому рядок веде на сторінку плану, а кнопка — у самі «Плани»:
// графік показує, а створюють в одному місці.
//
// Панель рендериться в `document.body` (власник, 2026-10-04: «нижню
// модалку при натисканні на день сховано вниз»). Усередині сторінки вона
// жила в шарі вмісту, і її `z-index` не міг піднятися над доком — док
// (`z-index: 50`, свій шар) перекривав нижню половину аркуша з планами й
// кнопкою «Запланувати». Із `body` затемнення лягає й на док, як у
// шторках вішлиста.
// ============================================================
import { ModalClose } from '@/components/ui/ModalClose';
import { useModal } from '@/components/ui/useModal';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { todayLocal } from '@/features/_shared/month';
import { PLAN_CATEGORIES, PLAN_STATUSES } from '@/features/plans/planConstants';
import { capitalizeFirst } from '@/lib/utils';
import type { PlanRow } from '@/types';
import type { DayStatus } from './scheduleViewModel';
import { fmtLongDate, statusText } from './scheduleViewModel';
import type { StatusNames } from './scheduleViewModel';

export function ScheduleDayDetails({ date, status, names, plans, onClose, onPlan }: {
  date: string;
  status: DayStatus;
  /** Імена приходять зі сторінки: панель їх не знає й не вгадує. */
  names: StatusNames;
  plans: PlanRow[];
  onClose: () => void;
  onPlan: () => void;
}) {
  const { overlayProps, sheetRef } = useModal<HTMLElement>({ onClose });
  const canPlan = status === 'both-off' && date >= todayLocal();
  return createPortal(
    <div className="sched-day-overlay" {...overlayProps}>
      <section ref={sheetRef} className="sched-day-sheet" role="dialog" aria-modal="true" aria-labelledby="sched-day-title">
        <ModalClose onClose={onClose} />
        <header className="sched-day-head">
          <h2 id="sched-day-title">{capitalizeFirst(fmtLongDate(date))}</h2>
          <p>{statusText(status, names)}</p>
        </header>
        {plans.length > 0 ? (
          <div className="sched-day-plans">
            {plans.map((plan) => {
              const cat = PLAN_CATEGORIES[plan.category];
              return (
                <Link key={plan.id} to={`/plans/${plan.id}`} className="sched-day-plan">
                  <strong>{plan.title}</strong>
                  {/* Непідтверджена пропозиція читається як питання, а не як домовленість. */}
                  <small>
                    {plan.confirmed ? PLAN_STATUSES[plan.status].label : 'Чекає на згоду'}
                    {`, ${plan.start_time ? plan.start_time.slice(0, 5) : cat.label.toLowerCase()}`}
                    {plan.location_name ? `, ${plan.location_name}` : ''}
                  </small>
                </Link>
              );
            })}
          </div>
        ) : <p className="sched-day-empty">Планів на цей день ще немає.</p>}
        {canPlan && <button type="button" className="btn sched-day-plan-btn" onClick={onPlan}>Запланувати</button>}
      </section>
    </div>,
    document.body,
  );
}
