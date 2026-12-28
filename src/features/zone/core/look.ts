// Погляд: пальцем роззираємось, інерція доводить рух. Чиста математика без DOM.

export interface LookState {
  /** Поворот навколо вертикалі, радіани; 0 — дивимось уздовж −Z, плюс — ліворуч. */
  readonly yaw: number;
  /** Нахил, радіани; плюс — угору. */
  readonly pitch: number;
  readonly yawVelocity: number;
  readonly pitchVelocity: number;
}

export const PITCH_MIN = -0.42;
export const PITCH_MAX = 0.86;
/** За секунду інерція згасає до e^-5 — рух доїжджає, а не котиться. */
const DAMPING = 5;
const MAX_VELOCITY = 4;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function createLook(yaw = 0, pitch = 0): LookState {
  return { yaw, pitch: clamp(pitch, PITCH_MIN, PITCH_MAX), yawVelocity: 0, pitchVelocity: 0 };
}

/** Найкоротший кут між двома напрямками, (−π, π]. */
export function shortestAngle(from: number, to: number): number {
  const turn = Math.PI * 2;
  let delta = (to - from) % turn;
  if (delta > Math.PI) delta -= turn;
  if (delta <= -Math.PI) delta += turn;
  return delta;
}

/**
 * Палець тягне світ за собою: точка під пальцем лишається під пальцем.
 * `radiansPerPixel` — вертикальне поле зору, поділене на висоту екрана.
 */
export function drag(state: LookState, dx: number, dy: number, dt: number, radiansPerPixel: number): LookState {
  const yawStep = dx * radiansPerPixel;
  const pitchStep = dy * radiansPerPixel;
  const seconds = Math.max(dt, 1 / 240);
  return {
    yaw: state.yaw + yawStep,
    pitch: clamp(state.pitch + pitchStep, PITCH_MIN, PITCH_MAX),
    // Згладжування: один смиканий кадр не жбурляє погляд через пів площі.
    yawVelocity: clamp(state.yawVelocity * 0.6 + (yawStep / seconds) * 0.4, -MAX_VELOCITY, MAX_VELOCITY),
    pitchVelocity: clamp(state.pitchVelocity * 0.6 + (pitchStep / seconds) * 0.4, -MAX_VELOCITY, MAX_VELOCITY),
  };
}

/** Плавно перевести погляд на інший напрямок. Не залежить від частоти кадрів. */
export function glance(state: LookState, to: LookState, dt: number): LookState {
  const share = 1 - Math.exp(-2.6 * dt);
  const yaw = shortestAngle(state.yaw, to.yaw), pitch = to.pitch - state.pitch;
  // Останні частки градуса — одразу, інакше погляд доїжджав би вічно.
  if (Math.hypot(yaw, pitch) < 0.002) return to;
  return createLook(state.yaw + yaw * share, state.pitch + pitch * share);
}

/** Крок інерції, коли палець відпущено. Не залежить від частоти кадрів. */
export function coast(state: LookState, dt: number): LookState {
  if (state.yawVelocity === 0 && state.pitchVelocity === 0) return state;
  const decay = Math.exp(-DAMPING * dt);
  const travelled = (1 - decay) / DAMPING;
  const settle = (velocity: number) => (Math.abs(velocity) < 0.002 ? 0 : velocity);
  return {
    yaw: state.yaw + state.yawVelocity * travelled,
    pitch: clamp(state.pitch + state.pitchVelocity * travelled, PITCH_MIN, PITCH_MAX),
    yawVelocity: settle(state.yawVelocity * decay),
    pitchVelocity: settle(state.pitchVelocity * decay),
  };
}

export function stop(state: LookState): LookState {
  return { ...state, yawVelocity: 0, pitchVelocity: 0 };
}

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Далі вниз від середини екрана вже кнопки: тангенс цього кута — 0,36 проти 0,65 на самому краю. */
const RING_BELOW = 0.35;

/**
 * Погляд на наступну точку: трохи вище за очі, щоб було видно, куди веде дорога.
 * За кілька метрів, у кімнаті, так лишилось би під ногами саме кільце переходу —
 * тоді погляд опускається за ним.
 */
export function aimAhead(from: Spot, next: Spot): { readonly yaw: number; readonly pitch: number } {
  const { yaw, pitch } = aim(from, { ...next, y: next.y + 1.2 });
  return { yaw, pitch: Math.min(pitch, aim(from, { ...next, y: 0 }).pitch + RING_BELOW) };
}

/** Куди дивитись із `from`, щоб побачити `to`. */
export function aim(from: Spot, to: Spot): { readonly yaw: number; readonly pitch: number } {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  return {
    yaw: Math.atan2(-dx, -dz),
    pitch: clamp(Math.atan2(to.y - from.y, Math.hypot(dx, dz)), PITCH_MIN, PITCH_MAX),
  };
}
