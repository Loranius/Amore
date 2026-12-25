import type { TemplateKind } from './scheduleEditorModel';

export function ScheduleEditorTemplates({
  isPending,
  onTemplate,
  onCopyPrevious,
  onClear,
  copyDisabled,
}: {
  isPending: boolean;
  onTemplate: (kind: TemplateKind) => void;
  onCopyPrevious: () => void;
  onClear: () => void;
  copyDisabled: boolean;
}) {
  return (
    <section aria-labelledby="sched-templates-title">
      <h2 className="section-title" id="sched-templates-title">Увесь місяць одразу</h2>
      <div className="sched-editor-row">
        <button type="button" className="btn btn-ghost" onClick={() => onTemplate('two-two')} disabled={isPending}>2 через 2</button>
        <button type="button" className="btn btn-ghost" onClick={() => onTemplate('three-three')} disabled={isPending}>3 через 3</button>
        <button type="button" className="btn btn-ghost" onClick={() => onTemplate('weekdays')} disabled={isPending}>Пн–Пт</button>
        <button type="button" className="btn btn-ghost" onClick={onCopyPrevious} disabled={copyDisabled}>Як минулого місяця</button>
        <button type="button" className="btn btn-ghost sched-editor-clear" onClick={onClear} disabled={isPending}>Очистити</button>
      </div>
      <p className="sched-editor-hint" role="status">{isPending ? 'Зберігаємо…' : ''}</p>
    </section>
  );
}
