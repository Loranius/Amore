import { describe, expect, it } from 'vitest';
import {
  WISH_CAPTION_HEIGHT,
  buildWishSphereField,
  wishSphereBaseDiameter,
  wishSphereCapacity,
  type WishSphereFieldInput,
  type WishSpherePlacement,
} from './wishSphereField';

// ============================================================
// Сузір'я бажань — вимоги власника до просторової композиції вішліста.
// ------------------------------------------------------------
// Тримають рівно те, що названо вимогою: жодної сітки, стабільні позиції між
// перемальовуваннями, сфери меншi за монарха й такі, що не злипаються в точку.
// Краса розкладки — смак; ці властивості — ні.
// ============================================================

function subjects(count: number, offset = 0) {
  return Array.from({ length: count }, (_, index) => ({ id: offset + index + 1 }));
}

const PHONE: WishSphereFieldInput = {
  subjects: subjects(7),
  field: { width: 412, height: 915 },
  quality: 'high',
};

function diameters(board: readonly WishSpherePlacement[]): number[] {
  return board.map((sphere) => sphere.diameter);
}

describe('wish sphere constellation', () => {
  it('puts the same wish in the same place on every render', () => {
    // Сфера, що стрибає на кожен rerender, — шум, а не сузір'я. Позиція
    // виводиться з id бажання, тож вона переживає і перемальовування, і зміну
    // сусідів.
    const first = buildWishSphereField(PHONE);
    for (let repeat = 0; repeat < 5; repeat += 1) {
      expect(buildWishSphereField(PHONE)).toEqual(first);
    }
    // Інші бажання — інші місця: розкладка не є нумерацією за порядком.
    const shifted = buildWishSphereField({ ...PHONE, subjects: subjects(7, 100) });
    expect(shifted.map((sphere) => sphere.x)).not.toEqual(first.map((sphere) => sphere.x));
  });

  it('is a constellation, not a grid', () => {
    // Вимога сформульована прямо: «item item / monarch / item item» треба
    // прибрати. Сітка видає себе повторюваними координатами — у сузір'ї
    // кожна сфера має власні.
    const board = buildWishSphereField({ ...PHONE, subjects: subjects(12) });
    // Сітка видає себе тим, що координат мало: дванадцять плиток стоять на
    // трьох x і чотирьох y. Тут майже кожна сфера має власні обидві.
    const columns = new Set(board.map((sphere) => sphere.x.toFixed(2)));
    const rows = new Set(board.map((sphere) => sphere.y.toFixed(2)));
    expect(columns.size).toBeGreaterThan(board.length * 0.75);
    expect(rows.size).toBeGreaterThan(board.length * 0.75);
  });

  it('uses the whole field, the crystal being background now', () => {
    // Змінена вимога, і змінив її власник: «кристал має стати фоном, а не
    // активним об'єктом у модулі вішліста».
    //
    // Раніше тут перевірялось протилежне — що жодна сфера не заходить у силует
    // монарха. Та заборона робила розкладку залежною від пози камери маршруту:
    // модуль мусив знати, де саме стоїть камінь у вікні.
    //
    // Тепер перевіряється, що середня смуга справді відкрита. Не «сфера там
    // буває»: при шістнадцяти бажаннях у центральній третині поля мусить стояти
    // хоч кілька, інакше заборона десь лишилась.
    const board = buildWishSphereField({ ...PHONE, subjects: subjects(16) });
    const middle = board.filter((sphere) => sphere.x > 0.36 && sphere.x < 0.64);
    expect(middle.length).toBeGreaterThanOrEqual(3);
    // І нижня частина середини — теж: саме там силует був найширшим.
    expect(middle.some((sphere) => sphere.y > 0.55)).toBe(true);
  });

  it('keeps every sphere and its caption inside the field', () => {
    // Назва стоїть під кулею (ADR-0279), тож унизу поля лишається місце на неї.
    for (const field of [
      { width: 412, height: 915 },
      { width: 372, height: 560 },
      { width: 1280, height: 800 },
    ]) {
      const board = buildWishSphereField({ ...PHONE, subjects: subjects(12), field });
      for (const sphere of board) {
        const label = `${field.width}x${field.height}/${sphere.id}`;
        const radius = sphere.diameter / 2;
        expect(sphere.x * field.width - radius, label).toBeGreaterThanOrEqual(0);
        expect(sphere.x * field.width + radius, label).toBeLessThanOrEqual(field.width);
        expect(sphere.y * field.height - radius, label).toBeGreaterThanOrEqual(0);
        expect(sphere.y * field.height + radius + WISH_CAPTION_HEIGHT, label)
          .toBeLessThanOrEqual(field.height);
      }
    }
  });

  it('leaves every caption readable: no neighbour lies on it', () => {
    const field = { width: 372, height: 560 };
    for (let offset = 0; offset < 40; offset += 1) {
      const board = buildWishSphereField({ ...PHONE, field, subjects: subjects(7, offset * 7) });
      for (const a of board) {
        for (const b of board) {
          if (a === b) continue;
          // Найближча до центра `b` точка підпису `a`.
          const left = a.x * field.width - a.diameter / 2;
          const top = a.y * field.height + a.diameter / 2;
          const bx = b.x * field.width;
          const by = b.y * field.height;
          const nearX = Math.min(left + a.diameter, Math.max(left, bx));
          const nearY = Math.min(top + WISH_CAPTION_HEIGHT, Math.max(top, by));
          expect(Math.hypot(bx - nearX, by - nearY), `${offset}: ${a.id}~${b.id}`)
            .toBeGreaterThanOrEqual(b.diameter / 2 - 1);
        }
      }
    }
  });

  it('draws fewer wishes bigger', () => {
    const field = { width: 372, height: 560 };
    expect(wishSphereBaseDiameter(field, 3)).toBeGreaterThan(wishSphereBaseDiameter(field, 10));
  });

  it('never stacks two spheres in one place', () => {
    // Змінена вимога. Раніше тут вимагалась повна відсутність дотику, і
    // розкладка це тримала — поки кулі були дрібні. Відколи розмір означає
    // вагу мрії, вони більші, і дванадцять великих куль у кадр без жодного
    // дотику вже не завжди стають.
    //
    // Гарантію перебрала на себе фізика: `stepWishSpheres` розсовує будь-яке
    // перекриття за частку секунди (див. `wishSphereMotion.test.ts`), і саме
    // там вона тепер під тестом. Розкладці лишається не ставити двох в одну
    // точку — інакше перший же кадр вистрілив би ними в різні боки.
    const board = buildWishSphereField({ ...PHONE, subjects: subjects(12) });
    for (const a of board) {
      for (const b of board) {
        if (a === b) continue;
        const gap = Math.hypot(
          (a.x - b.x) * PHONE.field.width,
          (a.y - b.y) * PHONE.field.height,
        );
        expect(gap, `${a.id}~${b.id}`).toBeGreaterThan(Math.max(a.diameter, b.diameter) / 2);
      }
    }
  });

  it('sizes a sphere by how much the wish is wanted', () => {
    // Вимога власника, сформульована прямо: приємне — маленька куля, бажане —
    // середня, жадане — велика. Порівняння йде на одному й тому самому id,
    // тобто на одному шарі глибини: інакше вимірювався б шар, а не вага.
    const of = (priority: 'high' | 'medium' | 'low') =>
      buildWishSphereField({ ...PHONE, subjects: [{ id: 7, priority }] })[0]!.diameter;
    expect(of('high')).toBeGreaterThan(of('medium'));
    expect(of('medium')).toBeGreaterThan(of('low'));
    // Помітно з першого погляду, але найлегше бажання не стає крихтою.
    expect(of('high') / of('low')).toBeGreaterThan(1.25);
    expect(of('high') / of('low')).toBeLessThan(1.6);
  });

  it('keeps the three weights apart at any depth, and never shrinks to a crumb', () => {
    // Крайні випадки шукаються перебором id: шар глибини виводиться з нього.
    const across = (priority: 'high' | 'medium' | 'low') =>
      Array.from({ length: 300 }, (_, index) =>
        buildWishSphereField({ ...PHONE, subjects: [{ id: index + 1, priority }] })[0]!.diameter);
    expect(Math.min(...across('medium'))).toBeGreaterThan(Math.max(...across('low')));
    expect(Math.min(...across('high'))).toBeGreaterThan(Math.max(...across('medium')));
    // Кристала позаду більше немає, тож стеля — ширина телефона: дві найбільші
    // кулі мусять ставати поруч.
    expect(Math.max(...across('high'))).toBeLessThan(140);

    const crowd = buildWishSphereField({
      ...PHONE,
      subjects: subjects(16).map((subject) => ({ ...subject, priority: 'low' as const })),
    });
    for (const size of diameters(crowd)) expect(size).toBeGreaterThanOrEqual(56);
  });

  it('spreads the wishes over three depth layers, delicately', () => {
    const board = buildWishSphereField({ ...PHONE, subjects: subjects(16) });
    const layers = new Set(board.map((sphere) => sphere.layer));
    expect(layers.size).toBeGreaterThan(1);
    const smallest = Math.min(...diameters(board));
    const largest = Math.max(...diameters(board));
    // Різниця між шарами делікатна: це глибина, а не два розміри кнопок.
    expect(largest / smallest).toBeLessThan(1.45);
  });

  it('gives every sphere its own drift, inside the range the owner asked for', () => {
    const board = buildWishSphereField({ ...PHONE, subjects: subjects(12) });
    for (const sphere of board) {
      expect(sphere.driftY).toBeGreaterThanOrEqual(3);
      expect(sphere.driftY).toBeLessThanOrEqual(7);
      expect(sphere.driftX).toBeGreaterThanOrEqual(1);
      expect(sphere.driftX).toBeLessThanOrEqual(4);
      expect(sphere.period).toBeGreaterThanOrEqual(5);
      expect(sphere.period).toBeLessThanOrEqual(9);
    }
    // Несинхронні: спільна фаза перетворила б сузір'я на пульс.
    expect(new Set(board.map((sphere) => sphere.phase)).size).toBe(board.length);
  });

  it('never draws hundreds, and never silently drops the rest without a cap', () => {
    for (const quality of ['high', 'balanced', 'low', 'fallback'] as const) {
      const cap = wishSphereCapacity(quality);
      const board = buildWishSphereField({ ...PHONE, subjects: subjects(400), quality });
      expect(board).toHaveLength(cap);
    }
  });

  it('survives nonsense rather than placing a sphere at infinity', () => {
    const board = buildWishSphereField({
      subjects: [{ id: Number.NaN }, { id: 2 }],
      field: { width: Number.NaN, height: 0 },
      quality: 'high',
    });
    expect(board).toHaveLength(2);
    for (const sphere of board) {
      for (const value of [
        sphere.x, sphere.y, sphere.diameter, sphere.driftX, sphere.driftY,
        sphere.period, sphere.phase,
      ]) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
    expect(wishSphereBaseDiameter({ width: Number.NaN, height: Number.NaN }, 1)).toBeGreaterThan(0);
  });
});
