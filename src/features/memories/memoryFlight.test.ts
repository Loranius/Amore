import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FLIGHT_AHEAD, dialPose, dialPosition, dialStop, flightIndex, flightLayout, flightPose, flightWindow, trackHeight,
} from './memoryFlight';

// «Політ» крізь спогади (ADR-0286): фото підіймаються з року внизу екрана.

const phone = flightLayout(412, 848);
const box = (pose: ReturnType<typeof flightPose>, layout = phone) => ({
  top: pose.y - (layout.height * pose.scale) / 2,
  bottom: pose.y + (layout.height * pose.scale) / 2,
  left: pose.x + layout.stageWidth / 2 - (layout.width * pose.scale) / 2,
  right: pose.x + layout.stageWidth / 2 + (layout.width * pose.scale) / 2,
});

describe('кадр у фокусі цілий, решта видна під ним', () => {
  it.each([[412, 848], [390, 700], [360, 573], [1040, 800], [1600, 1000]])('сцена %i×%i', (w, h) => {
    const layout = flightLayout(w, h);
    const focus = box(flightPose(0, 1, layout), layout);
    expect(focus.top).toBeGreaterThanOrEqual(layout.headRoom);
    expect(focus.bottom).toBeLessThan(layout.floor);
    expect(focus.left).toBeGreaterThanOrEqual(16);
    expect(focus.right).toBeLessThanOrEqual(w - 16);
    // Наступний визирає з-під переднього й не заходить на рік унизу.
    const next = box(flightPose(1, 1, layout), layout);
    expect(next.bottom - focus.bottom).toBeGreaterThan(40);
    expect(next.bottom).toBeLessThanOrEqual(layout.floor);
  });

  it('далі — менше й нижче, без стрибків', () => {
    let previous = flightPose(0, 1, phone);
    for (let depth = 0.05; depth <= FLIGHT_AHEAD; depth += 0.05) {
      const pose = flightPose(depth, 1, phone);
      expect(pose.scale).toBeLessThan(previous.scale);
      expect(pose.y).toBeGreaterThan(previous.y);
      expect(Math.abs(pose.y - previous.y)).toBeLessThan(phone.height * 0.12);
      previous = pose;
    }
  });

  it('пройдений кадр летить угору й зникає раніше, ніж сусід стане на місце', () => {
    expect(flightPose(-0.3, 1, phone).y).toBeLessThan(flightPose(0, 1, phone).y);
    expect(flightPose(-1, 1, phone).opacity).toBe(0);
    expect(flightPose(0, 1, phone).opacity).toBe(1);
  });

  it('без руху — звичайна стрічка: ні масштабу, ні нахилу, ні зсуву', () => {
    const flat = flightLayout(412, 848, true);
    for (const depth of [-1, 0, 1, 2.5]) {
      expect(flightPose(depth, -1, flat)).toMatchObject({ x: 0, scale: 1, rotate: 0, opacity: 1 });
    }
    expect(box(flightPose(1, 1, flat), flat).top).toBeGreaterThan(box(flightPose(0, 1, flat), flat).bottom);
  });
});

describe('прокрутка й спогади', () => {
  it('крок прокрутки — один спогад, і останній досяжний рівно в кінці', () => {
    expect(flightIndex(0, phone, 40)).toBe(0);
    expect(flightIndex(phone.step * 3, phone, 40)).toBe(3);
    expect(flightIndex(99999, phone, 40)).toBe(39);
    expect(flightIndex(-50, phone, 40)).toBe(0);
    expect(trackHeight(40, phone) - phone.stageHeight).toBe(phone.step * 39);
  });

  it('малюється лише те, що видно, — і на сорока спогадах, і на п’ятистах', () => {
    expect(flightWindow(0, 500)).toEqual([0, FLIGHT_AHEAD + 1]);
    const [from, to] = flightWindow(250, 500);
    expect(to - from).toBeLessThanOrEqual(FLIGHT_AHEAD + 3);
    expect(from).toBeLessThanOrEqual(249);
    expect(flightWindow(499, 500)[1]).toBe(500);
    expect(flightWindow(0, 0)).toEqual([0, 0]);
  });
});

describe('карусель років: зліва направо — рік назад', () => {
  // Роки на стрічці йдуть зліва направо, від найдавнішого: 2023 2024 2025 2026.
  it('палець праворуч веде в минуле, ліворуч — уперед', () => {
    expect(dialStop(dialPosition(3, 120, 120, 4), 4)).toBe(2);
    expect(dialStop(dialPosition(1, -120, 120, 4), 4)).toBe(2);
  });

  it('за крайній рік не вийти, лише трохи потягнути', () => {
    expect(dialPosition(3, -600, 120, 4)).toBeLessThan(3.5);
    expect(dialPosition(0, 600, 120, 4)).toBeGreaterThan(-0.5);
    expect(dialStop(3.4, 4)).toBe(3);
    expect(dialStop(-0.4, 4)).toBe(0);
  });
});

describe('картка року під пальцем', () => {
  it('своя стоїть рівно й світла, сусідні відвернуті й темніші', () => {
    expect(dialPose(0, 132)).toEqual({ transform: 'translate3d(0.00px, 0, 0) rotateY(0.00deg) scale(1.0000)', shade: 0, z: 100 });
    const next = dialPose(1, 132);
    expect(next.transform).toContain('translate3d(132.00px');
    expect(next.shade).toBeGreaterThan(0);
    expect(next.z).toBeLessThan(100);
  });

  it('темнішає не до чорного: далека картка однаково читається роком', () => {
    expect(dialPose(5, 132).shade).toBeLessThan(0.75);
  });

  it('«менше руху» лишає тільки зсув', () => {
    expect(dialPose(1, 132, true).transform).toBe('translate3d(132.00px, 0, 0)');
  });
});

/*
 * Власник, 2026-12-26: «спогади трошки підгальмовують при свайпах». Змінна
 * CSS, що міняється щокадру, успадковується всім вмістом кадру, тож браузер
 * перераховував стилі кожної літери: 589 мс проти 236 мс на ті самі 120
 * кадрів. Щокадру міняються лише `transform` і `opacity`.
 */
describe('рух без перерахунку стилів', () => {
  it.each(['MemoryFlight.tsx', 'YearDial.tsx'])('%s не пише змінних CSS під час руху', (file) => {
    const source = readFileSync(join(__dirname, file), 'utf8');
    expect(source).not.toContain('style.setProperty');
    expect(source).not.toMatch(/'--(away|far|mf-shade)'/);
  });
});
