// Ківш: шестипелюстковий грейфер, що стоїть на узліссі серед сосен, а у
// видошукачі — робочий двір, де він щойно пофарбований висить на гаку крана.
// Місце ківша, гаражі, дороги й ліс — за планом OpenStreetMap; сам двір із
// краном — реконструкція: знімків його в роботі ми не маємо.
import * as THREE from 'three';
import { loadPack, type Pack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import type { Epoch, WorldMaterials } from '../../render/world';
import { loadDog } from '../dog';
import barkUrl from '../lis/assets/bark.webp?url';
import leavesUrl from '../lis/assets/leaves.webp?url';
import needlesUrl from '../lis/assets/needles.webp?url';
import woodUrl from '../lis/assets/wood.webp?url';
import { paperFonts, plate } from '../papers';
import { ahead, facing, spot } from '../plan';
import concreteUrl from '../pripyat/assets/concrete.webp?url';
import concreteThenUrl from '../pripyat/assets/concrete2.webp?url';
import metalUrl from '../pripyat/assets/metal.webp?url';
import cleanUrl from '../pripyat/assets/metal2.webp?url';
import pavingUrl from '../pripyat/assets/paving.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import grabUrl from './assets/grab.webp?url';
import packUrl from './assets/kiv.bin?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import litterUrl from './assets/litter.webp?url';
import maskNowUrl from './assets/mask-now.webp?url';
import maskThenUrl from './assets/mask-then.webp?url';
import { GROUND, POINTS, SUN, TARGETS } from './layout';
import { cardTexture, noticeTexture } from './papers';
import places from './places.json';
import { SECRETS_AT } from '../../story/secrets';
import { hammer, testDrive } from '../secrets/yard';
import type { Sculpted } from '../secrets/model';
import eggsUrl from '../secrets/assets/yard.bin?url';

const FILES = {
  grab: [grabUrl], bark: [barkUrl], wood: [woodUrl], concrete: [concreteUrl], concreteThen: [concreteThenUrl], metal: [metalUrl], clean: [cleanUrl],
  paving: [pavingUrl], litter: [litterUrl], needles: [needlesUrl],
  leaves: [leavesUrl, { repeat: false }],
  maskNow: [maskNowUrl, FLAT], maskThen: [maskThenUrl, FLAT], lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Textures = Readonly<Record<keyof typeof FILES, THREE.Texture>>;

/** Чим укрито предмети; назви — ті, що й у `tools/zone_assets/kivsh.py`. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, keyof typeof FILES>>>> = {
  now: { grab: 'grab', metal: 'metal', clean: 'clean', wood: 'wood', concrete: 'concrete', bark: 'bark' },
  then: { clean: 'clean', wood: 'wood', concrete: 'concreteThen', bark: 'bark' },
};

export interface GrabHeader {
  /** Блок на кінці стріли: на ньому висить грейфер. */
  readonly tip: readonly [number, number, number];
}

/** Розмах гойдання на гаку, радіани: на землі це менше за долоню. */
const SWAY = 0.012;

export const loadKivsh: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, sculpted, guide, , textures] = await Promise.all([
    counted(loadPack<GrabHeader>(packUrl)), counted(loadPack<Sculpted['header']>(eggsUrl)), counted(loadDog()), counted(paperFonts()), loadTextures(FILES, counted),
  ]);
  return (materials) => buildKivsh(materials, pack, sculpted, guide, textures);
};

function buildKivsh(materials: WorldMaterials, pack: Pack<GrabHeader>, sculpted: Sculpted, guide: Pack, textures: Textures): ZoneLocation {
  const words = { notice: noticeTexture(), card: cardTexture(), store: plate('СКЛАД', '#d8d2bd', '#26221d', 640, 170) };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uFlock.value.set(-18, 24, -30);

  // ── Земля, дерева, предмети ──
  const plain = new THREE.PlaneGeometry(1300, 1300, 32, 32).rotateX(-Math.PI / 2);
  const area = new THREE.Vector3(GROUND.x, GROUND.z, GROUND.size);
  const ground = {
    now: { asphalt: textures.concrete, soil: textures.litter, mask: textures.maskNow, light: textures.lightNow },
    then: { asphalt: textures.paving, soil: textures.needles, mask: textures.maskThen, light: textures.lightThen },
  };
  for (const epoch of EPOCHS) {
    for (const [name, map] of Object.entries(DRESS[epoch])) {
      stage.dressed(pack.geometry(`${epoch}/${name}`), { epoch, map: textures[map], lit: true, rooted: true });
    }
    stage.dressed(pack.geometry(`${epoch}/paint`), { epoch, map: white, lit: true, rooted: true, flat: true, double: true });
    stage.raise(epoch, plain, (cut) => materials.terrain(epoch, ground[epoch], area, cut, true), 1);
    stage.greens(epoch, buildFoliage(pack.header.plants[epoch], pack.header.kinds, true), textures.leaves, true);
  }

  // ── Папери ──
  const { notice, door, points } = places;
  const noticeYaw = facing(notice, points.lane), doorYaw = facing(door, points.store);
  stage.pin(0.54, 0.71, ahead(notice, noticeYaw, 1.49, 0.29), [-0.02, noticeYaw, 0.02], words.notice);
  stage.pin(0.54, 0.71, ahead(door, doorYaw, 1.5, 0.06), [-0.02, doorYaw, -0.025], words.card);
  for (const epoch of EPOCHS) {
    stage.dressed(paper(0.76, 0.2, ahead(door, doorYaw, 2.48, 0.045), [0, doorYaw, 0], spot(door, 0)), { epoch, map: words.store, flat: true, rooted: true });
  }

  // ── Маніпула й сліди лазера ──
  stage.add(pack.geometry('props/laser'), materials.textured({ map: white, flat: true, treasure: true }));

  // ── Ківш на гаку: лише там, де двір працює ──
  const tip = new THREE.Vector3(...pack.header.tip);
  const hanging = new THREE.Group();
  stage.root.add(hanging);
  stage.dressed(pack.geometry('then/swing'), { epoch: 'then', map: textures.clean, lit: true }, hanging);

  stage.air(textures.sky, POINTS);

  stage.hide(SECRETS_AT.kivsh!, {
    'kiv-hammer': (at, yaw) => hammer(stage, sculpted, textures.concreteThen, at, yaw),
    'kiv-car': (at, yaw) => testDrive(stage, sculpted, at, yaw),
  });

  return {
    id: 'kivsh',
    root: stage.root,
    points: POINTS,
    targets: TARGETS,
    textures: stage.textures,
    update(frame: FrameState) {
      stage.update(frame);
      hanging.rotation.set(Math.sin(frame.time * 0.72) * SWAY, 0, Math.sin(frame.time * 0.61 + 1.3) * SWAY);
      // Обертається довкола блока на стрілі, а не довкола землі під собою.
      hanging.position.copy(tip).negate().applyEuler(hanging.rotation).add(tip);
    },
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
