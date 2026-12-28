// Що далі в темній кімнаті: спершу плівка кадр за кадром, тоді останній кадр —
// її власний, — і вже потім площа. Чисті функції від прогресу.
import { isClosed, type Stop } from './journey';
import type { Progress } from './save';

/** Її кадр у списку проявлених. */
export const OWN_FRAME = 'own-frame';

export type DarkroomStep =
  | { readonly kind: 'develop'; readonly id: string }
  | { readonly kind: 'own' }
  | { readonly kind: 'finale' };

/** null — ще не всі справи вечора закрито: проявляти нема чого. */
export function darkroomStep(stops: readonly Stop[], roll: readonly string[], progress: Progress): DarkroomStep | null {
  if (stops.some((stop) => !isClosed(stop, progress))) return null;
  const id = roll.find((frame) => !progress.developed.includes(frame));
  if (id !== undefined) return { kind: 'develop', id };
  if (!progress.developed.includes(OWN_FRAME) && !progress.later) return { kind: 'own' };
  return { kind: 'finale' };
}
