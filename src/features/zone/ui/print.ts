// Фотокартка на весь екран. Чотири її вигляди: доказ, спогад, що проступає сам,
// папір, який треба потерти, і порожнє місце, яке чекає на її власний кадр.
import { DARKROOM, UI } from '../content/texts';
import { button, element, relabel } from './dom';
import { RubbingPaper, underLamp } from './paper';

export interface PrintHandlers {
  onPrintClosed(): void;
  onRub(): void;
  /** Папір проявлено: кадр можна записувати. */
  onDeveloped(): void;
  onOwnFrame(file: File): void;
  onOwnLater(): void;
  onOwnAgain(): void;
}

type Look = 'plain' | 'developing' | 'rubbing' | 'own';

/** Довші слова пишемо дрібніше, а картку робимо вужчою: інакше фото вилізе за екран. */
const WORDY = 70;

export class PrintCard {
  readonly root = element('div', 'zone-print');
  private readonly shot = element('div', 'zone-print-shot');
  private readonly photo = element('img', 'zone-print-photo');
  private readonly safelight = element('canvas', 'zone-safelight');
  private readonly caption = element('p', 'zone-print-caption');
  private readonly closeButton: HTMLButtonElement;
  private readonly selfButton: HTMLButtonElement;
  private readonly otherButton: HTMLButtonElement;
  private readonly own = element('div', 'zone-own');
  private readonly paper: RubbingPaper;
  private words = '';
  private again = false;

  constructor(handlers: PrintHandlers) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    const card = element('div', 'zone-print-card');
    const frame = element('div', 'zone-print-frame');
    this.photo.alt = '';
    this.photo.draggable = false;
    this.paper = new RubbingPaper({
      onRub: (share) => {
        handlers.onRub();
        if (share > 0.34) this.caption.textContent = DARKROOM.almost;
      },
      onDone: () => {
        this.show('plain');
        this.root.classList.add('is-developed');
        this.caption.textContent = this.words;
        this.photo.alt = this.words;
        this.root.setAttribute('aria-label', this.words);
        this.otherButton.hidden = !this.again;
        this.closeButton.focus({ preventScroll: true });
        handlers.onDeveloped();
      },
    });
    this.caption.setAttribute('aria-live', 'polite');
    frame.append(this.shot, this.photo, this.safelight, this.paper.canvas);
    card.append(frame, this.caption);
    this.closeButton = button('zone-print-done', UI.closePrint, UI.closePrint, handlers.onPrintClosed);
    this.selfButton = button('zone-print-quiet', DARKROOM.self, DARKROOM.self, () => this.paper.finish());
    this.otherButton = button('zone-print-quiet', DARKROOM.other, DARKROOM.other, handlers.onOwnAgain);
    this.own.append(
      picker(DARKROOM.camera, handlers.onOwnFrame, true),
      picker(DARKROOM.gallery, handlers.onOwnFrame, false),
      button('zone-print-quiet', DARKROOM.later, DARKROOM.later, handlers.onOwnLater),
    );
    const actions = element('div', 'zone-print-actions');
    actions.append(this.closeButton, this.selfButton, this.otherButton, this.own);
    this.root.append(card, actions);
    this.show('plain');
  }

  private show(look: Look): void {
    this.root.classList.toggle('is-developing', look === 'developing');
    this.root.classList.toggle('is-red', look === 'rubbing');
    this.root.classList.remove('is-developed');
    this.closeButton.hidden = look === 'rubbing' || look === 'own';
    this.selfButton.hidden = look !== 'rubbing';
    this.otherButton.hidden = true;
    this.own.hidden = look !== 'own';
    if (look !== 'rubbing') this.paper.canvas.hidden = true;
  }

  private dress(photo: string | null, caption: string, close: string): void {
    this.photo.hidden = photo === null;
    if (photo !== null) this.photo.src = photo;
    this.photo.alt = photo === null ? '' : caption;
    this.words = caption;
    this.root.classList.toggle('is-wordy', caption.length > WORDY);
    this.caption.textContent = caption;
    this.root.setAttribute('aria-label', caption);
    relabel(this.closeButton, close);
  }

  /** Доказ — це сам кадр із підписом: спогади проступають лише з артефактів. */
  evidence(caption: string, shot: HTMLCanvasElement): void {
    this.shot.replaceChildren(shot);
    this.dress(null, caption, UI.closePrint);
    this.show('plain');
    this.closeButton.focus({ preventScroll: true });
  }

  /** `shot` — щойно зроблений кадр: на папері спершу він, а з нього проступає спогад. */
  memory(photo: string, caption: string, shot: HTMLCanvasElement | null): void {
    this.shot.replaceChildren(...(shot ? [shot] : []));
    this.dress(photo, caption, UI.closePrint);
    this.show(shot ? 'developing' : 'plain');
    this.closeButton.focus({ preventScroll: true });
  }

  /** Чистий папір у червоному світлі: кадр проступить під пальцем. `again` — кадр її, тож його можна замінити. */
  rubbing(photo: string, caption: string, close: string, again = false): void {
    this.shot.replaceChildren();
    this.dress(photo, caption, close);
    this.again = again;
    this.show('rubbing');
    this.caption.textContent = DARKROOM.rub;
    // Поки папір чистий, підпису ще нема й для читача з екрана.
    this.photo.alt = '';
    this.root.setAttribute('aria-label', DARKROOM.rub);
    underLamp(this.safelight, null);
    this.photo.decode().then(() => {
      if (this.photo.src === photo) underLamp(this.safelight, this.photo);
    }, () => undefined); // Або вже інший кадр, або файл не читається: папір і так проявиться.
    this.paper.lay();
    this.selfButton.focus({ preventScroll: true });
  }

  /** Місце для її кадру: зняти, вибрати чи відкласти. */
  askOwn(words: string = DARKROOM.ownAsk): void {
    this.shot.replaceChildren();
    this.dress(null, words, UI.closePrint);
    this.show('own');
    this.busy(false);
  }

  /** Кадр із телефона готується: вибирати другий поки рано. */
  busy(on: boolean, words?: string): void {
    this.own.inert = on;
    this.own.classList.toggle('is-busy', on);
    if (words) this.caption.textContent = words;
  }
}

/** Кнопка, за якою стоїть вибір файлу: камера чи галерея телефона. */
function picker(text: string, onFile: (file: File) => void, camera: boolean): HTMLLabelElement {
  const label = element('label', camera ? 'zone-own-pick is-camera' : 'zone-own-pick');
  const input = element('input', '');
  input.type = 'file';
  input.accept = 'image/*';
  // Її кадр — найімовірніше селфі; камеру можна перевернути вже в ній самій.
  if (camera) input.setAttribute('capture', 'user');
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    // Той самий файл удруге теж подія: інакше після невдачі кнопка мовчала б.
    input.value = '';
    if (file) onFile(file);
  });
  label.append(input, element('span', '', text));
  return label;
}
