// ============================================================
// WhereToPage — «Куди піти» (порт whereto.js UI)
// ------------------------------------------------------------
// Пошук подій/місць у місті пари через events-finder. «Пошук подій»
// показує денний кеш (без нового веб-пошуку), «Ще варіанти» — свіжий.
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { ModalClose } from '@/components/ui/ModalClose';
import { OBLASTS, readWhereToCache, writeWhereToCache } from './whereToConstants';
import { useWhereToLocation, useSaveLocation, useEventsSearch } from './useWhereTo';
import { geocodeCities, type UkraineCity } from '@/lib/geo';
import type { WhereToLocation, WhereToEvent } from '@/types';

import { PageHeader } from '@/components/ui/PageHeader';

import { MapPinIcon } from '@/components/icons/MapIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  CloseIcon, ExternalLinkIcon,
} from '@/components/icons/UiIcon';
import { useModal } from '@/components/ui/useModal';
import './whereto.css';

export function WhereToPage() {
  const { data: location } = useWhereToLocation();
  const saveLoc = useSaveLocation();
  const searchMut = useEventsSearch();

  const [results, setResults] = useState<WhereToEvent[]>([]);
  const [cityModal, setCityModal] = useState(false);
  const [embed, setEmbed] = useState<WhereToEvent | null>(null);
  const avoid = useRef<string[]>([]);

  // Перший вхід без міста — одразу пропонуємо обрати.
  useEffect(() => {
    if (location === null) setCityModal(true);
  }, [location]);

  // При наявній локації — підхоплюємо денний кеш.
  useEffect(() => {
    if (!location) return;
    const cached = readWhereToCache(location.city);
    if (cached) {
      setResults(cached);
      avoid.current = cached.map((e) => e.title);
    }
  }, [location]);

  const runSearch = (more: boolean) => {
    if (!location) {
      setCityModal(true);
      return;
    }
    if (!more) {
      const cached = readWhereToCache(location.city);
      if (cached) {
        setResults(cached);
        avoid.current = cached.map((e) => e.title);
        return;
      }
      avoid.current = [];
    }
    searchMut.mutate(
      { location, avoid: avoid.current },
      {
        onSuccess: (events) => {
          setResults(events);
          avoid.current = [...avoid.current, ...events.map((e) => e.title)];
          if (!more) writeWhereToCache(location.city, events);
        },
      },
    );
  };

  return (
    <section className="whereto">
      <PageHeader
        title="Куди піти"
        meta={location ? location.city : 'Концерти, вистави й місця у вашому місті'}
        action={location ? (
          <button type="button" className="page-head__tool" onClick={() => setCityModal(true)} aria-label={`Змінити місто, зараз ${location.city}`} title="Змінити місто">
            <MapPinIcon size={20} />
          </button>
        ) : undefined}
      />
      {location && results.length === 0 && (
        <button type="button" className="btn wt-search-btn" onClick={() => runSearch(false)} disabled={searchMut.isPending}>
          {searchMut.isPending ? 'Шукаю…' : 'Знайти події'}
        </button>
      )}

      <div className="wt-results">
        {searchMut.isPending ? (
          <div className="empty-block" role="status">
            <p className="empty-block__title">Клод шукає, куди піти</p>
            <p className="empty-block__hint">Події й цікаві місця на найближчі дні.</p>
          </div>
        ) : searchMut.isError ? (
          <div className="empty-block" role="alert">
            <p className="empty-block__title">Не вдалось знайти події</p>
            <p className="empty-block__hint">
              {searchMut.error instanceof Error ? searchMut.error.message : 'Спробуйте ще раз за хвилину.'}
            </p>
          </div>
        ) : results.length > 0 ? (
          <>
            {results.map((ev, i) => (
              <EventCard key={i} ev={ev} onOpen={() => setEmbed(ev)} />
            ))}
            <button type="button" className="btn btn-ghost wt-more-btn" onClick={() => runSearch(true)}>
              Ще варіанти
            </button>
          </>
        ) : (
          <EmptyState
            title={location ? 'Ще нічого не шукали' : 'Місто не обране'}
            /* Місто в підказці НЕ згадується, і це не забудькуватість.
               Перша редакція писала «у ${location.city}» і дала «у
               Вінниця» замість «у Вінниці»: «у» вимагає місцевого
               відмінка, а відмінювати довільну назву міста портал не
               вміє (Вінниця→Вінниці, Львів→Львові, Одеса→Одесі).
               Місто й так стоїть на кнопці просто над цим текстом. */
            hint={location
              ? 'Пошук збере концерти, вистави й цікаві місця на найближчі дні.'
              : 'Події шукаються по місту — оберіть його, і портал знайде, куди піти.'}
            action={location ? undefined : (
              <button type="button" className="btn" onClick={() => setCityModal(true)}>
                Обрати місто
              </button>
            )}
          />
        )}
      </div>

      {cityModal && (
        <CityModal
          current={location ?? null}
          onClose={() => setCityModal(false)}
          onSave={(loc) => saveLoc.mutate(loc, { onSuccess: () => setCityModal(false) })}
        />
      )}
      {embed && <EmbedModal ev={embed} onClose={() => setEmbed(null)} />}
    </section>
  );
}

function EventCard({ ev, onOpen }: { ev: WhereToEvent; onOpen: () => void }) {
  return (
    <article className="wt-card">
      <p className="wt-when">
        <span>{ev.when || (ev.kind === 'місце' ? 'Будь-коли' : 'Дату уточніть на сайті')}</span>
        {ev.price && <span className="wt-price">{ev.price}</span>}
      </p>
      <h2 className="wt-title">{ev.title}</h2>
      {ev.place && <p className="wt-meta">{ev.place}</p>}
      {ev.off_note && <p className="wt-offnote">{ev.off_note}</p>}
      {ev.description && <p className="wt-desc">{ev.description}</p>}
      {ev.url && (
        <button type="button" className="btn btn-ghost wt-open-btn" onClick={onOpen}>
          Відкрити сайт
        </button>
      )}
    </article>
  );
}

/**
 * Де ви зараз: одне поле, підказки з геокодера, область сама.
 *
 * Було два незалежні контроли: `<select>` із 27 областей і вільний
 * текст під ним. Ніщо їх не пов'язувало — «Львів» у «Вінницькій
 * області» зберігався без єдиного слова, — а область при першому вході
 * ще й стояла на `OBLASTS[0]`, тобто «Вінницька» виглядала відповіддю
 * пари, хоча її ніхто не давав.
 *
 * Тепер відповідь одна: пара пише місто, а область приїжджає з тим
 * самим геокодером OSM, який уже возить «Спогади» (ADR-0039). Поле
 * області лишилось — але нижче, підписане як те, що заповнюється саме,
 * і виправити його можна. Це не обережність заради обережності:
 * Nominatim — громадський сервіс, і день, коли він мовчить, не має
 * бути днем, коли місто задати неможливо.
 *
 * **Це підтвердження, а не автодоповнення, і так навмисно.** Перша
 * редакція показувала список із першої ж пари літер. Виміряно прямим
 * запитом до Nominatim: `featureType=settlement` шукає ЦІЛИМИ словами —
 * «Вінн» віддає порожньо, «Вінниця» віддає одне місто. Тобто список,
 * обіцяний як «пиши три літери й обирай», мовчав би рівно доти, доки
 * назва не набрана повністю, і виглядав би зламаним.
 *
 * Тому робота розділена так, як її насправді робить геокодер:
 *
 *  - один збіг, що дослівно збігається з набраним, — область
 *    підставляється мовчки, зайвого дотику немає;
 *  - кілька збігів — питаємо, і це не педантизм: «Львів» є в
 *    чотирьох областях, зокрема в Дніпропетровській і Миколаївській;
 *  - жодного — кажемо про це прямо, і поле області лишається під
 *    рукою.
 */
function CityModal({
  current,
  onClose,
  onSave,
}: {
  current: WhereToLocation | null;
  onClose: () => void;
  onSave: (loc: WhereToLocation) => void;
}) {
  const [region, setRegion] = useState(current?.region ?? '');
  const { overlayProps, sheetRef } = useModal({ onClose });
  const [city, setCity] = useState(current?.city ?? '');
  const [hints, setHints] = useState<UkraineCity[]>([]);
  const [asking, setAsking] = useState(false);
  /** Що сказав геокодер про набране: `null` — ще нічого не питали. */
  const [verdict, setVerdict] = useState<'exact' | 'none' | null>(null);
  /*
   * Підказки замовкають після вибору, і саме тому це окремий стан.
   *
   * Без нього тап по «Вінниця» ставив текст у поле, текст запускав
   * пошук, і список відкривався знову — просто над щойно обраним
   * містом. Пара обирала, а екран показував їй те саме питання.
   */
  const [picked, setPicked] = useState(current !== null);

  useEffect(() => {
    const text = city.trim();
    // Три літери — не кругле число: найкоротші назви міст України саме
    // такі («Бар»). Менше — і запит гарантовано порожній.
    if (picked || text.length < 3) {
      setHints([]);
      setVerdict(null);
      return;
    }
    let alive = true;
    setAsking(true);
    // 350 мс — та сама пауза, що й у пошуку місця спогаду: Nominatim
    // просить не частіше разу на секунду, і чергу тримає сам `geo.ts`.
    const timer = setTimeout(() => {
      geocodeCities(text)
        .then((found) => {
          if (!alive) return;
          const only = found.length === 1 ? found[0]! : null;
          if (only && only.city.toLowerCase() === text.toLowerCase()) {
            // Однозначно. Питати нема про що — область просто стає відома.
            if (only.region) setRegion(only.region);
            setHints([]);
            setVerdict('exact');
            return;
          }
          setHints(found);
          setVerdict(found.length === 0 ? 'none' : null);
        })
        .catch(() => {
          // Геокодер мовчить — не привід блокувати збереження: область
          // нижче лишається звичайним полем, як і була.
          if (alive) { setHints([]); setVerdict('none'); }
        })
        .finally(() => { if (alive) setAsking(false); });
    }, 350);
    return () => { alive = false; clearTimeout(timer); };
  }, [city, picked]);

  const pick = (one: UkraineCity) => {
    setCity(one.city);
    if (one.region) setRegion(one.region);
    setPicked(true);
    setHints([]);
  };

  const save = () => {
    const c = city.trim();
    if (!c) return;
    onSave({ region: region.trim(), city: c });
  };

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div ref={sheetRef} className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="wt-city-heading">
        <ModalClose onClose={onClose} />
        <h2 className="modal-title" id="wt-city-heading">Де ви зараз?</h2>
        <p className="modal-sub">Місто вирішує, де шукати події. Область підставиться сама.</p>

        <label className="form-field wt-city-field">
          <span>Місто</span>
          <input
            id="wt-city"
            name="city"
            type="text"
            autoComplete="off"
            value={city}
            onChange={(e) => { setCity(e.target.value); setPicked(false); setVerdict(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && city.trim()) save(); }}
            placeholder="Наприклад: Дніпро"
            autoFocus
          />
          {!picked && city.trim().length >= 3 && (
            <div className="wt-city-hints">
              {hints.length > 0 && (
                <>
                  <span className="wt-city-hint-note">Таких міст кілька — котре ваше?</span>
                  {hints.map((one) => (
                    <button
                      key={`${one.city}|${one.region}`}
                      type="button"
                      className="wt-city-hint"
                      onClick={() => pick(one)}
                    >
                      <b>{one.city}</b>
                      {one.region && <small>{one.region}</small>}
                    </button>
                  ))}
                </>
              )}
              {hints.length === 0 && (
                <span className="wt-city-hint-note">
                  {asking ? 'Звіряю з картою…'
                    : verdict === 'exact' ? `Знайшли: ${region || 'область невідома'}`
                    : verdict === 'none' ? 'Такого міста не знайшли — область можна обрати нижче.'
                    : ''}
                </span>
              )}
            </div>
          )}
        </label>

        <label className="form-field">
          <span>Область <small className="wt-city-auto">заповнюється сама</small></span>
          <select id="wt-region" name="region" value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">Не вказано</option>
            {OBLASTS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Скасувати
          </button>
          <button type="button" className="btn" onClick={save} disabled={!city.trim()}>
            Зберегти
          </button>
        </div>
      </div>
    </div>
  );
}

function EmbedModal({ ev, onClose }: { ev: WhereToEvent; onClose: () => void }) {
  const { overlayProps, sheetRef } = useModal({ onClose });
  return (
    <div className="modal-overlay wt-embed-overlay" {...overlayProps}>
      <div ref={sheetRef} className="wt-embed" role="dialog" aria-modal="true" aria-label={ev.title}>
        <div className="wt-embed-bar">
          <span className="wt-embed-title">{ev.title}</span>
          {ev.url && (
            <a className="wt-embed-ext" href={ev.url} target="_blank" rel="noopener noreferrer">
              У браузері <ExternalLinkIcon size={13} />
            </a>
          )}
          <button type="button" className="wt-embed-close" onClick={onClose} aria-label="Закрити">
            <CloseIcon size={16} />
          </button>
        </div>
        <p className="wt-embed-hint">
          Якщо нижче порожньо, сайт не дає показати себе тут. Відкрийте його «У браузері».
        </p>
        {ev.url && <iframe className="wt-embed-frame" src={ev.url} referrerPolicy="no-referrer" title={ev.title} />}
      </div>
    </div>
  );
}
