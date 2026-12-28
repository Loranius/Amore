// Рудий ліс: осіння галявина з попереджувальними табличками між дорогою й
// колією, а у видошукачі — сосновий бір, який тут шумів, і дизель-поїзд до
// Янова. Дорога, колія й опори — за планом OpenStreetMap.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import { loadPack, type Pack } from '../../render/assets';
import { cardGeometry } from '../../render/builder';
import { buildFoliage } from '../../render/foliage';
import type { Epoch, WorldMaterials } from '../../render/world';
import { loadDog } from '../dog';
import { paperFonts } from '../papers';
// Бетон, метал і хмари — ті самі, що в місті.
import concreteUrl from '../pripyat/assets/concrete.webp?url';
import metalUrl from '../pripyat/assets/metal.webp?url';
import metalThenUrl from '../pripyat/assets/metal2.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import barkUrl from './assets/bark.webp?url';
import birchUrl from './assets/birch.webp?url';
import gravelUrl from './assets/gravel.webp?url';
import leavesUrl from './assets/leaves.webp?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import packUrl from './assets/lis.bin?url';
import maskNowUrl from './assets/mask-now.webp?url';
import maskThenUrl from './assets/mask-then.webp?url';
import needlesUrl from './assets/needles.webp?url';
import roadUrl from './assets/road.webp?url';
import roadThenUrl from './assets/road2.webp?url';
import strawUrl from './assets/straw.webp?url';
import woodUrl from './assets/wood.webp?url';
import { GROUND, POINTS, spot, SUN, TARGETS } from './layout';
import { labelTexture, leafletTexture, orangeBoard, placard, waybillTexture, yellowBoard } from './papers';
import places from './places.json';
import { alongTrack, measureTrack } from './track';

const FILES = {
  bark: [barkUrl], birch: [birchUrl], gravel: [gravelUrl], wood: [woodUrl], concrete: [concreteUrl], metal: [metalUrl], metalThen: [metalThenUrl],
  road: [roadUrl], roadThen: [roadThenUrl], straw: [strawUrl], needles: [needlesUrl],
  leaves: [leavesUrl, { repeat: false }],
  maskNow: [maskNowUrl, FLAT], maskThen: [maskThenUrl, FLAT], lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Textures = Readonly<Record<keyof typeof FILES, THREE.Texture>>;

/** Чим укрито предмети; назви — ті, що й у `tools/zone_assets/lis.py`. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, keyof typeof FILES>>>> = {
  now: { gravel: 'gravel', metal: 'metal', wood: 'wood', concrete: 'concrete', bark: 'bark', birch: 'birch' },
  then: { gravel: 'gravel', metal: 'metalThen', wood: 'wood', concrete: 'concrete', bark: 'bark' },
};

export interface ForestHeader {
  /** Вісь колії, x і z гри. */
  readonly track: readonly (readonly [number, number])[];
}

/** Метрів за секунду: поїзд уже гальмує перед станцією. */
const TRAIN_SPEED = 11;
const CAR_LENGTH = 25.9;
const CARS = [{ mesh: 'head', flip: false }, { mesh: 'mid', flip: false }, { mesh: 'head', flip: true }] as const;
/** Скільки метрів порожньої колії між двома поїздами. */
const TRAIN_GAP = 170;

export const loadLis: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 3, onProgress);
  const [pack, guide, , textures] = await Promise.all([
    counted(loadPack<ForestHeader>(packUrl)), counted(loadDog()), counted(paperFonts()), loadTextures(FILES, counted),
  ]);
  return (materials) => buildLis(materials, pack, guide, textures);
};

function buildLis(materials: WorldMaterials, pack: Pack<ForestHeader>, guide: Pack, textures: Textures): ZoneLocation {
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const words = { orange: orangeBoard(), yellow: yellowBoard(), placard: placard(), leaflet: leafletTexture(), waybill: waybillTexture(), label: labelTexture() };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), white, ...Object.values(words)]);
  const { uniforms } = materials;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uFlock.value.set(-30, 26, -40);

  // ── Земля, дерева, предмети ──
  const plain = new THREE.PlaneGeometry(1300, 1300, 32, 32).rotateX(-Math.PI / 2);
  const area = new THREE.Vector3(GROUND.x, GROUND.z, GROUND.size);
  const ground = {
    now: { asphalt: textures.road, soil: textures.straw, mask: textures.maskNow, light: textures.lightNow },
    then: { asphalt: textures.roadThen, soil: textures.needles, mask: textures.maskThen, light: textures.lightThen },
  };
  for (const epoch of EPOCHS) {
    for (const [name, map] of Object.entries(DRESS[epoch])) {
      stage.dressed(pack.geometry(`${epoch}/${name}`), { epoch, map: textures[map], lit: true, rooted: true, double: name === 'metal' });
    }
    stage.dressed(pack.geometry(`${epoch}/paint`), { epoch, map: white, lit: true, rooted: true, flat: true, double: true });
    stage.raise(epoch, plain, (cut) => materials.terrain(epoch, ground[epoch], area, cut, true), 1);
    stage.greens(epoch, buildFoliage(pack.header.plants[epoch], pack.header.kinds, true), textures.leaves, true);
  }

  // ── Таблички й папери ──
  const facing = (at: readonly number[], from: readonly number[]) => Math.atan2(from[0]! - at[0]!, -(from[1]! - at[1]!));
  const { board, warning, post } = places;
  const boardYaw = facing(board, places.points.shoulder), warningYaw = facing(warning, places.points.glade), postYaw = facing(post, places.points.rails);
  /** На крок попереду того, до чого приколото. */
  const ahead = (at: readonly number[], yaw: number, y: number, step: number) => {
    const { x, z } = spot(at, y);
    return { x: x + Math.sin(yaw) * step, y, z: z + Math.cos(yaw) * step };
  };
  const sign = (epoch: Epoch, geometry: THREE.BufferGeometry, map: THREE.Texture) => stage.dressed(geometry, { epoch, map, flat: true, rooted: true });
  sign('now', paper(1.25, 0.62, ahead(board, boardYaw, 1.15, 0.004), [0, boardYaw, 0], spot(board, 0)), words.orange);
  sign('now', paper(1.18, 0.62, ahead(warning, warningYaw, 1.69, 0.004), [0, warningYaw, 0], spot(warning, 0)), words.yellow);
  sign('then', paper(1.4, 0.75, ahead(board, boardYaw, 1.375, 0.004), [0, boardYaw, 0], spot(board, 0)), words.placard);
  // Зі спини папір чистий: двобічна картинка просвічувала б дзеркальним написом.
  const pinned = (width: number, height: number, at: Spot, [pitch, yaw, roll]: readonly [number, number, number], map: THREE.Texture) => {
    stage.add(paper(width, height, at, [pitch, yaw, roll]), materials.textured({ map, flat: true }));
    stage.add(paper(width, height, at, [-pitch, yaw + Math.PI, -roll]), materials.textured({ map: white, flat: true, paint: [0.62, 0.52, 0.34] }));
  };
  pinned(0.54, 0.71, ahead(board, boardYaw, 0.45, 0.05), [-0.05, boardYaw, 0.03], words.leaflet);
  pinned(0.42, 0.56, ahead(post, postYaw, 0.88, 0.03), [-0.03, postYaw, -0.05], words.waybill);

  // ── Крем і його сліди ──
  stage.add(pack.geometry('props/cream'), materials.textured({ map: white, flat: true, treasure: true }));
  stage.add(pack.geometry('props/tube'), materials.textured({ map: words.label, flat: true, treasure: true }));

  // ── Поїзд: лише там, де ліс живий ──
  const track = measureTrack(pack.header.track);
  const cars = CARS.map(({ mesh, flip }) => {
    const car = new THREE.Group();
    stage.root.add(car);
    for (const [part, map] of [['metal', textures.metalThen], ['paint', white]] as const) {
      stage.dressed(pack.geometry(`train/${mesh}-${part}`), { epoch: 'then', map, flat: part === 'paint', double: true }, car);
    }
    return { car, flip };
  });
  // Перший поїзд уже близько: у видошукачі біля колії його видно не за хвилину, а одразу.
  let travelled = track.length * 0.32;

  // ── Повітря ──
  stage.air(textures.sky, POINTS);
  const rng = createRng(83);
  stage.raise('then', cardGeometry(Array.from({ length: 34 }, (_, i) => {
    const { at } = POINTS[i % POINTS.length]!;
    return {
      at: [at.x + between(rng, -17, 17), between(rng, 4, 8), at.z + between(rng, -17, 17)] as const,
      w: between(rng, 0.5, 1.9), h: between(rng, 15, 24), seed: rng(),
    };
  })), () => materials.shaft(), 7, stage.root);

  return {
    id: 'lis',
    root: stage.root,
    points: POINTS,
    targets: TARGETS,
    textures: stage.textures,
    update(frame: FrameState) {
      stage.update(frame);
      travelled = (travelled + TRAIN_SPEED * frame.dt) % (track.length + CARS.length * CAR_LENGTH + TRAIN_GAP);
      cars.forEach(({ car, flip }, i) => {
        const middle = travelled - (i + 0.5) * CAR_LENGTH;
        const front = alongTrack(track, middle + 8.5), back = alongTrack(track, middle - 8.5);
        car.position.set((front.x + back.x) / 2, 0, (front.z + back.z) / 2);
        car.rotation.y = Math.atan2(-(front.z - back.z), front.x - back.x) + (flip ? Math.PI : 0);
      });
    },
    pose: (lens) => stage.pose(lens),
    rehearse: (compile) => stage.rehearse(compile),
    awaken() {
      stage.dog.joy = 1;
    },
    guideTo: (place, instant) => stage.dog.goTo(place.x, place.z, instant),
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}
