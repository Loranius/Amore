import { describe, expect, it } from 'vitest';
import {
  FINGER_FORGOTTEN_AFTER,
  NO_FINGERS,
  fingerDown,
  fingerMove,
  fingerUp,
  type Finger,
} from './portalFingers';

// ============================================================
// Герой не застигає після щипка (ADR-0298).
// ------------------------------------------------------------
// Власник: «крутити героя вже неможливо, герой застиглий і не реагує на
// прокрут». Причина — палець, про піднімання якого телефон не сказав.
// ============================================================

const at = (id: number, x: number, seen: number, y = 400): Finger => ({ id, x, y, seen });

/** Щипок двома пальцями, після якого «піднято» прийшло лише від другого. */
function pinchWithLostFinger() {
  let state = fingerDown(NO_FINGERS, at(1, 100, 0), true);
  state = fingerDown(state, at(2, 300, 0.05), false);
  state = fingerMove(state, at(1, 180, 0.2)).state;
  return fingerUp(state, 2);
}

describe('пальці на полотні', () => {
  it('один палець крутить на стільки, на скільки зрушив', () => {
    const state = fingerDown(NO_FINGERS, at(1, 100, 0), true);
    const moved = fingerMove(state, at(1, 130, 0.1, 390));
    expect(moved.turn).toEqual({ dx: 30, dy: -10 });
    expect(moved.spread).toBe(1);
  });

  it('два пальці міняють відстань і не крутять', () => {
    let state = fingerDown(NO_FINGERS, at(1, 100, 0), true);
    state = fingerDown(state, at(2, 300, 0.05), false);
    const closer = fingerMove(state, at(2, 200, 0.1));
    expect(closer.turn).toBeNull();
    expect(closer.spread).toBeCloseTo(2, 9);
    expect(fingerMove(closer.state, at(2, 300, 0.2)).spread).toBeCloseTo(0.5, 9);
  });

  it('палець, що лишився після щипка, острова не кидає', () => {
    let state = fingerDown(NO_FINGERS, at(1, 100, 0), true);
    state = fingerDown(state, at(2, 300, 0.05), false);
    state = fingerUp(state, 2);
    expect(fingerMove(state, at(1, 160, 0.2)).turn).toBeNull();
    state = fingerDown(fingerUp(state, 1), at(3, 100, 0.4), true);
    expect(fingerMove(state, at(3, 160, 0.5)).turn).toEqual({ dx: 60, dy: 0 });
  });

  it('непіднятий палець не заважає наступному дотику', () => {
    const state = fingerDown(pinchWithLostFinger(), at(3, 100, 0.4), true);
    expect(state.down).toHaveLength(1);
    const moved = fingerMove(state, at(3, 160, 0.5));
    expect(moved.turn).toEqual({ dx: 60, dy: 0 });
    expect(moved.spread).toBe(1);
  });

  it('і тоді, коли сам браузер вважає, що старий палець іще на екрані', () => {
    // Тоді новий дотик не `primary`. Мовчазний палець забувається за часом.
    const later = 0.2 + FINGER_FORGOTTEN_AFTER + 0.1;
    const state = fingerDown(pinchWithLostFinger(), at(3, 100, later), false);
    expect(fingerMove(state, at(3, 160, later + 0.1)).turn).toEqual({ dx: 60, dy: 0 });
  });

  it('палець, що довго лежав нерухомо, вертається в щипок', () => {
    let state = fingerDown(NO_FINGERS, at(1, 100, 0), true);
    state = fingerDown(state, at(2, 300, 5), false);
    const back = fingerMove(state, at(1, 110, 5.1));
    expect(back.state.pinched).toBe(true);
    const closer = fingerMove(back.state, at(1, 205, 5.2));
    expect(closer.turn).toBeNull();
    expect(closer.spread).toBeCloseTo(2, 9);
  });

  it('невідомий палець нічого не рухає', () => {
    expect(fingerMove(NO_FINGERS, at(7, 10, 0))).toEqual({ state: NO_FINGERS, turn: null, spread: 1 });
    expect(fingerUp(NO_FINGERS, 7)).toBe(NO_FINGERS);
  });

  it('пальці в одній точці не дають нескінченної відстані', () => {
    let state = fingerDown(NO_FINGERS, at(1, 100, 0), true);
    state = fingerDown(state, at(2, 100, 0.05), false);
    expect(fingerMove(state, at(2, 180, 0.1)).spread).toBe(1);
  });
});
