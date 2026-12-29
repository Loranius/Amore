// КПП «Дитятки»: теперішній в'їзд до зони — навіс, інфоцентр, будка, опущений
// шлагбаум, а у видошукачі та сама дорога, коли її ще ніщо не перегороджувало:
// хати, соняхи, зупинка з мозаїкою. Будівлі, дорога, ліс і щогли — за планом
// OpenStreetMap.
import * as THREE from 'three';
import { loadPack, type Pack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import type { Epoch, WorldMaterials } from '../../render/world';
import { loadDog } from '../dog';
import roadThenUrl from '../lis/assets/road2.webp?url';
import strawUrl from '../lis/assets/straw.webp?url';
import woodUrl from '../lis/assets/wood.webp?url';
import { paperFonts, plate } from '../papers';
import { ahead, facing, spot } from '../plan';
import roadUrl from '../lis/assets/road.webp?url';
import concreteUrl from '../pripyat/assets/concrete.webp?url';
import concreteThenUrl from '../pripyat/assets/concrete2.webp?url';
import lawnUrl from '../pripyat/assets/lawn.webp?url';
import metalUrl from '../pripyat/assets/metal.webp?url';
import cleanUrl from '../pripyat/assets/metal2.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import soilUrl from '../pripyat/assets/soil.webp?url';
import { EPOCHS, FLAT, loadTextures, mounted, paper, Stage, tally } from '../stage';
import type { LocationLoader, ZoneLocation } from '../types';
import packUrl from './assets/dyt.bin?url';
import leavesUrl from './assets/leaves.webp?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import maskNowUrl from './assets/mask-now.webp?url';
import maskThenUrl from './assets/mask-then.webp?url';
import { GROUND, POINTS, SUN, TARGETS } from './layout';
import {
  checkpointBoard, dangerDisc, lidTexture, mosaic, permitTexture, powderTexture, reportTexture, rulesBoard, villageBoard, villageSign,
} from './papers';
import places from './places.json';
import { SECRETS_AT } from '../../story/secrets';
import { runabout } from '../secrets/runabout';
import { creamVan } from '../secrets/van';
import type { Sculpted } from '../secrets/model';
import carUrl from '../secrets/assets/agent.bin?url';
import eggsUrl from '../secrets/assets/van.bin?url';

const FILES = {
  wood: [woodUrl], straw: [strawUrl], concrete: [concreteUrl], concreteThen: [concreteThenUrl], metal: [metalUrl], clean: [cleanUrl],
  road: [roadUrl], roadThen: [roadThenUrl], soil: [soilUrl], lawn: [lawnUrl],
  leaves: [leavesUrl, { repeat: false }],
  maskNow: [maskNowUrl, FLAT], maskThen: [maskThenUrl, FLAT], lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Textures = Readonly<Record<keyof typeof FILES, THREE.Texture>>;

/** Чим укрито предмети; назви — ті, що й у `tools/zone_assets/dytiatky.py`. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, keyof typeof FILES>>>> = {
  now: { clean: 'clean', metal: 'metal', wood: 'wood', concrete: 'concrete' },
  then: { clean: 'clean', metal: 'clean', wood: 'wood', concrete: 'concreteThen', straw: 'straw' },
};

export const loadDytiatky: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 5, onProgress);
  const [pack, sculpted, car, guide, , textures] = await Promise.all([
    counted(loadPack(packUrl)), counted(loadPack<Sculpted['header']>(eggsUrl)), counted(loadPack<Sculpted['header']>(carUrl)), counted(loadDog()), counted(paperFonts()), loadTextures(FILES, counted),
  ]);
  return (materials) => buildDytiatky(materials, pack, sculpted, car, guide, textures);
};

function buildDytiatky(materials: WorldMaterials, pack: Pack, sculpted: Sculpted, car: Sculpted, guide: Pack, textures: Textures): ZoneLocation {
  const words = {
    board: checkpointBoard(), danger: dangerDisc(), rules: rulesBoard(), notices: villageBoard(), village: villageSign(), mosaic: mosaic(),
    info: plate('ІНФОЦЕНТР', '#eceae4', '#2a2a2c', 768), dose: plate('ДОЗИМЕТРИЧНИЙ КОНТРОЛЬ', '#2a2b2e', '#f1a024'), stop: plate('ДИТЯТКИ', '#2c5f9e', '#f6f1e2', 768),
    route: plate('ЧОРНОБИЛЬ — КИЇВ', '#f3efe2', '#1d1a17'),
    permit: permitTexture(), report: reportTexture(), powder: powderTexture(), lid: lidTexture(),
  };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uFlock.value.set(24, 22, -46);

  // ── Земля, дерева, будівлі ──
  const plain = new THREE.PlaneGeometry(1300, 1300, 32, 32).rotateX(-Math.PI / 2);
  const area = new THREE.Vector3(GROUND.x, GROUND.z, GROUND.size);
  const ground = {
    now: { asphalt: textures.road, soil: textures.soil, mask: textures.maskNow, light: textures.lightNow },
    then: { asphalt: textures.roadThen, soil: textures.lawn, mask: textures.maskThen, light: textures.lightThen },
  };
  // Під авто агента не росте нічого: інакше трава стирчала б крізь колеса.
  const parked = SECRETS_AT.dytiatky!.find(({ id }) => id === 'dyt-car')!.base;
  for (const epoch of EPOCHS) {
    for (const [name, map] of Object.entries(DRESS[epoch])) {
      stage.dressed(pack.geometry(`${epoch}/${name}`), { epoch, map: textures[map], lit: true, rooted: true });
    }
    stage.dressed(pack.geometry(`${epoch}/paint`), { epoch, map: white, lit: true, rooted: true, flat: true, double: true });
    stage.raise(epoch, plain, (cut) => materials.terrain(epoch, ground[epoch], area, cut, true), 1);
    stage.greens(epoch, buildFoliage(pack.header.plants[epoch].filter(([, x, , z]) => Math.hypot(x - parked.x, z - parked.z) > 3.2), pack.header.kinds, true), textures.leaves, true);
  }

  // ── Щити, вивіски, мозаїка ──
  const { points, pole, stand, sheet, sign, stop } = places;
  const poleYaw = facing(pole, points.barrier) * 0.7, standYaw = facing(stand, points.stand), sheetYaw = facing(sheet, points.dose), signYaw = facing(sign, points.barrier);
  const hang = (epoch: Epoch, geometry: THREE.BufferGeometry, map: THREE.Texture) => stage.dressed(geometry, { epoch, map, flat: true, rooted: true });
  const root = (at: readonly number[]) => spot(at, 0);
  hang('now', mounted(new THREE.BoxGeometry(2.1, 1.22, 0.04), ahead(pole, poleYaw, 3.12, 0.19), [0, poleYaw, 0], root(pole)), words.board);
  hang('now', mounted(new THREE.CircleGeometry(0.34, 28), spot([-4.7, -5.28], 2.05), [0, 0, 0], spot([-4.7, -5.2], 0)), words.danger);
  hang('now', paper(1.96, 1.3, ahead(stand, standYaw, 1.53, 0.004), [0, standYaw, 0], root(stand)), words.rules);
  hang('now', paper(3.1, 0.62, spot([-14.3, 7.93], 5.46), [0, 0, 0], spot([-16.65, 13.5], 0)), words.info);
  hang('now', paper(6.2, 0.56, spot([-15.9, 43.6], 3.4), [0, 0, 0], spot([-20.25, 50.5], 0)), words.dose);
  hang('then', paper(1.96, 1.3, ahead(stand, standYaw, 1.53, 0.004), [0, standYaw, 0], root(stand)), words.notices);
  hang('then', paper(1.96, 0.62, ahead(sign, signYaw, 1.875, 0.004), [0, signYaw, 0], root(sign)), words.village);
  hang('then', paper(6.2, 2.2, spot([stop[0]! + 0.006, stop[1]!], 1.42), [0, Math.PI / 2, 0], root(stop)), words.mosaic);
  hang('then', paper(1.9, 0.24, spot([stop[0]! + 3.012, stop[1]!], 3.12), [0, Math.PI / 2, 0], root(stop)), words.stop);
  hang('then', paper(1.24, 0.2, spot([-5.5, -23.64], 2.6), [0, 0, 0], spot([-5.5, -19], 0)), words.route);

  stage.pin(0.54, 0.71, ahead(stand, standYaw, 1.3, 0.03), [-0.03, standYaw, 0.025], words.permit);
  stage.pin(0.54, 0.726, ahead(sheet, sheetYaw, 1.45, 0.2), [0, sheetYaw, -0.03], words.report);

  // ── Набір слідчої ──
  for (const [name, map] of [['paint', white], ['powder', words.powder], ['label', words.lid]] as const) {
    stage.add(pack.geometry(`props/${name}`), materials.textured({ map, flat: true, treasure: true }));
  }

  stage.air(textures.sky, POINTS);

  stage.hide(SECRETS_AT.dytiatky!, {
    'dyt-van': (at, yaw) => creamVan(stage, sculpted, at, yaw),
    'dyt-car': (at, yaw) => runabout(stage, car, at, yaw),
  });

  return {
    id: 'dytiatky',
    root: stage.root,
    points: POINTS,
    targets: TARGETS,
    textures: stage.textures,
    update: (frame) => stage.update(frame),
    pose: (lens) => stage.pose(lens),
    rehearse: (draw) => stage.rehearse(draw),
    awaken() {
      stage.dog.joy = 1;
    },
    guide: stage.dog,
    guideTo: (place, instant) => stage.dog.goTo(place.x, place.z, instant),
    setMist: (share) => stage.setMist(share),
    leave: (sheets) => stage.leave(sheets),
    keep: (secret, thunder) => stage.keep(secret, thunder),
    dispose: () => stage.dispose(),
  };
}
