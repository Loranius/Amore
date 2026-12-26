// ============================================================
// «Улюблене» — портрет однієї людини, що перевертається (ADR-0288).
// ------------------------------------------------------------
// Власник, 2026-12-26: «треба зробити більш виразнішим, бо важко
// орієнтуватись де що». До цього було п'ятнадцять однакових рядків на
// волосинах у два стовпці: знайти щось можна було лише читаючи.
//
//   • ОДНА ЛЮДИНА ЗА РАЗ, але плитка стоїть на тому самому місці для
//     обох: дотик до імені (чи помах убік) перевертає дошку хвилею, і
//     порівняння — це те, що змінилось під тим самим малюнком.
//   • ЧОТИРИ ГРУПИ, ЧОТИРИ ТОНИ й великий малюнок: плитку впізнають,
//     не читаючи. Плитка кольору пофарбована самим кольором.
//   • ПАРТНЕР ПЕРШИЙ: своє людина знає, сюди заходять по чуже.
//   • Невідоме про обох — тихі кнопки під групою, а не порожні плитки.
//
// Писати можуть обоє за обох (ADR-0264) — у аркуші, де відповіді поруч.
// ============================================================
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { PlusIcon } from '@/components/icons/UiIcon';
import { useCurrentUser } from '@/providers/AuthProvider';
import { usePeople } from '@/features/_shared/useUsers';
import type { Person } from '@/features/profile/profileModel';
import { FavoriteArt } from './FavoriteArt';
import { FavoriteSheet } from './FavoriteSheet';
import {
  FAVORITE_KINDS,
  favoriteBoard,
  favoriteMatch,
  favoritesFilled,
  groupFavorites,
  inkOn,
  namedColor,
  seasonOf,
  type FavoriteKind,
  type FavoritesByPerson,
} from './favoritesModel';
import { useFavorites } from './useFavorites';
import './favorites.css';

/** Помах убік: далі за це й помітно пологіший за вертикаль. */
const SWIPE_PX = 48;

export function FavoritesPage() {
  const people = usePeople();
  const me = useCurrentUser();
  const { data: rows = [], isPending } = useFavorites();
  const byPerson = useMemo(() => groupFavorites(rows), [rows]);

  const pair = useMemo(() => {
    const partner = people.filter((one) => one.id !== me.id);
    const self = people.filter((one) => one.id === me.id);
    return [...partner, ...self].slice(0, 2);
  }, [people, me.id]);
  const ids = useMemo(() => pair.map((one) => one.id), [pair]);

  const [side, setSide] = useState(0);
  const shown = Math.min(side, Math.max(0, pair.length - 1));
  const [opened, setOpened] = useState<{ kind: FavoriteKind; tone: string } | null>(null);
  const board = useMemo(() => favoriteBoard(byPerson, ids), [byPerson, ids]);

  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const onPointerDown = (event: ReactPointerEvent) => {
    swiped.current = false;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const onPointerMove = (event: ReactPointerEvent) => {
    const from = swipe.current;
    if (from?.id !== event.pointerId) return;
    const dx = event.clientX - from.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(event.clientY - from.y) * 1.5) return;
    swipe.current = null;
    swiped.current = true;
    setSide(dx < 0 ? 1 : 0);
  };
  const endSwipe = () => { swipe.current = null; };

  const onTabKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = event.key === 'ArrowRight' ? Math.min(1, pair.length - 1) : 0;
    setSide(next);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  let order = 0;

  return (
    <section className="fav-page">
      <PageHeader title="Улюблене" />

      {pair.length > 0 && (
        <div className="fav-people" role="tablist" aria-label="Чиє улюблене" onKeyDown={onTabKey}>
          {pair.map((one, index) => (
            <button
              key={one.id}
              type="button"
              role="tab"
              id={`fav-tab-${one.id}`}
              aria-controls="fav-board"
              aria-selected={index === shown}
              tabIndex={index === shown ? 0 : -1}
              onClick={() => setSide(index)}
            >
              <b>{one.displayName}</b>
              <span>{isPending ? ' ' : `${favoritesFilled(byPerson, one.id)} з ${FAVORITE_KINDS.length}`}</span>
            </button>
          ))}
        </div>
      )}

      {pair.length > 0 && !isPending && (
        <div
          className="fav-board"
          id="fav-board"
          role="tabpanel"
          aria-labelledby={`fav-tab-${pair[shown]!.id}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endSwipe}
          onPointerCancel={endSwipe}
          onClickCapture={(event) => {
            if (!swiped.current) return;
            swiped.current = false;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          {board.map((group) => (
            <section key={group.key} className="fav-group" data-tone={group.key} aria-label={group.label}>
              <h2 className="section-title">{group.label}</h2>
              {group.tiles.length > 0 && (
                <ul className="fav-tiles">
                  {group.tiles.map((kind) => (
                    <li key={kind.key}>
                      <FavoriteTile
                        kind={kind}
                        pair={pair}
                        side={shown}
                        order={order++}
                        byPerson={byPerson}
                        match={favoriteMatch(byPerson, ids, kind.key)}
                        onOpen={() => setOpened({ kind, tone: group.key })}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {group.unknown.length > 0 && (
                <div className="fav-unknown">
                  {group.unknown.map((kind) => (
                    <button key={kind.key} type="button" onClick={() => setOpened({ kind, tone: group.key })} aria-label={`Дописати: ${kind.label}`}>
                      <PlusIcon size={16} />{kind.label}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {opened && (
        <FavoriteSheet
          kind={opened.kind}
          tone={opened.tone}
          pair={pair}
          first={pair[shown]!.id}
          byPerson={byPerson}
          onClose={() => setOpened(null)}
        />
      )}
    </section>
  );
}

function FavoriteTile({ kind, pair, side, order, byPerson, match, onOpen }: {
  kind: FavoriteKind;
  pair: readonly Person[];
  side: number;
  /** Черга в хвилі перевертання. */
  order: number;
  byPerson: FavoritesByPerson;
  match: boolean;
  onOpen: () => void;
}) {
  const person = pair[side]!;
  const value = byPerson.get(person.id)?.get(kind.key)?.value;
  return (
    <button
      type="button"
      className="fav-tile"
      data-side={side}
      style={{ '--wave': `${Math.min(order, 9) * 34}ms` } as CSSProperties}
      aria-label={`${kind.label}, ${person.displayName}: ${value ?? 'ще не знаємо'}${match ? '. У вас однаково' : ''}. Змінити`}
      onClick={onOpen}
    >
      {pair.map((one, index) => (
        <TileFace key={one.id} kind={kind} value={byPerson.get(one.id)?.get(kind.key)?.value ?? null} back={index === 1} match={match} />
      ))}
    </button>
  );
}

function TileFace({ kind, value, back, match }: { kind: FavoriteKind; value: string | null; back: boolean; match: boolean }) {
  const paint = kind.key === 'color' && value ? namedColor(value) : null;
  return (
    <span
      className="fav-face"
      data-back={back || undefined}
      data-empty={value === null || undefined}
      data-long={value !== null && (value.length > 22 || value.split(/[\s-]+/).some((word) => word.length > 11)) || undefined}
      style={paint ? { '--face': paint, '--tone': inkOn(paint), '--ink': inkOn(paint), '--soft': inkOn(paint) } as CSSProperties : undefined}
      aria-hidden="true"
    >
      <span className="fav-face-top">
        <FavoriteArt kind={kind.key} season={value ? seasonOf(value) : null} size={46} />
        {match && <i>в обох</i>}
      </span>
      <span className="fav-face-kind">{kind.label}</span>
      <b>{value ?? 'ще не знаємо'}</b>
    </span>
  );
}
