// Інтерфейс поверх сцени: звичайний DOM. Кнопки лишаються кнопками — їх
// знаходить і палець, і VoiceOver, — а сцена під ними просто малюється.
import type { Reading } from '../core/dosimeter';
import type { Framing } from '../core/dosimeter';
import type { Rect } from '../render/engine';
import { CASES } from '../content/cases';
import { CASE, GUIDE_ROLE, UI } from '../content/texts';
import { ICONS } from './icons';

export interface HudHandlers {
  onStart(): void;
  onSound(): void;
  onCamera(): void;
  onShutter(): void;
  onLower(): void;
  onWalk(point: string): void;
  onGuide(): void;
  onPrintClosed(): void;
  onReopenPrint(): void;
  onAgain(): void;
  onCase(): void;
  onCaseClosed(): void;
  onTravel(place: string): void;
  onFps(): void;
}

export type HudMode = 'title' | 'talk' | 'explore' | 'camera' | 'walk' | 'print' | 'case' | 'travel';

export interface CaseEntry {
  readonly kind: 'clue' | 'artefact';
  /** null — ще не знайдено. */
  readonly found: { readonly title: string; readonly note: string } | null;
}

export interface PlaceEntry {
  readonly id: string;
  readonly name: string;
  /** Стоїмо тут; можна їхати; справу закрито, але повернутись можна; ще рано. */
  readonly state: 'here' | 'open' | 'closed' | 'sealed';
}

const SEGMENTS = 11;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, html = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (html) node.innerHTML = html;
  return node;
}

function button(className: string, label: string, html: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', className, html);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.addEventListener('click', onClick);
  return node;
}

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
  private readonly print = element('div', 'zone-print');
  private readonly printShot = element('div', 'zone-print-shot');
  private readonly printPhoto = element('img', 'zone-print-photo');
  private readonly printCaption = element('p', 'zone-print-caption');
  private readonly printClose: HTMLButtonElement;
  private readonly caseButton: HTMLButtonElement;
  private readonly caseCount = element('b', '');
  private readonly labelHalf = new Map<string, number>();
  private readonly case = element('div', 'zone-case');
  private readonly caseTitle = element('h2', '');
  private readonly caseList = element('ol', '');
  private readonly caseBack: HTMLButtonElement;
  private readonly casePlaces = element('ul', 'zone-case-places');
  private readonly nextButton: HTMLButtonElement;
  private readonly fpsButton: HTMLButtonElement;
  private readonly fps = element('div', 'zone-fps');
  private nextPlace = '';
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

    this.print.setAttribute('role', 'dialog');
    this.print.setAttribute('aria-modal', 'true');
    const card = element('div', 'zone-print-card');
    const frame = element('div', 'zone-print-frame');
    this.printPhoto.alt = '';
    this.printPhoto.draggable = false;
    frame.append(this.printShot, this.printPhoto);
    card.append(frame, this.printCaption);
    this.printClose = button('zone-print-done', UI.closePrint, UI.closePrint, handlers.onPrintClosed);
    this.print.append(card, this.printClose);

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
    folder.append(this.caseTitle, this.caseList, this.caseBack, element('h3', '', CASE.places), this.casePlaces, this.againButton, this.fpsButton, credits);
    this.case.append(folder);

    this.nextButton = button('zone-next-case', CASE.next, '', () => handlers.onTravel(this.nextPlace));
    this.nextButton.hidden = true;

    this.notice.setAttribute('role', 'status');
    this.bar.append(this.dosimeter, this.cameraButton, this.lowerButton, this.printButton);
    this.root.append(
      this.hotspots, this.guideButton, this.lens, this.edges.left, this.edges.right, this.bar, this.nextButton, this.speech,
      this.caseButton, this.title, this.case, this.print, this.soundButton, this.fps, this.notice, this.flash, this.veil,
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
    this.print.inert = mode !== 'print';
    this.title.inert = mode !== 'title';
    this.case.inert = mode !== 'case';
  }

  setResume(resume: boolean): void {
    const label = resume ? UI.resume : UI.start;
    this.startButton.textContent = label;
    this.startButton.setAttribute('aria-label', label);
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
    this.edges.left.classList.toggle('on', active && reading.edge === 'left');
    this.edges.right.classList.toggle('on', active && reading.edge === 'right');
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
    // Стан лишаємо у стилі, а не в анімації: інакше вона перекривала б `setVeil` далі.
    this.setVeil(1 - from);
    await this.veil.animate([{ opacity: from }, { opacity: 1 - from }], { duration: ms, easing: 'ease-in-out' }).finished;
  }

  /** Темрява посеред довгого переходу. */
  setVeil(share: number): void {
    this.veil.style.opacity = share.toFixed(3);
  }

  setCase(title: string, entries: readonly CaseEntry[]): void {
    this.caseTitle.textContent = title;
    this.caseCount.textContent = `${entries.filter((entry) => entry.found).length}/${entries.length}`;
    this.caseList.replaceChildren(...entries.map(({ kind, found }) => {
      const item = element('li', found ? `is-${kind}` : 'is-unknown');
      item.append(element('small', '', kind === 'clue' ? CASE.clue : CASE.artefact));
      item.append(element('strong', '', found?.title ?? (kind === 'clue' ? CASE.unknownClue : CASE.unknownArtefact)));
      if (found) item.append(element('p', '', found.note));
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

  /** Справу закрито: дорога до наступної — на видноті, а не в глибині теки. */
  setNext(next: { readonly id: string; readonly name: string } | null): void {
    this.nextButton.hidden = next === null;
    if (next) {
      this.nextPlace = next.id;
      this.nextButton.setAttribute('aria-label', `${CASE.next}: ${next.name}`);
      this.nextButton.replaceChildren(element('small', '', CASE.next), element('strong', '', next.name));
    }
    this.measure();
  }

  openCase(): void {
    this.caseBack.focus({ preventScroll: true });
  }

  /** Доказ — це сам кадр із підписом: спогади проступають лише з артефактів. */
  showEvidence(caption: string, shot: HTMLCanvasElement): void {
    this.printShot.replaceChildren(shot);
    this.printPhoto.hidden = true;
    this.printCaption.textContent = caption;
    this.print.classList.remove('is-developing');
    this.print.setAttribute('aria-label', caption);
    this.printClose.focus({ preventScroll: true });
  }

  /** `shot` — щойно зроблений кадр: на папері спершу він, а з нього проступає спогад. */
  showPrint(photo: string, caption: string, shot: HTMLCanvasElement | null): void {
    this.printPhoto.hidden = false;
    this.printShot.replaceChildren(...(shot ? [shot] : []));
    this.printPhoto.src = photo;
    this.printPhoto.alt = caption;
    this.printCaption.textContent = caption;
    this.print.classList.toggle('is-developing', shot !== null);
    this.print.setAttribute('aria-label', caption);
    this.printButton.style.backgroundImage = `url("${photo.replaceAll('"', '%22')}")`;
    this.printClose.focus({ preventScroll: true });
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
    const label = text === null ? CASE.showFps : CASE.hideFps;
    this.fpsButton.textContent = label;
    this.fpsButton.setAttribute('aria-label', label);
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
