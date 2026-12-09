// ============================================================
// «Улюблене» — читання й запис (ADR-0264).
// ------------------------------------------------------------
// Один запит на всю пару: сторінка показує обох поруч, і двох запитів
// по людині тут не треба. Хто вписав, ставить база тригером.
// ============================================================
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { qk } from '@/lib/queryKeys';
import { useToast } from '@/providers/ToastProvider';
import type { UserFavoriteRow } from '@/types';

export function useFavorites() {
  return useQuery({
    queryKey: qk.favorites(),
    queryFn: async (): Promise<UserFavoriteRow[]> => {
      const { data, error } = await supabase
        .from('user_favorites')
        .select('user_id, kind, value, updated_by, updated_at')
        .order('user_id', { ascending: true })
        .order('kind', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface FavoriteWrite {
  userId: number;
  kind: string;
  /** `null` — стерти. */
  value: string | null;
}

export function useSaveFavorite() {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async ({ userId, kind, value }: FavoriteWrite): Promise<void> => {
      if (value === null) {
        const { error } = await supabase
          .from('user_favorites')
          .delete()
          .eq('user_id', userId)
          .eq('kind', kind);
        if (error) throw error;
        return;
      }
      const { error } = await supabase
        .from('user_favorites')
        .upsert({ user_id: userId, kind, value }, { onConflict: 'user_id,kind' });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: qk.favorites() }),
    // Помилка вголос: поле вже закрилось, і без тосту пара вирішила б,
    // що збереглось.
    onError: () => toast.show('Не вдалося зберегти улюблене'),
  });
}
