import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons/UiIcon';
import { MONTHS_UA, currentYearMonth, stepMonth } from '@/features/_shared/month';

export function ScheduleMonthNav({ yr, mo, onChange }: {
  yr: number;
  mo: number;
  onChange: (next: { yr: number; mo: number }) => void;
}) {
  const current = currentYearMonth();
  return (
    <div className="sched-nav">
      <h2>{MONTHS_UA[mo - 1]} {yr}</h2>
      {(current.yr !== yr || current.mo !== mo) && (
        <button type="button" className="sched-nav-today" onClick={() => onChange(current)}>Цей місяць</button>
      )}
      <button type="button" onClick={() => onChange(stepMonth(yr, mo, -1))} aria-label="Попередній місяць"><ChevronLeftIcon size={20} /></button>
      <button type="button" onClick={() => onChange(stepMonth(yr, mo, 1))} aria-label="Наступний місяць"><ChevronRightIcon size={20} /></button>
    </div>
  );
}
