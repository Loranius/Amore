// Вхід у гру: окрема сторінка збірки, портал про неї не знає.
import '@fontsource-variable/onest';
import '@fontsource-variable/sofia-sans-extra-condensed';
import '@fontsource-variable/caveat';
import '@fontsource/michroma/latin-400.css';
import './ui/tokens.css';
import './ui/zone.css';
import { NoPass, remoteSource } from './content/remote';
import { linkOf, loadPass } from './content/pass';
import { demoSource, type Opened, type ZoneContent } from './content/source';
import { UI } from './content/texts';
import { CASES } from './content/cases';
import { placeOf } from './core/journey';
import { watchPace } from './core/pace';
import { browserStore, loadProgress, recallProgress } from './core/save';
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
  if (query.has('check')) {
    (await import('./check')).openCheck(host);
    return;
  }
  const level = query.get('q');
  const store = browserStore();
  // На телефоні власника й пробне посилання бере справжні слова зі сховища.
  const mine = linkOf(window.location.hash)?.owner ?? loadPass(store).owner;
  const source = query.has('demo') && !mine ? demoSource : remoteSource({ store, hash: window.location.hash });
  // Новий код у тій самій вкладці міняє лише кінець адреси: сторінка сама не перезавантажиться.
  window.addEventListener('hashchange', () => window.location.reload());
  const rhythm = watchPace();
  const door = showLoading(host, UI.checking);
  let opened: Opened;
  try {
    opened = await source.open();
  } catch (error) {
    rhythm.stop();
    console.info('[zone] не пустили', error);
    const refused = error instanceof NoPass;
    showFatal(host, refused ? UI.noPass : UI.loadFailed, !refused);
    return;
  }
  door.remove();
  recallProgress(store, opened.progress);
  const place = placeOf([...PLACES, FINALE], loadProgress(store), opened.stage, opened.arrived);
  const loading = showLoading(host, CASES[place.id].loading);
  let content: ZoneContent;
  let createLocation: LocationFactory;
  try {
    [content, createLocation] = await Promise.all([source.content(), place.load(loading.set)]);
  } catch (error) {
    rhythm.stop();
    console.error('[zone] не довантажилась', error);
    showFatal(host, UI.loadFailed, true);
    return;
  }
  const pace = rhythm.stop();
  try {
    const game = new Game({
      host,
      source,
      content,
      opened: opened.stage,
      place,
      createLocation,
      store,
      pace,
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
