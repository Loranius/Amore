// Аркуш загадки: стенд рідних, баночки, майданчик автошколи, доріжка парком,
// стрілки, замок, елементи, комікс, портрети й дошка розслідування. Спроба живе, доки жива сторінка: відклала — повернулась до того ж.
import { CASES } from '../content/cases';
import type { ZoneContent } from '../content/source';
import { drawShot, type Shot } from '../story/comic';
import { drawPortrait } from '../story/portraits';
import { blankOf, cameBack, isSolved, isWhole, later, leftOn, lined, marked, NOTHING, onward, rightIn, roomFor, sniff, stepTo, swapped, wayOut, weakThesis, type Attempt, type Drive, type Park, type Trail } from '../story/rules';
import { BOARDS, ELEMENTS, FINDS, HOUR, JARS, KIN, SHOT_NAMES, STOLEN, STORY, WALL_LOOKS, withNames, type AnyRiddle } from '../story/words';
import { button, element } from './dom';

export interface RiddleHandlers {
  /** `aside` — слово про те, як саме впоралась; null — нічого особливого. */
  onSolved(id: string, aside: string | null): void;
  onRiddleLater(): void;
}

type Words = Pick<ZoneContent, 'kin' | 'date' | 'atoms'>;

const SVG = 'http://www.w3.org/2000/svg';

/** Назва паперу на дошці: слід або звичайний доказ. */
const paperName = (id: string): string =>
  FINDS[id]?.title ?? Object.values(CASES).map(({ findings }) => findings[id]?.title).find(Boolean) ?? id;

export class RiddleSheet {
  readonly root = element('div', 'zone-riddle');
  private readonly sheet = element('div', 'zone-riddle-sheet');
  private readonly title = element('h2', '');
  private readonly ask = element('p', 'zone-riddle-ask');
  private readonly table = element('div', 'zone-riddle-table');
  private readonly reply = element('p', 'zone-riddle-reply');
  private readonly checkButton: HTMLButtonElement;
  private readonly attempts = new Map<string, Attempt>();
  private readonly asked = new Map<string, number>();
  /** Баночки: що вже нюхали, за загадкою. */
  private readonly tries = new Map<string, readonly Attempt[]>();
  /** Майданчик: скільки ходів зроблено. */
  private readonly moves = new Map<string, number>();
  private shown: Drive | null = null;
  private words: Words = { kin: [], date: '', atoms: [] };
  private id = '';
  private riddle!: AnyRiddle;
  private attempt: Attempt = [];
  /** Порядок: котре фото вже взято. Дошка: котре поле розгорнуто. */
  private held: number | null = null;

  constructor(private readonly handlers: RiddleHandlers) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.reply.setAttribute('role', 'status');
    this.checkButton = button('zone-riddle-check', '', '', () => (this.byHand ? this.again() : this.check()));
    const quiet = element('div', 'zone-riddle-quiet');
    quiet.append(button('', STORY.ask, STORY.ask, () => this.hint()), button('', STORY.later, STORY.later, handlers.onRiddleLater));
    this.sheet.append(this.title, this.ask, this.table, this.reply, this.checkButton, quiet);
    this.root.append(this.sheet);
  }

  open(id: string, riddle: AnyRiddle, words: Words): void {
    this.words = words;
    this.shown = null;
    this.id = id;
    this.riddle = riddle;
    this.attempt = this.attempts.get(id) ?? blankOf(riddle);
    this.held = null;
    this.root.setAttribute('aria-label', riddle.title);
    this.title.textContent = riddle.title;
    this.ask.textContent = riddle.ask;
    // «Спочатку» — не головна дія: на майданчику головне — самі машини.
    this.checkButton.classList.toggle('is-quiet', this.byHand);
    this.checkButton.textContent = riddle.check;
    this.checkButton.setAttribute('aria-label', riddle.check);
    this.say('');
    this.lay();
    this.sheet.scrollTop = 0;
    this.sheet.tabIndex = -1;
    this.sheet.focus({ preventScroll: true });
  }

  private say(words: string, wrong = false): void {
    this.reply.textContent = words;
    this.reply.classList.toggle('is-wrong', wrong);
    if (words) this.reply.scrollIntoView({ block: 'nearest' });
    if (wrong) this.reply.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }

  private change(attempt: Attempt): void {
    this.attempt = attempt;
    this.attempts.set(this.id, attempt);
    this.shown = null;
    this.say('');
    this.lay();
  }

  private put(at: number, value: string): void {
    this.change(this.attempt.map((old, i) => (i === at ? value : old)));
  }

  private check(): void {
    const { riddle, attempt, id } = this;
    if (riddle.kind === 'recipe' && isWhole(attempt)) {
      const before = this.tries.get(id) ?? [];
      if (before.some((old) => old.join() === attempt.join())) {
        this.say(STORY.sameAgain, true);
        return;
      }
      this.tries.set(id, [...before, attempt]);
      this.lay();
    }
    if (isSolved(riddle, attempt)) {
      this.handlers.onSolved(id, riddle.kind === 'recipe' ? STORY.dared(this.tries.get(id)!.length) : null);
      return;
    }
    if (riddle.kind === 'recipe' && isWhole(attempt)) {
      const { placed, astray } = sniff(riddle, attempt);
      this.say(STORY.sniffed(placed, astray));
    } else if (riddle.kind === 'recipe') this.say(STORY.jarsLeft, true);
    else if (riddle.kind === 'pick') this.say(attempt.length === riddle.answer.length ? STORY.recognised(rightIn(riddle, attempt)) : STORY.markFour, true);
    else if (riddle.kind === 'journey') {
      const back = cameBack(riddle, attempt);
      this.say(attempt.length < riddle.answer.length || back === null ? STORY.notWhole : STORY.cameBack(STOLEN[back]!), true);
    } else if (!isWhole(attempt)) this.say(STORY.notWhole, true);
    else if (riddle.kind === 'atoms') this.say(STORY.noAnswer, true);
    else if (riddle.kind !== 'park' && riddle.kind !== 'trail') this.say(STORY.wrong[riddle.kind], true);
  }

  /** Те, що пересувають руками, звіряє себе саме: головна кнопка там лише починає спочатку. */
  private get byHand(): boolean {
    return this.riddle.kind === 'park' || this.riddle.kind === 'trail';
  }

  private again(): void {
    this.moves.set(this.id, 0);
    this.change(blankOf(this.riddle));
  }

  /** Натяк, напрямок, відповідь: далі нікуди, тож остання повторюється. */
  private hint(): void {
    const tier = this.asked.get(this.id) ?? 0;
    this.asked.set(this.id, tier + 1);
    const { riddle } = this;
    if (riddle.kind === 'park' && tier >= 2) {
      this.shown = wayOut(riddle, this.attempt)?.[0] ?? null;
      this.lay();
      this.say(STORY.showMove);
      return;
    }
    if (riddle.kind === 'trail' && tier >= 2) {
      this.change(onward(riddle, this.attempt, 4));
      if (isSolved(riddle, this.attempt)) this.check();
      else this.say(STORY.stuck);
      return;
    }
    const words = withNames(riddle.hints[Math.min(tier, 2)]!, this.names());
    if (riddle.kind !== 'board' || tier !== 1) {
      this.say(words);
      return;
    }
    // Слабке місце — лише там, де версію вже складено: порожнє вона бачить і сама.
    const weak = weakThesis(riddle, this.attempt);
    this.say(weak < 0 ? STORY.holds : words + this.questions[weak]!.toLowerCase());
  }

  // ── Стіл ────────────────────────────────────────────────

  private lay(): void {
    const { riddle } = this;
    this.table.dataset.kind = riddle.kind;
    // Перемальовуємо цілком: фокус повертаємо на ту саму кнопку.
    const focused = [...this.table.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    this.table.replaceChildren(...{ order: () => this.order(), recipe: () => this.recipe(), park: () => this.park(), trail: () => this.trail(), clock: () => this.clock(), lock: () => this.lock(), atoms: () => this.atoms(), journey: () => this.journey(), pick: () => this.faces(), board: () => this.board() }[riddle.kind]());
    if (focused >= 0) this.table.querySelectorAll('button')[focused]?.focus({ preventScroll: true });
  }

  private names(): ReadonlyMap<string, string> {
    const { kin, date, atoms } = this.words;
    return new Map([...kin.map(({ id, name }) => [id, name] as const), ['date', date], ['atoms', atoms.join(', ')]]);
  }

  private order(): HTMLElement[] {
    const names = this.names();
    const wall = element('div', 'zone-kin');
    this.attempt.forEach((id, i) => {
      const photo = this.words.kin.find((one) => one.id === id)?.photo ?? null;
      // На фото ім'я не підписано: упізнати — половина загадки. Без фото лишається ім'я.
      const card = button(this.held === i ? 'is-held' : '', photo ? `Фото на місці ${i + 1}` : `${i + 1}. ${names.get(id) ?? id}`, '', () => {
        if (this.held === null || this.held === i) {
          this.held = this.held === i ? null : i;
          this.lay();
          return;
        }
        const from = this.held;
        this.held = null;
        this.change(swapped(this.attempt, from, i));
      });
      card.setAttribute('aria-pressed', String(this.held === i));
      if (photo) {
        const image = element('img', '');
        image.src = photo;
        image.alt = '';
        image.draggable = false;
        card.append(image);
      } else card.append(element('b', '', names.get(id) ?? id));
      wall.append(card);
    });
    const notes = element('ul', 'zone-riddle-notes');
    notes.append(...KIN.notes.map((words) => element('li', '', withNames(words, names))));
    return [wall, notes];
  }

  private recipe(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'recipe') return [];
    const row = element('div', 'zone-recipe');
    attempt.forEach((id, i) => {
      const slot = button(id === NOTHING ? '' : 'is-set', id === NOTHING ? `Місце ${i + 1}, порожнє` : `Прибрати: ${JARS[id]!.name}`, '', () => this.put(i, NOTHING));
      slot.disabled = id === NOTHING;
      slot.append(id === NOTHING ? element('span', '', `${i + 1}`) : jar(id, true));
      row.append(slot);
    });
    const shelf = element('div', 'zone-shelf');
    shelf.append(...riddle.jars.map((id) => {
      const pick = button('', `Додати: ${JARS[id]!.name}`, '', () => this.put(attempt.indexOf(NOTHING), id));
      pick.disabled = attempt.includes(id) || isWhole(attempt);
      pick.append(jar(id, true));
      return pick;
    }));
    const past = element('ol', 'zone-sniffs');
    past.append(...(this.tries.get(this.id) ?? []).map((old) => {
      const item = element('li', '');
      const { placed, astray } = sniff(riddle, old);
      item.append(...old.map((id) => jar(id, false)), element('span', '', STORY.sniffed(placed, astray)));
      item.setAttribute('aria-label', `${old.map((id) => JARS[id]!.name).join(', ')}. ${STORY.sniffed(placed, astray)}`);
      return item;
    }));
    return [row, shelf, past];
  }

  private park(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'park') return [];
    const yard = element('div', 'zone-yard');
    yard.style.setProperty('--cells', String(riddle.size));
    yard.append(element('span', 'zone-yard-exit', STORY.exit));
    riddle.cars.forEach(({ across, line, length }, i) => {
      const car = button(i === 0 ? 'is-hers' : `is-${i % 4}`, STORY.car(i), '', () => undefined);
      const at = Number(attempt[i]);
      car.style.setProperty('--x', String(across ? at : line));
      car.style.setProperty('--y', String(across ? line : at));
      car.classList.add(across ? 'is-across' : 'is-down');
      car.style.setProperty('--length', String(length));
      car.append(element('i', ''));
      if (i === 0) car.append(element('b', '', 'У'));
      if (this.shown?.car === i) {
        const ahead = this.shown.to > at;
        car.classList.add('is-shown');
        car.append(element('em', '', across ? (ahead ? '→' : '←') : ahead ? '↓' : '↑'));
      }
      this.drive(car, riddle, i, yard);
      yard.append(car);
    });
    return [yard, element('p', 'zone-riddle-count', STORY.moves(this.moves.get(this.id) ?? 0))];
  }

  private trail(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'trail') return [];
    const { width, height } = riddle;
    const map = document.createElementNS(SVG, 'svg');
    map.setAttribute('class', 'zone-trail');
    map.setAttribute('viewBox', `0 0 ${width} ${height}`);
    map.setAttribute('role', 'img');
    map.setAttribute('aria-label', STORY.lamps(leftOn(riddle, attempt)));
    const middle = (cell: number) => [(cell % width) + 0.5, Math.floor(cell / width) + 0.5] as const;
    const draw = (name: string, values: Readonly<Record<string, string | number>>) => {
      const shape = document.createElementNS(SVG, name);
      for (const [key, value] of Object.entries(values)) shape.setAttribute(key, String(value));
      map.append(shape);
      return shape;
    };
    const dot = (cell: number, r: number, kind: string) => { const [cx, cy] = middle(cell); draw('circle', { cx, cy, r, class: kind }); };
    for (let cell = 0; cell < width * height; cell += 1) {
      if (riddle.trees.includes(cell)) dot(cell, 0.4, 'is-tree');
      else dot(cell, 0.15, attempt.includes(String(cell)) ? 'is-lit' : 'is-lamp');
    }
    draw('polyline', { points: attempt.map((cell) => middle(Number(cell)).join()).join(' '), class: 'is-way' });
    const [wx, wy] = middle(riddle.to);
    dot(riddle.to, 0.36, 'is-wheel');
    for (let i = 0; i < 4; i += 1) {
      const x = Math.cos((i * Math.PI) / 4) * 0.36, y = Math.sin((i * Math.PI) / 4) * 0.36;
      draw('line', { x1: wx - x, y1: wy - y, x2: wx + x, y2: wy + y, class: 'is-spoke' });
    }
    dot(Number(attempt.at(-1)), 0.3, 'is-head');
    const [hx, hy] = middle(Number(attempt.at(-1)));
    draw('text', { x: hx, y: hy + 0.12, class: 'is-name' }).textContent = 'Д.';
    this.lead(map, riddle);
    return [map as unknown as HTMLElement, element('p', 'zone-riddle-count', STORY.lamps(leftOn(riddle, attempt)))];
  }

  /** Лінія йде за пальцем. Після кожного кроку карта нова, тож рух слухає вікно, а не вона. */
  private lead(map: SVGSVGElement, trail: Trail): void {
    const cellAt = (event: PointerEvent, box: DOMRect) => {
      const x = Math.floor(((event.clientX - box.left) / box.width) * trail.width), y = Math.floor(((event.clientY - box.top) / box.height) * trail.height);
      return x < 0 || y < 0 || x >= trail.width || y >= trail.height ? null : y * trail.width + x;
    };
    map.addEventListener('pointerdown', (event) => {
      const box = map.getBoundingClientRect(), { pointerId } = event;
      const follow = (move: PointerEvent) => {
        const cell = move.pointerId === pointerId ? cellAt(move, box) : null;
        if (cell === null) return;
        const next = stepTo(trail, this.attempt, cell);
        if (next.join() === this.attempt.join()) return;
        this.change(next);
        if (!isSolved(trail, next)) return;
        leave.abort();
        this.check();
      };
      const leave = new AbortController();
      const end = (up: PointerEvent) => { if (up.pointerId === pointerId) leave.abort(); };
      window.addEventListener('pointermove', follow, { signal: leave.signal });
      window.addEventListener('pointerup', end, { signal: leave.signal });
      window.addEventListener('pointercancel', end, { signal: leave.signal });
      follow(event);
    });
  }

  private clock(): HTMLElement[] {
    const time = this.attempt[0]!;
    const [h, m] = time.split(':').map(Number) as [number, number];
    const face = element('div', 'zone-clock');
    face.style.setProperty('--hour', `${(h % 12) * 30 + m / 2}deg`);
    face.style.setProperty('--minute', `${m * 6}deg`);
    face.append(element('i', 'is-hour'), element('i', 'is-minute'));
    for (const [text, side] of [['12', 'top'], ['3', 'right'], ['6', 'bottom'], ['9', 'left']] as const) face.append(element('span', `is-${side}`, text));
    const turn = (label: string, words: string, by: number) => button('', words, label, () => this.put(0, later(time, by)));
    const row = element('div', 'zone-clock-row');
    row.append(
      face, element('strong', '', time),
      turn('−1 год', 'На годину раніше', -60), turn('+1 год', 'На годину пізніше', 60),
      turn('−10 хв', 'На десять хвилин раніше', -10), turn('+10 хв', 'На десять хвилин пізніше', 10),
    );
    const notes = element('ul', 'zone-riddle-notes');
    notes.append(...HOUR.notes.map((words) => element('li', '', words)));
    return [notes, row];
  }

  /** Авто їде за пальцем у межах вільного місця й стає в найближчу клітинку. */
  private drive(car: HTMLButtonElement, park: Park, index: number, yard: HTMLElement): void {
    const { across } = park.cars[index]!;
    const at = Number(this.attempt[index]);
    const { from, to } = roomFor(park, this.attempt, index);
    const settle = (place: number) => {
      if (place === at) return;
      this.moves.set(this.id, (this.moves.get(this.id) ?? 0) + 1);
      this.put(index, String(place));
      if (isSolved(park, this.attempt)) this.check();
    };
    let start: number | null = null;
    const shift = (event: PointerEvent) => {
      const cells = ((across ? event.clientX : event.clientY) - start!) / (yard.clientWidth / park.size);
      return Math.max(from - at, Math.min(to - at, cells));
    };
    car.addEventListener('pointerdown', (event) => {
      start = across ? event.clientX : event.clientY;
      car.setPointerCapture(event.pointerId);
      car.classList.add('is-moving');
    });
    car.addEventListener('pointermove', (event) => {
      if (start !== null) car.style.setProperty(across ? '--x' : '--y', String(at + shift(event)));
    });
    car.addEventListener('pointerup', (event) => {
      if (start === null) return;
      const place = at + Math.round(shift(event));
      start = null;
      car.classList.remove('is-moving');
      car.style.setProperty(across ? '--x' : '--y', String(place));
      settle(place);
    });
    car.addEventListener('pointercancel', () => {
      start = null;
      car.classList.remove('is-moving');
      car.style.setProperty(across ? '--x' : '--y', String(at));
    });
    car.addEventListener('keydown', ({ key }) => {
      const step = key === (across ? 'ArrowRight' : 'ArrowDown') ? 1 : key === (across ? 'ArrowLeft' : 'ArrowUp') ? -1 : 0;
      if (step !== 0 && at + step >= from && at + step <= to) settle(at + step);
    });
  }

  private lock(): HTMLElement[] {
    const dials = element('div', 'zone-dials');
    this.attempt.forEach((digit, i) => {
      const dial = element('div', '');
      const turn = (by: number) => () => this.put(i, String((Number(digit) + by + 10) % 10));
      dial.append(
        button('', `${STORY.up}: цифра ${i + 1}`, '▲', turn(1)),
        element('b', '', digit),
        button('', `${STORY.down}: цифра ${i + 1}`, '▼', turn(-1)),
      );
      dials.append(dial);
    });
    return [dials];
  }

  private atoms(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'atoms') return [];
    const row = element('div', 'zone-recipe');
    row.style.setProperty('--slots', String(attempt.length));
    attempt.forEach((symbol, i) => {
      const slot = button(symbol === NOTHING ? '' : 'is-set', symbol === NOTHING ? `Місце ${i + 1}, порожнє` : `Прибрати: ${symbol}, ${ELEMENTS[symbol]!.name}`, '', () => this.put(i, NOTHING));
      slot.disabled = symbol === NOTHING;
      slot.append(symbol === NOTHING ? element('span', '', `${i + 1}`) : atom(symbol));
      row.append(slot);
    });
    const shelf = element('div', 'zone-elements');
    shelf.append(...riddle.shelf.map((symbol) => {
      const pick = button('', `${symbol}, ${ELEMENTS[symbol]!.name}`, '', () => this.put(attempt.indexOf(NOTHING), symbol));
      pick.disabled = attempt.includes(symbol) || isWhole(attempt);
      pick.append(atom(symbol));
      return pick;
    }));
    return [row, shelf];
  }

  private journey(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'journey') return [];
    const strip = element('div', 'zone-comic');
    const picture = (shot: Shot) => {
      const canvas = element('canvas', '');
      canvas.width = 480;
      canvas.height = 384;
      drawShot(canvas.getContext('2d')!, shot, 0, 0, 480);
      return canvas;
    };
    strip.append(...riddle.shown.map((id) => {
      const shot = id as Shot;
      const place = attempt.indexOf(id) + 1;
      const card = button(place ? 'is-set' : '', place ? `${SHOT_NAMES[shot]}, кадр ${place}` : SHOT_NAMES[shot], '', () => this.change(lined(attempt, id)));
      card.setAttribute('aria-pressed', String(place > 0));
      card.append(picture(shot), element('span', '', SHOT_NAMES[shot]));
      if (place) card.append(element('b', '', `${place}`));
      return card;
    }));
    // Чим скінчилось, відомо: цей кадр уже на своєму місці.
    const last = element('div', '');
    last.append(picture('home'), element('span', '', SHOT_NAMES.home));
    strip.append(last);
    return [strip];
  }

  private faces(): HTMLElement[] {
    const { attempt } = this;
    const wall = element('div', 'zone-kin zone-faces');
    wall.append(...WALL_LOOKS.map((look, i) => {
      const on = attempt.includes(String(i));
      const card = button(on ? 'is-held' : '', STORY.portrait(i + 1), '', () => this.change(marked(attempt, i)));
      card.setAttribute('aria-pressed', String(on));
      const canvas = element('canvas', '');
      canvas.width = 240;
      canvas.height = 300;
      drawPortrait(canvas.getContext('2d')!, look.hair, 0, 0, 240, look);
      card.append(canvas);
      return card;
    }));
    return [wall];
  }

  private get questions(): readonly string[] {
    return BOARDS.find(({ id }) => id === this.id)?.questions ?? [];
  }

  private board(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'board') return [];
    return riddle.theses.map(({ options }, i) => {
      const card = element('section', 'zone-thesis');
      card.append(element('h3', '', this.questions[i]!));
      const field = (at: number, label: string, values: readonly string[], name: (value: string) => string) => {
        const value = attempt[at]!;
        const open = this.held === at;
        const head = button(value === NOTHING ? 'zone-pick' : 'zone-pick is-set', `${label}: ${value === NOTHING ? STORY.pick : name(value)}`, '', () => {
          this.held = open ? null : at;
          this.lay();
        });
        head.setAttribute('aria-expanded', String(open));
        head.append(element('small', '', label), element('strong', '', value === NOTHING ? STORY.pick : name(value)));
        card.append(head);
        if (!open) return;
        const list = element('div', 'zone-options');
        list.append(...values.map((one) => button(one === value ? 'is-on' : '', name(one), name(one), () => {
          this.held = null;
          this.put(at, one);
        })));
        card.append(list);
      };
      field(i * 2, STORY.conclusion, options, (value) => value);
      field(i * 2 + 1, STORY.proof, riddle.proofs, paperName);
      return card;
    });
  }
}

/** Клітинка таблиці елементів. */
function atom(symbol: string): HTMLElement {
  const { number, name } = ELEMENTS[symbol]!;
  const box = element('span', 'zone-atom');
  box.append(element('small', '', String(number)), element('b', '', symbol), element('i', '', name));
  return box;
}

/** Баночка: колір і назва — кольору самого не досить. */
function jar(id: string, named: boolean): HTMLElement {
  const box = element('span', 'zone-jar');
  box.style.setProperty('--jar', JARS[id]!.color);
  box.append(element('i', ''));
  if (named) box.append(element('b', '', JARS[id]!.name));
  return box;
}
