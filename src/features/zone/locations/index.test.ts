import { describe, expect, it } from 'vitest';
import { CASES } from '../content/cases';
import { placeholderContent } from '../content/source';
import { DARKROOM_PLACE, FINALE, PLACES } from './index';

describe('усі справи разом', () => {
  it('назви точок і знахідок не повторюються: збережений прогрес знає лише їх', () => {
    for (const list of [PLACES.map(({ id }) => id), PLACES.flatMap(({ targets }) => targets), [...PLACES, FINALE].flatMap(({ points }) => points)]) {
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it('у кожної знахідки є слова, а в кожної справи — рівно один спогад', async () => {
    const { memories } = await placeholderContent.load();
    for (const { id, targets } of PLACES) {
      const { findings, brief, credits } = CASES[id];
      expect(Object.keys(findings).sort(), id).toEqual([...targets].sort());
      expect(targets.filter((target) => memories.has(target)).length, id).toBe(1);
      expect([brief.length > 0, credits.length > 0], id).toEqual([true, true]);
    }
  });

  it('темна кімната — остання справа, а площа стоїть поза чергою', () => {
    expect(PLACES.at(-1)!.id).toBe(DARKROOM_PLACE);
    expect(PLACES).not.toContain(FINALE);
    expect(FINALE.targets).toEqual([]);
    expect(CASES[FINALE.id].brief.length).toBeGreaterThan(0);
  });
});
