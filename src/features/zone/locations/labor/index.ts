// Фотоательє: тихе — з обваленим тлом, порожніми рамками й сірим світлом із
// віконця темної кімнати; у видошукачі — робочий день, а за завісою горить лише
// червоний ліхтар. Модель і світло — `tools/zone_assets/labor.py`.
import * as THREE from 'three';
import { loadPack, type Pack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import type { Epoch, Textured, WorldMaterials } from '../../render/world';
import { SECRETS_AT } from '../../story/secrets';
import { loadDog } from '../dog';
import boardsUrl from '../kvartyra/assets/boards.webp?url';
import clothUrl from '../kvartyra/assets/cloth.webp?url';
import enamelUrl from '../kvartyra/assets/enamel.webp?url';
import limeUrl from '../kvartyra/assets/lime.webp?url';
import linoUrl from '../kvartyra/assets/lino.webp?url';
import mortarUrl from '../kvartyra/assets/mortar.webp?url';
import oilUrl from '../kvartyra/assets/oil.webp?url';
import parquetUrl from '../kvartyra/assets/parquet.webp?url';
import veneerUrl from '../kvartyra/assets/veneer.webp?url';
import { paperFonts, plate } from '../papers';
import { spot } from '../plan';
import concreteUrl from '../pripyat/assets/concrete.webp?url';
import facadeUrl from '../pripyat/assets/facade.webp?url';
import facadeThenUrl from '../pripyat/assets/facade2.webp?url';
import lawnUrl from '../pripyat/assets/lawn.webp?url';
import leavesUrl from '../pripyat/assets/leaves.webp?url';
import panelUrl from '../pripyat/assets/panel.webp?url';
import panelThenUrl from '../pripyat/assets/panel2.webp?url';
import pavingUrl from '../pripyat/assets/paving.webp?url';
import roofUrl from '../pripyat/assets/roof.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import soilUrl from '../pripyat/assets/soil.webp?url';
import eggsUrl from '../secrets/assets/studio.bin?url';
import { postcard, sleuths } from '../secrets/studio';
import type { Sculpted } from '../secrets/model';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import backdropThenUrl from './assets/backdrop.webp?url';
import backdropNowUrl from './assets/backdrop2.webp?url';
import packUrl from './assets/lab.bin?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import shotsUrl from './assets/shots.webp?url';
import yardLightUrl from './assets/yard-light.webp?url';
import yardUrl from './assets/yard.webp?url';
import { doorways, POINTS, SUN, TARGETS } from './layout';
import { bottleTexture, contactTexture, orderTexture } from './papers';
import places from './places.json';

const FILES = {
  mortar: [mortarUrl], oil: [oilUrl], lime: [limeUrl], boards: [boardsUrl], lino: [linoUrl], parquet: [parquetUrl], veneer: [veneerUrl], enamel: [enamelUrl], cloth: [clothUrl],
  facade: [facadeUrl], facadeThen: [facadeThenUrl], panel: [panelUrl], panelThen: [panelThenUrl], roof: [roofUrl],
  soil: [soilUrl], lawn: [lawnUrl], concrete: [concreteUrl], paving: [pavingUrl],
  leaves: [leavesUrl, { repeat: false }], shots: [shotsUrl, { repeat: false }], backdropNow: [backdropNowUrl, { repeat: false }], backdropThen: [backdropThenUrl, { repeat: false }],
  yard: [yardUrl, FLAT], yardLight: [yardLightUrl, FLAT], lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Name = keyof typeof FILES;

/** Єдине світло темної кімнати в робочий день. */
const SAFELIGHT = [1.35, 0.17, 0.10] as const;
const plain = { flat: true } as const;
const red = { flat: true, paint: SAFELIGHT } as const;

/** Чим укрито кімнати; назви — ті, що й у `tools/zone_assets/labor.py`. Без назви — біле полотно: колір уже у вершинах. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, readonly [map: Name | null, options?: Partial<Textured>]>>>> = {
  now: {
    mortar: ['mortar'], oil: ['oil'], lime: ['lime'], boards: ['boards'], lino: ['lino', plain], enamel: ['enamel'],
    veneer: ['veneer', plain], cloth: ['cloth', plain], backdrop: ['backdropNow', plain], shots: ['shots', plain], paint: [null, plain], white: [null, plain],
  },
  then: {
    parquet: ['parquet', plain], veneer: ['veneer', plain], cloth: ['cloth', plain], backdrop: ['backdropThen', plain], shots: ['shots', plain], paint: [null, plain], white: [null, plain],
    'red:lino': ['lino', red], 'red:veneer': ['veneer', red], 'red:cloth': ['cloth', red], 'red:shots': ['shots', red], 'red:paint': [null, red], 'red:white': [null, red],
  },
};
const FAR: Readonly<Record<Epoch, Readonly<Record<string, Name>>>> = {
  now: { facade: 'facade', panel: 'panel', roof: 'roof' },
  then: { facade: 'facadeThen', panel: 'panelThen', roof: 'roof' },
};

export interface LaborHeader {
  readonly labels: { readonly bottle: readonly [x: number, y: number, z: number, yaw: number] };
}

export const loadLabor: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, guide, , sculpted, textures] = await Promise.all([
    counted(loadPack<LaborHeader>(packUrl)), counted(loadDog()), counted(paperFonts()), counted(loadPack<Sculpted['header']>(eggsUrl)), loadTextures(FILES, counted),
  ]);
  return (materials) => buildLabor(materials, pack, guide, sculpted, textures);
};

function buildLabor(materials: WorldMaterials, pack: Pack<LaborHeader>, guide: Pack, sculpted: Sculpted, textures: Readonly<Record<Name, THREE.Texture>>): ZoneLocation {
  const words = {
    order: orderTexture(), contact: contactTexture(textures.shots.image as CanvasImageSource), bottle: bottleTexture(), sign: plate('НЕ ВМИКАТИ СВІТЛО', '#8c1a12', '#ffe3cf', 640, 220),
  };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uSeam.value = 3.5;
  uniforms.uFlock.value.set(4, 14, 50);

  // ── Кімнати ──
  const light = { now: textures.lightNow, then: textures.lightThen };
  for (const epoch of EPOCHS) {
    for (const [name, [map, options]] of Object.entries(DRESS[epoch])) stage.dressed(pack.geometry(`${epoch}/${name}`), { ...options, epoch, map: map ? textures[map] : white, light: light[epoch] });
  }

  // ── За вітриною ──
  const area = new THREE.Vector3(0, 40, 100);
  const ground = new THREE.PlaneGeometry(900, 450, 32, 16).rotateX(-Math.PI / 2).translate(0, places.street, 225.4);
  const street = {
    now: { asphalt: textures.concrete, soil: textures.soil, mask: textures.yard, light: textures.yardLight },
    then: { asphalt: textures.paving, soil: textures.lawn, mask: textures.yard, light: textures.yardLight },
  };
  for (const epoch of EPOCHS) {
    for (const [name, map] of Object.entries(FAR[epoch])) stage.dressed(pack.geometry(`far/${name}`), { epoch, map: textures[map], facade: name === 'facade' });
    stage.raise(epoch, ground, (cut) => materials.terrain(epoch, street[epoch], area, cut, true), 1);
    stage.greens(epoch, buildFoliage(pack.header.plants[epoch], pack.header.kinds), textures.leaves);
  }

  // ── Папери й знахідка ──
  const step = 0.006;
  const { x: ox, z: oz } = spot(places.order, 0), { x: sx, z: sz } = spot(places.sheet, 0);
  stage.pin(0.54, 0.709, { x: ox + step, y: 1.52, z: oz }, [0, Math.PI / 2, 0.015], words.order);
  // Аркуш висить у темній кімнаті: у робочий день червоне світло лягає й на нього.
  const contact = paper(0.62, 0.721, { x: sx - step, y: 1.5, z: sz }, [0, -Math.PI / 2, -0.015]);
  stage.dressed(contact, { epoch: 'now', map: words.contact, flat: true });
  stage.dressed(contact, { epoch: 'then', map: words.contact, flat: true, paint: [1.2, 0.5, 0.38] });
  const doorway = (places.doorway[0]! + places.doorway[1]!) / 2;
  stage.pin(0.33, 0.113, { x: doorway, y: 2.51, z: -4.4 + 0.138 }, [0, 0, 0], words.sign);
  stage.add(pack.geometry('props/bottle'), materials.textured({ map: white, flat: true, treasure: true }));
  const [x, y, z, yaw] = pack.header.labels.bottle;
  stage.add(paper(0.094, 0.094, { x, y, z }, [0, yaw, 0]), materials.textured({ map: words.bottle, flat: true }));

  const [lx, ly, lz] = places.lantern as [number, number, number];
  stage.air(textures.sky, POINTS, [
    { at: [lx, lz, -ly + 0.25], color: 0xff2a14, size: 0.5, power: 1, phase: 0 },
    { at: [3.3, 2.3, -6.2], color: 0xff2a14, size: 0.36, power: 0.9, phase: 2 },
    { at: [4.62, 2.0, -0.7], color: 0xffd9a0, size: 0.6, power: 0.9, phase: 1 },
    { at: [4.68, 2.1, -3.66], color: 0xffd9a0, size: 0.6, power: 0.9, phase: 3 },
  ], true);
  stage.hide(SECRETS_AT.labor!, {
    'lab-card': () => postcard(stage, sculpted),
    'lab-duo': (at, yaw) => sleuths(stage, sculpted, at, yaw),
  });

  return {
    id: 'labor',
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
    guideTo(place, instant) {
      const { x: dx, z: dz } = stage.dog.position;
      stage.dog.goTo(place.x, place.z, instant, instant ? [] : doorways({ x: dx, z: dz }, place));
    },
    leave: (sheets) => stage.leave(sheets),
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}
