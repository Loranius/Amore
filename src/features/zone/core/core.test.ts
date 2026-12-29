import { describe, expect, it } from 'vitest';
import { frameTarget, readDosimeter } from './dosimeter';
import { nextHint } from './hints';
import { aim, aimAhead, coast, createLook, drag, glance, PITCH_MAX, PITCH_MIN, shortestAngle } from './look';
import { HALF_PACE } from './pace';
import { createQuality, LEVELS, sampleFrame, type QualityState } from './quality';
import { createRng } from './rng';
import { EMPTY_PROGRESS, loadProgress, parseProgress, saveProgress, type Progress } from './save';

const eye = { x: 0, y: 1.65, z: 0 };

describe('погляд', () => {
  it('найкоротший кут переходить через ±180°', () => {
    expect(shortestAngle(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
    expect(shortestAngle(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
    expect(shortestAngle(0, Math.PI * 4 + 0.1)).toBeCloseTo(0.1);
  });

  it('нахил не перекидається через голову', () => {
    expect(drag(createLook(), 0, 9000, 0.016, 0.01).pitch).toBe(PITCH_MAX);
    expect(drag(createLook(), 0, -9000, 0.016, 0.01).pitch).toBe(PITCH_MIN);
  });

  it('інерція однакова на 60 і на 30 кадрах', () => {
    const start = { ...createLook(), yawVelocity: 2 };
    let fast = start;
    let slow = start;
    for (let i = 0; i < 60; i += 1) fast = coast(fast, 1 / 60);
    for (let i = 0; i < 30; i += 1) slow = coast(slow, 1 / 30);
    expect(fast.yaw).toBeCloseTo(slow.yaw, 2);
  });

  it('погляд, що пливе сам, доїжджає найкоротшим боком і зупиняється', () => {
    const to = createLook(-3, -0.3);
    let look = createLook(3, 0.2);
    let steps = 0;
    for (; look !== to && steps < 600; steps += 1) {
      const before = Math.abs(shortestAngle(look.yaw, to.yaw));
      look = glance(look, to, 1 / 60);
      expect(Math.abs(shortestAngle(look.yaw, to.yaw))).toBeLessThanOrEqual(before);
    }
    expect(look).toBe(to);
    expect(steps / 60).toBeLessThan(3);
  });

  it('прицілювання дивиться туди, де ціль', () => {
    expect(aim(eye, { x: 0, y: 1.65, z: -10 }).yaw).toBeCloseTo(0);
    expect(aim(eye, { x: -10, y: 1.65, z: 0 }).yaw).toBeCloseTo(Math.PI / 2);
    expect(aim(eye, { x: 0, y: 11.65, z: -10 }).pitch).toBeCloseTo(Math.PI / 4);
  });

  it('погляд на дорогу: далеко — трохи вгору, за три метри — так, щоб кільце було вище за кнопки', () => {
    expect(aimAhead(eye, { x: 0, y: 1.65, z: -20 }).pitch).toBeCloseTo(Math.atan2(1.2, 20));
    for (const z of [-2, -3, -5, -8, -20]) {
      const { pitch } = aimAhead(eye, { x: 0, y: 1.65, z });
      expect(pitch - aim(eye, { x: 0, y: 0, z }).pitch, `${z}`).toBeLessThan(0.36);
    }
  });
});

describe('дозиметр', () => {
  const wheel = { x: 0, y: 10, z: -30 };

  it('стрілка показує праворуч, коли ціль праворуч', () => {
    const reading = readDosimeter(createLook(0), eye, { x: 20, y: 1.65, z: -5 }, 30);
    expect(reading.needle).toBeGreaterThan(0);
    expect(reading.edge).toBe('right');
  });

  it('сильнішає і від повороту до цілі, і від наближення', () => {
    const away = readDosimeter(createLook(2.5), eye, wheel, 30);
    const facing = readDosimeter(createLook(0), eye, wheel, 30);
    const farther = readDosimeter(createLook(0), { ...eye, z: 30 }, wheel, 30);
    expect(facing.strength).toBeGreaterThan(away.strength);
    expect(facing.strength).toBeGreaterThan(farther.strength);
    expect(facing.ticksPerSecond).toBeGreaterThan(farther.ticksPerSecond);
    expect(facing.edge).toBeNull();
  });

  it('кадр: влучила, далеко, не туди', () => {
    const at = aim(eye, wheel);
    const look = createLook(at.yaw, at.pitch);
    expect(frameTarget(look, eye, wheel, 35, 0.25, 0.3)).toBe('locked');
    expect(frameTarget(look, { ...eye, z: 30 }, wheel, 35, 0.25, 0.3)).toBe('far');
    expect(frameTarget(createLook(1), eye, wheel, 35, 0.25, 0.3)).toBe('off');
    // Край рамки — ще не кадр: знахідку на відбитку зрізало б.
    expect(frameTarget(createLook(at.yaw, at.pitch + 0.22), eye, wheel, 35, 0.25, 0.3)).toBe('off');
    expect(frameTarget(createLook(at.yaw + 0.1, at.pitch), eye, wheel, 35, 0.25, 0.3)).toBe('locked');
  });
});

function run(state: QualityState, seconds: number, ms: (level: number) => number): QualityState {
  let next = state;
  for (let spent = 0; spent < seconds * 1000; ) {
    const frame = ms(next.level);
    next = sampleFrame(next, frame);
    spent += frame;
  }
  return next;
}

describe('якість під FPS', () => {
  it('на 60 кадрах не чіпає нічого', () => {
    expect(run(createQuality(), 30, () => 16.7).level).toBe(0);
  });

  it('спускається, доки не встигає, і там лишається', () => {
    const cost = [26, 22, 17, 14, 12];
    const settled = run(createQuality(), 30, (level) => Math.max(16.7, cost[level] ?? 16.7));
    expect(settled.level).toBe(2);
  });

  it('енергоощадження на 30 кадрах не мутить картинку: якість повертається', () => {
    const saver = run(createQuality(), 30, () => 33.4);
    expect(saver.level).toBe(0);
    expect(saver.settled).toBe(true);
  });

  it('екран на 60 Гц ховає перші сходинки: спускаємось далі, поки не допоможе', () => {
    const cost = [30, 26, 22, 14, 12];
    const settled = run(createQuality(), 30, (level) => (cost[level]! > 16.7 ? 33.4 : 16.7));
    expect(settled.level).toBe(3);
  });

  it('важче місце далі дорогою не повертає найвищу якість', () => {
    const light = run(createQuality(), 20, (level) => [22, 19, 16, 15, 14][level]!);
    expect(light.level).toBe(2);
    expect(run(light, 30, (level) => [60, 50, 40, 32, 28][level]!).level).toBe(4);
    expect(run(light, 30, () => 33.4).level).toBe(2);
  });

  it('телефон одразу на половинному ритмі: 30 — це повна швидкість', () => {
    const steady = run(createQuality(0, false, HALF_PACE), 30, () => 33.4);
    expect([steady.level, steady.settled]).toEqual([0, false]);
    expect(run(createQuality(0, false, HALF_PACE), 30, (level) => (level < 1 ? 50 : 33.4)).level).toBe(1);
  });

  it('згорнута вкладка — не повільна графіка', () => {
    expect(sampleFrame(createQuality(), 9000)).toEqual(createQuality());
  });

  it('щільність ніколи не вища за 2', () => {
    for (const level of LEVELS) expect(level.pixelRatio).toBeLessThanOrEqual(2);
  });
});

describe('збереження', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
  };

  it('переживає перезавантаження', () => {
    const store = memory();
    const progress: Progress = { version: 1, met: true, place: 'lis', briefed: ['lis'], point: 'near', memories: ['square-1'], finds: ['trace'], secrets: ['dyt-van'], solved: ['lock'], developed: ['roll-1'], later: true, letter: false, sound: false };
    expect(saveProgress(store, progress)).toBe(true);
    expect(loadProgress(store)).toEqual(progress);
  });

  it('зіпсований запис — початок гри, а не падіння', () => {
    for (const raw of ['', '{', 'null', '[]', '{"version":9}', '7']) {
      expect(parseProgress(raw)).toEqual(EMPTY_PROGRESS);
    }
    expect(parseProgress('{"version":1,"memories":["a","a",3],"point":4}').memories).toEqual(['a']);
  });

  it('закрите сховище чесно каже «не збережено»', () => {
    const closed = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
      removeItem: () => undefined,
    };
    expect(loadProgress(closed)).toEqual(EMPTY_PROGRESS);
    expect(saveProgress(closed, EMPTY_PROGRESS)).toBe(false);
  });
});

describe('підказки', () => {
  const base = { done: false, inReach: false, cameraUp: false, framing: 'off', facing: true } as const;
  it('завжди ведуть до наступного кроку', () => {
    expect(nextHint({ ...base, facing: false })).toBe('look');
    expect(nextHint(base)).toBe('follow');
    expect(nextHint({ ...base, inReach: true })).toBe('raise');
    expect(nextHint({ ...base, cameraUp: true })).toBe('closer');
    expect(nextHint({ ...base, cameraUp: true, inReach: true })).toBe('turn');
    expect(nextHint({ ...base, cameraUp: true, inReach: true, framing: 'locked' })).toBe('shoot');
    expect(nextHint({ ...base, done: true })).toBe('rest');
  });
});

it('генератор сцени повторюваний', () => {
  const a = createRng(7);
  const b = createRng(7);
  expect([a(), a(), a()]).toEqual([b(), b(), b()]);
});
