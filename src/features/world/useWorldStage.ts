// ============================================================
// useWorldStage — світ знає, де стоїть пара (ADR-0297).
// ------------------------------------------------------------
// Полотно живе всю сесію (ADR-0020). На Головній кадри йдуть постійно; на
// березі — лише поки камера доїжджає, далі стоїть останній кадр; на решті
// сторінок світу не видно й кадрів немає: телефон не платить за сцену,
// якої ніхто не бачить (ADR-0279).
//
// Кореневі атрибути — бо шар світу й `.content` лежать поза сторінкою.
// `data-world-input` каже вмісту пропускати дотики до полотна.
// ============================================================
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { SHORE_ARRIVAL_MS, type WorldStage } from './worldStage';

interface Standing {
  stage: WorldStage;
  path: string;
}

const NOWHERE: Standing = { stage: 'ground', path: '' };
let standing = NOWHERE;
const listeners = new Set<() => void>();

function publish(next: Standing): void {
  standing = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => standing;
const useStanding = () => useSyncExternalStore(subscribe, read, () => NOWHERE);

/** Де зараз стоїть пара: герой, берег чи розділ. */
export function useWorldStageNow(): WorldStage {
  return useStanding().stage;
}

/** Ставить світ на місце. Кличе оболонка, одна на весь портал. */
export function useWorldStage(stage: WorldStage, path: string): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-world-stage', stage);
    if (stage === 'hero') root.setAttribute('data-world-input', 'artifact');
    else root.removeAttribute('data-world-input');
    publish({ stage, path });
  }, [stage, path]);
  useLayoutEffect(() => () => {
    document.documentElement.removeAttribute('data-world-stage');
    document.documentElement.removeAttribute('data-world-input');
    publish(NOWHERE);
  }, []);
}

/**
 * Чи малювати кадри полотну світу. `'never'` і `'demand'` не звільняють
 * контексту й не викидають сцени: повернення на Головну вмикає кадри тим
 * самим станом. `ready` — чи сцені вже є що показати: прямий вхід у розділ
 * мусить дочекатись героя, а не зупинитись на порожньому небі.
 */
export function useWorldFrameloop(ready = true): 'always' | 'demand' | 'never' {
  const { stage, path } = useStanding();
  const [arrivedAt, setArrivedAt] = useState<string | null>(null);
  useEffect(() => {
    if (stage !== 'shore' || !ready) {
      setArrivedAt(null);
      return undefined;
    }
    const timer = setTimeout(() => setArrivedAt(path), SHORE_ARRIVAL_MS);
    return () => clearTimeout(timer);
  }, [stage, path, ready]);

  if (stage === 'hero') return 'always';
  if (stage !== 'shore') return 'never';
  return arrivedAt === path ? 'demand' : 'always';
}
