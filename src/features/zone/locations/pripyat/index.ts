// Центр Прип'яті: Палац культури «Енергетик», готель «Полісся», парк і колесо
// на своїх справжніх місцях. Будівлі й світло зібрано наперед; тут їх лише
// вдягають у матеріали й оживляють.
//
// Міст тут два на одному плані: `now` — занедбане, `then` — воно ж цілим, із
// шибками, клумбами й свіжою фарбою. Видошукач показує друге, хвиля від кадру
// лишає його насправді.
import * as THREE from 'three';
import { between, createRng } from '../../core/rng';
import { loadPack, loadTexture, type Pack } from '../../render/assets';
import { cardGeometry, haloGeometry, type Halo } from '../../render/builder';
import { buildFoliage } from '../../render/foliage';
import { createSplit, resplit, type Island, type Split } from '../../render/islands';
import type { Cloth, Epoch, Textured, WorldMaterials } from '../../render/world';
import { Dog, loadDog } from '../dog';
import type { FrameState, LocationLoader, PhotoTarget, ZoneLocation } from '../types';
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
import { paperFonts, posterTexture, receiptTexture } from './papers';
import places from './places.json';

/** Радіанів за секунду: живе колесо пливе, а не крутиться. */
const WHEEL_SPEED = 0.085;
const CABINS = 20;

const FLAT = { data: true, repeat: false, mipmaps: false } as const;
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

/** Чим укрито ближні будівлі в кожній епосі; назви — ті, що й у `tools/zone_assets`. */
const NEAR = ['brick', 'concrete', 'facade', 'metal', 'panel', 'plaster', 'roof', 'rust', 'stone'] as const;
const NEAR_THEN = { concrete: 'concreteThen', facade: 'facadeThen', metal: 'metalThen', panel: 'panelThen', roof: 'roof', stone: 'stone' } as const;
const FAR = { brick: 'brick', concrete: 'concreteThen', facade: 'facadeThen', panel: 'panelThen', roof: 'roof' } as const;
/** Залізо колеса давно темно-буре, жовта фарба лишилась на кабінах; а було воно світле й сонячне. */
const WHEEL_PAINT = {
  now: { iron: [0.66, 0.55, 0.48], cabin: [1.02, 0.90, 0.52] },
  then: { iron: [0.80, 0.79, 0.75], cabin: [1.06, 0.66, 0.08] },
} as const;
const EPOCHS: readonly Epoch[] = ['now', 'then'];

export const loadPripyat: LocationLoader = async (onProgress) => {
  const names = Object.keys(FILES) as TextureName[];
  let done = 0;
  const counted = async <T>(work: Promise<T>): Promise<T> => {
    const value = await work;
    done += 1;
    onProgress(done / (names.length + 3));
    return value;
  };
  const [pack, guide, , ...images] = await Promise.all([
    counted(loadPack(cityUrl)),
    counted(loadDog()),
    counted(paperFonts()),
    ...names.map((name) => {
      const [url, options] = FILES[name] as readonly [string, Parameters<typeof loadTexture>[1]?];
      return counted(loadTexture(url, options));
    }),
  ]);
  const textures = Object.fromEntries(names.map((name, i) => [name, images[i]!])) as unknown as Textures;
  return (materials) => buildPripyat(materials, pack, guide, textures);
};

function buildPripyat(materials: WorldMaterials, pack: Pack, guide: Pack, textures: Textures): ZoneLocation {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const poster = posterTexture();
  const receipt = receiptTexture();
  const everyTexture = [...Object.values(textures), white, poster, receipt];

  const { uniforms } = materials;
  const { header } = pack;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uFlock.value.set(6, 21, 26);
  uniforms.uRim.value = header.wheel.radius;

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order = 0, parent: THREE.Object3D = root): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    // Сітки накривають усе місто: відсікати їх цілком нема коли.
    mesh.frustumCulled = false;
    if (!geometries.includes(geometry)) geometries.push(geometry);
    parent.add(mesh);
    return mesh;
  };

  // ── Два міста ──
  interface Layer {
    readonly mesh: THREE.Mesh;
    readonly cloth: Cloth;
    readonly source: THREE.BufferGeometry;
    /** Колесо обертається, тож ділити його нема як; острівці доказів його й не сягають. */
    readonly solid: boolean;
    split?: Split;
  }
  const city: Record<Epoch, Layer[]> = { now: [], then: [] };
  const raise = (epoch: Epoch, source: THREE.BufferGeometry, make: (cut: boolean) => THREE.Material, order = 0, parent?: THREE.Object3D) => {
    const cloth = materials.cloth(make);
    city[epoch].push({ mesh: add(source, cloth.whole, order, parent), cloth, source, solid: parent !== undefined });
  };
  const dressed = (geometry: THREE.BufferGeometry, options: Textured & { readonly epoch: Epoch }, parent?: THREE.Object3D) =>
    raise(options.epoch, geometry, (cut) => materials.textured(options, cut), 0, parent);

  let worn = '';
  /**
   * Яке місто малювати: одне ціле; обидва, поки між ними біжить хвиля; або
   * тихе й латки живого довкола знайдених доказів.
   */
  const show = (state: Epoch | 'border' | 'islands') => {
    if (state === worn) return;
    worn = state;
    for (const epoch of EPOCHS) {
      for (const { mesh, cloth, source, split } of city[epoch]) {
        const near = state === 'islands' ? split?.near ?? 0 : 0;
        mesh.geometry = near > 0 ? split!.geometry : source;
        if (near > 0) split!.geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
        mesh.visible = state === 'border' || state === epoch || (state === 'islands' && (epoch === 'now' || near > 0));
        if (near > 0) mesh.material = epoch === 'now' ? [cloth.cut, cloth.whole] : [cloth.cut];
        else mesh.material = state === 'border' ? cloth.cut : cloth.whole;
      }
    }
  };
  let islanded = '';
  const settleIslands = (alive: readonly PhotoTarget[]) => {
    const key = alive.map(({ id }) => id).join();
    if (key === islanded) return;
    islanded = key;
    worn = '';
    const islands: Island[] = alive.map(({ origin, spread }) => ({ ...origin, radius: spread + 0.5 }));
    for (const layer of [...city.now, ...city.then]) {
      if (layer.solid) continue;
      layer.split ??= createSplit(layer.source);
      if (!geometries.includes(layer.split.geometry)) geometries.push(layer.split.geometry);
      resplit(layer.split, layer.source, islands);
    }
  };

  for (const name of NEAR) {
    dressed(pack.geometry(`now/${name}`), { epoch: 'now', map: textures[name], light: textures.lightNear, facade: name === 'facade', double: name === 'metal' });
  }
  for (const [name, map] of Object.entries(NEAR_THEN)) {
    dressed(pack.geometry(`then/${name}`), { epoch: 'then', map: textures[map], light: textures.lightNearThen, facade: name === 'facade', double: name === 'metal' });
  }
  for (const epoch of EPOCHS) {
    dressed(pack.geometry(`${epoch}/paint`), { epoch, map: white, light: epoch === 'now' ? textures.lightNear : textures.lightNearThen, flat: true, double: true });
  }
  raise('then', pack.geometry('then/glass'), (cut) => materials.glass(cut), 7);
  for (const [name, map] of Object.entries(FAR) as [keyof typeof FAR, TextureName][]) {
    const geometry = pack.geometry(`far/${name}`);
    dressed(geometry, { epoch: 'now', map: textures[name], facade: name === 'facade' });
    dressed(geometry, { epoch: 'then', map: textures[map], facade: name === 'facade' });
  }
  const stand = pack.geometry('props/stand');
  dressed(stand, { epoch: 'now', map: textures.metal, double: true });
  dressed(stand, { epoch: 'then', map: textures.metalThen, double: true, fresh: true, paint: [0.42, 0.55, 0.58] });
  add(pack.geometry('props/treasure'), materials.textured({ map: white, flat: true, treasure: true }));

  // ── Колесо ──
  const wheel = new THREE.Group();
  wheel.position.y = header.wheel.hub;
  wheel.rotation.y = THREE.MathUtils.degToRad(header.wheel.yaw);
  root.add(wheel);
  const rotor = new THREE.Group();
  wheel.add(rotor);
  const cabin = pack.geometry('wheel/cabin');
  const cabins = new THREE.InstancedBufferGeometry();
  cabins.setIndex(cabin.index);
  for (const [name, attribute] of Object.entries(cabin.attributes)) cabins.setAttribute(name, attribute);
  cabins.setAttribute('aAngle', new THREE.InstancedBufferAttribute(
    Float32Array.from({ length: CABINS }, (_, i) => (i / CABINS) * Math.PI * 2), 1));
  cabins.instanceCount = CABINS;
  geometries.push(cabin);
  const frame = pack.geometry('wheel/frame'), spokes = pack.geometry('wheel/rotor');
  for (const epoch of EPOCHS) {
    const { iron, cabin: yellow } = WHEEL_PAINT[epoch];
    const metal = { epoch, map: epoch === 'now' ? textures.metal : textures.metalThen, double: true, fresh: epoch === 'then' };
    dressed(frame, { ...metal, paint: iron }, wheel);
    dressed(spokes, { ...metal, paint: iron }, rotor);
    dressed(cabins, { ...metal, paint: yellow, cabin: true }, wheel);
  }

  // ── Земля, зелень, небо ──
  const plain = new THREE.PlaneGeometry(1300, 1300, 32, 32).rotateX(-Math.PI / 2);
  const area = new THREE.Vector3(GROUND.x, GROUND.z, GROUND.size);
  const ground = {
    now: { asphalt: textures.asphalt, soil: textures.soil, mask: textures.mask, light: textures.lightGround },
    then: { asphalt: textures.paving, soil: textures.lawn, mask: textures.maskThen, light: textures.lightGroundThen },
  };
  const greenery = EPOCHS.map((epoch) => {
    raise(epoch, plain, (cut) => materials.terrain(epoch, ground[epoch], area, cut), 1);
    const foliage = buildFoliage(header.plants[epoch], header.kinds);
    raise(epoch, foliage.geometry, (cut) => materials.foliage(epoch, textures.leaves, cut), 2);
    return foliage;
  });
  add(new THREE.SphereGeometry(1, 24, 16), materials.sky(textures.sky), 3).name = 'sky';

  // ── Папери справи ──
  const board = paper(1.0, 1.17, poster, materials);
  // Афіша лежить на похилому щиті, лицем до сходів.
  const face = Math.atan2(0.5646, 0.8255);
  board.position.set(places.poster[0]! + 0.5646 * 0.02, 1.25, -places.poster[1]! + 0.8255 * 0.02);
  board.rotation.set(-0.07, face, 0, 'YXZ');
  const note = paper(0.42, 0.56, receipt, materials);
  // Квитанцію приколото до спинки сидіння машинки, розвернутої до стежки.
  const nose = { x: Math.cos(0.7), z: -Math.sin(0.7) };
  note.position.set(places.car[0]! - nose.x * 0.47, 0.66, -places.car[1]! - nose.z * 0.47);
  note.rotation.set(-0.37, Math.atan2(nose.x, nose.z), 0.06, 'YXZ');
  for (const mesh of [board, note]) {
    geometries.push(mesh.geometry);
    root.add(mesh);
  }

  // ── Повітря ──
  const rng = createRng(404);
  const halos: Halo[] = header.lamps.map(([x, north, yaw], i) => ({
    at: [x + Math.cos(yaw) * 1.8, 7.7, -north - Math.sin(yaw) * 1.8], color: 0xffb765, size: 3.4, power: 1, phase: i,
  }));
  for (const point of POINTS) {
    for (let i = 0; i < 14; i += 1) {
      halos.push({
        at: [point.at.x + between(rng, -14, 14), between(rng, 0.6, 5), point.at.z + between(rng, -14, 14)],
        color: 0xffd9a0, size: 0.1, power: 0.9, phase: rng() * 6, drifting: true,
      });
    }
  }
  const lights = new THREE.Points(haloGeometry(halos), materials.halo());
  const bulbs = new THREE.Points(haloGeometry(Array.from({ length: CABINS * 3 }, (_, i) => {
    const angle = (i / (CABINS * 3)) * Math.PI * 2;
    const radius = header.wheel.radius - 0.35;
    return {
      at: [Math.cos(angle) * radius, Math.sin(angle) * radius, i % 2 === 0 ? 0.95 : -0.95] as const,
      color: [0xffc271, 0xff8f6b, 0xffe2a6][i % 3]!, size: 0.95, power: 1.1, phase: i * 0.7,
    };
  })), materials.halo());
  for (const points of [lights, bulbs]) {
    points.frustumCulled = false;
    points.renderOrder = 8;
    geometries.push(points.geometry);
  }
  root.add(lights);
  rotor.add(bulbs);

  const mistCards = Array.from({ length: 22 }, (_, i) => {
    const point = POINTS[i % POINTS.length]!;
    return {
      at: [point.at.x + between(rng, -45, 45), between(rng, 1.4, 5), point.at.z + between(rng, -45, 45)] as const,
      w: between(rng, 26, 44), h: between(rng, 5, 10), seed: rng(),
    };
  });
  const mist = add(cardGeometry(mistCards), materials.mist(), 6);

  const birds = new THREE.BufferGeometry();
  const flock = birdShapes();
  birds.setAttribute('position', new THREE.Float32BufferAttribute(flock.position, 3));
  birds.setAttribute('aOrbit', new THREE.Float32BufferAttribute(flock.orbit, 4));
  add(birds, materials.birds(), 4);

  const dog = new Dog(guide, materials.fur());
  root.add(dog.root);
  const dogShadow = add(contactDisc(), materials.contact(), 5);

  // Два колеса в одному: живе крутиться завжди, тихе — рівно настільки, скільки
  // життя до нього вже дійшло.
  let liveAngle = 0.12;
  let stillAngle = 0.12;
  let outside: Epoch | 'border' | 'islands' = 'now';

  return {
    id: 'pripyat',
    root,
    points: POINTS,
    targets: TARGETS,
    textures: everyTexture,

    update(frame: FrameState) {
      liveAngle += WHEEL_SPEED * frame.dt;
      stillAngle += WHEEL_SPEED * (frame.life.get(BOUQUET) ?? 0) * frame.dt;
      const wave = frame.life.get(BOUQUET) ?? 0;
      const alive = TARGETS.filter(({ id }) => (frame.life.get(id) ?? 0) > 0);
      outside = wave === 1 ? 'then' : wave > 0 ? 'border' : alive.length > 0 ? 'islands' : 'now';
      if (outside === 'islands') settleIslands(alive);
      dog.update(frame);
      dogShadow.position.set(dog.position.x, 0, dog.position.z);
      dogShadow.rotation.y = dog.root.rotation.y;
    },
    pose(lens) {
      show(lens ? 'then' : outside);
      const angle = lens ? liveAngle : stillAngle;
      uniforms.uWheel.value = angle;
      rotor.rotation.z = angle;
    },
    rehearse(compile) {
      for (const state of ['border', 'then', 'now'] as const) {
        show(state);
        compile();
      }
    },
    awaken(target) {
      dog.joy = 1;
      if (target === BOUQUET) stillAngle = liveAngle;
    },
    guideTo(place, instant) {
      dog.goTo(place.x, place.z, instant);
    },
    setMist(share) {
      mist.geometry.setDrawRange(0, Math.round(mistCards.length * share) * 6);
      for (const { geometry, woody } of greenery) {
        const whole = geometry.index!.count;
        geometry.setDrawRange(0, Math.round((woody + (whole - woody) * share) / 6) * 6);
      }
      worn = '';
    },
    dispose() {
      dog.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const texture of everyTexture) texture.dispose();
      root.removeFromParent();
      root.clear();
    },
  };
}

/** Аркуш лицем до +z, верх угорі. */
function paper(width: number, height: number, map: THREE.Texture, materials: WorldMaterials): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(width, height);
  const count = geometry.attributes.position!.count;
  geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0.5, 0.5, 0.5, 0]).flat(), 4));
  geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  return new THREE.Mesh(geometry, materials.textured({ map, flat: true, double: true }));
}

function birdShapes(): { readonly position: number[]; readonly orbit: number[] } {
  const rng = createRng(77);
  const position: number[] = [];
  const orbit: number[] = [];
  for (let i = 0; i < 18; i += 1) {
    const data = [between(rng, 12, 34), between(rng, -6, 9), rng() * Math.PI * 2, between(rng, 0.16, 0.34)] as const;
    for (const [x, y, z] of [
      [0, 0, 0.16], [0, 0, -0.12], [0.55, 0.02, -0.16],
      [0, 0, 0.16], [-0.55, 0.02, -0.16], [0, 0, -0.12],
      [0, 0, 0.26], [0.05, 0, -0.3], [-0.05, 0, -0.3],
    ] as const) {
      position.push(x, y, z);
      orbit.push(...data);
    }
  }
  return { position, orbit };
}

function contactDisc(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  // Вона довга й низька, тож і тінь під нею довгаста.
  const x = 0.42, z = 0.74;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -x, 0.014, -z, -x, 0.014, z, x, 0.014, z, -x, 0.014, -z, x, 0.014, z, x, 0.014, -z,
  ], 3));
  geometry.setAttribute('aDisc', new THREE.Float32BufferAttribute([-1, -1, -1, 1, 1, 1, -1, -1, 1, 1, 1, -1], 2));
  return geometry;
}
