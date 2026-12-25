import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  buildPortalIslandGeometry,
} from './portalIsland';
import { portalCameraFrame } from './portalScene';

// ============================================================
// Небо порталу — ADR-0165.
// ------------------------------------------------------------
// Одна геометрична обставина тримає весь цей файл: ГОРИЗОНТ ЛЕЖИТЬ НАД
// ВЕРХНІМ КРАЄМ КАДРУ. Камера дивиться вниз під asin(0.4) = 23.6°, а
// половина поля зору по вертикалі — 21°, тож промінь горизонту виходить
// за верхній край. Отже все, що видно, лежить під горизонтом, і в кадрі
// ДАЛЕКЕ — ЦЕ ВГОРІ.
//
// З цього випливають обидві вимоги нижче: небо мусить починатись угорі
// кольором туману (бо туман фарбує далеке), а хмара мусить слабшати з
// віддаллю (бо туман до неї не дістає й зробити цього за неї не може).
// ============================================================


/** Той самий нахил, що в `portalCameraFrame`. Зміна тут — зміна ADR. */
const EYE_ELEVATION_SIN = 0.4;

describe('небо порталу (ADR-0165)', () => {
  it('тримає горизонт над верхнім краєм кадру', () => {
    /*
     * Це не смак кадрування, а посилка обох правил нижче. Поки промінь
     * горизонту лишається за кадром, «далеко» означає «вище»; щойно він
     * зайде в кадр, порядок зупинок неба доведеться перекладати наново,
     * і цей тест має впасти першим.
     */
    const frame = portalCameraFrame(1, 6);
    const halfFov = (frame.fov / 2) * (Math.PI / 180);
    const pitch = Math.asin(EYE_ELEVATION_SIN);
    expect(pitch).toBeGreaterThan(halfFov);
  });

  it('поки сцена вантажиться, під нею те саме озеро, а не картина попереднього кристала (ADR-0224, ADR-0282)', () => {
    /*
     * Кольори CSS-тла рахує `lakeBackdrop` із палітри сцени (`lake.test.ts`),
     * тут — що саме його й малюють: між перемиканнями видів колись блимало
     * небо попереднього кристала (власник).
     */
    const css = readFileSync(fileURLToPath(new URL('../../portalBackdrop.css', import.meta.url)), 'utf8');
    const component = readFileSync(fileURLToPath(new URL('../../PortalBackdrop.tsx', import.meta.url)), 'utf8');
    expect(css).not.toContain('portal-backdrop__painting');
    expect(component).toContain('lakeBackdrop(theme)');
    for (const layer of ['sky', 'horizon', 'water', 'deep']) {
      expect(component).toContain(`'--lake-${layer}': colours.${layer}`);
      expect(css).toContain(`var(--lake-${layer})`);
    }
  });

  it('не ставить четвертий канал там, де всі тіла суцільні', () => {
    /*
     * Той самий закон, що й в атрибуті руху: меш, у якому нічого не
     * прозоре, не має носити канал, у якому всюди одиниця. Інакше
     * `USE_COLOR_ALPHA` вмикається на всій сцені заради нічого.
     */
    const island = buildPortalIslandGeometry(11, 6);
    expect((island.getAttribute('color') as THREE.BufferAttribute).itemSize).toBe(3);
    island.dispose();
  });
});
