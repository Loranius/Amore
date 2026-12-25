// ============================================================
// Сторінка одного плану (ADR-0256, вигляд — ADR-0279).
// ------------------------------------------------------------
// Згори вниз: коли це буде й одна дія за станом, далі підготовка, далі
// пов'язане. Кроки відмічаються просто тут. У прожитого плану місце
// підготовки займають спогади: кроки вже нічого не значать, а план був
// заради них. В аркушах лишилось те, що питає ввід: дата, бюджет, назва.
// ============================================================
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeftIcon, PencilIcon, TrashIcon } from '@/components/icons/UiIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { ModalClose } from '@/components/ui/ModalClose';
import { useModal } from '@/components/ui/useModal';
import { capitalizeFirst } from '@/lib/utils';
import { fmtMoney } from '@/lib/money';
import { useConfirm } from '@/providers/ConfirmProvider';
import { PLAN_PRECISION_LABEL } from './planConstants';
import { planCountdown, planDateLabel } from './planModel';
import { PLAN_STAGE_LABEL, planStage, planStep } from './planStage';
import { usePlanMutations, usePlans } from './usePlans';
import { PlanTasks } from './PlanTasks';
import { PlanLinksBlock } from './PlanLinksBlock';
import { PlanMemoriesBlock } from './PlanMemoriesBlock';
import type { PlanDatePrecision, PlanRow } from '@/types';
import './planDetail.css';
import './planForm.css';

const PRECISIONS: PlanDatePrecision[] = ['none', 'day', 'range', 'month', 'season', 'year'];

type Sheet = 'date' | 'money' | 'edit' | null;

const STEP_LABEL = { date: 'Обрати дату', lived: 'Прожили', undo: 'Ще не прожили' } as const;

/** Стан одним рядком: коли це, відносно сьогодні, і де. */
function planFacts(plan: PlanRow): string {
  const stage = planStage(plan);
  const place = plan.location_name?.trim() || null;
  const state = stage === 'hidden' ? 'скасовано'
    : stage === 'lived' ? 'прожито'
      : stage === 'scheduled' ? planCountdown(plan)?.label ?? PLAN_STAGE_LABEL.scheduled.toLowerCase()
        : plan.status === 'postponed' ? 'відкладено' : 'поки що задум';
  return capitalizeFirst([state, place].filter(Boolean).join(' · '));
}

export function PlanDetailsPage() {
  const { id } = useParams();
  const parsedPlanId = Number(id);
  const planId = Number.isSafeInteger(parsedPlanId) && parsedPlanId > 0 ? parsedPlanId : null;
  const navigate = useNavigate();
  const confirmDialog = useConfirm();
  const { data: plans = [], isPending } = usePlans();
  const { updatePlan, setStatus, removePlan } = usePlanMutations();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [addingMemory, setAddingMemory] = useState(false);

  const plan = useMemo(
    () => (planId === null ? null : plans.find((item) => item.id === planId) ?? null),
    [plans, planId],
  );
  const back = <Link className="plan-back" to="/plans"><ChevronLeftIcon size={20} /> Плани</Link>;

  if (isPending) return <section className="plan-page" aria-busy="true">{back}</section>;
  if (!plan) {
    return (
      <section className="plan-page">
        {back}
        <EmptyState title="Такого плану немає" hint="Можливо, його видалили." />
      </section>
    );
  }

  const stage = planStage(plan);
  const step = planStep(plan);
  const date = planDateLabel(plan);

  const act = () => {
    if (step?.kind === 'date') setSheet('date');
    else if (step?.kind === 'lived') setStatus.mutate({ id: plan.id, status: 'done' });
    else setStatus.mutate({ id: plan.id, status: 'planning' });
  };

  const remove = async () => {
    if (await confirmDialog(`Видалити план «${plan.title}» разом із завданнями?`)) {
      removePlan.mutate(plan.id, { onSuccess: () => navigate('/plans') });
    }
  };

  return (
    <section className="plan-page">
      <div className="plan-bar">
        {back}
        <button type="button" className="page-head__tool" aria-label="Змінити назву й опис" onClick={() => setSheet('edit')}>
          <PencilIcon size={20} />
        </button>
      </div>

      <h1 className="plan-title">{plan.title}</h1>
      {plan.description && <p className="plan-note">{plan.description}</p>}

      <div className="plan-when">
        <button type="button" className="plan-when__date" onClick={() => setSheet('date')} aria-label={`Змінити дату: ${date ?? 'ще без дати'}`}>
          <b>{date === null ? 'Ще без дати' : capitalizeFirst(date)}</b>
          <small>{planFacts(plan)}</small>
        </button>
        {step && (
          <button
            type="button"
            className={step.loud ? 'btn' : 'btn btn-secondary'}
            disabled={setStatus.isPending}
            onClick={act}
          >
            {STEP_LABEL[step.kind]}
          </button>
        )}
      </div>

      {stage === 'lived' ? (
        <PlanMemoriesBlock plan={plan} adding={addingMemory} onAddingChange={setAddingMemory} />
      ) : (
        <PlanTasks planId={plan.id} />
      )}

      <button type="button" className="fold-row plan-budget" onClick={() => setSheet('money')}>
        <span>Бюджет</span>
        <b>{plan.budget === null ? 'Додати' : fmtMoney(plan.budget)}</b>
      </button>

      <PlanLinksBlock plan={plan} />

      {sheet === 'edit' && (
        <EditSheet
          title={plan.title}
          description={plan.description}
          busy={updatePlan.isPending}
          onSave={(patch) => { updatePlan.mutate({ id: plan.id, patch }); setSheet(null); }}
          onDelete={() => { setSheet(null); void remove(); }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'money' && (
        <BudgetSheet
          budget={plan.budget}
          busy={updatePlan.isPending}
          onSave={(budget) => { updatePlan.mutate({ id: plan.id, patch: { budget } }); setSheet(null); }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'date' && (
        <PlanSheet title="Коли це станеться?" onClose={() => setSheet(null)}>
          <label className="form-field">
            <span>Наскільки визначена дата</span>
            <select
              id="plan-precision"
              name="precision"
              value={plan.date_precision}
              onChange={(event) => {
                const next = event.target.value as PlanDatePrecision;
                updatePlan.mutate({
                  id: plan.id,
                  patch: next === 'none'
                    ? { date_precision: 'none', start_date: null, end_date: null }
                    : { date_precision: next, start_date: plan.start_date ?? todayISO() },
                });
              }}
            >
              {PRECISIONS.map((precision) => (
                <option key={precision} value={precision}>{PLAN_PRECISION_LABEL[precision]}</option>
              ))}
            </select>
          </label>

          {plan.date_precision !== 'none' && (
            <label className="form-field">
              <span>Початок</span>
              <input
                id="plan-start"
                name="start_date"
                type="date"
                value={plan.start_date ?? ''}
                onChange={(event) => updatePlan.mutate({
                  id: plan.id,
                  patch: { start_date: event.target.value || null },
                })}
              />
            </label>
          )}

          {plan.date_precision === 'range' && (
            <label className="form-field">
              <span>Завершення</span>
              <input
                id="plan-end"
                name="end_date"
                type="date"
                value={plan.end_date ?? ''}
                onChange={(event) => updatePlan.mutate({
                  id: plan.id,
                  patch: { end_date: event.target.value || null },
                })}
              />
            </label>
          )}

          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setSheet(null)}>Готово</button>
          </div>
        </PlanSheet>
      )}

    </section>
  );
}


function PlanSheet({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { overlayProps, sheetRef } = useModal({ onClose });
  return (
    <div className="modal-overlay" {...overlayProps}>
      <div ref={sheetRef} className="modal-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <ModalClose onClose={onClose} />
        <h2 className="modal-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function BudgetSheet({ budget, busy, onSave, onClose }: {
  budget: number | null;
  busy: boolean;
  onSave: (budget: number | null) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(budget === null ? '' : String(budget));
  const raw = draft.trim();
  const value = raw === '' ? null : Number(raw);
  const valid = value === null || (Number.isFinite(value) && value >= 0);

  return (
    <PlanSheet title="Бюджет" onClose={onClose}>
      <form
        className="plan-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) onSave(value);
        }}
      >
        <label className="form-field">
          <span>Скільки це може коштувати, ₴</span>
          <input
            name="budget"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={draft}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Скасувати</button>
          <button type="submit" className="btn" disabled={busy || !valid}>Зберегти</button>
        </div>
      </form>
    </PlanSheet>
  );
}

/** Назва, опис і видалення: останнє не варто бачити щоразу, відкриваючи план. */
function EditSheet({ title, description, busy, onSave, onDelete, onClose }: {
  title: string;
  description: string | null;
  busy: boolean;
  onSave: (patch: { title: string; description: string | null }) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftNote, setDraftNote] = useState(description ?? '');

  const save = () => {
    const next = draftTitle.trim();
    if (next === '') return;
    onSave({ title: next, description: draftNote.trim() || null });
  };

  return (
    <PlanSheet title="Назва й опис" onClose={onClose}>
      <label className="form-field">
        <span>Назва</span>
        <input
          id="plan-title"
          name="title"
          type="text"
          value={draftTitle}
          onChange={(event) => setDraftTitle(event.target.value)}
        />
      </label>

      <label className="form-field">
        <span>Опис</span>
        <textarea
          id="plan-description"
          name="description"
          rows={3}
          value={draftNote}
          onChange={(event) => setDraftNote(event.target.value)}
        />
      </label>

      <div className="modal-actions">
        <button type="button" className="plan-delete" onClick={onDelete}><TrashIcon size={18} /> Видалити</button>
        <button type="button" className="btn" disabled={busy || draftTitle.trim() === ''} onClick={save}>
          Зберегти
        </button>
      </div>
    </PlanSheet>
  );
}

function todayISO(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
