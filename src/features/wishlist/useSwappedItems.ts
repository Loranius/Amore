import { useEffect, useRef, useState } from 'react';

/** Скільки триває згасання старого сузір'я перед появою нового. */
const SWAP_MS = 170;

/**
 * Перехід між наборами бажань: старі кулі згасають, аж тоді з'являються нові.
 * Правка того самого бажання проходить одразу, бо набір той самий.
 */
export function useSwappedItems<T extends { id: number }>(items: T[], instant: boolean): {
  shown: T[];
  phase: 'in' | 'out';
} {
  const signature = items.map((item) => item.id).join(',');
  const [state, setState] = useState({ items, signature, phase: 'in' as 'in' | 'out' });
  const latest = useRef(items);
  latest.current = items;

  useEffect(() => {
    if (state.signature === signature) {
      if (state.items !== items) setState((current) => ({ ...current, items, phase: 'in' }));
      return;
    }
    if (instant) {
      setState({ items, signature, phase: 'in' });
      return;
    }
    setState((current) => (current.phase === 'out' ? current : { ...current, phase: 'out' }));
    const timer = window.setTimeout(() => {
      setState({ items: latest.current, signature, phase: 'in' });
    }, SWAP_MS);
    return () => { window.clearTimeout(timer); };
  }, [signature, items, instant, state.signature, state.items]);

  return { shown: state.items, phase: state.phase };
}
