// ============================================================
// MediaPage — «Вотчліст» (порт media.js UI)
// ------------------------------------------------------------
// Вкладки типу, пошук TMDB (фільми/серіали), фільтри за статусом,
// середній рейтинг, сітка карток і згортна панель свайпу. Модалки:
// деталі, відгук, додати/редагувати, додати з пошуку.
// ============================================================
import { StoredImage } from '@/components/ui/StoredImage';
import { useMemo, useState } from 'react';
import { useConfirm } from '@/providers/ConfirmProvider';
import { TabBar } from '@/components/ui/TabBar';
import { STATUS_CONFIG, STATUS_ORDER, MEDIA_TYPES, TYPE_PLURAL } from './mediaConstants';
import { useMediaItems, useMediaMutations, type ReviewWho } from './useMedia';
import { useTmdbSearch } from './useTmdb';
import { FilmIcon } from '@/components/icons/NavIcon';
import { MediaCard } from './MediaCard';
import { MediaDetailModal } from './MediaDetailModal';
import { ReviewPanel } from './ReviewPanel';
import { PageHeader } from '@/components/ui/PageHeader';
import { CloseIcon, PlusIcon, StarIcon, SwapIcon } from '@/components/icons/UiIcon';
import { MediaFormModal, AddFromSearchModal } from './MediaModals';
import { SwipeDeck } from '@/features/swipe/SwipeDeck';
import type { MediaItem, MediaType, MediaStatus, TmdbSearchResult } from '@/types';
import './media.css';

type Filter = 'all' | MediaStatus;
type ReviewTarget = { item: MediaItem; who: ReviewWho };

export function MediaPage() {
  const [type, setType] = useState<MediaType>('movie');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [swipeOpen, setSwipeOpen] = useState(false);

  // Модальні стани.
  const [detail, setDetail] = useState<MediaItem | null>(null);
  const [review, setReview] = useState<ReviewTarget | null>(null);
  const [form, setForm] = useState<{ item: MediaItem | null } | null>(null);
  const [fromSearch, setFromSearch] = useState<TmdbSearchResult | null>(null);

  const { data: items = [], isPending } = useMediaItems(type);
  const { add, addFromSearch, saveReview, edit, remove } = useMediaMutations(type);
  const { data: searchResults = [], isFetching: searching } = useTmdbSearch(query, type);
  const confirmDialog = useConfirm();

  const switchType = (t: MediaType) => {
    setType(t);
    setFilter('all');
    setQuery('');
  };

  const avgRating = useMemo(() => {
    const all = items.flatMap((i) => i.reviews.map((r) => r.rating)).filter((r): r is number => r !== null);
    return all.length ? (all.reduce((a, b) => a + b, 0) / all.length).toFixed(1) : null;
  }, [items]);

  const counts = useMemo(() => {
    const c = { all: items.length } as Record<Filter, number>;
    for (const s of STATUS_ORDER) c[s] = items.filter((i) => i.status === s).length;
    return c;
  }, [items]);

  const shown = useMemo(() => {
    if (filter === 'all') {
      return [...items].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
    }
    return items.filter((i) => i.status === filter);
  }, [items, filter]);

  const onDelete = async (id: number) => {
    if (!(await confirmDialog('Видалити зі списку разом із відгуками?'))) return;
    remove.mutate(id);
    setDetail(null);
  };

  return (
    <section className="media">
      <PageHeader
        title="Вотчліст"
        meta={[
          `${counts.all} у списку`,
          avgRating ? `середня оцінка ${avgRating}` : null,
        ].filter(Boolean).join(', ')}
        action={(
          <button
            type="button"
            className="page-head__tool"
            onClick={() => setSwipeOpen((open) => !open)}
            aria-label={swipeOpen ? 'Повернутись до списку' : 'Обирати свайпом'}
            title={swipeOpen ? 'До списку' : 'Свайп'}
          >
            {swipeOpen ? <CloseIcon size={20} /> : <SwapIcon size={20} />}
          </button>
        )}
        add={{ label: 'Додати до списку', onClick: () => setForm({ item: null }) }}
      />

      {/* Свайп забирає екран: TMDB не смикаємо, доки він закритий. */}
      {swipeOpen ? <SwipeDeck enabled /> : (
      <>
      <TabBar<MediaType>
        value={type}
        onChange={switchType}
        items={MEDIA_TYPES.map((t) => ({ value: t, label: TYPE_PLURAL[t] }))}
      />

      {/* Для книжок TMDB не працює, тож поля немає. */}
      {type !== 'book' && (
        <div className="media-search-wrap">
          <input
            id="media-search"
            name="search"
            type="search"
            aria-label="Пошук фільму чи серіалу"
            className="media-search-inp"
            placeholder="Знайти фільм чи серіал"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.trim() && (
            <div className="media-search-results">
              {searching ? (
                <p className="media-search-empty">Пошук…</p>
              ) : searchResults.length === 0 ? (
                <p className="media-search-empty">Нічого не знайдено</p>
              ) : (
                searchResults.map((r) => (
                  <div key={r.tmdb_id} className="media-search-card">
                    {r.poster_url ? (
                      <StoredImage className="media-search-poster" src={r.poster_url} alt="" loading="lazy" />
                    ) : (
                      <div className="media-search-poster-empty" aria-hidden="true"><FilmIcon size={20} /></div>
                    )}
                    <div className="media-search-info">
                      <div className="media-search-title">{r.title}</div>
                      <div className="media-search-meta">
                        {r.year && <span>{r.year}</span>}
                        {r.rating && <span><StarIcon size={12} /> {r.rating}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="media-search-add-btn"
                      onClick={() => setFromSearch(r)}
                      aria-label={`Додати «${r.title}»`}
                    >
                      <PlusIcon size={20} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {items.length > 0 && (
        <div className="chip-row" role="group" aria-label="Статус">
          {(['all', ...STATUS_ORDER] as Filter[]).filter((f) => f === 'all' || counts[f] > 0).map((f) => (
            <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === 'all' ? 'Усі' : STATUS_CONFIG[type][f]}
              <b>{counts[f]}</b>
            </button>
          ))}
        </div>
      )}

      {isPending ? (
        <p className="media-empty" role="status">Завантаження…</p>
      ) : shown.length === 0 ? (
        <p className="media-empty">
          {type === 'book' ? 'Додайте книгу, яку хочете прочитати.' : 'Знайдіть щось у пошуку або погортайте добірку свайпом.'}
        </p>
      ) : (
        <div className="media-grid">
          {shown.map((item) => <MediaCard key={item.id} item={item} onOpen={setDetail} />)}
        </div>
      )}
      </>
      )}

      {/* Модалки */}
      {detail && (
        <MediaDetailModal
          item={detail}
          onClose={() => setDetail(null)}
          onDelete={(id) => void onDelete(id)}
          onEdit={(it) => {
            setDetail(null);
            setForm({ item: it });
          }}
          onReview={(it, who) => {
            setDetail(null);
            setReview({ item: it, who });
          }}
        />
      )}
      {review && (
        <ReviewPanel
          item={review.item}
          preselect={review.who}
          onClose={() => setReview(null)}
          onSave={(v) => saveReview.mutate(v)}
        />
      )}
      {form && (
        <MediaFormModal
          type={type}
          item={form.item}
          onClose={() => setForm(null)}
          onAdd={(v) => add.mutate(v)}
          onEdit={(v) => edit.mutate(v)}
        />
      )}
      {fromSearch && (
        <AddFromSearchModal
          type={type}
          item={fromSearch}
          onClose={() => setFromSearch(null)}
          // Список результатів згортається разом із модалкою: відкритий, він
          // виглядав як незакрите вікно й провокував додати ще раз.
          onAdd={(v) => {
            setQuery('');
            addFromSearch.mutate(v);
          }}
        />
      )}
    </section>
  );
}
