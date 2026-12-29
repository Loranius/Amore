// Інтерфейс поверх сцени: звичайний DOM. Кнопки лишаються кнопками — їх
// знаходить і палець, і VoiceOver, — а сцена під ними просто малюється.
import { FILM, SECRET_SHAPES } from '../story/secrets';
import type { Reading } from '../core/dosimeter';
import type { Framing } from '../core/dosimeter';
import type { Rect } from '../render/engine';
import { CASES } from '../content/cases';
import type { Letter } from '../content/source';
import { CASE, GUIDE_ROLE, UI } from '../content/texts';
import { button, element, relabel } from './dom';
import { ICONS } from './icons';
import { Closing, LetterSheet } from './letter';
import { RiddleSheet, type RiddleHandlers } from './riddle';
import { STORY } from '../story/words';
import { PrintCard, type PrintHandlers } from './print';

export interface HudHandlers extends PrintHandlers, RiddleHandlers {
  onStart(): void;
  onSound(): void;
  onCamera(): void;
  onShutter(): void;
  onLower(): void;
  onWalk(point: string): void;
  onGuide(): void;
  onReopenPrint(): void;
  onAgain(): void;
  onCase(): void;
  onCaseClosed(): void;
  onTravel(place: string): void;
  /** Велика кнопка дороги: наступна справа, проявка, площа. */
  onNext(): void;
  onFrame(id: string): void;
  onLetterRead(): void;
  onLookAround(): void;
  onFps(): void;
}

export type HudMode = 'title' | 'talk' | 'explore' | 'camera' | 'walk' | 'print' | 'case' | 'riddle' | 'travel' | 'letter' | 'closing';

export interface CaseEntry {
  readonly kind: 'clue' | 'trace' | 'artefact';
  /** null — ще не знайдено. */
  readonly found: { readonly title: string; readonly note: string } | null;
}

export interface PlaceEntry {
  readonly id: string;
  readonly name: string;
  /** Стоїмо тут; можна їхати; справу закрито, але повернутись можна; ще рано. */
  readonly state: 'here' | 'open' | 'closed' | 'sealed';
}

const NAMES = {
  clue: { name: CASE.clue, unknown: CASE.unknownClue },
  trace: { name: STORY.trace, unknown: STORY.unknownTrace },
  artefact: { name: CASE.artefact, unknown: CASE.unknownArtefact },
} as const;

const SEGMENTS = 11;

/** Дуга сегментів приладу: від −120° до 120°. */
function gaugeSegments(): string {
  return Array.from({ length: SEGMENTS }, (_, i) => {
    const angle = -120 + (i / (SEGMENTS - 1)) * 240;
    return `<rect data-seg="${i}" x="-1.7" y="-31" width="3.4" height="7.5" rx="1.2" transform="rotate(${angle})"/>`;
  }).join('');
}

/** Відступ підпису від краю екрана, пікселі. */
/** Від середини кільця до низу його кнопки (`.zone-hotspot` у zone.css). */
const RING_HALF = 32;
const LABEL_MARGIN = 10;

export class Hud {
  readonly root = element('div', 'zone-hud');
  private readonly title = element('div', 'zone-title');
  private readonly startButton: HTMLButtonElement;
  private readonly soundButton: HTMLButtonElement;
  private readonly againButton: HTMLButtonElement;
  private readonly cameraButton: HTMLButtonElement;
  private readonly lowerButton: HTMLButtonElement;
  private readonly printButton: HTMLButtonElement;
  private readonly guideButton: HTMLButtonElement;
  private readonly dosimeter = element('div', 'zone-dosimeter');
  private readonly arrow: SVGElement;
  private readonly segments: SVGElement[];
  private readonly led: SVGElement;
  private readonly edges: Record<'left' | 'right', HTMLElement>;
  private readonly lens = element('div', 'zone-lens');
  private readonly lensStatus = element('span', 'zone-lens-status');
  private readonly speech = element('div', 'zone-speech');
  private readonly speechText = element('p', 'zone-speech-text');
  private readonly speechNext: HTMLButtonElement;
  private readonly hotspots = element('div', 'zone-hotspots');
  private readonly bar = element('div', 'zone-bar');
  private floor = Infinity;
  private readonly spots = new Map<string, HTMLButtonElement>();
  private readonly flash = element('div', 'zone-flash');
  private readonly veil = element('div', 'zone-veil');
  private readonly notice = element('div', 'zone-notice');
  private readonly print: PrintCard;
  readonly riddle: RiddleSheet;
  private readonly letter: LetterSheet;
  private readonly closing: Closing;
  private readonly frames = element('div', 'zone-frames');
  private readonly frameButtons = new Map<string, HTMLButtonElement>();
  private readonly caseButton: HTMLButtonElement;
  private readonly caseCount = element('b', '');
  private readonly labelHalf = new Map<string, number>();
  private readonly case = element('div', 'zone-case');
  private readonly caseTitle = element('h2', '');
  private readonly caseList = element('ol', '');
  private readonly caseBet = element('p', 'zone-case-bet');
  private readonly caseBack: HTMLButtonElement;
  private readonly filmCount = element('small', '');
  private readonly film = element('ol', 'zone-film');
  private readonly casePlaces = element('ul', 'zone-case-places');
  private readonly nextButton: HTMLButtonElement;
  private readonly fpsButton: HTMLButtonElement;
  private readonly fps = element('div', 'zone-fps');
  private advance: (() => void) | null = null;
  private hintTimer = 0;
  private litSegments = -1;
  private guideName = '';

  constructor(private readonly handlers: HudHandlers) {
    this.title.innerHTML = `<h1>${UI.title}</h1><p>${UI.tagline}</p>`;
    this.startButton = button('zone-start', UI.start, UI.start, handlers.onStart);
    this.title.append(this.startButton);

    this.soundButton = button('zone-sound', UI.soundOn, ICONS.soundOn, handlers.onSound);
    this.againButton = button('zone-again', UI.again, UI.again, handlers.onAgain);
    this.againButton.hidden = true;

    this.dosimeter.setAttribute('role', 'img');
    this.dosimeter.setAttribute('aria-label', UI.dosimeter);
    this.dosimeter.innerHTML = `<svg viewBox="-50 -50 100 100" aria-hidden="true">
      <circle class="case" r="47"/><circle class="rim" r="43.5"/><g class="scale">${gaugeSegments()}</g>
      <circle class="well" r="20"/><g class="arrow"><path d="M0 -16.5 8.6 9.4 0 4.6 -8.6 9.4Z"/></g>
      <circle class="led" cx="0" cy="33" r="3.6"/></svg>`;
    this.arrow = this.dosimeter.querySelector<SVGElement>('.arrow')!;
    this.led = this.dosimeter.querySelector<SVGElement>('.led')!;
    this.segments = [...this.dosimeter.querySelectorAll<SVGElement>('[data-seg]')];

    this.cameraButton = button('zone-camera', UI.raise, ICONS.camera, () => {
      if (this.root.dataset.mode === 'camera') handlers.onShutter();
      else handlers.onCamera();
    });
    this.lowerButton = button('zone-side zone-lower', UI.lower, ICONS.close, handlers.onLower);
    this.printButton = button('zone-side zone-reprint', UI.openPrint, '', handlers.onReopenPrint);
    this.printButton.hidden = true;
    this.guideButton = button('zone-guide-spot', UI.askGuide, '', handlers.onGuide);

    this.edges = {
      left: element('div', 'zone-edge zone-edge-left', ICONS.chevron),
      right: element('div', 'zone-edge zone-edge-right', ICONS.chevron),
    };
    this.lens.innerHTML = '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><i class="focus"></i>';
    this.lens.append(this.lensStatus);

    const speaker = element('p', 'zone-speech-name');
    this.speechNext = button('zone-speech-next', UI.next, `<span>${UI.next}</span>${ICONS.next}`, () => this.advance?.());
    this.speech.append(speaker, this.speechText, this.speechNext);
    this.speech.setAttribute('aria-live', 'polite');
    this.speech.addEventListener('click', (event) => {
      // Уся картка — «далі»: у маленьку кнопку на ходу не влучиш.
      if (this.advance && !(event.target as Element).closest('button')) this.advance();
    });

    this.print = new PrintCard(handlers);
    this.riddle = new RiddleSheet(handlers);
    this.letter = new LetterSheet(handlers.onLetterRead);
    this.closing = new Closing(handlers.onLookAround);

    this.caseButton = button('zone-case-open', CASE.open, `<i>${ICONS.folder}</i><span>${CASE.label}</span>`, handlers.onCase);
    this.caseButton.append(this.caseCount);
    this.case.setAttribute('role', 'dialog');
    this.case.setAttribute('aria-modal', 'true');
    this.case.setAttribute('aria-label', CASE.label);
    this.caseBack = button('zone-case-back', CASE.back, CASE.back, handlers.onCaseClosed);
    this.fpsButton = button('zone-again', CASE.showFps, CASE.showFps, handlers.onFps);
    this.fps.hidden = true;
    const folder = element('div', 'zone-case-folder');
    const credits = element('details', 'zone-case-credits');
    credits.append(element('summary', '', CASE.credits), ...Object.values(CASES).flatMap(({ credits: lines }) => lines).map((line) => element('p', '', line)));
    folder.append(this.caseTitle, this.caseList, this.caseBet, this.caseBack, this.filmHead(), this.film, element('h3', '', CASE.places), this.casePlaces, this.againButton, this.fpsButton, credits);
    this.case.append(folder);

    this.nextButton = button('zone-next-case', CASE.next, '', handlers.onNext);
    this.nextButton.hidden = true;

    this.notice.setAttribute('role', 'status');
    this.bar.append(this.dosimeter, this.cameraButton, this.lowerButton, this.printButton);
    this.root.append(
      this.frames, this.hotspots, this.guideButton, this.lens, this.edges.left, this.edges.right, this.bar, this.nextButton, this.speech,
      this.caseButton, this.title, this.case, this.riddle.root, this.letter.root, this.print.root, this.closing.root, this.soundButton, this.fps, this.notice, this.flash, this.veil,
      element('div', 'zone-rotate', `<p>${UI.rotate}</p>`),
    );
    this.setMode('title');
  }

  setGuide(name: string): void {
    this.guideName = name;
    this.speech.querySelector('.zone-speech-name')!.innerHTML = '';
    this.speech.querySelector('.zone-speech-name')!.append(name, element('span', '', GUIDE_ROLE));
  }

  setMode(mode: HudMode): void {
    this.root.dataset.mode = mode;
    const camera = mode === 'camera';
    this.cameraButton.setAttribute('aria-label', camera ? UI.shoot : UI.raise);
    this.print.root.inert = mode !== 'print';
    this.letter.root.inert = mode !== 'letter';
    this.closing.root.inert = mode !== 'closing';
    this.title.inert = mode !== 'title';
    this.case.inert = mode !== 'case';
    this.riddle.root.inert = mode !== 'riddle';
  }

  setResume(resume: boolean): void {
    const label = resume ? UI.resume : UI.start;
    relabel(this.startButton, label);
  }

  setSound(on: boolean): void {
    this.soundButton.innerHTML = on ? ICONS.soundOn : ICONS.soundOff;
    this.soundButton.setAttribute('aria-label', on ? UI.soundOn : UI.soundOff);
  }

  /** Прилад повністю мовчить, коли шукати нема чого. */
  setReading(reading: Reading, active: boolean): void {
    this.root.classList.toggle('is-quiet', !active);
    this.arrow.style.transform = `rotate(${reading.needle.toFixed(3)}rad)`;
    const lit = active ? Math.max(1, Math.round(reading.strength * SEGMENTS)) : 0;
    if (lit !== this.litSegments) {
      this.litSegments = lit;
      this.segments.forEach((segment, i) => segment.classList.toggle('on', i < lit));
      this.dosimeter.style.setProperty('--strength', reading.strength.toFixed(2));
    }
  }

  /** Стрілка збоку екрана: повернись туди. */
  setEdge(edge: Reading['edge']): void {
    this.edges.left.classList.toggle('on', edge === 'left');
    this.edges.right.classList.toggle('on', edge === 'right');
  }

  /** Кожне клацання видно: гру можна пройти без звуку. */
  tick(): void {
    this.led.animate([{ opacity: 1 }, { opacity: 0.18 }], { duration: 160, easing: 'ease-out' });
  }

  setLens(rect: Rect, framing: Framing): void {
    this.lens.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
    this.lens.style.width = `${rect.width}px`;
    this.lens.style.height = `${rect.height}px`;
    if (this.root.dataset.framing === framing) return;
    this.root.dataset.framing = framing;
    this.lensStatus.textContent = framing === 'locked' ? UI.locked : framing === 'far' ? UI.far : UI.seek;
  }

  /** Нижче за це кільцям переходу не місце: там кнопки, і палець потрапив би в них. */
  measure(): void {
    this.floor = (this.nextButton.hidden ? this.bar : this.nextButton).offsetTop - RING_HALF;
  }

  setHotspots(points: readonly { readonly id: string; readonly label: string; readonly x: number; readonly y: number; readonly scale: number }[], screenWidth: number): void {
    const seen = new Set<string>();
    for (const point of points) {
      seen.add(point.id);
      let spot = this.spots.get(point.id);
      if (!spot) {
        spot = button('zone-hotspot', `Перейти: ${point.label}`, `<i></i><span>${point.label}</span>`, () => this.handlers.onWalk(point.id));
        this.spots.set(point.id, spot);
        this.hotspots.append(spot);
        this.labelHalf.set(point.id, (spot.querySelector('span')?.offsetWidth ?? 0) / 2 + LABEL_MARGIN);
      }
      // Кільце стоїть на своєму місці, а підпис біля краю екрана відсувається всередину.
      const half = this.labelHalf.get(point.id) ?? 0;
      const label = Math.min(Math.max(point.x, half), screenWidth - half);
      spot.style.setProperty('--label', `${(label - point.x).toFixed(1)}px`);
      spot.style.transform = `translate(${point.x.toFixed(1)}px, ${Math.min(point.y, this.floor).toFixed(1)}px)`;
      spot.style.setProperty('--size', point.scale.toFixed(3));
    }
    for (const [id, spot] of this.spots) {
      if (seen.has(id)) continue;
      spot.remove();
      this.spots.delete(id);
      this.labelHalf.delete(id);
    }
  }

  setGuideSpot(at: { readonly x: number; readonly y: number; readonly size: number } | null): void {
    this.guideButton.hidden = at === null;
    if (!at) return;
    this.guideButton.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    this.guideButton.style.width = `${at.size.toFixed(0)}px`;
    this.guideButton.style.height = `${at.size.toFixed(0)}px`;
  }

  /** Розмова: кожна репліка чекає на дотик. */
  async talk(lines: readonly string[]): Promise<void> {
    this.clearHint();
    this.speech.dataset.kind = 'talk';
    this.speech.classList.add('on');
    for (const line of lines) {
      this.speechText.textContent = line;
      await new Promise<void>((resolve) => {
        this.advance = resolve;
      });
    }
    this.advance = null;
    this.speech.classList.remove('on');
  }

  /** Підказка: з'являється, нічого не блокує й сама зникає. */
  hint(text: string, seconds = 6): void {
    if (this.advance) return;
    this.clearHint();
    this.speech.dataset.kind = 'hint';
    this.speechText.textContent = text;
    this.speech.classList.add('on');
    this.hintTimer = window.setTimeout(() => this.clearHint(), seconds * 1000);
  }

  clearHint(): void {
    window.clearTimeout(this.hintTimer);
    if (!this.advance) this.speech.classList.remove('on');
  }

  flashNow(): void {
    this.flash.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }

  async fade(toDark: boolean, ms: number): Promise<void> {
    const from = toDark ? 0 : 1;
    // Стан лишаємо у стилі, а не в анімації: інакше завіса лишалась би після неї.
    this.veil.style.opacity = String(1 - from);
    await this.veil.animate([{ opacity: from }, { opacity: 1 - from }], { duration: ms, easing: 'ease-in-out' }).finished;
  }

  /** `bet` — рахунок парі; null — тут його ще не укладали. */
  setCase(title: string, entries: readonly CaseEntry[], bet: string | null): void {
    this.caseBet.hidden = bet === null;
    this.caseBet.textContent = bet ?? '';
    this.caseTitle.textContent = title;
    this.caseCount.textContent = `${entries.filter((entry) => entry.found).length}/${entries.length}`;
    this.caseList.replaceChildren(...entries.map(({ kind, found }) => {
      const item = element('li', found ? `is-${kind}` : 'is-unknown');
      item.append(element('small', '', NAMES[kind].name));
      item.append(element('strong', '', found?.title ?? NAMES[kind].unknown));
      if (found) item.append(element('p', '', found.note));
      return item;
    }));
  }

  private filmHead(): HTMLElement {
    const head = element('h3', 'zone-film-head', FILM.title);
    head.append(this.filmCount);
    return head;
  }

  /** «Секретна плівка»: зняте — світлий кадр, решта — темний силует і чутка, де шукати. */
  setFilm(count: string, frames: readonly { readonly id: string; readonly place: string; readonly taken: boolean; readonly words: string }[]): void {
    this.filmCount.textContent = count;
    this.film.replaceChildren(...frames.map(({ id, place, taken, words }) => {
      const item = element('li', taken ? 'is-taken' : '');
      const frame = element('i', '', `<svg viewBox="0 0 48 32" aria-hidden="true">${SECRET_SHAPES[id]!}</svg>`);
      const text = element('span', '');
      text.append(element('small', '', taken ? place : `${place}. ${FILM.unknown}`), element('strong', '', words));
      item.append(frame, text);
      return item;
    }));
  }

  setPlaces(places: readonly PlaceEntry[]): void {
    const words = { here: CASE.here, open: CASE.go, closed: CASE.closed, sealed: CASE.sealed } as const;
    this.casePlaces.replaceChildren(...places.map(({ id, name, state }) => {
      const item = element('li', `is-${state}`);
      const open = state === 'open' || state === 'closed';
      const row = open ? button('', `${CASE.go}: ${name}`, '', () => this.handlers.onTravel(id)) : element('div', '');
      row.append(element('strong', '', name), element('span', '', words[state]));
      item.append(row);
      return item;
    }));
  }

  /** Справу закрито: дорога далі — на видноті, а не в глибині теки. */
  setNext(next: { readonly small: string; readonly strong: string } | null): void {
    this.nextButton.hidden = next === null;
    if (next) {
      this.nextButton.setAttribute('aria-label', `${next.small}: ${next.strong}`);
      this.nextButton.replaceChildren(element('small', '', next.small), element('strong', '', next.strong));
    }
    this.measure();
  }

  openCase(): void {
    this.caseBack.focus({ preventScroll: true });
  }

  /** Свято: шукати нема чого, тож дозиметр, фотоапарат і лічильник доказів відпочивають. */
  setFestive(on: boolean): void {
    this.root.classList.toggle('is-festive', on);
  }

  get card(): PrintCard {
    return this.print;
  }

  openLetter(letter: Letter): void {
    this.letter.write(letter);
    this.letter.open();
  }

  openClosing(): void {
    this.closing.open();
  }

  /** Кадри на мотузці: малює їх сцена, а торкаються — кнопок над ними. */
  setFrames(frames: readonly { readonly id: string; readonly label: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number }[]): void {
    const seen = new Set<string>();
    for (const { id, label, x, y, width, height } of frames) {
      seen.add(id);
      let spot = this.frameButtons.get(id);
      if (!spot) {
        spot = button('zone-frame', label, '', () => this.handlers.onFrame(id));
        this.frameButtons.set(id, spot);
        this.frames.append(spot);
      }
      spot.setAttribute('aria-label', label);
      spot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      spot.style.width = `${width.toFixed(0)}px`;
      spot.style.height = `${height.toFixed(0)}px`;
    }
    for (const [id, spot] of this.frameButtons) {
      if (seen.has(id)) continue;
      spot.remove();
      this.frameButtons.delete(id);
    }
  }

  setAlbum(photo: string | null): void {
    this.printButton.hidden = photo === null;
    if (photo) this.printButton.style.backgroundImage = `url("${photo.replaceAll('"', '%22')}")`;
  }

  setAgain(visible: boolean): void {
    this.againButton.hidden = !visible;
  }

  /** null — лічильник вимкнено; порожній рядок — ще рахує. */
  setFps(text: string | null): void {
    this.fps.hidden = text === null;
    this.fps.textContent = text ?? '';
    relabel(this.fpsButton, text === null ? CASE.showFps : CASE.hideFps);
  }

  warn(text: string): void {
    this.notice.textContent = text;
    this.notice.classList.add('on');
    window.setTimeout(() => this.notice.classList.remove('on'), 9000);
  }

  get guide(): string {
    return this.guideName;
  }
}
