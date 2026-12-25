// ============================================================
// Вихідний чи робота на один день — рядок на кожного з двох.
// ------------------------------------------------------------
// Раніше позначку міняв дотик по клітинці місяця, і той самий дотик
// відкривав цей аркуш: пара, що хотіла глянути план, щоразу міняла
// вихідний. Власник, 2026-12-25: «вихідний перенеси в картку дня».
// ============================================================
import type { AppUser } from '@/types';
import { normalizeMark } from './scheduleEditorModel';
import type { MarksMap, ScheduleMark } from './useSchedule';

const CHOICES: { mark: ScheduleMark; label: string }[] = [
  { mark: 'Х', label: 'Вихідний' },
  { mark: 'Р', label: 'Робота' },
];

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
        const current = ready ? normalizeMark(marks[user.id]?.[date]) : null;
        return (
          <div key={user.id} className="sched-day-mark">
            <span>{user.name}</span>
            <div className="segmented" role="radiogroup" aria-label={user.name}>
              {CHOICES.map(({ mark, label }) => (
                <button
                  key={mark}
                  type="button"
                  role="radio"
                  aria-checked={current === mark}
                  disabled={!ready}
                  onClick={() => { if (current !== mark) onMark(user.id, mark); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
