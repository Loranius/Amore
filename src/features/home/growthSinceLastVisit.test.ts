import { describe, expect, it } from 'vitest';
import {
  momentPhrase,
  summariseGrowth,
  type GrowthEvent,
} from './growthSinceLastVisit';
import {
  GROWTH_SEEN_STORAGE_KEY,
  growthSeenStorageKey,
} from './useGrowthSinceLastVisit';

const ev = (id: string, actorId: number | null = null): GrowthEvent => ({ id, actorId });

describe('що виросло з минулого разу', () => {
  it('перший візит не рахується приростом', () => {
    /*
     * Свідома розбіжність зі старим `useClusterGrowthFlash`, який на
     * першому візиті повертав `grew`. Для спалаху в 3D це доречно; для
     * підпису «N нових митей» — ні: першого разу нове геть усе, і рядок
     * сказав би парі «ваша історія щойно почалась».
     */
    const summary = summariseGrowth([ev('a'), ev('b')], null);
    expect(summary.firstVisit).toBe(true);
    expect(summary.newCount).toBe(0);
  });

  it('види нових подій — для відгуку кристала (ADR-0261): без повторів, сталий порядок, лише нове', () => {
    const seen = new Set(['memory:1:preserved', 'plan:9:completed']);
    const summary = summariseGrowth([
      ev('wish:3:fulfilled'), ev('memory:1:preserved'), ev('memory:2:preserved'),
      ev('plan:9:completed'), ev('calendar:4:origin'), ev('wish:5:fulfilled'),
    ], seen);
    expect(summary.kinds).toEqual(['calendar', 'memory', 'wish']);
    expect(summariseGrowth([ev('memory:1:preserved')], null).kinds).toEqual([]);
    expect(summariseGrowth([ev('memory:1:preserved')], seen).kinds).toEqual([]);
  });

  it('нічого нового — мовчить', () => {
    const summary = summariseGrowth([ev('a'), ev('b')], new Set(['a', 'b']));
    expect(summary.newCount).toBe(0);
  });

  it('рахує лише те, чого раніше не бачили', () => {
    const summary = summariseGrowth([ev('a'), ev('b'), ev('c')], new Set(['a']));
    expect(summary.newCount).toBe(2);
  });

  it('видалення старих подій не робить приросту', () => {
    // Архів може вщухнути: подію видалили. Бачених ключів більше, ніж
    // подій, — але нових немає, тож і казати нічого.
    const summary = summariseGrowth([ev('a')], new Set(['a', 'b', 'c']));
    expect(summary.newCount).toBe(0);
  });

  it('збирає авторів без повторів і без null', () => {
    const summary = summariseGrowth(
      [ev('a', 2), ev('b', 2), ev('c', null), ev('d', 1)],
      new Set(),
    );
    expect(summary.newCount).toBe(4);
    expect(summary.actorIds).toEqual([1, 2]);
  });
});

describe('«N нових митей»', () => {
  it('українське узгодження «миті» за кількістю', () => {
    // «3 нових митей» читається як машинний переклад. Узгоджувати треба
    // разом із прикметником, не лише іменник.
    expect(momentPhrase(1)).toBe('нова мить');
    expect(momentPhrase(2)).toBe('нові миті');
    expect(momentPhrase(4)).toBe('нові миті');
    expect(momentPhrase(5)).toBe('нових митей');
    expect(momentPhrase(11)).toBe('нових митей');
    expect(momentPhrase(14)).toBe('нових митей');
    expect(momentPhrase(21)).toBe('нова мить');
    expect(momentPhrase(22)).toBe('нові миті');
    expect(momentPhrase(25)).toBe('нових митей');
    expect(momentPhrase(111)).toBe('нових митей');
    expect(momentPhrase(309)).toBe('нових митей');
  });
});

describe('пам’ять візитів на вид', () => {
  /*
   * **ВИМОГА (ADR-0188), знайдена числом на живому порталі.** Того самого
   * дня, на тій самій парі: кристал нарахував 328 подій, риф — 435.
   * Різниця рівно 107 — і це не приріст, а інший знімок порталу: риф
   * читає джерела через `portalSources.ts`, який домішує «сказані» числа
   * онбордингу, а конвеєр кристала їх не бачить. На цій парі домішка
   * рахується так (`declaredShortfall`, справжні рядки з бази):
   *
   *   2022-12-26  сказано 30 фото + 3 серіали, є 1 фото  → 29 + 3 = 32
   *   2023-12-26  сказано 30 фото + 15 фільмів, є 1 фото → 29 + 15 = 44
   *   2024-12-26  сказано 15 фільмів + 16 місць, є 0     → 15 + 16 = 31
   *                                                        разом    107
   *
   * Зі спільним ключем перехід на риф показав би ці 107 як «нові миті» —
   * події, яких пара не додавала. Ключ на вид робить перший візит на риф
   * ПЕРШИМ візитом, тобто мовчанням.
   */
  it('кожен вид пам’ятає свої події', () => {
    const keys = ['crystal', 'tree', 'reef'].map((species) => (
      growthSeenStorageKey(species as 'crystal' | 'tree' | 'reef')
    ));
    expect(new Set(keys).size).toBe(3);
  });

  it('кристал лишається на старому ключі', () => {
    /*
     * Не виняток, а визнання того, чиї події там лежать: ключ писав рівно
     * кристал. Перейменування стерло б парі пам'ять про візити й
     * коштувало б одного зайвого мовчання замість підпису.
     */
    expect(growthSeenStorageKey('crystal')).toBe(GROWTH_SEEN_STORAGE_KEY);
    expect(growthSeenStorageKey('reef')).toBe(`${GROWTH_SEEN_STORAGE_KEY}:reef`);
  });

  it('перший візит виду мовчить, а не рахує приростом увесь знімок', () => {
    // Саме це й рятує риф від «+107»: сховище виду порожнє → `firstVisit`.
    const summary = summariseGrowth([ev('a'), ev('b'), ev('c')], null);
    expect(summary.firstVisit).toBe(true);
  });
});
