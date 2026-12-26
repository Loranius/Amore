// ============================================================
// Кому ще нагадати про вихідні цього місяця.
// ------------------------------------------------------------
// Рядок з'являється, лише коли в людини на місяць жодного вихідного. Один
// уже означає, що людина тут була: «заповнено 8 з 31» більше не рахується,
// бо дні без позначки робочі, а не пропущені (ADR-0285).
// ============================================================
import type { Person } from '@/features/profile/profileModel';
import type { MarksMap } from './useSchedule';

export function ScheduleCompletionStatus({ users, marks, currentUserId, canRemind, remindingUserId, remindedUserIds, onEditUser, onRemindUser }: {
  users: Person[];
  marks: MarksMap;
  currentUserId: number | null;
  canRemind: boolean;
  remindingUserId: number | null;
  remindedUserIds: ReadonlySet<number>;
  onEditUser: (userId: number) => void;
  onRemindUser: (userId: number) => void;
}) {
  const open = users.filter((user) => !Object.values(marks[user.id] ?? {}).includes('Х'));
  if (open.length === 0) return null;

  return (
    <section className="sched-gaps" aria-label="Без вихідних цього місяця">
      {open.map((user) => {
        const isPartner = currentUserId !== null && user.id !== currentUserId;
        const reminded = remindedUserIds.has(user.id);
        const reminding = remindingUserId === user.id;
        return (
          <article key={user.id} className="sched-gap">
            <p>
              <strong>{user.displayName}</strong>
              <span>вихідних ще немає</span>
            </p>
            {isPartner && canRemind && (
              <button type="button" className="btn btn-ghost" onClick={() => onRemindUser(user.id)} disabled={reminded || reminding}>
                {reminded ? 'Надіслано сьогодні' : reminding ? 'Надсилаємо…' : 'Нагадати'}
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => onEditUser(user.id)} aria-label={`Додати вихідні: ${user.displayName}`}>
              Додати
            </button>
          </article>
        );
      })}
    </section>
  );
}
