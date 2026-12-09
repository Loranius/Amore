// ============================================================
// «Улюблене» — улюблені речі кожного з пари, поруч (ADR-0264).
// ------------------------------------------------------------
// Мова модуля — ПОРІВНЯННЯ. Кожна категорія — одна картка з двома
// половинами: її і його. Так відповідь на «а що любить вона?» і «а ми
// любимо те саме?» читається одним поглядом, без перемикача людей.
//
//   • ПАРТНЕР ЛІВОРУЧ. Як у замірах: своє людина знає, сюди заходять за
//     чужим. Ліва половина — перше, куди падає око.
//   • РЕДАГУЄТЬСЯ НА МІСЦІ. Дотик до половини — поле просто в ній. Окремої
//     форми на п'ятнадцять полів немає: улюблене дописують по одному,
//     коли згадали, а не анкетою.
//   • ПИСАТИ МОЖУТЬ ОБОЄ ЗА ОБОХ — так просив власник. Тому під значенням,
//     вписаним не самою людиною, тихо стоїть, чиєю рукою.
//
// Режим — Operate (`amore-visual-direction`): успіх — «знайшов і
// прочитав» або «дописав за дві секунди».
// ============================================================
import { useMemo, useState, type KeyboardEvent } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { useCurrentUser } from '@/providers/AuthProvider';
import { usePeople } from '@/features/_shared/useUsers';
import { useWorldModule } from '@/features/world/useWorldModule';
import { ukrainianGenitive } from '@/lib/ukrainianGenitive';
import type { Person } from '@/features/profile/profileModel';
import {
  FAVORITE_KINDS,
  FAVORITE_MAX_LENGTH,
  favoriteChange,
  favoritesFilled,
  groupFavorites,
  writtenByOther,
  type FavoriteKind,
  type FavoritesByPerson,
} from './favoritesModel';
import { useFavorites, useSaveFavorite } from './useFavorites';
import './favorites.css';

export function FavoritesPage() {
  const worldVisible = useWorldModule();
  const people = usePeople();
  const me = useCurrentUser();
  const { data: rows = [], isPending } = useFavorites();
  const byPerson = useMemo(() => groupFavorites(rows), [rows]);

  // Партнер ліворуч, я праворуч. Поки список людей не приїхав — лише я.
  const pair = useMemo(() => {
    const partner = people.filter((one) => one.id !== me.id);
    const self = people.filter((one) => one.id === me.id);
    return [...partner, ...self].slice(0, 2);
  }, [people, me.id]);

  const total = FAVORITE_KINDS.length;

  return (
    <section className="fav-page world-module" data-world={worldVisible ? 'true' : undefined}>
      <PageHeader
        title="Улюблене"
        meta={
          isPending || pair.length === 0
            ? 'Дивлюсь…'
            : (
              <span className="fav-meta">
                {pair.map((one, index) => (
                  <span key={one.id}>
                    {index > 0 && ' · '}
                    {one.displayName} <b className="fav-count">{favoritesFilled(byPerson, one.id)}</b> із {total}
                  </span>
                ))}
              </span>
            )
        }
      />

      {pair.length > 0 && (
        <>
          <div className="fav-heads" aria-hidden="true">
            {pair.map((one) => (
              <span key={one.id} className="fav-head">{one.displayName}</span>
            ))}
          </div>

          {isPending ? (
            <div className="fav-loading" aria-hidden="true" />
          ) : (
            <ul className="fav-list">
              {FAVORITE_KINDS.map((kind) => (
                <FavoriteCard key={kind.key} kind={kind} pair={pair} byPerson={byPerson} people={people} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function FavoriteCard({
  kind,
  pair,
  byPerson,
  people,
}: {
  kind: FavoriteKind;
  pair: readonly Person[];
  byPerson: FavoritesByPerson;
  people: readonly Person[];
}) {
  return (
    <li className="fav-card">
      <h2 className="fav-kind">{kind.label}</h2>
      <div className="fav-halves">
        {pair.map((person) => (
          <FavoriteCell
            key={person.id}
            kind={kind}
            person={person}
            byPerson={byPerson}
            people={people}
          />
        ))}
      </div>
    </li>
  );
}

function FavoriteCell({
  kind,
  person,
  byPerson,
  people,
}: {
  kind: FavoriteKind;
  person: Person;
  byPerson: FavoritesByPerson;
  people: readonly Person[];
}) {
  const row = byPerson.get(person.id)?.get(kind.key);
  const value = row?.value ?? null;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const save = useSaveFavorite();

  const authorId = writtenByOther(row);
  const author = authorId === null ? null : people.find((one) => one.id === authorId);

  const open = () => {
    setDraft(value ?? '');
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    const change = favoriteChange(value, draft);
    if (change.type === 'none') return;
    save.mutate({
      userId: person.id,
      kind: kind.key,
      value: change.type === 'clear' ? null : change.value,
    });
  };

  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setEditing(false);
    }
  };

  const whose = `${kind.label} — ${person.displayName}`;

  if (editing) {
    return (
      <div className="fav-half fav-half--edit">
        <input
          className="fav-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={onKey}
          placeholder={kind.hint}
          maxLength={FAVORITE_MAX_LENGTH}
          aria-label={whose}
          enterKeyHint="done"
          autoComplete="off"
          // Поле з'являється рівно тому, що його торкнулись: фокус —
          // продовження того самого дотику, а не стрибок.
          autoFocus
        />
      </div>
    );
  }

  // Поки йде запис, показується вже нове значення: інакше половина на мить
  // поверталась би до старого й пара думала б, що не збереглось.
  const pending = save.isPending ? save.variables : undefined;
  const shown = pending ? pending.value : value;

  return (
    <button
      type="button"
      className={`fav-half${shown === null ? ' fav-half--empty' : ''}`}
      onClick={open}
      aria-label={shown === null ? `${whose}: додати` : `${whose}: ${shown}. Змінити`}
    >
      {shown === null ? (
        <span className="fav-add">додати</span>
      ) : (
        <span className="fav-value">{shown}</span>
      )}
      {shown !== null && author && !pending && (
        <span className="fav-author">рукою {ukrainianGenitive(author.displayName)}</span>
      )}
    </button>
  );
}
