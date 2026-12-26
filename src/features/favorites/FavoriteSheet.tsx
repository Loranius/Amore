// ============================================================
// Одна категорія, обидві відповіді: тут їх читають поруч і дописують.
// ============================================================
import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { ModalClose } from '@/components/ui/ModalClose';
import { useModal } from '@/components/ui/useModal';
import { ukrainianGenitive } from '@/lib/ukrainianGenitive';
import type { Person } from '@/features/profile/profileModel';
import { FavoriteArt } from './FavoriteArt';
import { FAVORITE_MAX_LENGTH, favoriteChange, seasonOf, writtenByOther, type FavoriteKind, type FavoritesByPerson } from './favoritesModel';
import { useSaveFavorite } from './useFavorites';

export function FavoriteSheet({ kind, tone, pair, first, byPerson, onClose }: {
  kind: FavoriteKind;
  tone: string;
  pair: readonly Person[];
  /** Чию сторону видно на дошці: її поле перше. */
  first: number;
  byPerson: FavoritesByPerson;
  onClose: () => void;
}) {
  const { overlayProps, sheetRef } = useModal<HTMLFormElement>({ onClose });
  const save = useSaveFavorite();
  const people = [...pair].sort((a, b) => Number(b.id === first) - Number(a.id === first));
  const before = (id: number) => byPerson.get(id)?.get(kind.key)?.value ?? '';
  const [draft, setDraft] = useState<Record<number, string>>(() => Object.fromEntries(people.map((one) => [one.id, before(one.id)])));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    for (const one of people) {
      const change = favoriteChange(before(one.id) || null, draft[one.id] ?? '');
      if (change.type === 'none') continue;
      save.mutate({ userId: one.id, kind: kind.key, value: change.type === 'clear' ? null : change.value });
    }
    onClose();
  };

  return createPortal(
    <div className="modal-overlay" {...overlayProps}>
      <form className="modal-sheet fav-sheet" data-tone={tone} role="dialog" aria-modal="true" aria-label={kind.label} ref={sheetRef} onSubmit={submit}>
        <ModalClose onClose={onClose} />
        <div className="fav-sheet-head">
          <FavoriteArt kind={kind.key} season={seasonOf(before(first))} size={44} />
          <h2>{kind.label}</h2>
        </div>
        {people.map((one) => {
          const authorId = writtenByOther(byPerson.get(one.id)?.get(kind.key));
          const author = authorId === null ? null : pair.find((other) => other.id === authorId);
          return (
            <label key={one.id} className="form-field">
              <span>{one.displayName}</span>
              <input
                value={draft[one.id] ?? ''}
                onChange={(event) => setDraft((current) => ({ ...current, [one.id]: event.target.value }))}
                placeholder={kind.hint}
                maxLength={FAVORITE_MAX_LENGTH}
                autoComplete="off"
              />
              {author && <small>рукою {ukrainianGenitive(author.displayName)}</small>}
            </label>
          );
        })}
        <div className="modal-actions">
          <button type="submit" className="btn">Зберегти</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
