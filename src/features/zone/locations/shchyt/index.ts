// Блочний щит керування: тиха — з вийнятими приладами й порожніми гніздами, у
// видошукачі — увімкнений, з мармуровою підлогою й живими табло. Вікон тут нема,
// тож нема й того, що за ними: ні неба, ні рослин. Прилади, зала й світло —
// `tools/zone_assets/shchyt.py`.
import { loadPack, type Pack } from '../../render/assets';
import type { Epoch, Textured, WorldMaterials } from '../../render/world';
import { SECRETS_AT } from '../../story/secrets';
import { loadDog } from '../dog';
import veneerUrl from '../kvartyra/assets/veneer.webp?url';
import ceilingUrl from '../lazurnyi/assets/ceiling2.webp?url';
import { paperFonts } from '../papers';
import { spot } from '../plan';
import concreteUrl from '../pripyat/assets/concrete.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import eggsUrl from '../secrets/assets/board.bin?url';
import { android } from '../secrets/board';
import type { Sculpted } from '../secrets/model';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import bareUrl from './assets/bare.webp?url';
import channelsUrl from './assets/channels.webp?url';
import channelsThenUrl from './assets/channels2.webp?url';
import gearUrl from './assets/gear.webp?url';
import gearThenUrl from './assets/gear2.webp?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import marbleUrl from './assets/marble.webp?url';
import selsynUrl from './assets/selsyn.webp?url';
import selsynThenUrl from './assets/selsyn2.webp?url';
import packUrl from './assets/shc.bin?url';
import steelUrl from './assets/steel.webp?url';
import { journal, POINTS, TARGETS } from './layout';
import { journalTexture, label, orderTexture } from './papers';
import places from './places.json';

const FILES = {
  bare: [bareUrl], slab: [concreteUrl], steel: [steelUrl], gear: [gearUrl], channels: [channelsUrl], selsyn: [selsynUrl],
  marble: [marbleUrl], veneer: [veneerUrl], ceiling: [ceilingUrl], gearThen: [gearThenUrl], channelsThen: [channelsThenUrl], selsynThen: [selsynThenUrl],
  lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Name = keyof typeof FILES;

/** Скільки клітинок мнемотабло вздовж сторони: стільки ж їх у `textures_shchyt.py`. */
export const CELLS = 48;

/** Чим укрито залу; назви — ті, що й у `tools/zone_assets/shchyt.py`. Без назви — біле полотно: колір уже у вершинах. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, readonly [map: Name | null, options?: Partial<Textured>]>>>> = {
  now: { bare: ['bare'], slab: ['slab'], steel: ['steel'], gear: ['gear', { flat: true }], channels: ['channels', { flat: true }], selsyn: ['selsyn', { flat: true }], paint: [null, { flat: true }] },
  then: {
    marble: ['marble', { flat: true }], slab: ['slab'], veneer: ['veneer', { flat: true }], ceiling: ['ceiling', { flat: true }], white: [null, { flat: true }], paint: [null, { flat: true }],
    gear: ['gearThen', { flat: true }], selsyn: ['selsynThen', { flat: true }], screen: ['gearThen', { flat: true, lamps: 0 }], channels: ['channelsThen', { flat: true, lamps: CELLS }],
  },
};

/** Лампи денного світла ледь зеленкуваті: без цього суміш неба й сонця рожевіє. */
const LAMPLIGHT = [0.98, 1.07, 0.98] as const;

export interface BoardHeader {
  readonly labels: { readonly remote: readonly [x: number, y: number, z: number, yaw: number] };
}

export const loadShchyt: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, guide, , sculpted, textures] = await Promise.all([
    counted(loadPack<BoardHeader>(packUrl)), counted(loadDog()), counted(paperFonts()), counted(loadPack<Sculpted['header']>(eggsUrl)), loadTextures(FILES, counted),
  ]);
  return (materials) => buildShchyt(materials, pack, guide, sculpted, textures);
};

function buildShchyt(materials: WorldMaterials, pack: Pack<BoardHeader>, guide: Pack, sculpted: Sculpted, textures: Awaited<ReturnType<typeof loadTextures<typeof FILES>>>): ZoneLocation {
  const words = { order: orderTexture(), journal: journalTexture(), remote: label('НІЖНО', '#f4ead2', '#b8325c') };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  // Сонця тут нема: напрямок лише освітлює провідницю, як стельові лампи.
  uniforms.uSunDir.value.set(0.2, 0.96, 0.2).normalize();
  uniforms.uSeam.value = 3;
  // Підвісна стеля на 70 см нижча за сьогоднішню: клаптями вона висіла б у повітрі.
  uniforms.uLid.value = 3;

  const light = { now: textures.lightNow, then: textures.lightThen };
  for (const epoch of EPOCHS) {
    for (const [name, [map, options]] of Object.entries(DRESS[epoch])) stage.dressed(pack.geometry(`${epoch}/${name}`), { ...options, ...(epoch === 'then' ? { paint: LAMPLIGHT } : {}), epoch, map: map ? textures[map] : white, light: light[epoch] });
  }

  // ── Папери й пульт ──
  const order = spot(places.notice, 1.55);
  stage.pin(0.62, 0.81, { ...order, x: order.x - 0.012 }, [0, -Math.PI / 2, -0.02], words.order);
  stage.pin(journal.size[0], journal.size[1], journal.at, journal.turn, words.journal);
  stage.add(pack.geometry('props/remote'), materials.textured({ map: white, flat: true, treasure: true }));
  const [x, y, z, yaw] = pack.header.labels.remote;
  stage.add(paper(0.118, 0.05, { x, y, z }, [0, yaw, 0]), materials.textured({ map: words.remote, flat: true }));

  stage.air(textures.sky, POINTS, [], true);
  stage.hide(SECRETS_AT.shchyt!, { 'shc-robot': (at, yaw) => android(stage, sculpted, at, yaw) });

  return {
    id: 'shchyt',
    root: stage.root,
    points: POINTS,
    targets: TARGETS,
    textures: stage.textures,
    update: (frame: FrameState) => stage.update(frame),
    pose: (lens) => stage.pose(lens),
    keep: (secret, thunder) => stage.keep(secret, thunder),
    rehearse: (draw) => stage.rehearse(draw),
    awaken() {
      stage.dog.joy = 1;
    },
    // Перед пультами вільно: дорога між будь-якими двома місцями — пряма.
    guide: stage.dog,
    guideTo: (place, instant) => stage.dog.goTo(place.x, place.z, instant, []),
    leave: (sheets) => stage.leave(sheets),
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}
