// Усі місця гри в порядку справ. Плани легкі й потрібні одразу; самі локації —
// окремі модулі зі своїми файлами й вантажаться, коли до них доходять.
import type { PlaceId } from '../content/cases';
import type { Stop } from '../core/journey';
import * as dytiatky from './dytiatky/layout';
import * as final from './final/layout';
import * as kivsh from './kivsh/layout';
import * as kvartyra from './kvartyra/layout';
import * as labor from './labor/layout';
import * as lazurnyi from './lazurnyi/layout';
import * as lis from './lis/layout';
import * as noha from './noha/layout';
import * as pripyat from './pripyat/layout';
import * as reaktor from './reaktor/layout';
import * as shchyt from './shchyt/layout';
import type { LocationLoader, PhotoTarget, Viewpoint } from './types';

export interface Place extends Stop {
  readonly id: PlaceId;
  readonly load: LocationLoader;
}

const ids = (things: readonly (Viewpoint | PhotoTarget)[]): readonly string[] => things.map(({ id }) => id);

export const PLACES: readonly Place[] = [
  {
    id: 'dytiatky', targets: ids(dytiatky.TARGETS), points: ids(dytiatky.POINTS),
    load: async (onProgress) => (await import('./dytiatky')).loadDytiatky(onProgress),
  },
  {
    id: 'lis', targets: ids(lis.TARGETS), points: ids(lis.POINTS),
    load: async (onProgress) => (await import('./lis')).loadLis(onProgress),
  },
  {
    id: 'kivsh', targets: ids(kivsh.TARGETS), points: ids(kivsh.POINTS),
    load: async (onProgress) => (await import('./kivsh')).loadKivsh(onProgress),
  },
  {
    id: 'pripyat', targets: ids(pripyat.TARGETS), points: ids(pripyat.POINTS),
    load: async (onProgress) => (await import('./pripyat')).loadPripyat(onProgress),
  },
  {
    id: 'kvartyra', targets: ids(kvartyra.TARGETS), points: ids(kvartyra.POINTS),
    load: async (onProgress) => (await import('./kvartyra')).loadKvartyra(onProgress),
  },
  {
    id: 'lazurnyi', targets: ids(lazurnyi.TARGETS), points: ids(lazurnyi.POINTS),
    load: async (onProgress) => (await import('./lazurnyi')).loadLazurnyi(onProgress),
  },
  {
    id: 'shchyt', targets: ids(shchyt.TARGETS), points: ids(shchyt.POINTS),
    load: async (onProgress) => (await import('./shchyt')).loadShchyt(onProgress),
  },
  {
    id: 'noha', targets: ids(noha.TARGETS), points: ids(noha.POINTS),
    load: async (onProgress) => (await import('./noha')).loadNoha(onProgress),
  },
  {
    id: 'reaktor', targets: ids(reaktor.TARGETS), points: ids(reaktor.POINTS),
    load: async (onProgress) => (await import('./reaktor')).loadReaktor(onProgress),
  },
  {
    id: 'labor', targets: ids(labor.TARGETS), points: ids(labor.POINTS),
    load: async (onProgress) => (await import('./labor')).loadLabor(onProgress),
  },
];

/** Де проявляють плівку. */
export const DARKROOM_PLACE: PlaceId = 'labor';

/** Свято після всіх справ. Знахідок тут нема, тож у черзі справ місце не стоїть. */
export const FINALE: Place = {
  id: 'final', targets: [], points: ids(final.POINTS),
  load: async (onProgress) => (await import('./final')).loadFinal(onProgress),
};
