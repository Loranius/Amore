// ============================================================
// useModal — одна поведінка на всі модалки порталу (ADR-0265).
// ------------------------------------------------------------
// Аудит 2026-12-09 порахував 17 модалок, і кожна вела себе по-своєму:
// у десяти Escape нічого не робив, у жодній фокус не тримався всередині
// аркуша й не повертався туди, звідки модалку відкрили. Зчитувач екрана
// з такою модалкою «виходив» Tab-ом у сторінку під вуаллю, а після
// закриття починав читати сторінку з самого початку.
//
// Розмітка модалок лишилась їхньою: хук не малює нічого, а лише дає
// пропси оверлею й ref аркуша. Так кожна з 17 розкладок не переписувалась,
// а поведінка тепер одна:
//
//   • Escape закриває ЛИШЕ ВЕРХНЮ модалку. Верхня — остання в документі,
//     а не остання змонтована: вкладена модалка монтується РАНІШЕ за
//     батьківську (дочірні ефекти йдуть першими), тож порядок монтування
//     збрехав би саме у вкладеному випадку.
//   • Tab і Shift+Tab ходять колом усередині аркуша.
//   • Фокус при відкритті — на аркуш (або на те, що вже взяло `autoFocus`),
//     а не на перше поле: на телефоні фокус на полі підняв би клавіатуру
//     там, де людина просто хотіла подивитись.
//   • Після закриття фокус повертається на кнопку, яка модалку відкрила.
//   • Тап по вуалі закриває, але лише якщо й натиснули, і відпустили на
//     вуалі: виділення тексту в полі, яке скінчилось за краєм аркуша,
//     більше не закриває форму разом із набраним.
//
// Блокування прокрутки сторінки хук навмисно НЕ робить: частина модалок
// уже робить його сама, а два блоки, що відновлюють «попереднє» значення,
// знімаються в порядку оголошення й лишили б сторінку замкненою.
// ============================================================
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react';

export interface UseModalOptions {
  /** Закрити: Escape і тап по вуалі. */
  onClose: () => void;
  /**
   * Закриття заборонене (іде запис). Escape і вуаль мовчать, а фокус
   * однаково тримається всередині.
   */
  disabled?: boolean;
  /**
   * Чи ця модалка зараз на екрані. Потрібно, коли той самий компонент
   * то показує свою вуаль, то віддає екран іншій модалці (див.
   * `ArchiveWishEditModal`): хуки не можна викликати умовно.
   */
  active?: boolean;
}

export interface UseModalResult<T extends HTMLElement> {
  overlayProps: {
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    onClick: (event: MouseEvent<HTMLElement>) => void;
  };
  sheetRef: RefObject<T | null>;
}

interface Entry {
  sheet: () => HTMLElement | null;
  close: () => void;
  canClose: () => boolean;
}

const entries = new Set<Entry>();

/** `Node.DOCUMENT_POSITION_FOLLOWING` — числом, щоб чисті функції жили й без DOM. */
const FOLLOWING = 4;

const FOCUSABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Елементи аркуша, куди може прийти Tab, у порядку документа. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => !element.closest('[inert]') && element.getAttribute('aria-hidden') !== 'true',
  );
}

/** Те, що `topEntry` бере від аркуша. */
export type SheetLike = Pick<HTMLElement, 'isConnected' | 'compareDocumentPosition'>;

/** Верхня модалка: та, чий аркуш стоїть у документі останнім. */
export function topEntry<E extends { sheet: () => SheetLike | null }>(list: Iterable<E>): E | null {
  let top: E | null = null;
  let topSheet: SheetLike | null = null;
  for (const entry of list) {
    const sheet = entry.sheet();
    if (!sheet || !sheet.isConnected) continue;
    if (
      !topSheet ||
      topSheet.compareDocumentPosition(sheet as unknown as Node) & FOLLOWING
    ) {
      top = entry;
      topSheet = sheet;
    }
  }
  return top;
}

/**
 * Куди піде фокус після Tab у межах аркуша, або `null`, якщо браузер
 * впорається сам (фокус і так лишається всередині).
 */
export function nextTrapTarget(
  items: readonly HTMLElement[],
  current: Element | null,
  backwards: boolean,
  insideSheet: boolean,
): HTMLElement | null {
  if (items.length === 0) return null;
  const first = items[0]!;
  const last = items[items.length - 1]!;
  if (!insideSheet) return backwards ? last : first;
  if (backwards && (current === first || !items.includes(current as HTMLElement))) return last;
  if (!backwards && (current === last || !items.includes(current as HTMLElement))) return first;
  return null;
}

function onKeyDown(event: KeyboardEvent): void {
  const top = topEntry(entries);
  if (!top) return;
  const sheet = top.sheet();
  if (!sheet) return;

  if (event.key === 'Escape') {
    if (event.defaultPrevented) return;
    event.preventDefault();
    // Сторінка під вуаллю цей Escape уже не отримує: інакше закрилась би
    // й модалка, і, скажімо, вільна камера конструктора під нею.
    event.stopPropagation();
    if (top.canClose()) top.close();
    return;
  }

  if (event.key === 'Tab') {
    const active = document.activeElement;
    const inside = active instanceof Node && sheet.contains(active) && active !== sheet;
    const target = nextTrapTarget(focusableIn(sheet), active, event.shiftKey, inside);
    if (target) {
      event.preventDefault();
      target.focus();
    } else if (!inside && focusableIn(sheet).length === 0) {
      event.preventDefault();
      sheet.focus();
    }
  }
}

/**
 * Чи відкрита зараз хоч одна модалка.
 *
 * Для аркушів, що самі ловлять Escape на `window` у фазі перехоплення
 * (хмарка бажання, архів): модалка, відкрита з такого аркуша, стоїть
 * над ним, і Escape належить їй, а не аркушу під нею.
 */
export function isModalOpen(): boolean {
  return topEntry(entries) !== null;
}

function register(entry: Entry): () => void {
  if (entries.size === 0) document.addEventListener('keydown', onKeyDown);
  entries.add(entry);
  return () => {
    entries.delete(entry);
    if (entries.size === 0) document.removeEventListener('keydown', onKeyDown);
  };
}

export function useModal<T extends HTMLElement = HTMLDivElement>({
  onClose,
  disabled = false,
  active = true,
}: UseModalOptions): UseModalResult<T> {
  const sheetRef = useRef<T | null>(null);
  const pressedOnOverlay = useRef(false);

  // Останні значення — у ref, щоб реєстрація не перезапускалась на
  // кожен рендер (і щоб Escape не бачив учорашнього `disabled`).
  const latest = useRef({ onClose, disabled });
  latest.current = { onClose, disabled };

  /*
   * Хто мав фокус ДО модалки — знято під час першого рендера, а не в
   * ефекті: `autoFocus` усередині аркуша спрацьовує в коміті раніше за
   * будь-який ефект, і в ефекті «попереднім» уже було б поле модалки.
   */
  const [opener] = useState<Element | null>(() =>
    typeof document === 'undefined' ? null : document.activeElement,
  );

  useEffect(() => {
    if (!active) return;
    const unregister = register({
      sheet: () => sheetRef.current,
      close: () => latest.current.onClose(),
      canClose: () => !latest.current.disabled,
    });

    const sheet = sheetRef.current;
    if (sheet) {
      if (!sheet.hasAttribute('tabindex')) sheet.setAttribute('tabindex', '-1');
      const focused = document.activeElement;
      if (!(focused instanceof Node) || !sheet.contains(focused)) {
        sheet.focus({ preventScroll: true });
      }
    }

    return () => {
      unregister();
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [active, opener]);

  const onPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    pressedOnOverlay.current = event.target === event.currentTarget;
  }, []);

  const onClick = useCallback((event: MouseEvent<HTMLElement>) => {
    const pressed = pressedOnOverlay.current;
    pressedOnOverlay.current = false;
    if (event.target !== event.currentTarget || !pressed) return;
    if (latest.current.disabled) return;
    latest.current.onClose();
  }, []);

  return { overlayProps: { onPointerDown, onClick }, sheetRef };
}
