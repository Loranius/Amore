// Двір біля четвертого блока. Тихий — зала під аркою: саркофаг, жовта опора, що
// тримає його західну стіну, мостові крани під склепінням. У видошукачі — той самий
// двір просто неба: цілий блок із біло-червоною трубою, асфальт, тополі й тюльпани.
// Модель і світло — `tools/zone_assets/reaktor.py`.
import { loadPack, type Pack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import type { Epoch, Textured, WorldMaterials } from '../../render/world';
import { SECRETS_AT } from '../../story/secrets';
import { loadDog } from '../dog';
import roadUrl from '../lis/assets/road2.webp?url';
import { paperFonts } from '../papers';
import lawnUrl from '../pripyat/assets/lawn.webp?url';
import leavesUrl from '../pripyat/assets/leaves.webp?url';
import metalUrl from '../pripyat/assets/metal.webp?url';
import roofUrl from '../pripyat/assets/roof.webp?url';
import rustUrl from '../pripyat/assets/rust.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import eggsUrl from '../secrets/assets/wall.bin?url';
import { reader } from '../secrets/wall';
import type { Sculpted } from '../secrets/model';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import faceUrl from './assets/face.webp?url';
import faceOldUrl from './assets/faceold.webp?url';
import floorUrl from './assets/floor.webp?url';
import formUrl from './assets/form.webp?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import packUrl from './assets/rea.bin?url';
import skinUrl from './assets/skin.webp?url';
import { POINTS, SUN, TARGETS } from './layout';
import { labelTexture, logTexture, passportTexture } from './papers';

const FILES = {
  form: [formUrl], skin: [skinUrl], face: [faceUrl], faceold: [faceOldUrl], floor: [floorUrl],
  road: [roadUrl], lawn: [lawnUrl], metal: [metalUrl], roof: [roofUrl], rust: [rustUrl],
  leaves: [leavesUrl, { repeat: false }],
  lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Name = keyof typeof FILES;

/** Чим укрито двір; назви — ті, що й у `tools/zone_assets/reaktor.py`. Без назви — біле полотно: колір уже у вершинах. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, readonly [map: Name | null, options?: Partial<Textured>]>>>> = {
  now: {
    form: ['form', { flat: true }], skin: ['skin', { flat: true }], faceold: ['faceold', { flat: true }], floor: ['floor', { flat: true }],
    metal: ['metal'], roof: ['roof'], rust: ['rust'], paint: [null, { flat: true }],
  },
  then: { face: ['face', { flat: true }], road: ['road'], lawn: ['lawn'], roof: ['roof'], paint: [null, { flat: true }] },
};

type Label = readonly [x: number, y: number, z: number, yaw: number];

export interface ReactorHeader {
  /** Де висять папери: на пробовідбірнику, стенді й флаконі. */
  readonly labels: { readonly jar: Label; readonly card: Label; readonly sheet: Label };
}

export const loadReaktor: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, guide, , sculpted, textures] = await Promise.all([
    counted(loadPack<ReactorHeader>(packUrl)), counted(loadDog()), counted(paperFonts()), counted(loadPack<Sculpted['header']>(eggsUrl)), loadTextures(FILES, counted),
  ]);
  return (materials) => buildReaktor(materials, pack, guide, sculpted, textures);
};

function buildReaktor(materials: WorldMaterials, pack: Pack<ReactorHeader>, guide: Pack, sculpted: Sculpted, textures: Awaited<ReturnType<typeof loadTextures<typeof FILES>>>): ZoneLocation {
  const words = { log: logTexture(), passport: passportTexture(), label: labelTexture() };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uFlock.value.set(30, 78, -70);

  const light = { now: textures.lightNow, then: textures.lightThen };
  for (const epoch of EPOCHS) {
    for (const [name, [map, options]] of Object.entries(DRESS[epoch])) stage.dressed(pack.geometry(`${epoch}/${name}`), { ...options, epoch, map: map ? textures[map] : white, light: light[epoch] });
  }
  stage.greens('then', buildFoliage(pack.header.plants.then, pack.header.kinds, true), textures.leaves);

  // ── Пробовідбірник, стенд, стіл і флакон ──
  stage.add(pack.geometry('props/things'), materials.textured({ map: white, flat: true }));
  stage.add(pack.geometry('props/perfume'), materials.textured({ map: white, flat: true, treasure: true }));
  const { jar, card, sheet } = pack.header.labels;
  const at = ([x, y, z]: Label) => ({ x, y, z });
  stage.pin(0.5, 0.656, at(card), [0, card[3], 0.015], words.log);
  stage.pin(1.14, 0.89, at(sheet), [0, sheet[3], 0], words.passport);
  stage.add(paper(0.2, 0.075, at(jar), [0, jar[3], 0]), materials.textured({ map: words.label, flat: true }));

  stage.air(textures.sky, POINTS, [], true);
  stage.hide(SECRETS_AT.reaktor!, { 'rea-smile': (at, yaw) => reader(stage, sculpted, at, yaw) });

  return {
    id: 'reaktor',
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
    guide: stage.dog,
    guideTo: (place, instant) => stage.dog.goTo(place.x, place.z, instant, []),
    leave: (sheets) => stage.leave(sheets),
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}
