// Аркуш загадки. Чотири вигляди: порядок фото, краплі, замок і дошка
// розслідування. Спроба живе, доки жива сторінка: відклала — повернулась до того ж.
import { fingerprint } from '../locations/papers';
import { drawPortrait, isHair } from '../story/portraits';
import { answerOf, blankOf, blend, dropsIn, isSolved, isWhole, mixFault, NOTHING, swapped, weakThesis, type Attempt, type Rgb } from '../story/rules';
import { CREAM_NOTE, DROP_NAMES, EXAMS, FINDS, MIX_FAULTS, PORTRAIT_NAMES, PORTRAIT_NOTES, STORY, WHO, type AnyRiddle } from '../story/words';
import { CASES } from '../content/cases';
import { button, element } from './dom';

export interface RiddleHandlers {
  onSolved(id: string): void;
  onRiddleLater(): void;
}

const PORTRAIT_WIDTH = 200;
const PRINT_SIZE = 150;
/** Стільки крапель влазить у чашку. */
const MOST_DROPS = 6;
const paint = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;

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
  private id = '';
  private riddle!: AnyRiddle;
  private attempt: Attempt = [];
  /** Порядок: котре фото вже взято. Дошка: котре поле розгорнуто. */
  private held: number | null = null;

  constructor(private readonly handlers: RiddleHandlers) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.reply.setAttribute('role', 'status');
    this.checkButton = button('zone-riddle-check', '', '', () => this.check());
    const quiet = element('div', 'zone-riddle-quiet');
    quiet.append(button('', STORY.ask, STORY.ask, () => this.hint()), button('', STORY.later, STORY.later, handlers.onRiddleLater));
    this.sheet.append(this.title, this.ask, this.table, this.reply, this.checkButton, quiet);
    this.root.append(this.sheet);
  }

  open(id: string, riddle: AnyRiddle): void {
    this.id = id;
    this.riddle = riddle;
    this.attempt = this.attempts.get(id) ?? blankOf(riddle);
    this.held = null;
    this.root.setAttribute('aria-label', riddle.title);
    this.title.textContent = riddle.title;
    this.ask.textContent = riddle.ask;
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
    this.say('');
    this.lay();
  }

  private put(at: number, value: string): void {
    this.change(this.attempt.map((old, i) => (i === at ? value : old)));
  }

  private check(): void {
    if (isSolved(this.riddle, this.attempt)) {
      this.handlers.onSolved(this.id);
      return;
    }
    const { riddle, attempt } = this;
    if (riddle.kind === 'mix') this.say(MIX_FAULTS[mixFault(riddle, attempt)], true);
    else this.say(isWhole(attempt) ? STORY.wrong[riddle.kind] : STORY.notWhole, true);
  }

  /** Натяк, напрямок, відповідь: далі нікуди, тож остання повторюється. */
  private hint(): void {
    const tier = this.asked.get(this.id) ?? 0;
    this.asked.set(this.id, tier + 1);
    const { riddle } = this;
    const words = riddle.hints[Math.min(tier, 2)]!;
    if (riddle.kind !== 'board' || tier !== 1) {
      this.say(words);
      return;
    }
    // Слабке місце — лише там, де версію вже складено: порожнє вона бачить і сама.
    const weak = weakThesis(riddle, this.attempt);
    this.say(weak < 0 ? STORY.holds : words + WHO.questions[weak]!.toLowerCase());
  }

  // ── Стіл ────────────────────────────────────────────────

  private lay(): void {
    const { riddle } = this;
    this.table.dataset.kind = riddle.kind;
    // Перемальовуємо цілком: фокус повертаємо на ту саму кнопку.
    const focused = [...this.table.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    this.table.replaceChildren(...{ order: () => this.order(), mix: () => this.mix(), lock: () => this.lock(), board: () => this.board() }[riddle.kind]());
    if (focused >= 0) this.table.querySelectorAll('button')[focused]?.focus({ preventScroll: true });
  }

  private order(): HTMLElement[] {
    const row = element('div', 'zone-portraits');
    this.attempt.forEach((id, i) => {
      const name = PORTRAIT_NAMES[id]!;
      const card = button(this.held === i ? 'is-held' : '', `${i + 1}. ${name}`, '', () => {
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
      const canvas = element('canvas', '');
      canvas.width = PORTRAIT_WIDTH;
      canvas.height = PORTRAIT_WIDTH * 1.25;
      if (isHair(id)) drawPortrait(canvas.getContext('2d')!, id, 0, 0, PORTRAIT_WIDTH);
      card.append(canvas, element('span', '', `${i + 1}`));
      row.append(card);
    });
    const notes = element('ul', 'zone-riddle-notes');
    notes.append(...PORTRAIT_NOTES.map((words) => element('li', '', words)));
    return [row, notes];
  }

  private mix(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'mix') return [];
    const total = dropsIn(attempt);
    const pair = element('div', 'zone-shades');
    pair.append(shade(STORY.sample, blend(riddle, answerOf(riddle))), shade(STORY.mixture, blend(riddle, attempt)));
    const rows = riddle.parts.map(({ id, color }, i) => {
      const row = element('div', 'zone-drops');
      const count = Number(attempt[i]);
      const swatch = element('i', '');
      swatch.style.background = paint(color);
      const less = button('', `${STORY.down}: ${DROP_NAMES[id]!}`, '−', () => this.put(i, String(count - 1)));
      const more = button('', `${STORY.up}: ${DROP_NAMES[id]!}`, '+', () => this.put(i, String(count + 1)));
      less.disabled = count === 0;
      more.disabled = total >= MOST_DROPS;
      row.append(swatch, element('strong', '', DROP_NAMES[id]!), less, element('b', '', String(count)), more);
      return row;
    });
    return [element('p', 'zone-riddle-note', CREAM_NOTE), pair, ...rows, element('p', 'zone-riddle-count', STORY.drops(total))];
  }

  private lock(): HTMLElement[] {
    const list = element('ol', 'zone-exams');
    list.append(...EXAMS.map(({ month, note }) => {
      const item = element('li', '');
      item.append(element('strong', '', month), element('span', '', note));
      return item;
    }));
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
    return [list, dials];
  }

  private board(): HTMLElement[] {
    const { riddle, attempt } = this;
    if (riddle.kind !== 'board') return [];
    return riddle.theses.map(({ options }, i) => {
      const card = element('section', 'zone-thesis');
      card.append(element('h3', '', WHO.questions[i]!));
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

/** Відбиток пальця потрібного чи свого відтінку. */
function shade(label: string, color: Rgb | null): HTMLElement {
  const box = element('figure', '');
  const canvas = element('canvas', '');
  canvas.width = PRINT_SIZE * 2;
  canvas.height = PRINT_SIZE * 2;
  const c = canvas.getContext('2d')!;
  if (color) {
    const [r, g, b] = color;
    fingerprint(c, PRINT_SIZE, PRINT_SIZE, PRINT_SIZE * 0.66, paint(color), paint([Math.max(0, r - 46), Math.max(0, g - 40), Math.max(0, b - 24)]));
  }
  box.classList.toggle('is-dry', color === null);
  box.append(canvas, element('figcaption', '', label));
  return box;
}
