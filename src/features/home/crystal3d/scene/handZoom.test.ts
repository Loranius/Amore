import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MANUAL_ZOOM_FAR, MANUAL_ZOOM_NEAR } from '@/features/world/sceneDirector';
import { portalHandZoomBounds } from './portalOrbit';

// ============================================================
// Зум рукою — провід від жесту до директора (ADR-0160, ADR-0298).
// ------------------------------------------------------------
// Що зум РОБИТЬ із камерою, перевіряє `sceneDirector.test.ts`, хто з пальців
// його веде — `portalFingers.test.ts`. Тут — провід між ними: розірваний, він
// компілюється, арифметика зелена, а на екрані нічого не рухається.
// ============================================================

const read = (name: string) => readFileSync(join(__dirname, name), 'utf8');

describe('зум рукою', () => {
  it('поворот і щипок веде ОДНА рука', () => {
    // Поки щипок рахував пальці окремо, загублене «піднято» лишало героя
    // застиглим: поворот чекав, а одним пальцем їздила відстань.
    const stage = read('PortalStage.tsx');
    expect(stage).toMatch(/usePortalHandGesture\(\s*allowOrbit && !freeCamera,/);
    expect(stage).toMatch(/enableZoom=\{freeCamera\}/);
    expect(stage).toMatch(/enableRotate=\{freeCamera\}/);
  });

  it('не вмикає разом із масштабом ЗСУВ', () => {
    // Зсув рухає точку прицілу, тобто дозволяє вивести артефакт за край
    // кадру й лишити пару дивитись у порожнє небо без способу повернутись.
    expect(read('PortalStage.tsx')).toMatch(/enablePan=\{freeCamera\}/);
  });

  it('риг забирає відстань у руки й віддає директорові рівно раз', () => {
    expect(read('PortalEnvironment.tsx')).toMatch(/zoom: hand\.zoom \};\s*hand\.zoom = 1;/);
  });

  it('жест забуває пальці, коли застосунок згорнули', () => {
    const hand = read('usePortalHandGesture.ts');
    for (const event of ['pointercancel', 'lostpointercapture', 'blur', 'visibilitychange']) {
      expect(hand).toContain(`addEventListener('${event}'`);
    }
  });

  it('межі в одиницях сцени — ті самі, що в директора', () => {
    const bounds = portalHandZoomBounds(10);
    expect(bounds.nearest).toBeCloseTo(10 * MANUAL_ZOOM_NEAR, 9);
    expect(bounds.farthest).toBeCloseTo(10 * MANUAL_ZOOM_FAR, 9);
  });
});
