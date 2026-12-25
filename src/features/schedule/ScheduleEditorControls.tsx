import type { ScheduleMark } from './useSchedule';
import { markLabel } from './scheduleEditorModel';

export function ScheduleEditorControls({
  selectedMark,
  onMarkChange,
  bulkMode,
  selectedCount,
  missingCount,
  onToggleBulk,
  onSelectMissing,
  onApplySelected,
  isPending,
}: {
  selectedMark: ScheduleMark;
  onMarkChange: (mark: ScheduleMark) => void;
  bulkMode: boolean;
  selectedCount: number;
  missingCount: number;
  onToggleBulk: () => void;
  onSelectMissing: () => void;
  onApplySelected: () => void;
  isPending: boolean;
}) {
  return (
    <section className="sched-editor-tools" aria-label="Інструменти заповнення графіка">
      <div className="segmented" role="group" aria-label="Який стан ставити">
        {(['Х', 'Р', ''] as const).map((mark) => (
          <button key={mark || 'empty'} type="button" aria-pressed={selectedMark === mark} onClick={() => onMarkChange(mark)} disabled={isPending}>
            {markLabel(mark)}
          </button>
        ))}
      </div>

      <div className="sched-editor-row">
        <button type="button" className="btn btn-ghost" onClick={onToggleBulk} disabled={isPending} aria-pressed={bulkMode}>
          {bulkMode ? 'Скасувати вибір' : 'Кілька днів'}
        </button>
        {missingCount > 0 && (
          <button type="button" className="btn btn-ghost" onClick={onSelectMissing} disabled={isPending}>
            Пропуски: {missingCount}
          </button>
        )}
      </div>

      {bulkMode && (
        <button type="button" className="btn" onClick={onApplySelected} disabled={selectedCount === 0 || isPending}>
          {selectedCount === 0 ? 'Оберіть дні в сітці' : `Поставити «${markLabel(selectedMark)}»: ${selectedCount}`}
        </button>
      )}
    </section>
  );
}
