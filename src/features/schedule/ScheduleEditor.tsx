// ============================================================
// Вихідні на місяць: торкнувся дня — вихідний, торкнувся ще раз — робочий.
// ------------------------------------------------------------
// Станів лишилось два (ADR-0285), тож зникли вибір «який стан ставити»,
// режим «кілька днів» і лічильник пропусків: кожен дотик уже й є вибір.
// ============================================================
import { DAYS_UA, daysInMonth, firstMondayOffset, stepMonth, ymd } from '@/features/_shared/month';
import type { Person } from '@/features/profile/profileModel';
import { useSchedule, useScheduleBatchMutation, useScheduleMutation, type MarksMap, type ScheduleChange } from './useSchedule';
import { TEMPLATE_LABEL, buildClearChanges, buildCopyChanges, buildTemplateChanges, type TemplateKind } from './scheduleEditorModel';

const TEMPLATES: TemplateKind[] = ['weekend', 'two-two', 'three-three'];

export function ScheduleEditor({ user, yr, mo, marks, today }: {
  user: Person;
  yr: number;
  mo: number;
  marks: MarksMap;
  today: string;
}) {
  const userMarks = marks[user.id] ?? {};
  const previous = stepMonth(yr, mo, -1);
  const { data: previousMarks, isPending: previousPending } = useSchedule(previous.yr, previous.mo);
  const single = useScheduleMutation(yr, mo);
  const batch = useScheduleBatchMutation(yr, mo);
  const hasAny = Object.values(userMarks).some((mark) => mark === 'Х');

  // Заміна цілого місяця питає, лише коли є що втратити.
  const replaceMonth = (changes: ScheduleChange[], successMessage: string) => {
    if (batch.isPending) return;
    if (hasAny && !window.confirm('Вихідні цього місяця буде замінено. Продовжити?')) return;
    batch.mutate({ changes, successMessage });
  };

  return (
    <div className="sched-editor">
      <p className="sched-editor-hint">Торкніться дня, щоб зробити його вихідним. Решта днів робочі.</p>
      <div className="sched-board">
        <div className="sched-grid" role="group" aria-label={`Вихідні: ${user.displayName}`}>
          {DAYS_UA.map((dayName) => <div key={dayName} className="sched-dow">{dayName}</div>)}
          {Array.from({ length: firstMondayOffset(yr, mo) }, (_, index) => <span key={`empty-${index}`} />)}
          {Array.from({ length: daysInMonth(yr, mo) }, (_, index) => {
            const date = ymd(yr, mo, index + 1);
            const isOff = userMarks[date] === 'Х';
            return (
              <button
                key={date}
                type="button"
                className={`sched-cell sched-editor-cell${isOff ? ' is-off' : ''}${date === today ? ' sched-cell--today' : ''}`}
                aria-pressed={isOff}
                aria-label={`${index + 1}, ${isOff ? 'вихідний' : 'робочий'}`}
                onClick={() => single.mutate({ userId: user.id, date, mark: isOff ? '' : 'Х' })}
              >
                <span className="sched-cell-num">{index + 1}</span>
              </button>
            );
          })}
        </div>
      </div>

      <h2 className="section-title">Увесь місяць одразу</h2>
      <div className="sched-editor-row">
        {TEMPLATES.map((kind) => (
          <button
            key={kind}
            type="button"
            className="btn btn-ghost"
            disabled={batch.isPending}
            onClick={() => replaceMonth(buildTemplateChanges(user.id, yr, mo, kind), `Вихідні: ${TEMPLATE_LABEL[kind].toLowerCase()}`)}
          >
            {TEMPLATE_LABEL[kind]}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-ghost"
          disabled={batch.isPending || previousPending}
          onClick={() => replaceMonth(buildCopyChanges({
            userId: user.id, yr, mo, previousYr: previous.yr, previousMo: previous.mo, previousMarks: previousMarks?.[user.id] ?? {},
          }), 'Вихідні минулого місяця скопійовано.')}
        >
          Як минулого місяця
        </button>
        {hasAny && (
          <button
            type="button"
            className="btn btn-ghost sched-editor-clear"
            disabled={batch.isPending}
            onClick={() => replaceMonth(buildClearChanges(user.id, yr, mo), 'Вихідні прибрано.')}
          >
            Прибрати всі
          </button>
        )}
      </div>
    </div>
  );
}
