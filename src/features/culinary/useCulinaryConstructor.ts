// ============================================================
// useCulinaryConstructor — майстер конструктора страв (порт CUL_* стану)
// ------------------------------------------------------------
// Замінює глобальні culStep/culAnswers/culDish/culAvoid на React-стан.
// Крок → чипси (multi з лімітом / single) → invoke('culinary-ai').
// Результат валідується guard'ом isCulinaryDish; реальну причину
// помилки дістаємо з тіла відповіді функції (invokeFn повертає
// не-2xx тіло як типізований результат). Persist у localStorage,
// щоб згенерована страва пережила перезавантаження.
// ============================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { invokeFn } from '@/lib/supabase';
import { isCulinaryDish } from '@/lib/guards';
import { pickOne } from '@/lib/entropy';
import { CUL_STEPS } from './culinaryConstants';
import type { CulinaryDish, CulinaryAnswers, CulinaryPersistedState, CulinaryStepKey } from '@/types';

const LS_KEY = 'amore:culinary';

function loadPersisted(): CulinaryPersistedState | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as CulinaryPersistedState;
    return saved.dish && isCulinaryDish(saved.dish) ? saved : null;
  } catch {
    return null;
  }
}

export function useCulinaryConstructor() {
  const persisted = useRef(loadPersisted());

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<CulinaryAnswers>(persisted.current?.answers ?? {});
  const [dish, setDish] = useState<CulinaryDish | null>(persisted.current?.dish ?? null);
  // avoid — назви вже запропонованих страв (для «інший варіант»).
  const avoid = useRef<string[]>(persisted.current?.avoid ?? []);

  const persist = useCallback((next: CulinaryDish | null) => {
    try {
      const state: CulinaryPersistedState = { dish: next, answers, avoid: avoid.current };
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {
      /* quota / private mode — ignore */
    }
  }, [answers]);

  const current = CUL_STEPS[step]!;
  const chosen = answers[current.key] ?? [];
  const answered = (key: CulinaryStepKey) => (answers[key] ?? []).length > 0;
  const complete = CUL_STEPS.every((one) => answered(one.key));
  /** Наступний порожній пропуск після цього; заповнено все — −1. */
  const nextEmpty = (from: number) => {
    const order = CUL_STEPS.map((_, i) => (from + 1 + i) % CUL_STEPS.length);
    return order.find((i) => i !== from && !answered(CUL_STEPS[i]!.key)) ?? -1;
  };

  // Вибір чипа: multi (toggle з лімітом max) або single.
  const select = (option: string) => {
    const sel = answers[current.key] ?? [];
    const picked = !current.multi ? [option]
      : sel.includes(option) ? sel.filter((x) => x !== option)
        : sel.length < (current.max ?? 99) ? [...sel, option] : sel;
    setAnswers({ ...answers, [current.key]: picked });
    // Один варіант — одне рішення: речення саме веде до наступного пропуску.
    if (!current.multi) next();
  };

  const next = () => {
    const after = nextEmpty(step);
    if (after >= 0) setStep(after);
  };

  /** Порожні пропуски — навмання; вже обране лишається. */
  const fillRest = () => {
    const filled = { ...answers };
    for (const one of CUL_STEPS) {
      const option = pickOne(one.options);
      if ((filled[one.key] ?? []).length === 0 && option !== null) filled[one.key] = [option];
    }
    setAnswers(filled);
  };

  const generateMut = useMutation({
    mutationFn: async (): Promise<CulinaryDish> => {
      const data = await invokeFn('culinary-ai', { answers, avoid: avoid.current });
      if (!isCulinaryDish(data)) {
        // invokeFn повертає тіло функції навіть на помилці — дістаємо .error.
        const detail = (data as { error?: unknown }).error;
        throw new Error(typeof detail === 'string' ? detail : 'Не вдалося згенерувати страву');
      }
      return data;
    },
    onSuccess: (result) => {
      avoid.current = [...avoid.current, result.title];
      setDish(result);
      persist(result);
    },
  });

  const generate = useCallback(() => generateMut.mutate(), [generateMut]);

  const reset = useCallback(() => {
    setStep(0);
    setAnswers({});
    setDish(null);
    avoid.current = [];
    generateMut.reset();
    try {
      localStorage.removeItem(LS_KEY);
    } catch {
      /* ignore */
    }
  }, [generateMut]);

  // Статус екрана: результат → страва; інакше майстер (loading/error — з мутації).
  const status: 'wizard' | 'loading' | 'result' | 'error' = generateMut.isPending
    ? 'loading'
    : dish
      ? 'result'
      : generateMut.isError
        ? 'error'
        : 'wizard';

  // Тримаємо persist актуальним при зміні відповідей, якщо вже є страва.
  useEffect(() => {
    if (dish) persist(dish);
  }, [dish, persist]);

  return {
    steps: CUL_STEPS,
    step,
    current,
    chosen,
    answers,
    dish,
    complete,
    canNext: chosen.length > 0 && nextEmpty(step) >= 0,
    status,
    error: generateMut.error instanceof Error ? generateMut.error.message : null,
    select,
    next,
    goTo: setStep,
    fillRest,
    generate,
    reset,
  };
}
