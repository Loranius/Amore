// Лист із формулою парфуму й останній титр над площею.
import type { Letter } from '../content/source';
import { FINALE } from '../content/texts';
import { button, element } from './dom';

export class LetterSheet {
  readonly root = element('div', 'zone-letter');
  private readonly sheet = element('article', 'zone-letter-sheet');
  private readonly done: HTMLButtonElement;

  constructor(onRead: () => void) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', FINALE.letter);
    this.done = button('zone-print-done', FINALE.read, FINALE.read, onRead);
    this.root.append(this.sheet, this.done);
  }

  /** Слова листа — чужий вміст: лише текстом, ніколи не розміткою. */
  write({ greeting, lines, sign, formula }: Letter): void {
    const say = (tag: 'p' | 'h2' | 'h3' | 'dt' | 'dd', text: string, className = '') => {
      const node = element(tag, className);
      node.textContent = text;
      return node;
    };
    const notes = element('dl', '');
    for (const [name, words] of [[FINALE.top, formula.top], [FINALE.heart, formula.heart], [FINALE.base, formula.base]] as const) {
      notes.append(say('dt', name), say('dd', words));
    }
    const label = element('section', 'zone-formula');
    label.append(say('h3', formula.name), notes);
    this.sheet.replaceChildren(say('h2', greeting), ...lines.map((line) => say('p', line)), say('p', sign, 'zone-letter-sign'), label);
  }

  open(): void {
    this.sheet.scrollTop = 0;
    this.done.focus({ preventScroll: true });
  }
}

/** Головна думка гри. Сцена під нею жива, тож тло прозоре. */
export class Closing {
  readonly root = element('div', 'zone-closing');
  private readonly look: HTMLButtonElement;

  constructor(onLook: () => void) {
    this.look = button('zone-closing-look', FINALE.look, FINALE.look, onLook);
    this.root.append(element('p', '', FINALE.thought), this.look);
  }

  open(): void {
    this.look.focus({ preventScroll: true });
  }
}
