// ============================================================
// AddEventModal — форма події календаря й «Нашого шляху».
// ------------------------------------------------------------
// Один рівний аркуш без вкладених карток: усі поля видно одразу (ADR-0279).
//
// **Модалка обслуговує ТРИ типи** — `anniversary` (подія шляху), `birthday`
// і `holiday` (лише календар), — і кожен має свою гілку: вибір людини, вибір
// типу, шаблони ключових подій, `yearly` за замовчуванням. Переробка чіпає
// подачу; жодне поле `NewEventInput` від неї не змінилось. Це найдорожче місце
// для тихої поломки, і саме тому всі три перевіряються на живому екрані.
//
// **Колір зірки пропонується лише подіям шляху.** Календарна позначка зіркою
// не стає, і давати їй вибір кольору означало б обіцяти те, чого не буде.
//
// Згадки про Telegram-нагадування тут більше немає — рішення власника. Самі
// нагадування працюють як працювали: їх шле бек за `yearly` й типом, а рядок
// у формі був лише обіцянкою, яку форма не виконує.
// ============================================================
import { useState } from 'react';
import { ModalClose } from '@/components/ui/ModalClose';
import type { ReactNode } from 'react';
import { usePeople } from '@/features/_shared/useUsers';
import { useEvents } from '@/features/_shared/events';
import { levelOf } from '@/features/journey/constellationRules';
import type { NewEventInput } from './useCalendar';
import type { EventRow, EventSignificance, EventType } from '@/types';
import { KEY_EVENT_TEMPLATES, takenKeySignificance } from './keyEvents';
import { StarColourPicker } from './StarColourPicker';
import './calendarEventForm.css';
import { useModal } from '@/components/ui/useModal';

type CalendarEntryType = Extract<EventType, 'anniversary' | 'birthday' | 'holiday'>;

function ModalShell({ children, onClose }: {
  children: ReactNode;
  onClose: () => void;
}) {
  const { overlayProps, sheetRef } = useModal({ onClose });
  return (
    <div
      className="modal-overlay"
      {...overlayProps}
    >
      <div
        ref={sheetRef}
        className="modal-sheet cal-entry-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cal-entry-title"
      >
        <ModalClose onClose={onClose} />
        {children}
      </div>
    </div>
  );
}

function entryType(event: EventRow | null, initialType: CalendarEntryType): CalendarEntryType {
  if (event?.type === 'anniversary' || event?.type === 'birthday' || event?.type === 'holiday') {
    return event.type;
  }
  return initialType;
}

export function AddEventModal({
  event,
  initialDate,
  initialType = 'anniversary',
  onClose,
  onSubmit,
}: {
  event: EventRow | null;
  initialDate?: string | undefined;
  initialType?: CalendarEntryType | undefined;
  onClose: () => void;
  onSubmit: (input: NewEventInput) => void;
}) {
  const [type, setType] = useState<CalendarEntryType>(() => entryType(event, initialType));
  const relationshipEvent = type === 'anniversary';
  const birthdayEvent = type === 'birthday';
  const [title, setTitle] = useState(event?.title ?? '');
  const [date, setDate] = useState(event?.date ?? initialDate ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [yearly, setYearly] = useState(event ? Boolean(event.yearly) : type === 'birthday');
  const [significance, setSignificance] = useState<EventSignificance>(
    event?.significance ?? 'regular',
  );
  const [personId, setPersonId] = useState<number | null>(event?.person_user_id ?? null);
  const [starColor, setStarColor] = useState<string | null>(event?.star_color ?? null);
  const users = usePeople();
  const { data: allEvents = [] } = useEvents();
  const takenKeys = takenKeySignificance(allEvents, event);

  const selectCalendarType = (next: Extract<CalendarEntryType, 'birthday' | 'holiday'>) => {
    setType(next);
    if (next === 'birthday') {
      setYearly(true);
      return;
    }
    setYearly(false);
    setPersonId(null);
  };

  const save = () => {
    if (!title.trim() || !date) return;
    onSubmit({
      title: title.trim(),
      date,
      description: description.trim() || null,
      type,
      yearly,
      significance: relationshipEvent ? significance : 'regular',
      person_user_id: birthdayEvent ? personId : null,
      // Колір належить лише зірці. Календарна позначка забирає його з собою в
      // базу порожнім, щоб зміна типу не лишала за собою мертвого значення.
      star_color: relationshipEvent ? starColor : null,
    });
    onClose();
  };

  const contextHint = relationshipEvent
    ? 'Подія з’явиться на вашому шляху й у календарі.'
    : birthdayEvent
      ? 'Дата залишиться в календарі й отримає щорічні нагадування.'
      : 'Позначка залишиться тільки в календарі й не потрапить у список планів.';

  const titlePlaceholder = relationshipEvent
    ? 'Уперше поїхали разом у подорож'
    : birthdayEvent
      ? 'День народження мами'
      : 'Забронювати столик';

  /** Що заважає зберегти, або `null`. Порядок — згори вниз по формі. */
  const blocker = !title.trim() ? 'Впишіть назву' : !date ? 'Оберіть дату' : null;

  return (
    <ModalShell onClose={onClose}>
      <form
        className="cal-entry-form"
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          save();
        }}
      >
        <h2 className="modal-title" id="cal-entry-title">{event ? 'Редагувати подію' : 'Нова подія'}</h2>
        {/* Єдине місце, де видно, чи подія потрапить на шлях, чи лишиться в календарі. */}
        <p className="modal-sub">{contextHint}</p>

        <label className="form-field">
          <span>Назва</span>
          <input
            id="event-title"
            name="title"
            type="text"
            maxLength={120}
            value={title}
            onChange={(inputEvent) => setTitle(inputEvent.target.value)}
            placeholder={titlePlaceholder}
            autoFocus
          />
        </label>

        {/*
          Тип обирається лише для НОВОЇ календарної події. Змінити тип уже
          створеної не можна й не було можна: подія шляху й позначка календаря
          живуть за різними правилами, і мовчазний перехід між ними забрав би
          в пари зірку.
        */}
        {!event && !relationshipEvent && (
          <div className="segmented" role="group" aria-label="Тип події">
            <button type="button" aria-pressed={type === 'holiday'} onClick={() => selectCalendarType('holiday')}>
              Дата
            </button>
            <button type="button" aria-pressed={birthdayEvent} onClick={() => selectCalendarType('birthday')}>
              День народження
            </button>
          </div>
        )}

        {relationshipEvent && (
          <div className="cal-entry-group" role="group" aria-label="Вага події">
            <div className="segmented">
              <button type="button" aria-pressed={significance === 'regular'} onClick={() => setSignificance('regular')}>
                Звичайна
              </button>
              <button type="button" aria-pressed={significance === 'important'} onClick={() => setSignificance('important')}>
                Важлива
              </button>
            </div>

            {/*
              Ключових видів рівно два, і вони НЕ сегменти того самого вибору,
              хоч і задають те саме поле. Поведінка в них інша: вони
              підставляють назву й вимикаються, коли ключ у парі вже є. Чотири
              сегменти з такими підписами до того ж не влазять у телефон.
            */}
            <div className="cal-entry-keys" aria-label="Ключові події">
              {KEY_EVENT_TEMPLATES.map((template) => {
                const active = significance === template.significance;
                const taken = takenKeys.has(template.significance);
                return (
                  <button
                    key={template.significance}
                    type="button"
                    className="cal-entry-key"
                    aria-pressed={active}
                    disabled={taken}
                    onClick={() => {
                      setSignificance(template.significance);
                      if (!title.trim()) setTitle(template.title);
                    }}
                  >
                    <strong>{template.title}</strong>
                    <small>{taken ? 'Вже є у вашій історії' : template.hint}</small>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {relationshipEvent && (
          <StarColourPicker
            /*
             * У нової події `id` ще немає, і нуль тут не заглушка: `starSeed`
             * від нього дає такий самий стабільний відтінок, як від будь-якого
             * іншого числа. Пара побачить не той відтінок, який дістанеться
             * події після збереження, — але лише поки не обере колір сама, і
             * саме тому чип підписаний «Авто», а не назвою кольору.
             */
            eventId={event?.id ?? 0}
            level={levelOf({ significance })}
            value={starColor}
            onChange={setStarColor}
          />
        )}

        {birthdayEvent && users.length > 0 && (
          <fieldset className="cal-entry-group">
            <legend>Чий день народження</legend>
            <div className="chips">
              {users.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  className="chip"
                  aria-pressed={personId === user.id}
                  onClick={() => setPersonId(personId === user.id ? null : user.id)}
                >
                  {user.displayName}
                </button>
              ))}
              <button
                type="button"
                className="chip"
                aria-pressed={personId === null}
                onClick={() => setPersonId(null)}
              >
                Родич або близька людина
              </button>
            </div>
          </fieldset>
        )}

        <label className="form-field">
          <span>Дата</span>
          <input
            id="event-date"
            name="date"
            type="date"
            value={date}
            onChange={(inputEvent) => setDate(inputEvent.target.value)}
          />
        </label>

        <label className="form-field">
          <span>Нотатка (необов’язково)</span>
          <textarea
            id="event-description"
            name="description"
            rows={2}
            value={description}
            onChange={(inputEvent) => setDescription(inputEvent.target.value)}
            placeholder={relationshipEvent ? 'Чому цей момент важливий для вас?' : 'Додаткова примітка'}
          />
        </label>

        <label className="cal-entry-yearly">
          <input
            id="event-yearly"
            name="yearly"
            type="checkbox"
            checked={yearly}
            onChange={(inputEvent) => setYearly(inputEvent.target.checked)}
          />
          <span>
            {relationshipEvent
              ? 'Відзначати щороку'
              : birthdayEvent
                ? 'Нагадувати щороку'
                : 'Повторювати щороку'}
          </span>
        </label>

        {/*
          * Вимкнена кнопка каже, ЧОГО бракує.
          *
          * «Зберегти» гасне за двох умов — порожня назва або порожня дата, —
          * і жодна з них раніше не називалась. Пара бачила сіру кнопку й
          * мусила здогадуватись, яке з полів її тримає. Той самий прийом,
          * що вже стоїть у композері спогадів (`ISSUE_HINT`).
          */}
        <div className="modal-actions">
          {blocker && <span className="modal-sub">{blocker}</span>}
          <button type="button" className="btn btn-ghost" onClick={onClose}>Скасувати</button>
          <button type="submit" className="btn" disabled={blocker !== null}>Зберегти</button>
        </div>
      </form>
    </ModalShell>
  );
}
