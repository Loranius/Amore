// ============================================================
// Розділи зі ШІ: кому відкрито (ADR-0301).
// ------------------------------------------------------------
// Відповідь дає база (`couple_ai_access`): та сама позначка пари, за якою
// відмовляють edge-функції. Номера пари тут нема навмисно — відкрити розділ
// новій парі означає змінити позначку, а не код.
// ============================================================
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { qk } from '@/lib/queryKeys';

/** Що показати на місці закритого розділу. */
export const AI_SECTIONS = {
  '/culinary': { title: 'Кулінарія', promise: 'Тут портал придумуватиме страви під ваш смак.' },
  '/whereto': { title: 'Куди піти', promise: 'Тут портал шукатиме концерти, вистави й цікаві місця у вашому місті.' },
} as const;

export type AiSectionPath = keyof typeof AI_SECTIONS;

export function isAiSection(path: string): path is AiSectionPath {
  return Object.hasOwn(AI_SECTIONS, path);
}

/**
 * `isClosed` — лише на пряме «ні» бази. Збій запиту розділу не замикає: свою
 * пару він не зупинить, а чужій однаково відмовить сервер.
 */
export function useAiAccess(): { isClosed: boolean; isPending: boolean } {
  const query = useQuery({
    queryKey: qk.aiAccess(),
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.rpc('couple_ai_access');
      if (error) throw error;
      return data === true;
    },
  });
  return { isClosed: query.data === false, isPending: query.isPending };
}
