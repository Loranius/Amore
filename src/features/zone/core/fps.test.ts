import { expect, it } from 'vitest';
import { createFps, rewarmFps, sampleFps, type FpsState } from './fps';

const run = (state: FpsState, frameMs: number, seconds: number) => {
  let next = state;
  for (let spent = 0; spent < seconds * 1000; spent += frameMs) next = sampleFps(next, frameMs);
  return next;
};

it('показує теперішні кадри й пам\'ятає найгіршу секунду', () => {
  const smooth = run(createFps(), 1000 / 90, 5);
  expect(smooth.now).toBe(90);
  expect(smooth.lowest).toBe(90);
  const after = run(run(smooth, 25, 3), 1000 / 90, 5);
  expect(after.now).toBe(90);
  expect(after.lowest).toBe(40);
});

it('один довгий ривок теж видно', () => {
  const state = run(sampleFps(run(createFps(), 10, 4), 600), 10, 3);
  expect(state.now).toBe(100);
  expect(state.lowest).toBeLessThan(60);
});

it('збірка сцени в найменше не йде, а попереднє найменше переїзд не стирає', () => {
  expect(run(sampleFps(createFps(), 1500), 10, 3).lowest).toBe(100);
  const moved = sampleFps(rewarmFps(run(createFps(), 20, 4)), 1500);
  expect(run(moved, 10, 3)).toMatchObject({ now: 100, lowest: 50 });
});
