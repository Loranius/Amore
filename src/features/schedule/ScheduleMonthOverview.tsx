import { DAYS_UA, daysInMonth, firstMondayOffset, ymd } from '@/features/_shared/month';
import type { AppUser, PlanRow } from '@/types';
import type { MarksMap } from './useSchedule';
import type { DayStatus } from './scheduleViewModel';
import { fmtLongDate, statusText } from './scheduleViewModel';

// ============================================================
// Сітка місяця — ДВІ ДОРІЖКИ в кожному дні (ADR-0208, варіант A).
// ------------------------------------------------------------
// Відповідає МІСЦЕ, а не відтінок: верхня смужка — перший член пари,
// нижня — другий, у тому самому порядку, що й перемикач над сіткою.
// Заповнена означає вихідний; спільний вихідний — заливка всієї клітинки.
//
// ДОТИК ПЕРЕМИКАЄ ДЕНЬ, і режим правки для цього більше не потрібен.
// Перемикач між «Р» і «Х» сам собі скасування: другий дотик повертає
// попереднє.
//
// ДВІ ДОРІЖКИ — ОДНА ЦІЛЬ. Клітинка — близько 48 px; дві окремі цілі дали б
// удвічі менше за поріг. Тому доріжку, яку правиш, обирає перемикач.
// ============================================================

export function ScheduleMonthOverview({
  yr,
  mo,
  today,
  usersCount,
  statusCounts,
  statusOf,
  plansOn,
  onSelectDate,
  marks,
  users,
  lena,
  dima,
  editingUserId,
  onPickUser,
  editable,
  selectedDate,
}: {
  yr: number;
  mo: number;
  today: string;
  usersCount: number;
  statusCounts: { both: number; lena: number; dima: number };
  statusOf: Map<string, DayStatus>;
  /** Плани, що ЗАЙМАЮТЬ цей день (`planOccupiesDate`). */
  plansOn: (iso: string) => PlanRow[];
  onSelectDate: (date: string) => void;
  marks: MarksMap;
  users: AppUser[];
  lena: AppUser | undefined;
  dima: AppUser | undefined;
  /** Чию доріжку перемикає дотик. `null` — правити нема кому. */
  editingUserId: number | null;
  onPickUser: (userId: number) => void;
  editable: boolean;
  selectedDate: string | null;
}) {
  const total = daysInMonth(yr, mo);
  const offset = firstMondayOffset(yr, mo);
  const editor = editable ? users.find((user) => user.id === editingUserId) : undefined;

  return (
    <>
      {/* Перемикач водночас легенда: колір, ім'я й скільки вихідних. */}
      {editable && users.length >= 2 && (
        <div className="segmented sched-who" role="radiogroup" aria-label="Чий графік правити дотиком">
          {users.map((user) => {
            const slot = user.id === lena?.id ? 'her' : 'him';
            return (
              <button key={user.id} type="button" role="radio" aria-checked={user.id === editingUserId} onClick={() => onPickUser(user.id)}>
                <i className={`sched-swatch sched-swatch--${slot}`} />
                {user.name}
                <b>{slot === 'her' ? statusCounts.lena : statusCounts.dima}</b>
              </button>
            );
          })}
        </div>
      )}

      {editor && <p className="sched-touch">Дотик по дню міняє вихідний: <b>{editor.name}</b></p>}

      <div className="sched-board">
        <div className="sched-grid">
          {DAYS_UA.map((dayName) => <div key={dayName} className="sched-dow">{dayName}</div>)}
          {Array.from({ length: offset }).map((_, index) => <span key={`empty-${index}`} />)}
          {Array.from({ length: total }).map((_, index) => {
            const day = index + 1;
            const date = ymd(yr, mo, day);
            const status = statusOf.get(date) ?? 'none';
            const plans = plansOn(date);
            // Крапка «підтверджено» — про згоду партнера, а не про статус
            // підготовки: саме це питання ставлять, дивлячись на графік.
            const confirmed = plans.some((plan) => plan.confirmed);
            const herOff = lena ? marks[lena.id]?.[date] === 'Х' : false;
            const himOff = dima ? marks[dima.id]?.[date] === 'Х' : false;
            const mineOff = editingUserId !== null ? marks[editingUserId]?.[date] === 'Х' : false;
            return (
              <button
                key={date}
                type="button"
                className={`sched-cell sched-cell--interactive sched-cell--${status}${date === today ? ' sched-cell--today' : ''}${date === selectedDate ? ' is-picked' : ''}`}
                onClick={() => onSelectDate(date)}
                aria-label={
                  `${fmtLongDate(date)}. ${statusText(status, { lena: lena?.name, dima: dima?.name })}`
                  + `${plans.length ? '. Є план на цей день' : ''}`
                  + (editable ? `. Торкніться, щоб зробити ${mineOff ? 'робочим' : 'вихідним'}` : '')
                }
              >
                <span className="sched-cell-num">{day}</span>
                <span className="sched-cell-lanes" aria-hidden="true">
                  <i className={`sched-lane sched-lane--him${himOff ? ' is-off' : ''}`} />
                  <i className={`sched-lane sched-lane--her${herOff ? ' is-off' : ''}`} />
                </span>
                {plans.length > 0 && <span className={`sched-cell-plan-dot${confirmed ? ' is-confirmed' : ''}`} title={confirmed ? 'Підтверджений план' : 'Запропонований план'} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Кожен колір у сітці названо (ADR-0271). */}
      <p className="sched-key">
        {usersCount >= 2 && (
          <span>
            <i className="sched-swatch sched-swatch--both" />
            обоє вільні: {statusCounts.both}
          </span>
        )}
        <span>
          <i className="sched-lane" />
          смужка — вихідний
        </span>
        <span>
          <i className="sched-key-swatch sched-key-swatch--plan is-confirmed" />
          план підтверджено
        </span>
        <span>
          <i className="sched-key-swatch sched-key-swatch--plan" />
          план запропоновано
        </span>
      </p>
    </>
  );
}
