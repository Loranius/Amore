// Вхід у гру: окрема сторінка збірки, портал про неї не знає.
import '@fontsource-variable/onest';
import '@fontsource-variable/sofia-sans-extra-condensed';
import '@fontsource-variable/caveat';
import './ui/zone.css';
import { placeholderContent, type ZoneContent } from './content/source';
import { UI } from './content/texts';
import { CASES } from './content/cases';
import { placeOf } from './core/journey';
import { browserStore, loadProgress } from './core/save';
import { Game } from './game';
import { FINALE, PLACES } from './locations';
import type { LocationFactory } from './locations/types';
import { showFatal, showLoading } from './ui/loading';

declare global {
  interface Window {
    /** Лише з `?debug`: гачок для живої перевірки. */
    __zone?: Game;
  }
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
  const store = browserStore();
  const place = placeOf([...PLACES, FINALE], loadProgress(store));
  const loading = showLoading(host, CASES[place.id].loading);
  let content: ZoneContent;
  let createLocation: LocationFactory;
  try {
    [content, createLocation] = await Promise.all([placeholderContent.load(), place.load(loading.set)]);
  } catch (error) {
    console.error('[zone] не довантажилась', error);
    showFatal(host, UI.loadFailed, true);
    return;
  }
  try {
    const game = new Game({
      host,
      content,
      place,
      createLocation,
      store,
      ...(level === null ? {} : { level: Number(level) || 0, lockLevel: true }),
    });
    loading.remove();
    if (query.has('debug')) showDebug(host, game);
    game.run();
  } catch (error) {
    console.error('[zone] не запустилась', error);
    showFatal(host, UI.noWebgl, false);
  }
}

void boot();
