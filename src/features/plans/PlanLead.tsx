import { Link } from 'react-router-dom';
import { StepBar } from '@/components/ui/StepBar';
import { nextTask, planWhen, readiness } from './planModel';
import { usePlanTasks } from './usePlans';
import type { PlanRow } from '@/types';

/** Найближчий план: коли, що і наступний крок підготовки. */
export function PlanLead({ plan, today }: { plan: PlanRow; today: Date }) {
  const tasks = usePlanTasks(plan.id).data ?? [];
  const ready = readiness(tasks);
  const step = nextTask(tasks);
  const to = `/plans/${plan.id}`;
  return (
    <article className="pf-lead">
      <p className="pf-lead-when">{planWhen(plan, today)}</p>
      <h2><Link to={to}>{plan.title}</Link></h2>
      {ready.total > 0 && (
        <div className="pf-lead-ready">
          <StepBar done={ready.done} total={ready.total} />
          <span>{ready.done} з {ready.total}</span>
        </div>
      )}
      <Link className="btn" to={to} aria-label={step ? `Наступний крок: ${step.title}. Відкрити план` : undefined}>
        {step?.title ?? 'Відкрити план'}
      </Link>
    </article>
  );
}
