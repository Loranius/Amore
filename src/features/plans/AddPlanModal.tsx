// ============================================================
// Новий план — одне поле й три тихі перемикачі (ADR-0256).
// ------------------------------------------------------------
// Було: надпис над заголовком, абзац пояснення, три розгортки «Тип /
// Обкладинка / Нотатка» з підписом «необов'язково» на кожній і екран
// успіху з ще одним вибором. Власник: «створення плану — важке».
//
// Стало як у новій формі бажання: заголовок «Новий план», поле «Що
// хочете зробити разом?», під ним «Тип», «Дата», «Фото». Дата — те, що
// робить задум планом (`planStage`), тож головна кнопка й каже це:
// без дати «Зберегти задум», з датою «Запланувати». Нотатка, місце,
// бюджет і кроки — на сторінці плану.
// ============================================================
import { useEffect, useState } from 'react';
import { FilePickerButton } from '@/components/ui/FilePickerButton';
import { ModalClose } from '@/components/ui/ModalClose';
import { useModal } from '@/components/ui/useModal';
import { CalendarIcon, CloseIcon } from '@/components/icons/UiIcon';
import { CameraIcon } from '@/components/icons/NavIcon';
import { PLAN_CATEGORIES, PLAN_CATEGORY_ORDER } from './planConstants';
import './planForm.css';
import type { NewPlanInput } from './usePlans';
import type { PlanCategory } from '@/types';

const PLAN_TYPES = PLAN_CATEGORY_ORDER.filter((key) => key !== 'holiday');

type Panel = 'type' | 'date' | 'photo';

/** Дата з форми у формі, якої чекає база; `null` — дати немає. */
export function planDateInput(
  start: string,
  end: string,
  multiDay: boolean,
): Pick<NewPlanInput, 'start_date' | 'end_date' | 'date_precision'> {
  if (!start) return { start_date: null, end_date: null, date_precision: 'none' };
  if (multiDay && end && end > start) return { start_date: start, end_date: end, date_precision: 'range' };
  return { start_date: start, end_date: null, date_precision: 'day' };
}

export function AddPlanModal({
  busy,
  onClose,
  onSubmit,
}: {
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: NewPlanInput) => void;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PlanCategory>('other');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [multiDay, setMultiDay] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const { overlayProps, sheetRef } = useModal({ onClose, disabled: busy });

  const selected = PLAN_CATEGORIES[category];
  const dated = start !== '';

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const toggle = (next: Panel) => setPanel((current) => (current === next ? null : next));

  const save = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle || busy) return;
    onSubmit({
      title: cleanTitle,
      category,
      description: null,
      coverFile,
      ...planDateInput(start, end, multiDay),
    });
  };

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div ref={sheetRef} className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="plan-create-title">
        <ModalClose onClose={onClose} disabled={busy} />
        <form
          className="plan-form"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <h2 id="plan-create-title" className="modal-title">Новий план</h2>

          <textarea
            className="plan-form-title"
            id="plan-title"
            name="title"
            aria-label="Що хочете зробити разом?"
            rows={2}
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Що хочете зробити разом?"
            autoFocus
            disabled={busy}
          />

          <div className="plan-form-chips">
            <button
              type="button"
              className="chip"
              aria-expanded={panel === 'type'}
              data-set={category !== 'other' ? 'true' : undefined}
              onClick={() => toggle('type')}
              disabled={busy}
            >
              <selected.Icon size={16} />
              {category === 'other' ? 'Тип' : selected.label}
            </button>
            <button
              type="button"
              className="chip"
              aria-expanded={panel === 'date'}
              data-set={dated ? 'true' : undefined}
              onClick={() => toggle('date')}
              disabled={busy}
            >
              <CalendarIcon size={16} />
              Дата
            </button>
            <button
              type="button"
              className="chip"
              aria-expanded={panel === 'photo'}
              data-set={coverFile ? 'true' : undefined}
              onClick={() => toggle('photo')}
              disabled={busy}
            >
              <CameraIcon size={16} />
              Фото
            </button>
          </div>

          {panel === 'type' && (
            <div className="plan-form-chips" role="group" aria-label="Тип плану">
              {PLAN_TYPES.map((key) => {
                const item = PLAN_CATEGORIES[key];
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className="chip"
                    aria-pressed={active}
                    onClick={() => {
                      setCategory(key);
                      setPanel(null);
                    }}
                    disabled={busy}
                  >
                    <item.Icon size={16} />
                    <span>{key === 'other' ? 'Без типу' : item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {panel === 'date' && (
            <div className="plan-form">
              <div className="segmented" role="group" aria-label="Скільки триває">
                <button type="button" aria-pressed={!multiDay} onClick={() => setMultiDay(false)} disabled={busy}>
                  Один день
                </button>
                <button type="button" aria-pressed={multiDay} onClick={() => setMultiDay(true)} disabled={busy}>
                  Кілька днів
                </button>
              </div>
              <div className="plan-form-dates">
                <label className="form-field">
                  <span>{multiDay ? 'Від' : 'Коли'}</span>
                  <input
                    id="plan-start"
                    type="date"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                    disabled={busy}
                  />
                </label>
                {multiDay && (
                  <label className="form-field">
                    <span>До</span>
                    <input
                      id="plan-end"
                      type="date"
                      min={start || undefined}
                      value={end}
                      onChange={(event) => setEnd(event.target.value)}
                      disabled={busy}
                    />
                  </label>
                )}
              </div>
              {dated && (
                <button type="button" className="btn btn-secondary" onClick={() => { setStart(''); setEnd(''); }} disabled={busy}>
                  Прибрати дату
                </button>
              )}
            </div>
          )}

          {panel === 'photo' && (
            <div className="plan-form">
              {coverPreview && <img className="plan-form-cover" src={coverPreview} alt="Обкладинка плану" />}
              <div className="plan-form-chips">
                <FilePickerButton id="plan-cover" className="btn btn-secondary" disabled={busy} onPick={setCoverFile}>
                  <CameraIcon size={18} /> {coverPreview ? 'Змінити фото' : 'Обрати фото'}
                </FilePickerButton>
                {coverPreview && (
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setCoverFile(null)}>
                    <CloseIcon size={16} /> Прибрати
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Скасувати
            </button>
            <button type="submit" className="btn" disabled={busy || !title.trim()}>
              {busy ? 'Зберігаю…' : dated ? 'Запланувати' : 'Зберегти задум'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
