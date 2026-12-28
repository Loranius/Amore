// Чистий фотопапір поверх кадру: палець стирає його, і кадр проступає. Скільки
// вже стерто, рахує `core/rub`; тут лише малюнок і дотики.
import { dabsBetween, developed, DRY, rub, RUB_ENOUGH, RUB_LAYER, RUB_RADIUS, type Dab, type Rub } from '../core/rub';

/** Папір розмитий за природою: чверті роздільності екрана досить. */
const WIDTH = 240;
const HEIGHT = 300;
/** Скільки папір допроявляє себе сам. */
const SETTLE_MS = 1100;

export interface PaperEvents {
  /** Палець іде папером. */
  onRub(share: number): void;
  onDone(): void;
}

export class RubbingPaper {
  readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D;
  private state: Rub = DRY;
  private finger: { readonly id: number; at: Dab } | null = null;
  private done = true;

  constructor(private readonly events: PaperEvents) {
    this.canvas.className = 'zone-paper';
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('zone: no 2d context for the paper');
    this.context = context;
    this.canvas.addEventListener('pointerdown', (event) => {
      if (this.done || this.finger) return;
      this.canvas.setPointerCapture(event.pointerId);
      this.finger = { id: event.pointerId, at: this.where(event) };
      this.wet([this.finger.at]);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (this.done || this.finger?.id !== event.pointerId) return;
      const from = this.finger.at;
      this.finger.at = this.where(event);
      // Останнє: від цього дотику папір може допроявитись, і палець стане не потрібен.
      this.wet(dabsBetween(from, this.finger.at));
    });
    const release = (event: PointerEvent) => {
      if (this.finger?.id === event.pointerId) this.finger = null;
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
    this.canvas.hidden = true;
  }

  /** Новий чистий аркуш. */
  lay(): void {
    const { context, canvas } = this;
    for (const animation of canvas.getAnimations()) animation.cancel();
    this.state = DRY;
    this.done = false;
    this.finger = null;
    canvas.hidden = false;
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#efe7d4';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const wet = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    wet.addColorStop(0, 'rgb(255 255 255 / .5)');
    wet.addColorStop(0.5, 'rgb(190 170 130 / .22)');
    wet.addColorStop(1, 'rgb(150 120 80 / .3)');
    context.fillStyle = wet;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  /** Допроявитись самому: досить розтерли або попросили кнопкою. */
  finish(): void {
    if (this.done) return;
    this.done = true;
    this.finger = null;
    this.canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SETTLE_MS, easing: 'ease-in-out', fill: 'forwards' })
      .finished.then(() => {
        this.canvas.hidden = true;
        this.events.onDone();
      }, () => undefined); // Скасовано новим аркушем: він і доведе своє до кінця.
  }

  private where(event: PointerEvent): Dab {
    const box = this.canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }

  private wet(dabs: readonly Dab[]): void {
    const { context } = this;
    const radius = RUB_RADIUS * WIDTH;
    context.globalCompositeOperation = 'destination-out';
    for (const { x, y } of dabs) {
      const spot = context.createRadialGradient(x * WIDTH, y * HEIGHT, 0, x * WIDTH, y * HEIGHT, radius);
      spot.addColorStop(0, `rgb(0 0 0 / ${RUB_LAYER})`);
      spot.addColorStop(0.5, `rgb(0 0 0 / ${RUB_LAYER * 0.75})`);
      spot.addColorStop(1, 'rgb(0 0 0 / 0)');
      context.fillStyle = spot;
      context.fillRect(x * WIDTH - radius, y * HEIGHT - radius, radius * 2, radius * 2);
    }
    this.state = rub(this.state, dabs);
    const share = developed(this.state);
    this.events.onRub(share);
    if (share >= RUB_ENOUGH) this.finish();
  }
}
