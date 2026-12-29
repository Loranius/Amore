import { describe, expect, it } from 'vitest';
import { CASES } from '../content/cases';
import { FINALE } from '../content/texts';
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
import { amiss, answerOf, blankOf, cameBack, isSolved, leafed, leftOn, lined, marked, onward, openBoard, rightIn, roomFor, stepAt, stepTo, swapped, wayOut } from './rules';
import { BOUQUETS, SHOTS, type Bouquet, type Shot } from './comic';
import { PARTS } from './likeness';
import { ALL_SECRETS, FILM, SECRETS_AT, SECRET_SHAPES, SECRET_WORDS } from './secrets';
import { BOARDS, CARDS, CITY_TALK, COMIC, CONFESSION, DRAWER, ELEMENTS, EXAMS, FACES, FINDS, FOREST_TALK, KIN, KIN_PER_ROW, LIKENESS, PASSWORD, PATH, PLOTS, RIDDLES, STOLEN, STORY, SUSPECTS, symbolsOf, WALL_LOOKS, WHERE, WHO, YARD } from './words';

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

  it.each([['ліс', FOREST_TALK], ['місто', CITY_TALK], ['ательє', CONFESSION]] as const)('допит (%s): бреше рівно один, на решту є відповідь, а викриває його лише правильна причина', (_, talk) => {
    const { voices, answer, nope, reasons, reason } = talk;
    expect(voices.map(({ who }) => who)).toContain(answer);
    voices.forEach(({ who }, i) => {
      expect(SUSPECTS[who], who).toBeDefined();
      expect(nope[i] === '', who).toBe(who === answer);
    });
    expect(reasons).toContain(reason);
    expect(isSolved(talk, [answer, ''])).toBe(false);
    expect(isSolved(talk, [answer, reasons.find((one) => one !== reason)!])).toBe(false);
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
  it('приймає висновок лише разом із папером', () => {
    expect(isSolved(WHO, answerOf(WHO))).toBe(true);
    expect(isSolved(WHO, [WHO.answer, ''])).toBe(false);
    expect(isSolved(WHO, [WHO.answer, 'kiv-exams'])).toBe(false);
  });

  it('два короткі кроки: три версії, два папери з цього ж етапу, і на кожну хибну версію є відповідь', () => {
    for (const board of BOARDS) {
      if (board.kind !== 'board') continue;
      const { options, answer, nope, proofs, proof, traces } = board;
      expect(options).toHaveLength(3);
      expect(options).toContain(answer);
      options.forEach((one, i) => expect(nope[i] === '', one).toBe(one === answer));
      expect(proofs).toHaveLength(2);
      expect(proofs).toContain(proof);
      for (const id of proofs) expect(traces, id).toContain(id);
    }
  });

  const morning = PLACES.filter(({ stage }) => stage === 1).flatMap(({ targets }) => targets);

  it('відкривається, коли закрито весь ранок, і один раз', () => {
    const all = at({ memories: morning, finds: WHO.traces });
    expect(openBoard(BOARDS, PLACES, all)).toBe(WHO);
    expect(openBoard(BOARDS, PLACES, { ...all, memories: morning.slice(1) })).toBeNull();
    expect(openBoard(BOARDS, PLACES, { ...all, solved: ['who'] })).toBeNull();
  });

  it('допит у місті чекає лише свого місця, а не всього етапу', () => {
    const city = PLACES.find(({ id }) => id === CITY_TALK.place)!;
    const all = at({ memories: city.targets, finds: CITY_TALK.traces });
    expect(openBoard(BOARDS, PLACES, all)).toBe(CITY_TALK);
    expect(openBoard(BOARDS, PLACES, { ...all, memories: city.targets.slice(1) })).toBeNull();
    expect(openBoard(BOARDS, PLACES, { ...all, solved: [CITY_TALK.id] })).toBeNull();
  });

  it('остання чекає всіх чотирьох вечірніх слідів', () => {
    const evening = PLACES.filter(({ stage }) => stage === 3).flatMap(({ targets }) => targets);
    const all = at({ memories: evening, finds: WHERE.traces });
    expect(openBoard(BOARDS, PLACES, all)).toBe(WHERE);
    expect(openBoard(BOARDS, PLACES, { ...all, finds: WHERE.traces.slice(0, -1) })).toBeNull();
  });

  it('останній допит іде одразу за останньою дошкою, і винна в ньому провідниця', () => {
    const evening = PLACES.filter(({ stage }) => stage === 3).flatMap(({ targets }) => targets);
    const all = at({ memories: evening, finds: WHERE.traces, solved: [WHERE.id] });
    expect(openBoard(BOARDS, PLACES, all)).toBe(CONFESSION);
    expect(openBoard(BOARDS, PLACES, { ...all, solved: [WHERE.id, CONFESSION.id] })).toBeNull();
    expect(isSolved(CONFESSION, ['guide', CONFESSION.reason])).toBe(true);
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
    const ids = [...PLACES.flatMap(({ targets }) => targets), ...Object.keys(FINDS), ...Object.keys(CARDS), ...ALL_SECRETS.map(({ id }) => id)];
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('чия це Зона', () => {
  it('зізнання чує кожна, а не лише та, що зібрала всю плівку', () => {
    expect(FINALE.truth.join(' ')).toContain('це твоє місце');
    expect(FINALE.guests.join(' ')).not.toContain('твоє місце');
  });

  it('сном чи уявою провідниця цього не називає', () => {
    const said = JSON.stringify([CASES, FILM, STORY, FINALE]);
    expect(said).not.toMatch(/наснил|прокин|підсвідом|внутрішн\S* світ|уві сні/i);
  });
});

describe('парі', () => {
  it('рахунок названо один раз, а репліки про візитки його не натякають', () => {
    expect(STORY.firstCard).toContain('парі');
    for (const [id, [back, reply]] of Object.entries(CARDS)) {
      expect(back, id).toMatch(/^На звороті: «/);
      expect(reply, id).not.toMatch(/тво[яєї]\.?$/i);
    }
  });
});

describe('секрети', () => {
  it('кожен має слова, силует і точку, з якої дістає фотоапарат', () => {
    for (const [place, secrets] of Object.entries(SECRETS_AT)) {
      const { POINTS } = LAYOUTS[place as keyof typeof LAYOUTS];
      for (const { id, at: spot, reach, sees } of secrets) {
        expect(SECRET_WORDS[id]!.said.length, id).toBeGreaterThan(0);
        expect(SECRET_SHAPES[id], id).toBeDefined();
        expect(sees.length, id).toBeGreaterThan(0);
        for (const from of sees) {
          const eye = POINTS.find((point) => point.id === from)!.at;
          expect(Math.hypot(eye.x - spot.x, eye.z - spot.z), `${id}: ${from}`).toBeLessThan(reach);
        }
      }
    }
  });

  // В ательє вони сидять на дивані, що стоїть під стіною: дороги він не займає.
  it('жоден не стоїть на дорозі між точками', () => {
    for (const [place, secrets] of Object.entries(SECRETS_AT)) {
      const { POINTS } = LAYOUTS[place as keyof typeof LAYOUTS];
      for (const from of POINTS) for (const link of from.links) {
        const to = POINTS.find((point) => point.id === link)!;
        const via = from.via?.[link] ?? [...(to.via?.[from.id] ?? [])].reverse();
        const road = [from.at, ...via, to.at];
        road.slice(1).forEach((b, i) => {
          const a = road[i]!, dx = b.x - a.x, dz = b.z - a.z;
          for (const { id, base } of secrets) {
            const t = Math.min(1, Math.max(0, ((base.x - a.x) * dx + (base.z - a.z) * dz) / (dx * dx + dz * dz)));
            expect(Math.hypot(base.x - a.x - t * dx, base.z - a.z - t * dz), `${id}: ${from.id}–${link}`).toBeGreaterThan(place === 'labor' ? 1.4 : 2.4);
          }
        });
      }
    }
  });
});
