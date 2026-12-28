import { describe, expect, it } from 'vitest';
import { darkroomStep, OWN_FRAME } from './darkroom';
import { EMPTY_PROGRESS, type Progress } from './save';

const STOPS = [{ id: 'a', stage: 3 as const, targets: ['a1', 'a2'], points: [] }];
const ROLL = ['r1', 'r2'];
const after = (change: Partial<Progress>): Progress => ({ ...EMPTY_PROGRESS, memories: ['a1', 'a2'], ...change });
const step = (progress: Progress) => darkroomStep(STOPS, ROLL, progress);

describe('порядок у темній кімнаті', () => {
  it('поки справу не закрито, проявляти нема чого', () => {
    expect(step(after({ memories: ['a1'] }))).toBeNull();
  });

  it('кадр за кадром, тоді її кадр, тоді площа', () => {
    expect(step(after({}))).toEqual({ kind: 'develop', id: 'r1' });
    expect(step(after({ developed: ['r1'] }))).toEqual({ kind: 'develop', id: 'r2' });
    expect(step(after({ developed: ROLL }))).toEqual({ kind: 'own' });
    expect(step(after({ developed: [...ROLL, OWN_FRAME] }))).toEqual({ kind: 'finale' });
  });

  it('її кадр можна відкласти: фінал від цього не зачиняється', () => {
    expect(step(after({ developed: ROLL, later: true }))).toEqual({ kind: 'finale' });
  });
});
