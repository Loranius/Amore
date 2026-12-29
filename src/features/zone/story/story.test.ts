import { describe, expect, it } from 'vitest';
import { CASES } from '../content/cases';
import { EMPTY_PROGRESS, type Progress } from '../core/save';
import { PLACES } from '../locations';
import * as dytiatky from '../locations/dytiatky/layout';
import * as shchyt from '../locations/shchyt/layout';
import * as noha from '../locations/noha/layout';
import * as reaktor from '../locations/reaktor/layout';
import * as labor from '../locations/labor/layout';
import * as kivsh from '../locations/kivsh/layout';
import * as kvartyra from '../locations/kvartyra/layout';
import * as lazurnyi from '../locations/lazurnyi/layout';
import * as lis from '../locations/lis/layout';
import * as pripyat from '../locations/pripyat/layout';
import { FINDS_AT } from './finds';
import { amiss, answerOf, blankOf, cameBack, isSolved, isWhole, leafed, leftOn, lined, marked, onward, openBoard, rightIn, roomFor, sniff, stepAt, stepTo, swapped, wayOut, weakThesis, type Attempt } from './rules';
import { BOUQUETS, SHOTS, type Bouquet, type Shot } from './comic';
import { PARTS } from './likeness';
import { BOARDS, CARDS, COMIC, DARE, DRAWER, ELEMENTS, EXAMS, FACES, FINDS, KIN, KIN_PER_ROW, LIKENESS, PASSWORD, PATH, PLOTS, RECIPE, RIDDLES, STOLEN, symbolsOf, WALL_LOOKS, WHERE, WHO, YARD } from './words';

interface Seat { readonly row: number; readonly column: number }

const at = (change: Partial<Progress>): Progress => ({ ...EMPTY_PROGRESS, ...change });
const LAYOUTS = { dytiatky, lis, kivsh, pripyat, kvartyra, lazurnyi, shchyt, noha, reaktor, labor } as const;

/** Усі перестановки: щоб довести, що відповідь одна. */
const orders = (ids: readonly string[]): string[][] =>
  ids.length < 2 ? [[...ids]] : ids.flatMap((id) => orders(ids.filter((one) => one !== id)).map((rest) => [id, ...rest]));

describe('загадки', () => {
  it('жодна не розгадана від початку, а відповідь підходить', () => {
    for (const riddle of Object.values(RIDDLES).map((one) => (one.kind === 'lock' ? { ...one, answer: '0101' } : one.kind === 'atoms' ? { ...one, answer: ['Ni', 'Ca'] } : one))) {
      expect(isSolved(riddle, blankOf(riddle)), riddle.title).toBe(false);
      if (riddle.kind !== 'park' && riddle.kind !== 'trail') expect(isSolved(riddle, answerOf(riddle)), riddle.title).toBe(true);
      expect(new Set(riddle.hints).size).toBe(3);
    }
  });

  it('записки на стенді рідних лишають рівно один порядок', () => {
    const fits = orders(KIN.start).filter((wall) => {
      const [mum, dad, gran, grandad, aunt, uncle] = [1, 2, 3, 4, 5, 6].map((n) => {
        const i = wall.indexOf(`kin-${n}`);
        return { row: Math.floor(i / KIN_PER_ROW), column: i % KIN_PER_ROW };
      }) as [Seat, Seat, Seat, Seat, Seat, Seat];
      return aunt.row === 1 && mum.row === 0 && aunt.column === mum.column
        && dad.row === 1 && gran.row === 1 && Math.abs(dad.column - gran.column) > 1
        && grandad.column === dad.column
        && uncle.column > mum.column;
    });
    expect(fits).toEqual([KIN.answer]);
  });

  it('ніс розрізняє «на місці» і «є, але не там»', () => {
    expect(sniff(RECIPE, ['carrot', 'coffee', 'cherry', 'clay'])).toEqual({ placed: 1, astray: 1 });
    expect(sniff(RECIPE, RECIPE.answer)).toEqual({ placed: 4, astray: 0 });
    expect(sniff(RECIPE, ['', '', '', ''])).toEqual({ placed: 0, astray: 0 });
  });

  it('рецепт справді вгадується за шість спроб, якщо думати', () => {
    // Щоразу перша суміш, яка не суперечить почутому: без жодної хитрості.
    const all = RECIPE.jars.flatMap((a) => RECIPE.jars.flatMap((b) => RECIPE.jars.flatMap((c) => RECIPE.jars.map((d) => [a, b, c, d]))))
      .filter((mix) => new Set(mix).size === 4);
    const worst = Math.max(...all.map((answer) => {
      let left = all, tries = 0;
      for (;;) {
        const guess = left[0]!;
        tries += 1;
        const heard = sniff({ ...RECIPE, answer }, guess);
        if (heard.placed === 4) return tries;
        left = left.filter((mix) => { const { placed, astray } = sniff({ ...RECIPE, answer: mix }, guess); return placed === heard.placed && astray === heard.astray; });
      }
    }));
    expect(worst).toBeLessThanOrEqual(DARE + 1);
  });

  it('майданчик: чотирнадцять ходів, як спроб, і підказка веде до виїзду', () => {
    let place = blankOf(YARD);
    const way = wayOut(YARD, place)!;
    expect(way).toHaveLength(EXAMS.length);
    expect(isSolved(YARD, place)).toBe(false);
    for (const { car, to } of way) {
      const room = roomFor(YARD, place, car);
      expect(to).toBeGreaterThanOrEqual(room.from);
      expect(to).toBeLessThanOrEqual(room.to);
      place = place.map((old, i) => (i === car ? String(to) : old));
    }
    expect(isSolved(YARD, place)).toBe(true);
  });

  it('у списку тринадцять спроб, заглох шість разів, а чотирнадцята порожня', () => {
    expect(EXAMS).toHaveLength(14);
    expect(EXAMS.filter((note) => note.includes('заглох'))).toHaveLength(6);
    expect(EXAMS.at(-1)).toBe('');
  });

  it('доріжка: палець іде далі, назад і навпростець, але не крізь дерево й не двічі', () => {
    const start = blankOf(PATH);
    expect(stepTo(PATH, start, 33)).toEqual(['31', '32', '33']);
    expect(stepTo(PATH, start, 30)).toEqual(start);
    expect(stepTo(PATH, start, 24)).toEqual(start);
    expect(stepTo(PATH, ['31', '32', '33'], 32)).toEqual(['31', '32']);
    expect(leftOn(PATH, start)).toBe(30);
  });

  it('доріжка: підказка звідусіль доводить до колеса крізь усі ліхтарі', () => {
    for (const from of [blankOf(PATH), ['31', '32', '33'], ['31', '25', '24', '18', '12', '6', '0', '1', '2']]) {
      const whole = onward(PATH, from, 99);
      expect(isSolved(PATH, whole)).toBe(true);
      expect(new Set(whole).size).toBe(whole.length);
      whole.slice(1).forEach((cell, i) => expect([1, 6]).toContain(Math.abs(Number(cell) - Number(whole[i]))));
    }
  });

  it('фоторобот: спершу все не те, а кожну частину можна догортати в обидва боки', () => {
    const start = blankOf(LIKENESS);
    expect(amiss(LIKENESS, start)).toBe(PARTS.length);
    expect(LIKENESS.notes).toHaveLength(PARTS.length);
    let attempt = start;
    LIKENESS.answer.forEach((value, part) => {
      const all = LIKENESS.choices[part]!;
      expect([start[part], value].every((one) => all.includes(one!))).toBe(true);
      for (const by of [-1, 1]) {
        let turned = start;
        for (let i = 0; i < all.length && turned[part] !== value; i += 1) turned = leafed(LIKENESS, turned, part, by);
        expect(turned[part]).toBe(value);
      }
      while (attempt[part] !== value) attempt = leafed(LIKENESS, attempt, part, 1);
    });
    expect([amiss(LIKENESS, attempt), isSolved(LIKENESS, attempt)]).toEqual([0, true]);
  });

  it('жодна загадка не просить рахувати час', () => {
    for (const { ask, hints } of Object.values(RIDDLES)) expect([ask, ...hints].join(' ')).not.toMatch(/\d:\d|годин|стріл[кц][иіу] годин/);
  });

  it('цифр шухляди в коді нема', () => {
    expect(DRAWER.answer).toBe('');
    expect(DRAWER.hints[2]).toContain('{date}');
  });

  it('пароля в коді нема, а зі сховища береться лише те, що складається з полиці', () => {
    expect(PASSWORD.answer).toEqual([]);
    expect(PASSWORD.hints[2]).toContain('{atoms}');
    expect(symbolsOf(' Ni  Ca ')).toEqual(['Ni', 'Ca']);
    for (const wrong of ['', 'Ni', 'ni ca', 'Ni Ni', 'Ni Xx', 'toString Ni', 'Ni Ca K O S La']) expect(symbolsOf(wrong), wrong).toEqual([]);
    const numbers = Object.values(ELEMENTS).map(({ number }) => number);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it('комікс: кожен кадр бідніший за попередній, тож порядок рівно один', () => {
    const worth = ({ blooms, paper, bow }: Bouquet) => blooms * 2 + Number(paper) + Number(bow);
    const road = COMIC.answer.map((shot) => worth(BOUQUETS[shot as Shot]));
    road.slice(1).forEach((value, i) => expect(value).toBeLessThan(road[i]!));
    expect([...COMIC.shown].sort()).toEqual([...COMIC.answer].sort());
    expect([...COMIC.answer, 'home']).toEqual(SHOTS);
    // Про кожну крадіжку є слово: без нього відповідь на помилку була б порожня.
    expect(Object.keys(STOLEN)).toEqual(COMIC.answer.slice(1));
  });

  it('комікс: помилка називає вкрадене, що повернулось', () => {
    let attempt = blankOf(COMIC);
    for (const shot of ['coach', 'tram', 'van', 'stop', 'bus']) attempt = lined(attempt, shot);
    expect([cameBack(COMIC, attempt), isSolved(COMIC, attempt)]).toEqual(['coach', false]);
    expect(lined(attempt, 'coach')).toEqual(['tram', 'van', 'stop', 'bus']);
    expect(isSolved(COMIC, ['tram', 'coach'])).toBe(false);
    expect([cameBack(COMIC, COMIC.answer), isSolved(COMIC, COMIC.answer)]).toEqual([null, true]);
  });

  it('Б. — рівно ті, хто крутить пасмо, і щоразу з іншою зачіскою', () => {
    const hers = WALL_LOOKS.flatMap(({ pose }, i) => (pose === 'twist' ? [i] : []));
    expect(hers).toEqual(FACES.answer);
    expect(new Set(hers.map((i) => WALL_LOOKS[i]!.hair)).size).toBe(4);
    let attempt = blankOf(FACES);
    for (const item of [10, 0, 1, 6]) attempt = marked(attempt, item);
    expect(attempt).toEqual(['0', '1', '6', '10']);
    expect([rightIn(FACES, attempt), isSolved(FACES, attempt)]).toEqual([3, false]);
    expect(isSolved(FACES, marked(marked(attempt, 0), 8))).toBe(true);
    expect(isSolved(FACES, WALL_LOOKS.map((_, i) => String(i)))).toBe(false);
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
    for (const board of BOARDS) {
      for (const { options, answer, proof } of board.theses) {
        expect(options).toContain(answer);
        expect(board.proofs).toContain(proof);
        expect(options[0], 'перший варіант не відповідь').not.toBe(answer);
      }
      expect(new Set(board.theses.map(({ proof }) => proof)).size).toBe(board.theses.length);
      expect(board.questions).toHaveLength(board.theses.length);
      for (const id of board.proofs) expect(FINDS[id] ?? Object.values(CASES).some(({ findings }) => findings[id]), id).toBeTruthy();
    }
  });

  const morning = PLACES.filter(({ stage }) => stage === 1).flatMap(({ targets }) => targets);

  it('відкривається, коли закрито весь ранок, і один раз', () => {
    const all = at({ memories: morning, finds: WHO.traces });
    expect(openBoard(BOARDS, PLACES, all)).toBe(WHO);
    expect(openBoard(BOARDS, PLACES, { ...all, memories: morning.slice(1) })).toBeNull();
    expect(openBoard(BOARDS, PLACES, { ...all, solved: ['who'] })).toBeNull();
  });

  it('остання чекає всіх чотирьох вечірніх слідів', () => {
    const evening = PLACES.filter(({ stage }) => stage === 3).flatMap(({ targets }) => targets);
    const all = at({ memories: evening, finds: WHERE.traces });
    expect(openBoard(BOARDS, PLACES, all)).toBe(WHERE);
    expect(openBoard(BOARDS, PLACES, { ...all, finds: WHERE.traces.slice(1) })).toBeNull();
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
    expect(step({ memories: clues, finds: [plot.trace], solved: [plot.riddle!] })).toEqual({ kind: 'target', id: 'dyt-kit' });
    expect(step({ memories: [...clues, 'dyt-kit'] })).toEqual({ kind: 'done' });
  });

  it('слід без загадки сам відмикає артефакт', () => {
    const step = (finds: readonly string[]) => stepAt(noha.TARGETS, PLOTS.noha!, at({ memories: ['noh-card', 'noh-recipe'], finds }));
    expect(step([])).toEqual({ kind: 'trace' });
    expect(step(['noh-half'])).toEqual({ kind: 'target', id: 'noh-cream' });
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

  it('кожна загадка місця існує', () => {
    for (const { riddle, solved } of Object.values(PLOTS)) {
      if (riddle === null) expect(solved).toEqual([]);
      else expect(RIDDLES[riddle], riddle).toBeDefined();
    }
  });

  it('у загадок і знахідок нема спільних назв із доказами', () => {
    const ids = [...PLACES.flatMap(({ targets }) => targets), ...Object.keys(FINDS), ...Object.keys(CARDS)];
    expect(new Set(ids).size).toBe(ids.length);
  });
});
