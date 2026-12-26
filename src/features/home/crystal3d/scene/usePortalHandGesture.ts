import { useEffect, useRef, type MutableRefObject } from 'react';
import { useThree } from '@react-three/fiber';
import { NO_FINGERS, fingerDown, fingerMove, fingerUp, type Finger } from './portalFingers';
import { PORTAL_ZOOM_SPEED } from './portalOrbit';
import {
  PORTAL_SPIN_REST,
  portalSpinDrag,
  portalSpinGrab,
  portalSpinRelease,
  type PortalSpinState,
} from './portalSpin';

// ============================================================
// Жести руки на полотні порталу: поворот і відстань (ADR-0211, ADR-0298).
// ------------------------------------------------------------
// Лише переклад пікселів у кути й подій у виклики `portalSpin.ts`. Уся
// поведінка — плавність, інерція, доводка — там, чиста й перевірена
// тестом; тут лишилось те, що без браузера не існує. Хто з пальців крутить,
// а хто наближає, — `portalFingers.ts`. Господар у жестів один: поки щипок
// вів `OrbitControls`, кожен рахував пальці сам, і обидва застрягали.
//
// Чутливість та сама, що була в `OrbitControls`: повний оберт — свайп на
// висоту полотна, помножений на швидкість (`portalOrbitRotateSpeed`).
// Власник скаржився на ривки, а не на швидкість, тож її не чіпаємо.
// ============================================================

/** Межі підйому — ті самі, що тримав `OrbitControls` (полярний кут 0.22π…0.5π). */
const PORTAL_SPIN_ELEVATION_MIN = 0;
const PORTAL_SPIN_ELEVATION_MAX = Math.sin(Math.PI * (0.5 - 0.22));

/** Крок коліщатка: на стільки ділиться відстань, як в `OrbitControls`. */
const WHEEL_STEP = 1 / 0.95;

export interface PortalHandHandle {
  state: PortalSpinState;
  /** Поточний сумарний підйом камери — його пише риг щокадру. */
  elevation: number;
  /** У скільки разів рука змінила відстань від минулого кадру; риг забирає й ставить 1. */
  zoom: number;
}

export function usePortalHandGesture(
  enabled: boolean,
  rotateSpeed: number,
  reduceMotion: boolean,
): MutableRefObject<PortalHandHandle> {
  const element = useThree((state) => state.gl.domElement);
  const handle = useRef<PortalHandHandle>({ state: PORTAL_SPIN_REST, elevation: 0, zoom: 1 });
  const speed = useRef(rotateSpeed);
  speed.current = rotateSpeed;
  const reduced = useRef(reduceMotion);
  reduced.current = reduceMotion;

  useEffect(() => {
    if (!enabled) return;
    let fingers = NO_FINGERS;
    const finger = (event: PointerEvent): Finger => ({
      id: event.pointerId, x: event.clientX, y: event.clientY, seen: event.timeStamp / 1000,
    });
    const letGo = (now: number, cancelled: boolean) => {
      handle.current.state = portalSpinRelease(handle.current.state, now, { cancelled, reduceMotion: reduced.current });
    };

    const down = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const now = event.timeStamp / 1000;
      fingers = fingerDown(fingers, finger(event), event.isPrimary);
      // Щипок відпускає поворот БЕЗ інерції.
      if (fingers.pinched) {
        letGo(now, true);
        return;
      }
      try { element.setPointerCapture(event.pointerId); } catch { /* вказівник уже зник — жест і так скінчився */ }
      handle.current.state = portalSpinGrab(handle.current.state, now);
    };

    const move = (event: PointerEvent) => {
      const step = fingerMove(fingers, finger(event));
      if (step.state.pinched && !fingers.pinched) letGo(event.timeStamp / 1000, true);
      fingers = step.state;
      const current = handle.current;
      current.zoom *= step.spread ** PORTAL_ZOOM_SPEED;
      if (!step.turn) return;
      const height = Math.max(1, element.clientHeight);
      const perPixel = (2 * Math.PI * speed.current) / height;
      // Підйом у частках синуса, як у директора: d(sin φ) = cos φ · dφ.
      const pitchCos = Math.sqrt(Math.max(0, 1 - current.elevation * current.elevation));
      const shown = current.state.elevation;
      const bounds: [number, number] = [
        shown - (current.elevation - PORTAL_SPIN_ELEVATION_MIN),
        shown + (PORTAL_SPIN_ELEVATION_MAX - current.elevation),
      ];
      current.state = portalSpinDrag(
        current.state,
        event.timeStamp / 1000,
        // Праворуч — азимут камери зменшується: так само, як в `OrbitControls`.
        -step.turn.dx * perPixel,
        step.turn.dy * perPixel * pitchCos,
        bounds,
      );
    };

    // `lostpointercapture` приходить і тоді, коли «піднято» загубилось.
    const up = (event: PointerEvent) => {
      const before = fingers;
      fingers = fingerUp(fingers, event.pointerId);
      if (before.down.length === 1 && fingers.down.length === 0 && !before.pinched) {
        letGo(event.timeStamp / 1000, event.type !== 'pointerup');
      }
    };

    // Застосунок згорнули посеред жесту: про пальці вже ніхто не скаже.
    const leave = () => {
      fingers = NO_FINGERS;
      letGo(performance.now() / 1000, true);
    };
    const hidden = () => { if (document.hidden) leave(); };

    const wheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      handle.current.zoom *= WHEEL_STEP ** (Math.sign(event.deltaY) * PORTAL_ZOOM_SPEED);
    };

    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('lostpointercapture', up);
    element.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('blur', leave);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('lostpointercapture', up);
      element.removeEventListener('wheel', wheel);
      window.removeEventListener('blur', leave);
      document.removeEventListener('visibilitychange', hidden);
      leave();
    };
  }, [enabled, element]);

  return handle;
}
