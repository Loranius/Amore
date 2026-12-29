import { describe, expect, it } from 'vitest';
import { CASES } from '../content/cases';
import { EMPTY_PROGRESS, type Progress } from '../core/save';
import { PLACES } from '../locations';
import * as dytiatky from '../locations/dytiatky/layout';
import * as kivsh from '../locations/kivsh/layout';
import * as lis from '../locations/lis/layout';
import { FINDS_AT } from './finds';
import { answerOf, blankOf, blend, isSolved, isWhole, mixFault, openBoard, stepAt, swapped, weakThesis, type Attempt } from './rules';
import { BOARDS, CARDS, CREAM, EXAMS, FINDS, GARAGE, PLOTS, PORTRAITS, RIDDLES, WHO } from './words';

const at = (change: Partial<Progress>): Progress => ({ ...EMPTY_PROGRESS, ...change });
const LAYOUTS = { dytiatky, lis, kivsh } as const;

/** Усі перестановки: щоб довести, що відповідь одна. */
const orders = (ids: readonly string[]): string[][] =>
  ids.length < 2 ? [[...ids]] : ids.flatMap((id) => orders(ids.filter((one) => one !== id)).map((rest) => [id, ...rest]));

describe('загадки', () => {
  it('жодна не розгадана від початку, а відповідь підходить', () => {
    for (const riddle of Object.values(RIDDLES)) {
      expect(isSolved(riddle, blankOf(riddle)), riddle.title).toBe(false);
      expect(isSolved(riddle, answerOf(riddle)), riddle.title).toBe(true);
      expect(new Set(riddle.hints).size).toBe(3);
    }
  });

  it('три написи під портретами лишають рівно один порядок', () => {
    const fits = orders(PORTRAITS.start).filter((row) => {
      const [scarf, braid, tail, loose] = ['scarf', 'braid', 'tail', 'loose'].map((id) => row.indexOf(id)) as [number, number, number, number];
      return scarf === braid + 1 && tail < braid && loose > 0 && loose < 3;
    });
    expect(fits).toEqual([PORTRAITS.answer]);
  });

  it('записка про крем лишає рівно одну суміш', () => {
    const fits: number[][] = [];
    for (let honey = 0; honey <= 6; honey += 1) {
      for (let copper = 0; copper + honey <= 6; copper += 1) {
        const cherry = 6 - honey - copper;
        if (honey === copper + cherry && cherry > 0 && cherry < copper && cherry < honey) fits.push([honey, copper, cherry]);
      }
    }
    expect(fits).toEqual([CREAM.parts.map(({ answer }) => answer)]);
  });

  it('код замка справді стоїть у списку іспитів', () => {
    const years = EXAMS.filter(({ month }) => month === 'Травень').length - 1;
    const taken = EXAMS.filter(({ held }) => held).length;
    const cones = EXAMS.reduce((sum, exam) => sum + exam.cones, 0);
    expect(`${years}${taken}${cones}`).toBe(GARAGE.answer);
  });

  it('суміш каже, чим не схожа', () => {
    expect(mixFault(CREAM, ['0', '0', '0'])).toBe('dry');
    expect(mixFault(CREAM, ['1', '0', '0'])).toBe('count');
    expect(mixFault(CREAM, ['6', '0', '0'])).toBe('light');
    expect(mixFault(CREAM, ['0', '0', '6'])).toBe('dark');
    expect(blend(CREAM, ['0', '0', '0'])).toBeNull();
    expect(blend(CREAM, ['2', '0', '0'])).toEqual([232, 172, 74]);
  });

  it('два фото міняються місцями', () => {
    expect(swapped(['а', 'б', 'в'], 0, 2)).toEqual(['в', 'б', 'а']);
  });
});

describe('дошка', () => {
  it('приймає версію лише цілою й показує перше слабке місце', () => {
    const right = answerOf(WHO);
    expect(weakThesis(WHO, right)).toBe(-1);
    const wrong: Attempt = right.map((value, i) => (i === 3 ? 'kiv-card' : value));
    expect([isSolved(WHO, wrong), weakThesis(WHO, wrong)]).toEqual([false, 1]);
    expect(isWhole(blankOf(WHO))).toBe(false);
  });

  it('правильні висновки й докази справді є на столі, і кожен доказ один раз', () => {
    for (const { options, answer, proof } of WHO.theses) {
      expect(options).toContain(answer);
      expect(WHO.proofs).toContain(proof);
      expect(options[0], 'перший варіант не відповідь').not.toBe(answer);
    }
    expect(new Set(WHO.theses.map(({ proof }) => proof)).size).toBe(WHO.theses.length);
    expect(WHO.questions).toHaveLength(WHO.theses.length);
    for (const id of WHO.proofs) expect(FINDS[id] ?? Object.values(CASES).some(({ findings }) => findings[id]), id).toBeTruthy();
  });

  const morning = PLACES.filter(({ stage }) => stage === 1).flatMap(({ targets }) => targets);

  it('відкривається, коли закрито весь ранок, і один раз', () => {
    const all = at({ memories: morning, finds: WHO.traces });
    expect(openBoard(BOARDS, PLACES, all)).toBe(WHO);
    expect(openBoard(BOARDS, PLACES, { ...all, memories: morning.slice(1) })).toBeNull();
    expect(openBoard(BOARDS, PLACES, { ...all, solved: ['who'] })).toBeNull();
  });

  it('старому прогресу без слідів її не показують', () => {
    expect(openBoard(BOARDS, PLACES, at({ memories: morning }))).toBeNull();
  });
});

describe('хід справи', () => {
  const targets = dytiatky.TARGETS, plot = PLOTS.dytiatky!;
  const clues = ['dyt-permit', 'dyt-report'];

  it('докази, слід, загадка, артефакт', () => {
    const step = (change: Partial<Progress>) => stepAt(targets, plot, at(change));
    expect(step({})).toEqual({ kind: 'target', id: 'dyt-permit' });
    expect(step({ memories: clues })).toEqual({ kind: 'trace' });
    expect(step({ memories: clues, finds: [plot.trace] })).toEqual({ kind: 'riddle' });
    expect(step({ memories: clues, finds: [plot.trace], solved: [plot.riddle] })).toEqual({ kind: 'target', id: 'dyt-kit' });
    expect(step({ memories: [...clues, 'dyt-kit'] })).toEqual({ kind: 'done' });
  });

  it('слід, знятий завчасно, черги не ламає, а місце без сюжету йде як раніше', () => {
    expect(stepAt(targets, plot, at({ finds: [plot.trace] }))).toEqual({ kind: 'target', id: 'dyt-permit' });
    expect(stepAt(targets, null, at({ memories: clues }))).toEqual({ kind: 'target', id: 'dyt-kit' });
  });
});

describe('сліди й візитки', () => {
  it('на кожному місці сюжету є слід і візитка, і їх видно звідти, де стоять', () => {
    expect(Object.keys(FINDS_AT)).toEqual(Object.keys(PLOTS));
    for (const [place, { POINTS }] of Object.entries(LAYOUTS)) {
      const finds = FINDS_AT[place as keyof typeof LAYOUTS]!;
      expect(finds.map(({ kind }) => kind)).toEqual(['trace', 'card']);
      expect(finds[0]!.id).toBe(PLOTS[place as keyof typeof LAYOUTS]!.trace);
      expect(CARDS[finds[1]!.id]).toBeDefined();
      for (const { id, at: spot, turn, reach, sees } of finds) {
        for (const from of sees) {
          const eye = POINTS.find((point) => point.id === from)?.at;
          expect(eye, `${id}: ${from}`).toBeDefined();
          const dx = eye!.x - spot.x, dz = eye!.z - spot.z, far = Math.hypot(dx, dz);
          expect(far, id).toBeLessThan(reach);
          // Аркуш повернутий лицем до того, хто дивиться.
          expect((dx * Math.sin(turn[1]) + dz * Math.cos(turn[1])) / far, id).toBeGreaterThan(0.6);
        }
      }
    }
  });

  it('у загадок і знахідок нема спільних назв із доказами', () => {
    const ids = [...PLACES.flatMap(({ targets }) => targets), ...Object.keys(FINDS), ...Object.keys(CARDS)];
    expect(new Set(ids).size).toBe(ids.length);
  });
});
