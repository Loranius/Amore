// Вхід у гру: окрема сторінка збірки, портал про неї не знає.
import '@fontsource-variable/onest';
import '@fontsource-variable/sofia-sans-extra-condensed';
import '@fontsource-variable/caveat';
import './ui/zone.css';
import { placeholderContent, type ZoneContent } from './content/source';
import { UI } from './content/texts';
import { browserStore } from './core/save';
import { Game } from './game';
import type { LocationFactory } from './locations/types';

declare global {
  interface Window {
    /** Лише з `?debug`: гачок для живої перевірки. */
    __zone?: Game;
  }
}

function fatal(host: HTMLElement, text: string, retry: boolean): void {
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

/** Смуга завантаження: на слабкому інтернеті видно, що гра їде, а не зависла. */
function loadingScreen(host: HTMLElement): { set(share: number): void; remove(): void } {
  const box = document.createElement('div');
  box.className = 'zone-loading';
  box.setAttribute('role', 'progressbar');
  box.setAttribute('aria-label', UI.loading);
  const label = document.createElement('p');
  label.textContent = UI.loading;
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

function showDebug(host: HTMLElement, game: Game): void {
  window.__zone = game;
  const panel = document.createElement('div');
  panel.className = 'zone-debug';
  host.append(panel);
  window.setInterval(() => {
    const s = game.engine.stats;
    panel.textContent = [
      `${s.fps.toFixed(0)} fps · ${s.frameMs.toFixed(1)} мс`,
      `якість ${s.level}${s.settled ? ' (стала)' : ''} · ×${s.pixelRatio.toFixed(2)}`,
      `${s.calls} викликів · ${(s.triangles / 1000).toFixed(0)}k трик.`,
    ].join('\n');
  }, 500);
}

async function boot(): Promise<void> {
  const host = document.getElementById('zone');
  if (!host) throw new Error('zone: #zone is missing');
  const query = new URLSearchParams(window.location.search);
  const level = query.get('q');
  const loading = loadingScreen(host);
  let content: ZoneContent;
  let createLocation: LocationFactory;
  try {
    // Локація — окремий модуль зі своїми файлами: вантажиться, коли до неї дійшли.
    const [loaded, { loadPripyat }] = await Promise.all([placeholderContent.load(), import('./locations/pripyat')]);
    content = loaded;
    createLocation = await loadPripyat(loading.set);
  } catch (error) {
    console.error('[zone] не довантажилась', error);
    fatal(host, UI.loadFailed, true);
    return;
  }
  try {
    const game = new Game({
      host,
      content,
      createLocation,
      store: browserStore(),
      ...(level === null ? {} : { level: Number(level) || 0, lockLevel: true }),
    });
    loading.remove();
    if (query.has('debug')) showDebug(host, game);
    game.run();
  } catch (error) {
    console.error('[zone] не запустилась', error);
    fatal(host, UI.noWebgl, false);
  }
}

void boot();
