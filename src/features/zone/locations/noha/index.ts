// Коридор зі «слоновою ногою»: тиха — кіпоть, здерта ізоляція й чорний натік під
// стіною; у видошукачі — той самий коридор пофарбованим, з цілими трубами, а на
// місці натіку росте бокарнея в діжці (по-простому — теж «слонова нога»). Вікон
// тут нема. Модель і світло — `tools/zone_assets/noha.py`.
import { loadPack, type Pack } from '../../render/assets';
import type { Epoch, Textured, WorldMaterials } from '../../render/world';
import { SECRETS_AT } from '../../story/secrets';
import { loadDog } from '../dog';
import barkUrl from '../lis/assets/bark.webp?url';
import woodUrl from '../lis/assets/wood.webp?url';
import { paperFonts } from '../papers';
import { spot } from '../plan';
import concreteUrl from '../pripyat/assets/concrete.webp?url';
import rustUrl from '../pripyat/assets/rust.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import steelUrl from '../shchyt/assets/steel.webp?url';
import eggsUrl from '../secrets/assets/corridor.bin?url';
import distantUrl from '../secrets/assets/distant.webp?url';
import portraitUrl from '../secrets/assets/portrait.webp?url';
import { sister } from '../secrets/corridor';
import type { Sculpted } from '../secrets/model';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import ashUrl from './assets/ash.webp?url';
import coriumUrl from './assets/corium.webp?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import metlakhUrl from './assets/metlakh.webp?url';
import packUrl from './assets/noh.bin?url';
import sootUrl from './assets/soot.webp?url';
import { POINTS, TARGETS } from './layout';
import { cardTexture, jarTexture, recipeTexture } from './papers';
import places from './places.json';

const FILES = {
  soot: [sootUrl], ash: [ashUrl], corium: [coriumUrl], metlakh: [metlakhUrl],
  slab: [concreteUrl], rust: [rustUrl], steel: [steelUrl], wood: [woodUrl], bark: [barkUrl],
  lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
  distant: [distantUrl, FLAT], portrait: [portraitUrl, FLAT],
} as const;
type Name = keyof typeof FILES;

/** Чим укрито коридор; назви — ті, що й у `tools/zone_assets/noha.py`. Без назви — біле полотно: колір уже у вершинах. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, readonly [map: Name | null, options?: Partial<Textured>]>>>> = {
  now: {
    soot: ['soot'], ash: ['ash'], corium: ['corium', { flat: true }], slab: ['slab'], rust: ['rust'], steel: ['steel'], wood: ['wood'],
    white: [null, { flat: true }], paint: [null, { flat: true }],
  },
  then: { metlakh: ['metlakh', { flat: true }], slab: ['slab'], wood: ['wood'], bark: ['bark'], white: [null, { flat: true }], paint: [null, { flat: true }] },
};

/** Лампи денного світла ледь зеленкуваті: без цього суміш неба й сонця рожевіє. */
const LAMPLIGHT = [0.98, 1.07, 0.98] as const;

export interface FootHeader {
  readonly labels: { readonly jar: readonly [x: number, y: number, z: number, yaw: number] };
}

export const loadNoha: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, guide, , sculpted, textures] = await Promise.all([
    counted(loadPack<FootHeader>(packUrl)), counted(loadDog()), counted(paperFonts()), counted(loadPack<Sculpted['header']>(eggsUrl)), loadTextures(FILES, counted),
  ]);
  return (materials) => buildNoha(materials, pack, guide, sculpted, textures);
};

function buildNoha(materials: WorldMaterials, pack: Pack<FootHeader>, guide: Pack, sculpted: Sculpted, textures: Awaited<ReturnType<typeof loadTextures<typeof FILES>>>): ZoneLocation {
  const words = { card: cardTexture(), recipe: recipeTexture(), jar: jarTexture() };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  // Сонця тут нема: напрямок лише освітлює провідницю, як стельові лампи.
  uniforms.uSunDir.value.set(0.2, 0.96, 0.2).normalize();
  uniforms.uSeam.value = 3;
  // Пляма заввишки зі стелю лише чиркала б по ній і дерла її на клапті.
  uniforms.uLid.value = 3;

  const light = { now: textures.lightNow, then: textures.lightThen };
  for (const epoch of EPOCHS) {
    for (const [name, [map, options]] of Object.entries(DRESS[epoch])) stage.dressed(pack.geometry(`${epoch}/${name}`), { ...options, ...(epoch === 'then' ? { paint: LAMPLIGHT } : {}), epoch, map: map ? textures[map] : white, light: light[epoch] });
  }

  // ── Папери на колонах, ящик і баночка ──
  stage.pin(0.5, 0.656, spot(places.notice, 1.55), [0, Math.PI, 0.02], words.card);
  stage.pin(0.5, 0.656, spot(places.manual, 1.5), [0, Math.PI, -0.03], words.recipe);
  stage.add(pack.geometry('props/box'), materials.textured({ map: textures.wood }));
  stage.add(pack.geometry('props/jar'), materials.textured({ map: white, flat: true, treasure: true }));
  const [x, y, z, yaw] = pack.header.labels.jar;
  stage.add(paper(0.112, 0.056, { x, y, z }, [0, yaw, 0]), materials.textured({ map: words.jar, flat: true }));

  stage.air(textures.sky, POINTS, [], true);
  stage.hide(SECRETS_AT.noha!, { 'noh-nun': (at, yaw) => sister(stage, sculpted, textures, at, yaw) });

  return {
    id: 'noha',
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
    // Середина коридору вільна: дорога між будь-якими двома місцями — пряма.
    guide: stage.dog,
    guideTo: (place, instant) => stage.dog.goTo(place.x, place.z, instant, []),
    leave: (sheets) => stage.leave(sheets),
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}
