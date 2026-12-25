import type { CrystalMaterialQuality } from '@/engine/material/types';

/**
 * Дзеркало води — друге малювання сцени з-під води, тож ціна його росте
 * разом зі сценою. Сильний пристрій має велике й згладжене, слабкий — мале
 * без згладжування (брижі однаково його розмивають), а там, де пристрій
 * невідомий, вода відбиває лише небо й не коштує нічого.
 */
export interface LakeMirror {
  /** Сторона квадратної текстури, пікселів. */
  size: number;
  samples: number;
}

const MIRRORS: Record<CrystalMaterialQuality, LakeMirror | null> = {
  high: { size: 1024, samples: 4 },
  balanced: { size: 768, samples: 2 },
  low: { size: 512, samples: 0 },
  fallback: null,
};

export const lakeMirrorOf = (quality: CrystalMaterialQuality): LakeMirror | null => MIRRORS[quality];
