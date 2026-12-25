// ============================================================
// Завдання підготовки плану.
// ------------------------------------------------------------
// Порядок задає sort_order, а не час створення: список підготовки
// читається як послідовність («вибрати дати → знайти житло → купити
// квитки»), і додане останнім не мусить ставати першим.
// ============================================================
import { useState } from 'react';
import { CheckIcon, PlusIcon, TrashIcon } from '@/components/icons/UiIcon';
import { StepBar } from '@/components/ui/StepBar';
import { usePlanMutations, usePlanTasks } from './usePlans';
import { readiness } from './planModel';

export function PlanTasks({ planId }: { planId: number }) {
  const { data: tasks = [], isPending } = usePlanTasks(planId);
  const { addTask, toggleTask, removeTask } = usePlanMutations();
  const [draft, setDraft] = useState('');
  const ready = readiness(tasks);
  // Невиконане першим: саме воно і є «що робити далі».
  const ordered = [...tasks].sort((a, b) => (
    Number(a.done) - Number(b.done) || a.sort_order - b.sort_order || a.id - b.id
  ));

  const add = () => {
    const title = draft.trim();
    if (!title) return;
    // Нове завдання стає в кінець: sort_order рахуємо від наявних, а не
    // від довжини списку — інакше після видалення з середини два
    // завдання отримали б однаковий порядок.
    const order = tasks.reduce((max, task) => Math.max(max, task.sort_order), -1) + 1;
    addTask.mutate({ planId, title, order });
    setDraft('');
  };

  return (
    <section aria-label="Підготовка">
      <div className="plan-section-head">
        <h2 className="section-title">Підготовка</h2>
        {ready.total > 0 && <span>{ready.done} з {ready.total}</span>}
      </div>
      <StepBar done={ready.done} total={ready.total} />

      <ul className="plan-tasks">
        {ordered.map((task) => (
          <li key={task.id} data-done={task.done || undefined}>
            <button
              type="button"
              className="plan-task"
              aria-pressed={task.done}
              onClick={() => toggleTask.mutate({ task })}
            >
              <i aria-hidden="true">{task.done && <CheckIcon size={18} />}</i>
              <span>{task.title}</span>
            </button>
            <button
              type="button"
              className="plan-row-tool"
              aria-label={`Видалити «${task.title}»`}
              onClick={() => removeTask.mutate({ task })}
            >
              <TrashIcon size={18} />
            </button>
          </li>
        ))}
      </ul>

      {!isPending && (
        <form
          className="plan-task-add"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <input
            name="task"
            type="text"
            value={draft}
            maxLength={200}
            aria-label="Новий крок"
            placeholder={tasks.length === 0 ? 'Перший крок' : 'Наступний крок'}
            enterKeyHint="done"
            autoComplete="off"
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" aria-label="Додати крок" disabled={!draft.trim()}><PlusIcon size={20} /></button>
        </form>
      )}
    </section>
  );
}
