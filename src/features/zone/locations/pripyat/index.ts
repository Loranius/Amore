// Центр Прип'яті: Палац культури «Енергетик», готель «Полісся», парк і колесо
// на своїх справжніх місцях. Будівлі й світло зібрано наперед; тут їх лише
// вдягають у матеріали й оживляють.
//
// Міст тут два на одному плані: `now` — занедбане, `then` — воно ж цілим, із
// шибками, клумбами й свіжою фарбою. Видошукач показує друге, хвиля від кадру
// лишає його насправді.
import * as THREE from 'three';
import { loadPack, type Pack } from '../../render/assets';
import { haloGeometry } from '../../render/builder';
import { buildFoliage } from '../../render/foliage';
import type { WorldMaterials } from '../../render/world';
import { SECRETS_AT } from '../../story/secrets';
import { loadDog } from '../dog';
import { paperFonts } from '../papers';
import { crates, jester } from '../secrets/city';
import eggsUrl from '../secrets/assets/city.bin?url';
import type { Sculpted } from '../secrets/model';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import asphaltUrl from './assets/asphalt.webp?url';
import brickUrl from './assets/brick.webp?url';
import cityUrl from './assets/city.bin?url';
import concreteUrl from './assets/concrete.webp?url';
import concreteThenUrl from './assets/concrete2.webp?url';
import facadeUrl from './assets/facade.webp?url';
import facadeThenUrl from './assets/facade2.webp?url';
import leavesUrl from './assets/leaves.webp?url';
import lawnUrl from './assets/lawn.webp?url';
import lightGroundUrl from './assets/light-ground-now.webp?url';
import lightGroundThenUrl from './assets/light-ground-then.webp?url';
import lightNearUrl from './assets/light-near-now.webp?url';
import lightNearThenUrl from './assets/light-near-then.webp?url';
import maskUrl from './assets/mask-now.webp?url';
import maskThenUrl from './assets/mask-then.webp?url';
import metalUrl from './assets/metal.webp?url';
import metalThenUrl from './assets/metal2.webp?url';
import panelUrl from './assets/panel.webp?url';
import panelThenUrl from './assets/panel2.webp?url';
import pavingUrl from './assets/paving.webp?url';
import plasterUrl from './assets/plaster.webp?url';
import roofUrl from './assets/roof.webp?url';
import rustUrl from './assets/rust.webp?url';
import skyUrl from './assets/sky.webp?url';
import soilUrl from './assets/soil.webp?url';
import stoneUrl from './assets/stone.webp?url';
import { BOUQUET, GROUND, POINTS, SUN, TARGETS } from './layout';
import { posterTexture, receiptTexture } from './papers';
import places from './places.json';

/** Радіанів за секунду: живе колесо пливе, а не крутиться. */
const WHEEL_SPEED = 0.085;
const CABINS = 20;

const FILES = {
  asphalt: [asphaltUrl], soil: [soilUrl], brick: [brickUrl], concrete: [concreteUrl], facade: [facadeUrl],
  metal: [metalUrl], panel: [panelUrl], plaster: [plasterUrl], roof: [roofUrl], rust: [rustUrl], stone: [stoneUrl],
  leaves: [leavesUrl, { repeat: false }],
  mask: [maskUrl, FLAT], lightGround: [lightGroundUrl, FLAT], lightNear: [lightNearUrl, FLAT],
  // Те саме місто цілим.
  concreteThen: [concreteThenUrl], facadeThen: [facadeThenUrl], metalThen: [metalThenUrl], panelThen: [panelThenUrl],
  paving: [pavingUrl], lawn: [lawnUrl],
  maskThen: [maskThenUrl, FLAT], lightGroundThen: [lightGroundThenUrl, FLAT], lightNearThen: [lightNearThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type TextureName = keyof typeof FILES;
type Textures = Readonly<Record<TextureName, THREE.Texture>>;

/** Лише в місті: колесо, ліхтарі й контури будинків. */
export interface CityHeader {
  readonly lamps: readonly (readonly [number, number, number])[];
  /** Контури будинків: x на схід, y на північ. */
  readonly obstacles: readonly (readonly (readonly [number, number])[])[];
  readonly wheel: { readonly hub: number; readonly radius: number; /** Кут першої кабіни: спиці не дивляться рівно на схід. */ readonly phase: number; readonly yaw: number };
}

/** Чим укрито ближні будівлі в кожній епосі; назви — ті, що й у `tools/zone_assets`. */
const NEAR = ['brick', 'concrete', 'facade', 'metal', 'panel', 'plaster', 'roof', 'rust', 'stone'] as const;
const NEAR_THEN = { concrete: 'concreteThen', facade: 'facadeThen', metal: 'metalThen', panel: 'panelThen', roof: 'roof', stone: 'stone' } as const;
const FAR = { brick: 'brick', concrete: 'concreteThen', facade: 'facadeThen', panel: 'panelThen', roof: 'roof' } as const;
/** Залізо колеса давно темно-буре, жовта фарба лишилась на кабінах; а було воно світле й сонячне. */
const WHEEL_PAINT = {
  now: { iron: [0.66, 0.55, 0.48], cabin: [1.02, 0.90, 0.52] },
  then: { iron: [0.80, 0.79, 0.75], cabin: [1.06, 0.66, 0.08] },
} as const;

export const loadPripyat: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, guide, , textures, sculpted] = await Promise.all([
    counted(loadPack<CityHeader>(cityUrl)), counted(loadDog()), counted(paperFonts()), loadTextures(FILES, counted), counted(loadPack<Sculpted['header']>(eggsUrl)),
  ]);
  return (materials) => buildPripyat(materials, pack, guide, textures, sculpted);
};

function buildPripyat(materials: WorldMaterials, pack: Pack<CityHeader>, guide: Pack, textures: Textures, sculpted: Sculpted): ZoneLocation {
  const poster = posterTexture();
  const receipt = receiptTexture();
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), poster, receipt]);
  const { white } = stage;

  const { uniforms } = materials;
  const { header } = pack;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uFlock.value.set(6, 21, 26);
  uniforms.uRim.value = header.wheel.radius;

  for (const name of NEAR) {
    stage.dressed(pack.geometry(`now/${name}`), { epoch: 'now', map: textures[name], light: textures.lightNear, facade: name === 'facade', double: name === 'metal' });
  }
  for (const [name, map] of Object.entries(NEAR_THEN)) {
    stage.dressed(pack.geometry(`then/${name}`), { epoch: 'then', map: textures[map], light: textures.lightNearThen, facade: name === 'facade', double: name === 'metal' });
  }
  for (const epoch of EPOCHS) {
    stage.dressed(pack.geometry(`${epoch}/paint`), { epoch, map: white, light: epoch === 'now' ? textures.lightNear : textures.lightNearThen, flat: true, double: true });
  }
  stage.raise('then', pack.geometry('then/glass'), (cut) => materials.glass(cut), 7);
  for (const [name, map] of Object.entries(FAR) as [keyof typeof FAR, TextureName][]) {
    const geometry = pack.geometry(`far/${name}`);
    stage.dressed(geometry, { epoch: 'now', map: textures[name], facade: name === 'facade' });
    stage.dressed(geometry, { epoch: 'then', map: textures[map], facade: name === 'facade' });
  }
  const stand = pack.geometry('props/stand');
  stage.dressed(stand, { epoch: 'now', map: textures.metal, double: true });
  stage.dressed(stand, { epoch: 'then', map: textures.metalThen, double: true, fresh: true, paint: [0.42, 0.55, 0.58] });
  stage.add(pack.geometry('props/treasure'), materials.textured({ map: white, flat: true, treasure: true }));

  // ── Колесо ──
  const wheel = new THREE.Group();
  wheel.position.y = header.wheel.hub;
  wheel.rotation.y = THREE.MathUtils.degToRad(header.wheel.yaw);
  stage.root.add(wheel);
  const rotor = new THREE.Group();
  wheel.add(rotor);
  const cabin = pack.geometry('wheel/cabin');
  const cabins = new THREE.InstancedBufferGeometry();
  cabins.setIndex(cabin.index);
  for (const [name, attribute] of Object.entries(cabin.attributes)) cabins.setAttribute(name, attribute);
  cabins.setAttribute('aAngle', new THREE.InstancedBufferAttribute(
    Float32Array.from({ length: CABINS }, (_, i) => (i / CABINS) * Math.PI * 2 + header.wheel.phase), 1));
  cabins.instanceCount = CABINS;
  const frame = pack.geometry('wheel/frame'), spokes = pack.geometry('wheel/rotor');
  for (const epoch of EPOCHS) {
    const { iron, cabin: yellow } = WHEEL_PAINT[epoch];
    const metal = { epoch, map: epoch === 'now' ? textures.metal : textures.metalThen, double: true, fresh: epoch === 'then' };
    stage.dressed(frame, { ...metal, paint: iron }, wheel);
    stage.dressed(spokes, { ...metal, paint: iron }, rotor);
    stage.dressed(cabins, { ...metal, paint: yellow, cabin: true }, wheel);
  }

  // ── Земля, зелень, небо ──
  const plain = new THREE.PlaneGeometry(1300, 1300, 32, 32).rotateX(-Math.PI / 2);
  const area = new THREE.Vector3(GROUND.x, GROUND.z, GROUND.size);
  const ground = {
    now: { asphalt: textures.asphalt, soil: textures.soil, mask: textures.mask, light: textures.lightGround },
    then: { asphalt: textures.paving, soil: textures.lawn, mask: textures.maskThen, light: textures.lightGroundThen },
  };
  for (const epoch of EPOCHS) {
    stage.raise(epoch, plain, (cut) => materials.terrain(epoch, ground[epoch], area, cut), 1);
    stage.greens(epoch, buildFoliage(header.plants[epoch], header.kinds), textures.leaves);
  }

  // ── Папери справи ──
  // Афіша лежить на похилому щиті, лицем до сходів.
  const board = paper(1.0, 1.17,
    { x: places.poster[0]! + 0.5646 * 0.02, y: 1.25, z: -places.poster[1]! + 0.8255 * 0.02 }, [-0.07, Math.atan2(0.5646, 0.8255), 0]);
  // Квитанцію приколото до спинки сидіння машинки, розвернутої до стежки.
  const nose = { x: Math.cos(0.7), z: -Math.sin(0.7) };
  const note = paper(0.42, 0.56,
    { x: places.car[0]! - nose.x * 0.47, y: 0.66, z: -places.car[1]! - nose.z * 0.47 }, [-0.37, Math.atan2(nose.x, nose.z), 0.06]);
  stage.add(board, materials.textured({ map: poster, flat: true, double: true }));
  stage.add(note, materials.textured({ map: receipt, flat: true, double: true }));

  // ── Повітря ──
  stage.air(textures.sky, POINTS, header.lamps.map(([x, north, yaw], i) => ({
    at: [x + Math.cos(yaw) * 1.8, 7.7, -north - Math.sin(yaw) * 1.8], color: 0xffb765, size: 3.4, power: 1, phase: i,
  })));
  stage.points(haloGeometry(Array.from({ length: CABINS * 3 }, (_, i) => {
    const angle = (i / (CABINS * 3)) * Math.PI * 2;
    const radius = header.wheel.radius - 0.35;
    return {
      at: [Math.cos(angle) * radius, Math.sin(angle) * radius, i % 2 === 0 ? 0.95 : -0.95] as const,
      color: [0xffc271, 0xff8f6b, 0xffe2a6][i % 3]!, size: 0.95, power: 1.1, phase: i * 0.7,
    };
  })), rotor);

  stage.hide(SECRETS_AT.pripyat!, {
    'pri-clown': (at, yaw) => jester(stage, sculpted, at, yaw),
    'pri-crates': (at, yaw) => crates(stage, sculpted, at, yaw),
  });

  // Два колеса в одному: живе крутиться завжди, тихе — рівно настільки, скільки
  // життя до нього вже дійшло.
  let liveAngle = 0.12;
  let stillAngle = 0.12;

  return {
    id: 'pripyat',
    root: stage.root,
    points: POINTS,
    targets: TARGETS,
    textures: stage.textures,
    leave: (sheets) => stage.leave(sheets),
    update(frame: FrameState) {
      liveAngle += WHEEL_SPEED * frame.dt;
      stillAngle += WHEEL_SPEED * (frame.life.get(BOUQUET) ?? 0) * frame.dt;
      stage.update(frame);
    },
    pose(lens) {
      stage.pose(lens);
      const angle = lens ? liveAngle : stillAngle;
      uniforms.uWheel.value = angle;
      rotor.rotation.z = angle;
    },
    keep: (secret, thunder) => stage.keep(secret, thunder),
    rehearse: (draw) => stage.rehearse(draw),
    awaken(target) {
      stage.dog.joy = 1;
      if (target === BOUQUET) stillAngle = liveAngle;
    },
    guide: stage.dog,
    guideTo: (place, instant) => stage.dog.goTo(place.x, place.z, instant),
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}
