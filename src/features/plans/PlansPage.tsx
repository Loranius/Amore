// ============================================================
// «Плани» — модуль із фокусом (ADR-0207, варіант C).
// ------------------------------------------------------------
// У календарі живуть ДВІ різні сутності:
//   plan  — те, що пара збирається зробити; має статус, бюджет, задачі й
//           окрему плитку під календарем;
//   event — дата / свято / день народження; лишається позначкою в календарі
//           й отримує Telegram-нагадування, але НЕ стає планом.
//
// План — це квиток, і весь екран складений із квитків (ADR-0287):
// найближчий великий, далі менші, задуми без дати — порожні квитки, які
// кладуть на день, прожите — відірвані корінці. Станів три — Задум /
// Заплановано / Прожито (`planStage.ts`).
//
// Календар тут єдиний на весь портал: `/calendar` — редирект сюди, тож
// смуга тижня під шапкою розгортається в місяць.
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSettledPending } from '@/lib/useSettledPending';
import { CalendarIcon } from '@/components/icons/UiIcon';
import { currentYearMonth, stepMonth } from '@/features/_shared/month';
import { useCalendarMutations, useEvents } from '@/features/calendar/useCalendar';
import { enrichEvent, sortEnriched } from '@/features/calendar/calendarUtils';
import { CalendarMonthView } from '@/features/calendar/CalendarViews';
import { AddEventModal } from '@/features/calendar/AddEventModal';
import { PageHeader } from '@/components/ui/PageHeader';
import { AddPlanModal } from './AddPlanModal';
import { LeadTicket, LivedStubs, PastTicket, PlanTickets } from './PlanTicket';
import { PlanIdeaDeck } from './PlanIdeaDeck';
import { PlanWeekStrip } from './PlanWeekStrip';
import { stageIdeas, stageLived, planAgenda, weekDays } from './planStage';
import { usePlanMutations, usePlans } from './usePlans';
import './plansModule.css';
import './plansFocus.css';
import type { EventRow, EventType, PlanRow } from '@/types';

type EventKind = Extract<EventType, 'anniversary' | 'birthday' | 'holiday'>;

type EventModal = {
  row: EventRow | null;
  date?: string | undefined;
  type: EventKind;
} | null;

/** Що розгорнуто: місяць у смузі тижня й список прожитого. Календар приходить із рядка запиту. */
type OpenSection = 'lived' | 'calendar';

/** Два ряди корінців; решта — за кнопкою. */
const LIVED_FIRST = 6;

export function PlansPage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();

  const [{ yr, mo }, setYm] = useState(currentYearMonth);
  const [addingPlan, setAddingPlan] = useState(false);
  const [eventModal, setEventModal] = useState<EventModal>(null);
  const [open, setOpen] = useState<Set<OpenSection>>(() => new Set());

  /*
   * `/calendar` веде сюди редиректом. Хто прийшов по календар, мусить
   * побачити календар, а не шукати його за лічильником.
   *
   * ЧОМУ ЕФЕКТ, А НЕ ПОЧАТКОВЕ ЗНАЧЕННЯ `useState`. Перша редакція
   * ADR-0207 читала параметр саме там — і це працювало рівно доти, доки
   * на екран заходили ЗЗОВНІ. `/plans` і `/plans?view=calendar` — це один
   * і той самий елемент маршруту, тож перехід між ними НЕ перемонтовує
   * сторінку, ініціалізатор не виконується вдруге, і посилання на
   * `?view=calendar` з самого модуля не робило б нічого. Мовчки: адреса
   * в рядку змінилась, екран — ні.
   *
   * Ефект залежить від булевого значення, а не від рядка запиту, і саме
   * тому пара може розділ ЗАКРИТИ: закриття не міняє параметр, залежність
   * лишається тією самою, ефект не запускається вдруге й не відкриває
   * розділ назад.
   */
  const wantsCalendar = search.get('view') === 'calendar';
  useEffect(() => {
    if (!wantsCalendar) return;
    setOpen((current) => (
      current.has('calendar') ? current : new Set(current).add('calendar')
    ));
  }, [wantsCalendar]);

  const plansQuery = usePlans();
  const eventsQuery = useEvents();
  const { addPlan, confirmPlan, updatePlan, setStatus } = usePlanMutations();
  /** Щойно відірваний корінець: помилковий рух можна одразу повернути. */
  const [torn, setTorn] = useState<PlanRow | null>(null);
  const { addEvent, updateEvent } = useCalendarMutations();

  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const events = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);

  // Календар показує важливі моменти, дні народження й звичайні календарні
  // дати/свята. Вони всі живуть у `events`, тому ніколи не потрапляють у
  // списки планів нижче.
  const calendarEvents = useMemo(
    () => events.filter((event) => (
      event.type === 'anniversary' || event.type === 'birthday' || event.type === 'holiday'
    )),
    [events],
  );
  const enriched = useMemo(
    () => calendarEvents.map(enrichEvent).sort(sortEnriched),
    [calendarEvents],
  );

  const ideas = useMemo(() => stageIdeas(plans), [plans]);
  const today = useMemo(() => new Date(), []);
  const agenda = useMemo(() => planAgenda(plans, today), [plans, today]);
  const lived = useMemo(() => stageLived(plans), [plans]);
  const week = useMemo(() => weekDays(plans, calendarEvents), [plans, calendarEvents]);

  const toggle = (section: OpenSection) => setOpen((current) => {
    const next = new Set(current);
    if (next.has(section)) next.delete(section);
    else next.add(section);
    return next;
  });

  const openNewEvent = (type: EventKind = 'holiday', date?: string) => {
    setEventModal({ row: null, type, date });
  };

  const openExistingEvent = (event: EventRow) => {
    const type: EventKind = event.type === 'birthday'
      ? 'birthday'
      : event.type === 'holiday'
        ? 'holiday'
        : 'anniversary';
    setEventModal({ row: event, type });
  };

  const closeAddPlan = () => {
    if (addPlan.isPending) return;
    setAddingPlan(false);
  };

  const busy = plansQuery.isPending || eventsQuery.isPending;
  const failed = plansQuery.isError || eventsQuery.isError;
  // Скелет за порогом: на теплому кеші дані приходять швидше, ніж око
  // встигає його прочитати, а `pm-sheet-in` устигає програтись двічі —
  // один раз на скелеті, другий на вмісті. Саме це власник описав як
  // «плани просто тупим ривком завантажуються».
  const skeletonVisible = useSettledPending(busy);

  return (
    <section
      className="plans-module"
    >
      <PageHeader
        title="Плани"
        action={(
          <button
            type="button"
            className="page-head__tool"
            aria-label={open.has('calendar') ? 'Згорнути місяць' : 'Показати місяць'}
            aria-expanded={open.has('calendar')}
            onClick={() => toggle('calendar')}
          >
            <CalendarIcon size={22} />
          </button>
        )}
        add={{ label: 'Додати план', onClick: () => setAddingPlan(true) }}
      />
      {failed ? (
        <div className="empty-state pm-error" role="alert">
          <p>Не вдалося завантажити плани й події.</p>
          <button
            type="button"
            className="btn"
            onClick={() => { void plansQuery.refetch(); void eventsQuery.refetch(); }}
          >
            Спробувати ще
          </button>
        </div>
      ) : skeletonVisible ? (
        // Скелет перевіряється ПЕРЕД `busy`: саме він тримає гілку, поки
        // не вийде мінімальний час показу (див. `useSettledPending`).
        <div className="pm-sheet pm-sheet--loading" aria-busy="true">
          <div className="pm-skeleton pm-skeleton--month" />
          <div className="pm-skeleton pm-skeleton--lead" />
          <div className="pm-skeleton pm-skeleton--row" />
          <div className="pm-skeleton pm-skeleton--row" />
        </div>
      ) : busy ? null : (
        <div className="pm-sheet">
          <PlanWeekStrip days={week} open={open.has('calendar')} onToggle={() => toggle('calendar')}>
            <CalendarMonthView
              events={calendarEvents}
              plans={plans}
              yr={yr}
              mo={mo}
              onStepMonth={(delta) => setYm(stepMonth(yr, mo, delta))}
              onGoToday={() => setYm(currentYearMonth())}
              // Перший тап по дню лише вибирає його. Повторний тап по тому
              // самому дню (або кнопка в панелі дня) одразу відкриває модалку
              // календарної події з уже підставленою датою.
              onAddOn={(date) => openNewEvent('holiday', date)}
              onOpenEvent={(event) => openExistingEvent(
                enriched.find((item) => item.id === event.id) ?? event,
              )}
              onOpenPlan={(id) => navigate(`/plans/${id}`)}
            />
          </PlanWeekStrip>

          {agenda.lead && <LeadTicket plan={agenda.lead} today={today} />}

          {(agenda.past.length > 0 || torn) && (
            <>
              <h2 className="section-title">Дата минула</h2>
              <ul className="tk-list">
                {agenda.past.map((plan) => (
                  <PastTicket
                    key={plan.id}
                    plan={plan}
                    onLived={(id) => { setTorn(plan); setStatus.mutate({ id, status: 'done' }); }}
                  />
                ))}
              </ul>
              {torn && !agenda.past.some((plan) => plan.id === torn.id) && (
                <p className="pf-torn" role="status">
                  <span>«{torn.title}» прожито</span>
                  <button type="button" className="btn btn-ghost" onClick={() => { setStatus.mutate({ id: torn.id, status: torn.status }); setTorn(null); }}>
                    Повернути
                  </button>
                </p>
              )}
            </>
          )}

          {agenda.next.length > 0 && (
            <>
              <h2 className="section-title">{agenda.lead ? 'Далі' : 'Заплановано'}</h2>
              <PlanTickets plans={agenda.next} onConfirm={(id) => confirmPlan.mutate(id)} />
            </>
          )}

          {ideas.length > 0 && (
              <PlanIdeaDeck
                ideas={ideas}
                plans={plans}
                busy={updatePlan.isPending}
                /*
                 * `date_precision: 'day'` разом зі `start_date` — саме та
                 * пара, якої чекає `hasPreciseDate`. Без неї задум дістав
                 * би дату й однаково лишився б поза сіткою й поза
                 * відліком, тобто дія виглядала б зробленою й не була б.
                 * Відкладений задум із датою повертається з відкладених:
                 * нова дата — це рішення його робити.
                 */
                onPickDate={(id, iso) => updatePlan.mutate({
                  id,
                  patch: {
                    start_date: iso,
                    end_date: null,
                    date_precision: 'day',
                    ...(plans.find((plan) => plan.id === id)?.status === 'postponed'
                      ? { status: 'planning' as const }
                      : {}),
                  },
                })}
              />
          )}

          {ideas.length === 0 && !agenda.lead && agenda.next.length === 0 && agenda.past.length === 0 && (
            <p className="pf-empty">
              {lived.length > 0
                ? 'Усе задумане прожите. Запишіть новий задум кнопкою «+» угорі.'
                : 'Тут житимуть ваші задуми й плани. Почніть із першого: кнопка «+» угорі.'}
            </p>
          )}

          {lived.length > 0 && (
            <>
              <h2 className="section-title">Прожито разом</h2>
              <LivedStubs plans={open.has('lived') ? lived : lived.slice(0, LIVED_FIRST)} />
              {lived.length > LIVED_FIRST && (
                <button type="button" className="btn btn-ghost pf-lived" aria-expanded={open.has('lived')} onClick={() => toggle('lived')}>
                  {open.has('lived') ? 'Згорнути' : `Усі ${lived.length}`}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {addingPlan && (
        <AddPlanModal
          busy={addPlan.isPending}
          onClose={closeAddPlan}
          // Екрана успіху більше немає: новий задум з'являється в колоді,
          // новий план — у списку «Заплановано», і саме це є підтвердженням.
          onSubmit={(input) => addPlan.mutate(input, {
            onSuccess: () => setAddingPlan(false),
          })}
        />
      )}

      {eventModal && (
        <AddEventModal
          event={eventModal.row}
          initialDate={eventModal.date}
          initialType={eventModal.type}
          onClose={() => setEventModal(null)}
          onSubmit={(input) => {
            if (eventModal.row) updateEvent.mutate({ id: eventModal.row.id, input });
            else addEvent.mutate(input);
          }}
        />
      )}
    </section>
  );
}

export type { PlanRow };
