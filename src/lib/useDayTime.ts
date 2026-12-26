import { useSyncExternalStore } from 'react';
import { dayTimeOf, msToNextStep, type DayTime } from './dayPart';

let current: DayTime = dayTimeOf(new Date());
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function read(): DayTime {
  const next = dayTimeOf(new Date());
  if (next.part !== current.part || next.progress !== current.progress) current = next;
  return current;
}

function tick(): void {
  const before = current;
  if (read() !== before) for (const listener of listeners) listener();
  clearTimeout(timer);
  timer = setTimeout(tick, msToNextStep(new Date()) + 50);
}

/* Телефон спить разом із таймерами: повернулись у портал — звіряємо годинник. */
const onVisible = () => { if (document.visibilityState === 'visible') tick(); };

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) document.addEventListener('visibilitychange', onVisible);
  listeners.add(listener);
  tick();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/** Пора доби, що оновлюється сама, поки портал відкритий (ADR-0295). */
export const useDayTime = (): DayTime => useSyncExternalStore(subscribe, read, read);
