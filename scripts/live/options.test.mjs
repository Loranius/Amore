import { describe, expect, it } from 'vitest';
import {
  DEFAULTS,
  DEVICES,
  OptionError,
  ROUTES,
  parseSeed,
  parseShotArgs,
  plannedShots,
  routePath,
  shotName,
} from './options.mjs';

// ============================================================
// Розбір аргументів живої перевірки.
// ------------------------------------------------------------
// Тут перевіряється не зручність, а достовірність: помилка в розборі не падає,
// вона тихо знімає інший екран — і на той знімок дивляться як на правду.
// Тому кожна невідома назва мусить бути помилкою, а не мовчазним запасним
// варіантом.
// ============================================================

describe('routes', () => {
  it('accepts short names and raw hash paths', () => {
    expect(routePath('wishlist')).toBe('#/wishlist');
    expect(routePath('home')).toBe('#/');
    expect(routePath('#/wishlist?tab=partner')).toBe('#/wishlist?tab=partner');
    expect(routePath('/plans')).toBe('#/plans');
  });

  it('refuses an unknown name instead of opening something else', () => {
    // Невідомий шлях застосунок веде на головну через `*`. Мовчазний запасний
    // варіант тут означав би знімок головної, підписаний іменем модуля.
    expect(() => routePath('вішліст')).toThrow(OptionError);
    expect(() => routePath('')).toThrow(OptionError);
  });

  it('names files from the route, the device and the tier', () => {
    expect(shotName('#/wishlist', 'phone', 'high')).toBe('wishlist-phone');
    expect(shotName('#/', 'wide', 'high')).toBe('home-wide');
    // Профіль у назві лише тоді, коли він не типовий — інакше кожен знімок
    // тягав би зайве слово.
    expect(shotName('#/wishlist', 'phone', 'low')).toBe('wishlist-phone-low');
    expect(shotName('#/wishlist?tab=partner', 'phone', 'high')).toBe('wishlist-tab-partner-phone');
    // Живий і заморожений кадри того самого екрана відрізняються на десяту
    // частину пікселів — вони не мають ділити одне ім'я файлу.
    expect(shotName('#/', 'phone', 'high', { still: true })).toBe('home-phone-still');
  });
});

describe('arguments', () => {
  it('defaults to the phone and the home route', () => {
    const parsed = parseShotArgs([]);
    expect(parsed.routes).toEqual([ROUTES.home]);
    expect(parsed.devices).toHaveLength(1);
    expect(parsed.devices[0].name).toBe(DEFAULTS.device);
    expect(parsed.devices[0].width).toBe(DEVICES.phone.width);
    expect(parsed.settle).toBe(DEFAULTS.settle);
  });

  it('takes several routes and several devices at once', () => {
    const parsed = parseShotArgs(['home', 'wishlist', '--device=phone,wide']);
    expect(parsed.routes).toEqual(['#/', '#/wishlist']);
    expect(parsed.devices.map((device) => device.name)).toEqual(['phone', 'wide']);
    expect(plannedShots(parsed).map((shot) => shot.name)).toEqual([
      'home-phone', 'home-wide', 'wishlist-phone', 'wishlist-wide',
    ]);
  });

  it('carries the frozen-scene flag into the file name', () => {
    const parsed = parseShotArgs(['home', '--still']);
    expect(parsed.still).toBe(true);
    expect(plannedShots(parsed)[0].name).toBe('home-phone-still');
  });

  it('collects repeated probes', () => {
    const parsed = parseShotArgs(['wishlist', '--probe=.wl-sphere', '--probe=.wl-world-nav']);
    expect(parsed.probes).toEqual(['.wl-sphere', '.wl-world-nav']);
  });

  it('carries the device profile the engine reads', () => {
    // Якість сцени вибирається з `navigator.deviceMemory` і
    // `hardwareConcurrency`; без підміни перевірялась би завжди одна гілка.
    expect(parseShotArgs(['--tier=low']).tier).toMatchObject({ name: 'low', memory: 4, cores: 4 });
    expect(parseShotArgs([]).tier.name).toBe('high');
  });

  it('refuses nonsense rather than guessing', () => {
    expect(() => parseShotArgs(['--device=watch'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--tier=ultra'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--theme=neon'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--hour=24'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--hour=ранок'])).toThrow(OptionError);
    expect(parseShotArgs(['--hour=7.5']).hour).toBe(7.5);
    expect(() => parseShotArgs(['--port=nope'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--settle=-1'])).toThrow(OptionError);
    /*
     * `--zoom=2` СТОЯЛО ТУТ ЯК ПРИКЛАД НЕВІДОМОГО ПРАПОРЦЯ, і тепер він
     * відомий (ADR-0160): оснастка вміє крутити колесо над полотном.
     * Замінено на прапорець, якого немає й не планується, — інакше цей
     * рядок перевіряв би не «невідоме падає», а «список прапорців такий,
     * яким був того дня».
     */
    expect(() => parseShotArgs(['--rotate=2'])).toThrow(OptionError);
  });
});

describe('другий кадр', () => {
  it('бере паузу в мілісекундах і відмовляє від’ємній', () => {
    // Один знімок про рух не каже нічого; два поспіль кажуть, що рухається
    // саме, а що стоїть (ADR-0162).
    expect(parseShotArgs(['--again=4000']).again).toBe(4000);
    expect(parseShotArgs([]).again).toBe(0);
    expect(() => parseShotArgs(['--again=-1'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--again=пізніше'])).toThrow(OptionError);
  });
});

describe('зум сцени', () => {
  it('бере клацання колеса зі знаком і в порядку, в якому їх дали', () => {
    // Порядок важить: `--zoom=-6 --zoom=6` — це питання «а чи вертається
    // назад», і взяти з них одне останнє означало б не поставити його.
    expect(parseShotArgs(['--zoom=-6', '--zoom=6']).zooms).toEqual([-6, 6]);
    expect(parseShotArgs(['--zoom=-3,3']).zooms).toEqual([-3, 3]);
    expect(parseShotArgs([]).zooms).toEqual([]);
  });

  it('відмовляє нулю й дробам, а не крутить колесо навмання', () => {
    expect(() => parseShotArgs(['--zoom=0'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--zoom=1.5'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--zoom=ближче'])).toThrow(OptionError);
  });
});

describe('--tap-at', () => {
  it('розбирає координату в пікселях', () => {
    expect(parseShotArgs(['home', '--tap-at=120,340']).tapPoints).toEqual([{ x: 120, y: 340 }]);
  });

  it('складається, як і --tap', () => {
    expect(parseShotArgs(['home', '--tap-at=10,20', '--tap-at=30,40']).tapPoints).toHaveLength(2);
  });

  it('без нього список порожній, а не undefined', () => {
    expect(parseShotArgs(['home']).tapPoints).toEqual([]);
  });

  it('сміття падає одразу, а не тапає в нуль', () => {
    // Мовчазний тап у (NaN, NaN) дав би знімок «нічого не сталось», і його
    // прочитали б як «дотик не працює».
    expect(() => parseShotArgs(['home', '--tap-at=120'])).toThrow(OptionError);
    expect(() => parseShotArgs(['home', '--tap-at=абв,340'])).toThrow(OptionError);
    expect(() => parseShotArgs(['home', '--tap-at=1,2,3'])).toThrow(OptionError);
  });
});

describe('--seed: пам’ять минулого візиту', () => {
  /*
   * Свіжий контекст браузера — це завжди «перший раз». Підпис «У
   * кристалі N нових митей» на першому візиті мовчить за задумом, тож без
   * засіву знімок показував би екран, на якому все правильно мовчить, і
   * зламану гілку так не побачити.
   */
  it('ділить рівно по першому знаку рівності', () => {
    // Значення — JSON-масив, у ньому свої символи; ділити по всіх «=»
    // означало б порізати сам список.
    expect(parseSeed('amore:evolutionSeenEventIds=["a","b"]'))
      .toEqual(['amore:evolutionSeenEventIds', '["a","b"]']);
    expect(parseSeed('k=a=b')).toEqual(['k', 'a=b']);
  });

  it('порожній ключ — помилка, а не мовчазний запис', () => {
    expect(() => parseSeed('=щось')).toThrow(OptionError);
    expect(() => parseSeed('безрівності')).toThrow(OptionError);
  });

  it('складається з кількох прапорців', () => {
    const parsed = parseShotArgs(['home', '--seed=a=1', '--seed=b=2']);
    expect(parsed.seed).toEqual([['a', '1'], ['b', '2']]);
  });

  it('без прапорця засіву немає', () => {
    expect(parseShotArgs(['home']).seed).toEqual([]);
  });

  it('--swipe: зсув і тривалість, різкий за замовчуванням (ADR-0211)', () => {
    expect(parseShotArgs(['--swipe=-240']).swipes).toEqual([{ dx: -240, ms: 90 }]);
    expect(parseShotArgs(['--swipe=240:900,-60']).swipes).toEqual([{ dx: 240, ms: 900 }, { dx: -60, ms: 90 }]);
    expect(parseShotArgs([]).swipes).toEqual([]);
    expect(() => parseShotArgs(['--swipe=0'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--swipe=ліворуч'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--swipe=100:0'])).toThrow(OptionError);
  });

  it('--drag: селектор із двокрапками й числа з кінця (ADR-0213)', () => {
    expect(parseShotArgs(['--drag=.pf-card--swipe:-160']).drags).toEqual([{ selector: '.pf-card--swipe', dy: -160, ms: 160 }]);
    expect(parseShotArgs(['--drag=li:first-child:120:400']).drags).toEqual([{ selector: 'li:first-child', dy: 120, ms: 400 }]);
    expect(parseShotArgs([]).drags).toEqual([]);
    expect(() => parseShotArgs(['--drag=.x:0'])).toThrow(OptionError);
    expect(() => parseShotArgs(['--drag=:-40'])).toThrow(OptionError);
  });
});

describe('форма й лабораторія (ADR-0230)', () => {
  it('--fill стає в чергу разом із тапами, у порядку команди', () => {
    const parsed = parseShotArgs(['--tap=.a', '--fill=.reg-input=Олена, Марко', '--tap=.b']);
    expect(parsed.taps).toEqual(['.a', { fill: '.reg-input', value: 'Олена, Марко' }, '.b']);
  });

  it('--fill з селектором атрибута ділиться за останнім «=»', () => {
    expect(parseShotArgs(['--fill=input[type=date]=2021-05-01']).taps)
      .toEqual([{ fill: 'input[type=date]', value: '2021-05-01' }]);
  });

  it('--fill без значення — помилка, а не тихий пропуск', () => {
    expect(() => parseShotArgs(['--fill=.reg-input'])).toThrow();
  });

  it('сторінка лабораторії — окремий файл, а не маршрут порталу', () => {
    expect(parseShotArgs(['/new-couple-lab.html?step=species']).routes).toEqual(['/new-couple-lab.html?step=species']);
  });
});
