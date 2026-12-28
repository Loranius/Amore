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
    id: 'dytiatky', stage: 1, targets: ids(dytiatky.TARGETS), points: ids(dytiatky.POINTS),
    load: async (onProgress) => (await import('./dytiatky')).loadDytiatky(onProgress),
  },
  {
    id: 'lis', stage: 1, targets: ids(lis.TARGETS), points: ids(lis.POINTS),
    load: async (onProgress) => (await import('./lis')).loadLis(onProgress),
  },
  {
    id: 'kivsh', stage: 1, targets: ids(kivsh.TARGETS), points: ids(kivsh.POINTS),
    load: async (onProgress) => (await import('./kivsh')).loadKivsh(onProgress),
  },
  {
    id: 'pripyat', stage: 2, targets: ids(pripyat.TARGETS), points: ids(pripyat.POINTS),
    load: async (onProgress) => (await import('./pripyat')).loadPripyat(onProgress),
  },
  {
    id: 'kvartyra', stage: 2, targets: ids(kvartyra.TARGETS), points: ids(kvartyra.POINTS),
    load: async (onProgress) => (await import('./kvartyra')).loadKvartyra(onProgress),
  },
  {
    id: 'lazurnyi', stage: 2, targets: ids(lazurnyi.TARGETS), points: ids(lazurnyi.POINTS),
    load: async (onProgress) => (await import('./lazurnyi')).loadLazurnyi(onProgress),
  },
  {
    id: 'shchyt', stage: 3, targets: ids(shchyt.TARGETS), points: ids(shchyt.POINTS),
    load: async (onProgress) => (await import('./shchyt')).loadShchyt(onProgress),
  },
  {
    id: 'noha', stage: 3, targets: ids(noha.TARGETS), points: ids(noha.POINTS),
    load: async (onProgress) => (await import('./noha')).loadNoha(onProgress),
  },
  {
    id: 'reaktor', stage: 3, targets: ids(reaktor.TARGETS), points: ids(reaktor.POINTS),
    load: async (onProgress) => (await import('./reaktor')).loadReaktor(onProgress),
  },
  {
    id: 'labor', stage: 3, targets: ids(labor.TARGETS), points: ids(labor.POINTS),
    load: async (onProgress) => (await import('./labor')).loadLabor(onProgress),
  },
];

/** Справи вечора: за ними — темна кімната й площа. */
export const SUPPER = PLACES.filter(({ stage }) => stage === 3);

/** Де проявляють плівку. */
export const DARKROOM_PLACE: PlaceId = 'labor';

/** Свято після всіх справ. Знахідок тут нема, тож у черзі справ місце не стоїть. */
export const FINALE: Place = {
  id: 'final', stage: 3, targets: [], points: ids(final.POINTS),
  load: async (onProgress) => (await import('./final')).loadFinal(onProgress),
};
