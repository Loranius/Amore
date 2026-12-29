// ============================================================
// useMedia — дані вкладки «Вотчліст» (порт media.js даних)
// ------------------------------------------------------------
// Запит media_items за типом + мутації. Постер: HEIC-normalize +
// compress → Storage. Відгук — рядок `media_reviews` на людину
// (ADR-0229), а не колонка на ім'я: пара може бути будь-якою.
// ============================================================
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { invokeFn, supabase, publicUrl } from '@/lib/supabase';
import { qk } from '@/lib/queryKeys';
import { compress, normalize } from '@/lib/images';
import { useToast } from '@/providers/ToastProvider';
import { nextFinishedAt } from './mediaConstants';
import { useCurrentUser } from '@/providers/AuthProvider';
import type { MediaItem, MediaItemRow, MediaReviewRow, MediaType, MediaStatus, InsertRow, TmdbSearchResult } from '@/types';
import { couplePath } from '@/lib/couplePath';

const BUCKET = 'media-posters';

/** Годинник одним місцем — щоб мутації не розводили два різні «зараз». */
const nowIso = () => new Date().toISOString();

/** Приєднує відгуки до рядків; порядок відгуків — за людиною, стабільний. */
export function attachReviews(
  rows: readonly MediaItemRow[],
  reviews: readonly MediaReviewRow[],
): MediaItem[] {
  const byMedia = new Map<number, MediaReviewRow[]>();
  for (const r of reviews) byMedia.set(r.media_id, [...(byMedia.get(r.media_id) ?? []), r]);
  return rows.map((row) => ({
    ...row,
    reviews: (byMedia.get(row.id) ?? []).slice().sort((a, b) => a.user_id - b.user_id),
  }));
}

async function loadItems(type: MediaType): Promise<MediaItem[]> {
  const { data, error } = await supabase
    .from('media_items')
    .select('id,type,title,status,poster_url,created_by,created_at,finished_at')
    .eq('type', type);
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length === 0) return [];
  const { data: reviews, error: reviewError } = await supabase
    .from('media_reviews')
    .select('media_id,user_id,rating,comment,updated_at')
    .in('media_id', rows.map((r) => r.id));
  if (reviewError) throw reviewError;
  return attachReviews(rows, reviews ?? []);
}

/** Відгук конкретної людини на елемент, або null. */
export function reviewOf(item: MediaItem, userId: number): MediaReviewRow | null {
  return item.reviews.find((r) => r.user_id === userId) ?? null;
}

export function useMediaItems(type: MediaType) {
  return useQuery({ queryKey: qk.media(type), queryFn: () => loadItems(type) });
}

/** Постер: HEIC → JPEG → compress → Storage. Повертає public URL або null. */
async function uploadPoster(file: File, type: MediaType, itemId: number): Promise<string | null> {
  let normalized: File;
  try {
    normalized = await normalize(file);
  } catch (e) {
    console.error('uploadPoster HEIC error:', e);
    return null;
  }
  let blob: Blob = normalized;
  let ext = (normalized.name.split('.').pop() || 'jpg').toLowerCase();
  let contentType = normalized.type;
  try {
    const out = await compress(normalized, 900, 0.78);
    blob = out.blob;
    ext = out.ext;
    contentType = out.contentType;
  } catch (e) {
    console.warn('uploadPoster compress error:', e);
  }
  const path = await couplePath(`${type}-${itemId}-${Date.now()}.${ext}`);
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType,
  });
  if (error) {
    console.error('uploadPoster error:', error);
    return null;
  }
  return publicUrl(BUCKET, path);
}

/** Хто лишає відгук — id людини пари. */
export type ReviewWho = number;

export function useMediaMutations(type: MediaType) {
  const client = useQueryClient();
  const user = useCurrentUser();
  const toast = useToast();
  const invalidate = () => void client.invalidateQueries({ queryKey: qk.media(type) });

  // Додати вручну (+ опційний постер, який вантажиться після отримання id).
  const add = useMutation({
    mutationFn: async (v: { title: string; status: MediaStatus; file?: File | undefined }) => {
      const { data, error } = await supabase
        .from('media_items')
        .insert({
          type,
          title: v.title,
          status: v.status,
          created_by: user.id,
          finished_at: nextFinishedAt(v.status, null, nowIso),
        })
        .select('id')
        .single();
      if (error || !data) throw error ?? new Error('insert failed');
      if (v.file) {
        const url = await uploadPoster(v.file, type, data.id);
        if (url) await supabase.from('media_items').update({ poster_url: url }).eq('id', data.id);
      }
    },
    onSuccess: (_, v) => {
      invalidate();
      toast.show(`Додано: «${v.title}»`, 'success');
    },
    onError: () => toast.show('Не вдалось зберегти'),
  });

  // Додати з результату TMDB-пошуку (постер уже є).
  const addFromSearch = useMutation({
    mutationFn: async (v: { item: TmdbSearchResult; status: MediaStatus }) => {
      const row: InsertRow<'media_items'> = {
        type,
        title: v.item.title,
        status: v.status,
        poster_url: v.item.poster_url,
        created_by: user.id,
        finished_at: nextFinishedAt(v.status, null, nowIso),
      };
      const { data, error } = await supabase.from('media_items').insert(row).select('id').single();
      if (error || !data) throw error ?? new Error('insert failed');
      // Лише пошук сповіщає пару: свайпи й ручне додавання — ні. Без
      // `await`: фільм уже збережений, і підтвердження на екрані не чекає
      // на Telegram.
      if (type !== 'book') {
        void invokeFn('db-notify', { type: 'media_added', mediaId: data.id, overview: v.item.overview })
          .catch((e: unknown) => console.warn('[Media] db-notify error:', e));
      }
    },
    onSuccess: (_, v) => {
      invalidate();
      toast.show(`Додано: «${v.item.title}»`, 'success');
    },
    onError: () => toast.show('Помилка додавання'),
  });

  // Відгук обраної людини пари: порожній відгук — видалення рядка, а не
  // рядок із двома null, щоб «є відгук» означало одне й те саме скрізь.
  const saveReview = useMutation({
    mutationFn: async (v: {
      id: number;
      who: ReviewWho;
      rating: number | null;
      comment: string | null;
    }) => {
      const { error } =
        v.rating === null && v.comment === null
          ? await supabase.from('media_reviews').delete().eq('media_id', v.id).eq('user_id', v.who)
          : await supabase.from('media_reviews').upsert(
              {
                media_id: v.id,
                user_id: v.who,
                rating: v.rating,
                comment: v.comment,
                updated_at: nowIso(),
              },
              { onConflict: 'media_id,user_id' },
            );
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: () => toast.show('Помилка збереження'),
  });

  // Редагувати назву/статус (+ опційна заміна постера).
  const edit = useMutation({
    mutationFn: async (v: {
      id: number;
      title: string;
      status: MediaStatus;
      /** Дата, яка вже стоїть у рядку: без неї правка назви переписала б її. */
      finishedAt: string | null;
      file?: File | undefined;
    }) => {
      const patch: {
        title: string;
        status: MediaStatus;
        poster_url?: string;
        finished_at: string | null;
      } = {
        title: v.title,
        status: v.status,
        /*
         * Дата ставиться Й СКИДАЄТЬСЯ разом зі статусом. Скидання не
         * дрібниця: адаптер читає лише рядки в `done`, тож застаріла дата
         * на кинутому серіалі рушієві не завадила б — але колонка почала б
         * означати «колись була done», а не «закінчили тоді-то», і
         * наступний читач повірив би підпису.
         */
        finished_at: nextFinishedAt(v.status, v.finishedAt, nowIso),
      };
      if (v.file) {
        const url = await uploadPoster(v.file, type, v.id);
        if (url) patch.poster_url = url;
      }
      const { error } = await supabase.from('media_items').update(patch).eq('id', v.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: () => toast.show('Помилка збереження'),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from('media_items').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: () => toast.show('Помилка видалення'),
  });

  return { add, addFromSearch, saveReview, edit, remove };
}
