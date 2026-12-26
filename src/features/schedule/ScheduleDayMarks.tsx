// ============================================================
// Вихідний на один день — перемикач на кожного з двох.
// ------------------------------------------------------------
// Власник, 2026-12-25: «вихідний перенеси в картку дня»; 2026-12-26: лише
// вихідні, день без позначки робочий сам (ADR-0285).
// ============================================================
import type { AppUser } from '@/types';
import type { MarksMap, ScheduleMark } from './useSchedule';

export function ScheduleDayMarks({ users, marks, date, ready, onMark }: {
  users: AppUser[];
  marks: MarksMap;
  date: string;
  /** Місяць дня завантажено. До того стан невідомий, і писати поверх не можна. */
  ready: boolean;
  onMark: (userId: number, mark: ScheduleMark) => void;
}) {
  return (
    <div className="sched-day-marks">
      {users.map((user) => {
        const isOff = ready && marks[user.id]?.[date] === 'Х';
        return (
          <button
            key={user.id}
            type="button"
            role="switch"
            className="sched-day-mark"
            aria-checked={isOff}
            aria-label={`${user.name}: вихідний`}
            disabled={!ready}
            onClick={() => onMark(user.id, isOff ? '' : 'Х')}
          >
            <b>{user.name}</b>
            <span>{!ready ? '…' : isOff ? 'вихідний' : 'працює'}</span>
            <i aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
