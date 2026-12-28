// Поки їде локація: смуга й слово, куди саме їдемо. І чесний екран, якщо не доїхали.
import { UI } from '../content/texts';

export interface LoadingScreen {
  set(share: number): void;
  remove(): void;
}

/** На слабкому інтернеті видно, що гра їде, а не зависла. */
export function showLoading(host: HTMLElement, text: string): LoadingScreen {
  const box = document.createElement('div');
  box.className = 'zone-loading';
  box.setAttribute('role', 'progressbar');
  box.setAttribute('aria-label', text);
  const label = document.createElement('p');
  label.textContent = text;
  const bar = document.createElement('i');
  box.append(label, bar);
  host.append(box);
  return {
    set: (share) => {
      bar.style.setProperty('--share', share.toFixed(3));
      box.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    },
    remove: () => box.remove(),
  };
}

export function showFatal(host: HTMLElement, text: string, retry: boolean): void {
  const box = document.createElement('div');
  box.className = 'zone-fatal';
  const message = document.createElement('p');
  message.textContent = text;
  box.append(message);
  if (retry) {
    const again = document.createElement('button');
    again.type = 'button';
    again.textContent = UI.retry;
    again.addEventListener('click', () => window.location.reload());
    box.append(again);
  }
  host.replaceChildren(box);
}
