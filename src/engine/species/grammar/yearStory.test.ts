import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildCrystalV2Model, type CrystalV2Snapshot } from '../crystalV2/model';
import { buildTreeV2Model } from '../treeV2/model';
import { wholePercents, yearStories, type YearStory, type YearSubject } from './yearStory';

// ============================================================
// Історія року (ADR-0299): розклад розміру мусить бути правдою моделі. Тому
// тести питають не формулу, а саму модель: прибрати записи — і подивитись,
// скільки лишилось.
// ============================================================

const TWIN = fileURLToPath(new URL('../../../../tools/crystal_twin/', import.meta.url));
const BUSY = JSON.parse(readFileSync(`${TWIN}fixtures/busy.json`, 'utf8')) as CrystalV2Snapshot;

const crystal = (s: CrystalV2Snapshot): YearSubject => ({ species: 'crystal', model: buildCrystalV2Model(s) });
const tree = (s: CrystalV2Snapshot): YearSubject => ({ species: 'tree', model: buildTreeV2Model(s), form: 'oak' });
const share = (story: YearStory, cause: string) => story.parts.find((p) => p.cause === cause)?.share ?? 0;

const base: CrystalV2Snapshot = { startDate: '2020-03-01', asOf: '2024-06-01', partners: { red: 2, blue: 1 } };

describe.each([['кристал', crystal], ['дерево', tree]] as const)('%s: розклад року', (_, subjectOf) => {
  it('частки кожного року складаються рівно в ціле, і жодна не від’ємна', () => {
    for (const story of yearStories(subjectOf(BUSY), BUSY)) {
      expect(story.parts.reduce((sum, p) => sum + p.share, 0)).toBeCloseTo(1, 12);
      for (const part of story.parts) expect(part.share).toBeGreaterThan(0);
    }
  });

  it('частка часу — рівно те, що лишиться від розміру року без його записів', () => {
    const lived: CrystalV2Snapshot = { ...base, plans: [1, 2, 3, 4].map((id) => ({ id, date: '2021-05-05' })) };
    const full = yearStories(subjectOf(lived), lived)[1]!;
    const empty = yearStories(subjectOf(base), base)[1]!;
    expect(share(full, 'time')).toBeCloseTo(empty.size / full.size, 5);
    expect(share(full, 'plans')).toBeCloseTo(1 - empty.size / full.size, 5);
  });

  it('порожній рік виріс лише від часу', () => {
    for (const story of yearStories(subjectOf(base), base)) expect(story.parts).toEqual([{ cause: 'time', count: 0, share: 1 }]);
  });

  it('час — корінь, останній; записи — від найвагомішого', () => {
    const s: CrystalV2Snapshot = {
      ...base,
      memories: [{ id: 1, date: '2020-04-01' }],
      plans: [1, 2, 3].map((id) => ({ id, date: '2020-05-01' })),
      daysOff: ['2020-06-01'],
    };
    expect(yearStories(subjectOf(s), s)[0]!.parts.map((p) => p.cause)).toEqual(['plans', 'memories', 'daysOff', 'time']);
  });

  it('віха рахується один раз, з вагою події й віхи разом', () => {
    const s: CrystalV2Snapshot = { ...base, events: [{ id: 1, date: '2020-04-01', isMilestone: true }, { id: 2, date: '2020-04-02' }] };
    const [first] = yearStories(subjectOf(s), s);
    expect(first!.parts.map((p) => [p.cause, p.count])).toEqual([['milestones', 1], ['events', 1], ['time', 0]]);
    expect(share(first!, 'milestones') / share(first!, 'events')).toBeCloseTo(3, 9);
  });

  it('переглянуте розміру не додає, але рік про нього пам’ятає', () => {
    const s: CrystalV2Snapshot = { ...base, media: [{ id: 1, date: '2020-04-01' }] };
    const [first] = yearStories(subjectOf(s), s);
    expect(share(first!, 'media')).toBe(0);
    expect(first!.media).toBe(1);
  });

  it('межі року — від річниці до дня перед наступною; останній рік триває', () => {
    const stories = yearStories(subjectOf(base), base);
    expect(stories.map((s) => [s.from, s.to])[0]).toEqual(['2020-03-01', '2021-02-28']);
    expect(stories.map((s) => s.current)).toEqual([false, false, false, false, true]);
  });

  it('місця за розміром — усі різні, перше в найбільшого', () => {
    const stories = yearStories(subjectOf(BUSY), BUSY);
    expect(stories.map((s) => s.rank).sort((a, b) => a - b)).toEqual(stories.map((_s, i) => i + 1));
    const biggest = stories.reduce((a, b) => (b.size > a.size ? b : a));
    expect(biggest.rank).toBe(1);
  });
});

describe('кристал: що ще зробив рік', () => {
  it('місця дають рівно стільки нахилу, скільки рік втратив би без них', () => {
    const s: CrystalV2Snapshot = { ...base, places: [1, 2].map((id) => ({ id, date: '2020-05-01' })), memories: [{ id: 1, date: '2020-04-01' }] };
    const got = yearStories(crystal(s), s)[0]!.crystal!;
    const without = yearStories(crystal(base), base)[0]!.crystal!;
    expect(got.leanFromPlaces).toBeGreaterThan(0);
    expect(got.lean - got.leanFromPlaces).toBeCloseTo(without.lean, 5);
  });
});

describe('цілі відсотки', () => {
  it('завжди дають сто', () => {
    for (const shares of [[1 / 3, 1 / 3, 1 / 3], [0.005, 0.005, 0.99], [1]]) {
      expect(wholePercents(shares).reduce((a, b) => a + b, 0)).toBe(100);
    }
    expect(wholePercents([1 / 3, 1 / 3, 1 / 3])).toEqual([34, 33, 33]);
  });
});
