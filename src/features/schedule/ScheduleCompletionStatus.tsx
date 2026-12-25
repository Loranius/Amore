import type { Person } from '@/features/profile/profileModel';
import type { MarksMap } from './useSchedule';

function countFilled(userId: number, marks: MarksMap): number {
  return Object.values(marks[userId] ?? {}).filter((mark) => mark === 'Р' || mark === 'Х').length;
}

export function ScheduleCompletionStatus({
  users,
  marks,
  total,
  currentUserId,
  canRemind,
  remindingUserId,
  remindedUserIds,
  onEditUser,
  onRemindUser,
}: {
  users: Person[];
  marks: MarksMap;
  total: number;
  currentUserId: number | null;
  canRemind: boolean;
  remindingUserId: number | null;
  remindedUserIds: ReadonlySet<number>;
  onEditUser: (userId: number) => void;
  onRemindUser: (userId: number) => void;
}) {
  // Заповнений графік не потребує рядка: про нього каже сама сітка.
  const open = users
    .map((user) => ({ user, filled: countFilled(user.id, marks) }))
    .filter(({ filled }) => filled < total);
  if (open.length === 0) return null;

  return (
    <section className="sched-gaps" aria-label="Незаповнені дні">
      {open.map(({ user, filled }) => {
        const isPartner = currentUserId !== null && user.id !== currentUserId;
        const reminded = remindedUserIds.has(user.id);
        const reminding = remindingUserId === user.id;
        return (
          <article key={user.id} className="sched-gap">
            <p>
              <strong>{user.displayName}</strong>
              <span>{filled === 0 ? 'місяць ще порожній' : `заповнено ${filled} з ${total} днів`}</span>
            </p>
            {isPartner && canRemind && (
              <button type="button" className="btn btn-ghost" onClick={() => onRemindUser(user.id)} disabled={reminded || reminding}>
                {reminded ? 'Надіслано сьогодні' : reminding ? 'Надсилаємо…' : 'Нагадати'}
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => onEditUser(user.id)} aria-label={`Заповнити графік: ${user.displayName}`}>
              Заповнити
            </button>
          </article>
        );
      })}
    </section>
  );
}
