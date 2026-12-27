import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GATHER_MS, PART_MS, advanceCrossing, openingCrossing, type CrossingEvent, type HeroCrossing } from './heroCrossing';

const run = (state: HeroCrossing, ...events: CrossingEvent[]) => events.reduce(advanceCrossing, state);
const crystal: HeroCrossing = { phase: 'clear', mounted: 'crystal' };
const toTree: CrossingEvent = { type: 'chosen', artifact: 'tree' };

describe('перехід між героями (ADR-0299)', () => {
  it('стара сцена стоїть, поки туман не зімкнувся; новий герой видно лише намальованим', () => {
    const gathering = run(crystal, toTree);
    expect(gathering).toEqual({ phase: 'gathering', mounted: 'crystal' });
    const waiting = run(gathering, { type: 'covered', artifact: 'tree' });
    expect(waiting).toEqual({ phase: 'waiting', mounted: 'tree' });
    const parting = run(waiting, { type: 'painted' });
    expect(parting.phase).toBe('parting');
    expect(run(parting, { type: 'parted' })).toEqual({ phase: 'clear', mounted: 'tree' });
  });

  it('кадри старої сцени не розводять туман', () => {
    expect(run(crystal, toTree, { type: 'painted' }).phase).toBe('gathering');
  });

  it('передумали на півдорозі — туман розходиться над тим самим героєм', () => {
    expect(run(crystal, toTree, { type: 'chosen', artifact: 'crystal' })).toEqual({ phase: 'parting', mounted: 'crystal' });
  });

  it('передумали під туманом — він стоїть, сцена міняється ще раз', () => {
    expect(run(crystal, toTree, { type: 'covered', artifact: 'tree' }, { type: 'chosen', artifact: 'crystal' }))
      .toEqual({ phase: 'waiting', mounted: 'crystal' });
  });

  it('новий вибір, поки туман розходиться, збирає його знову', () => {
    const parting = run(crystal, toTree, { type: 'covered', artifact: 'tree' }, { type: 'painted' });
    expect(run(parting, { type: 'chosen', artifact: 'crystal' })).toEqual({ phase: 'gathering', mounted: 'tree' });
  });

  it('перший вхід теж під туманом, а без WebGL його немає', () => {
    expect(openingCrossing('tree', true).phase).toBe('waiting');
    expect(openingCrossing('tree', false).phase).toBe('clear');
  });

  it('тривалості в стилях — ті самі, що чекає код', () => {
    const css = readFileSync(join(__dirname, 'heroMist.css'), 'utf8');
    expect(css).toContain(`--gather: ${GATHER_MS}ms`);
    expect(css).toContain(`--part: ${PART_MS}ms`);
    // Туман не завмирає: рівний нескінченний рух на всі три смуги (ADR-0300).
    expect(css).toMatch(/\.hero-mist__flow \{[^}]*animation: mist-flow \d+s linear infinite;/);
    expect(css.match(/\.hero-mist__flow\[data-depth='\w+'\] \{/g)).toHaveLength(3);
    expect(css).toMatch(/\[data-phase='waiting'\] \.hero-mist__ghost \{ animation: ghost-melts/);
  });
});
