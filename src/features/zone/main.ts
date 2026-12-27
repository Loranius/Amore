// Вхід у гру: окрема сторінка збірки, портал про неї не знає.
import '@fontsource-variable/onest';
import '@fontsource-variable/sofia-sans-extra-condensed';
import '@fontsource-variable/caveat';
import './ui/zone.css';
import { placeholderContent } from './content/source';
import { UI } from './content/texts';
import { browserStore } from './core/save';
import { Game } from './game';

declare global {
  interface Window {
    /** Лише з `?debug`: гачок для живої перевірки. */
    __zone?: Game;
  }
}

function fatal(host: HTMLElement, text: string): void {
  const message = document.createElement('p');
  message.className = 'zone-fatal';
  message.textContent = text;
  host.replaceChildren(message);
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
  try {
    // Локація — окремий файл: вантажиться тоді, коли до неї дійшли.
    const [content, { createSquare }] = await Promise.all([placeholderContent.load(), import('./locations/square')]);
    const game = new Game({
      host,
      content,
      createLocation: createSquare,
      store: browserStore(),
      ...(level === null ? {} : { level: Number(level) || 0, lockLevel: true }),
    });
    if (query.has('debug')) showDebug(host, game);
    game.run();
  } catch (error) {
    console.error('[zone] не запустилась', error);
    fatal(host, UI.noWebgl);
  }
}

void boot();
