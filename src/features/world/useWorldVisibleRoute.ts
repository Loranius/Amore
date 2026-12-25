// ============================================================
// useWorldVisibleRoute — маршрут, на якому видно артефакт.
// ------------------------------------------------------------
// Такий маршрут один — Головна (рішення власника, ADR-0279). Полотно живе
// всю сесію (ADR-0020), але кадри йому малюють лише тут: на решті сторінок
// його не видно, а телефон платив би за сцену, якої ніхто не бачить.
//
// Кореневі атрибути — бо шар світу й `.content` лежать поза сторінкою.
// `data-world-input` каже вмісту пропускати дотики до полотна.
// ============================================================
import { useEffect, useSyncExternalStore } from 'react';

let visibleRoutes = 0;
const listeners = new Set<() => void>();

function change(delta: 1 | -1): void {
  visibleRoutes += delta;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWorldVisibleRoute(): void {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-portal-scene', 'true');
    root.setAttribute('data-world-input', 'artifact');
    change(1);
    return () => {
      root.removeAttribute('data-portal-scene');
      root.removeAttribute('data-world-input');
      change(-1);
    };
  }, []);
}

/**
 * Чи малювати кадри полотну світу. `'never'` не звільняє контексту й не
 * викидає сцени — повернення на Головну вмикає кадри тим самим станом.
 */
export function useWorldFrameloop(): 'always' | 'never' {
  const visible = useSyncExternalStore(subscribe, () => visibleRoutes > 0, () => false);
  return visible ? 'always' : 'never';
}
