import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { qk } from '@/lib/queryKeys';
import type { NewMemoryDetails } from './homeNews';

/**
 * Хто приніс нові фото і з якого вони спогаду.
 *
 * Окремим запитом, а не полем у подіях рушія: подія мусить лишатись рівно
 * тим, з чого росте артефакт. Поки відповіді немає (чи сталась помилка),
 * заголовок уже стоїть — бракує лише рядка під ним.
 */
export function useNewMemoryDetails(ids: readonly number[]): NewMemoryDetails | null {
  const { data } = useQuery({
    queryKey: [...qk.memories(), 'news', ...ids],
    enabled: ids.length > 0,
    staleTime: Infinity,
    queryFn: async (): Promise<NewMemoryDetails | null> => {
      const { data: rows, error } = await supabase
        .from('memories').select('uploaded_by, moment_id, memory_date')
        .in('id', ids.slice(0, 200)).order('created_at', { ascending: false });
      if (error) throw error;
      const newest = rows?.[0];
      if (!newest) return null;
      const authorIds = [...new Set(rows.map((row) => row.uploaded_by).filter((id): id is number => id !== null))];
      if (newest.moment_id === null) return { authorIds, title: null, date: newest.memory_date, to: '/memories' };
      const moment = await supabase
        .from('memory_moments').select('title').eq('id', newest.moment_id).maybeSingle();
      if (moment.error) throw moment.error;
      return {
        authorIds,
        title: moment.data?.title || null,
        date: newest.memory_date,
        to: `/memories/${newest.moment_id}`,
      };
    },
  });
  return data ?? null;
}
