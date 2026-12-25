import { resolveCrystalRendererQuality } from '@/engine/renderer';

export type DeviceQuality = 'high' | 'balanced' | 'low' | 'fallback';

/**
 * Профіль пристрою для сцен поза артефактом (сфери Вішліста, «Наш шлях»).
 *
 * Той самий, за яким живе артефакт: друга відповідь на те саме питання тихо
 * розійшлась би з першою.
 */
export function readDeviceQuality(): DeviceQuality {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'low';
  const extended = navigator as Navigator & { deviceMemory?: number };
  return resolveCrystalRendererQuality({
    webgl: true,
    webgl2: typeof WebGL2RenderingContext !== 'undefined',
    deviceMemoryGb: typeof extended.deviceMemory === 'number' ? extended.deviceMemory : null,
    hardwareConcurrency: Number.isFinite(navigator.hardwareConcurrency)
      ? navigator.hardwareConcurrency
      : null,
    devicePixelRatio: window.devicePixelRatio,
  });
}
