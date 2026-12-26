// ============================================================
// План — це квиток (ADR-0287).
// ------------------------------------------------------------
// Власник, 2026-12-26: «плани виглядають як список, як нотатки… я хотів,
// щоб кожен модуль мав свою фішку». Квиток тут не прикраса, а стан плану:
//
//   задум        — корінець порожній, дати ще немає;
//   заплановано  — дата вибита на корінці;
//   дата минула  — корінець можна відірвати: «прожили»;
//   прожито      — відірвані корінці, складені разом.
// ============================================================
import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Photo } from '@/components/ui/Photo';
import { StepBar } from '@/components/ui/StepBar';
import { MONTHS_UA_SHORT } from '@/features/_shared/month';
import { localDateFromISO } from '@/lib/utils';
import { PLAN_CATEGORIES } from './planConstants';
import { hasPreciseDate, nextTask, planCountdown, planDateLabel, planWhen, readiness } from './planModel';
import { stubPull } from './planLanding';
import { usePlanTasks } from './usePlans';
import type { PlanRow } from '@/types';

/** Дата на корінці: число й місяць, для періоду — ще й «до якого». */
export function StubDate({ plan }: { plan: PlanRow }) {
  if (!plan.start_date || !hasPreciseDate(plan)) {
    return <span className="tk-date" aria-hidden="true"><b>?</b><i>коли</i></span>;
  }
  const from = localDateFromISO(plan.start_date);
  const to = plan.end_date && plan.end_date !== plan.start_date ? localDateFromISO(plan.end_date) : null;
  const month = MONTHS_UA_SHORT[(to ?? from).getMonth()];
  // «26–28 гру» вміщається, лише поки період в одному місяці.
  const short = to && to.getMonth() === from.getMonth() && to.getFullYear() === from.getFullYear();
  return (
    <span className="tk-date" data-range={short || undefined} aria-hidden="true">
      <b>{from.getDate()}{short ? `–${to.getDate()}` : ''}</b>
      <i>{short || !to ? month : MONTHS_UA_SHORT[from.getMonth()]}</i>
    </span>
  );
}

function whenLine(plan: PlanRow): string {
  const countdown = planCountdown(plan);
  if (countdown?.phase === 'running') {
    const end = plan.end_date ? planDateLabel({ ...plan, start_date: plan.end_date, date_precision: 'day' }) : null;
    return end ? `Триває до ${end}` : 'Триває';
  }
  const label = countdown?.label ?? planDateLabel(plan) ?? 'без дати';
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function TicketIcon({ plan }: { plan: PlanRow }) {
  const cat = PLAN_CATEGORIES[plan.category];
  return <span className="tk-icon" aria-hidden="true" title={cat.label}><cat.Icon size={22} /></span>;
}

/** Найближчий план — великий квиток, єдиний залитий на екрані. */
export function LeadTicket({ plan, today }: { plan: PlanRow; today: Date }) {
  const tasks = usePlanTasks(plan.id).data ?? [];
  const ready = readiness(tasks);
  const step = nextTask(tasks);
  return (
    <article className="tk tk--lead">
      <Link
        className="tk-open"
        to={`/plans/${plan.id}`}
        aria-label={[plan.title, planWhen(plan, today), step ? `наступний крок: ${step.title}` : ''].filter(Boolean).join(', ')}
      />
      {plan.cover_url && <span className="tk-cover"><Photo src={plan.cover_url} cssWidth={560} alt="" /></span>}
      <div className="tk-main">
        <div className="tk-stub"><StubDate plan={plan} /></div>
        <div className="tk-body">
          <p className="tk-when">{whenLine(plan)}</p>
          <h2>{plan.title}</h2>
          {plan.location_name && <p className="tk-place">{plan.location_name}</p>}
          {ready.total > 0 && (
            <div className="tk-ready">
              <StepBar done={ready.done} total={ready.total} />
              <span>{step ? step.title : 'Усе готово'}</span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/** Заплановане далі: той самий квиток, менший і тихий. */
export function PlanTickets({ plans, onConfirm }: {
  plans: readonly PlanRow[];
  /** Лише для запропонованого й ще не підтвердженого плану. */
  onConfirm: (id: number) => void;
}) {
  return (
    <ul className="tk-list">
      {plans.map((plan) => {
        const when = whenLine(plan);
        return (
          <li key={plan.id} className="tk">
            <Link className="tk-open" to={`/plans/${plan.id}`} aria-label={`${plan.title}, ${when}`} />
            <div className="tk-main">
              <div className="tk-stub"><StubDate plan={plan} /></div>
              <div className="tk-body">
                <h3>{plan.title}</h3>
                <p className="tk-when">{when}</p>
              </div>
              {plan.confirmed ? <TicketIcon plan={plan} /> : (
                <button type="button" className="tk-side" onClick={() => onConfirm(plan.id)}>Підтвердити</button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const TEAR_MS = 420;

/** Дата минула: корінець відривається — тягнути або просто натиснути. */
export function PastTicket({ plan, onLived }: { plan: PlanRow; onLived: (id: number) => void }) {
  const [pull, setPull] = useState({ x: 0, y: 0, torn: false });
  const [phase, setPhase] = useState<'rest' | 'pull' | 'gone'>('rest');
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  /** Корінець рухали: `click`, що прийде слідом, — не натискання. */
  const pulled = useRef(false);

  const tear = () => {
    if (phase === 'gone') return;
    setPhase('gone');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => onLived(plan.id), calm ? 0 : TEAR_MS);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (phase === 'gone' || (event.pointerType === 'mouse' && event.button !== 0)) return;
    pulled.current = false;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (start.current?.id !== event.pointerId) return;
    const next = stubPull(event.clientX - start.current.x, event.clientY - start.current.y);
    if (Math.hypot(next.x, next.y) > 8) pulled.current = true;
    setPhase('pull');
    setPull(next);
  };
  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    if (start.current?.id !== event.pointerId) return;
    start.current = null;
    if (event.type === 'pointerup' && pull.torn) { tear(); return; }
    setPull({ x: 0, y: 0, torn: false });
    setPhase('rest');
  };

  return (
    <li className="tk tk--past" data-phase={phase}>
      <div className="tk-main">
        <button
          type="button"
          className="tk-stub tk-tear"
          aria-label={`Прожили: ${plan.title}`}
          style={phase === 'pull' ? { transform: `translate(${pull.x}px, ${pull.y}px) rotate(${(pull.x - pull.y) * 0.12}deg)` } : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClick={(event) => {
            // Недотягнутий корінець — це відмова, а не натискання.
            if (event.detail !== 0 && pulled.current) return;
            tear();
          }}
        >
          <StubDate plan={plan} />
          <span className="tk-tear-word" aria-hidden="true">Прожили</span>
        </button>
        <div className="tk-body">
          <Link className="tk-open" to={`/plans/${plan.id}`} aria-label={plan.title} />
          <h3>{plan.title}</h3>
          <p className="tk-when">Відірвіть корінець, якщо все було</p>
        </div>
      </div>
    </li>
  );
}

/** Прожите — складені разом корінці. */
export function LivedStubs({ plans, children }: { plans: readonly PlanRow[]; children?: ReactNode }) {
  return (
    <ul className="tk-stubs">
      {plans.map((plan) => {
        const cat = PLAN_CATEGORIES[plan.category];
        return (
          <li key={plan.id} className="tk-torn">
            <Link to={`/plans/${plan.id}`} aria-label={`${plan.title}, ${planDateLabel(plan) ?? 'без дати'}`}>
              <span className="tk-torn-top" aria-hidden="true"><StubDate plan={plan} /><cat.Icon size={18} /></span>
              <b>{plan.title}</b>
            </Link>
          </li>
        );
      })}
      {children}
    </ul>
  );
}
