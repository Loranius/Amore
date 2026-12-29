// «Лазурний», плавальний басейн: сьогодні — порожня ванна, іржаві ферми й рами
// без скла, у видошукачі — вода, стеля й зелені щити під вікнами, як на фото 1996
// року. Модель і світло — `tools/zone_assets/lazurnyi.py`; вода — `render/water.ts`.
import * as THREE from 'three';
import { loadPack, type Pack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import type { Epoch, WorldMaterials } from '../../render/world';
import { SECRETS_AT } from '../../story/secrets';
import { loadDog } from '../dog';
import limeUrl from '../kvartyra/assets/lime.webp?url';
import oilUrl from '../kvartyra/assets/oil.webp?url';
import { paperFonts } from '../papers';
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
import { ooze } from '../secrets/pool';
import eggsUrl from '../secrets/assets/pool.bin?url';
import type { Sculpted } from '../secrets/model';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import ceilingUrl from './assets/ceiling2.webp?url';
import deckUrl from './assets/deck.webp?url';
import deckThenUrl from './assets/deck2.webp?url';
import packUrl from './assets/laz.bin?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import oldtileUrl from './assets/oldtile.webp?url';
import rubbleUrl from './assets/rubble.webp?url';
import tileUrl from './assets/tile.webp?url';
import tileThenUrl from './assets/tile2.webp?url';
import yardLightUrl from './assets/yard-light.webp?url';
import yardUrl from './assets/yard.webp?url';
import { around, POINTS, SUN, TARGETS } from './layout';
import { cardTexture, label, rulesTexture } from './papers';
import places from './places.json';

const FILES = {
  tile: [tileUrl], oldtile: [oldtileUrl], deck: [deckUrl], rubble: [rubbleUrl], oil: [oilUrl], lime: [limeUrl], concrete: [concreteUrl],
  tileThen: [tileThenUrl], deckThen: [deckThenUrl], ceiling: [ceilingUrl],
  facade: [facadeUrl], facadeThen: [facadeThenUrl], panel: [panelUrl], panelThen: [panelThenUrl], roof: [roofUrl],
  soil: [soilUrl], lawn: [lawnUrl], paving: [pavingUrl],
  leaves: [leavesUrl, { repeat: false }],
  yard: [yardUrl, FLAT], yardLight: [yardLightUrl, FLAT], lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Name = keyof typeof FILES;
type Textures = Readonly<Record<Name, THREE.Texture>>;

/** Чим укрито залу; назви — ті, що й у `tools/zone_assets/lazurnyi.py`. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, Name>>>> = {
  now: { tile: 'tile', oldtile: 'oldtile', deck: 'deck', rubble: 'rubble', oil: 'oil', lime: 'lime', slab: 'concrete', ceiling: 'ceiling' },
  then: { tile: 'tileThen', deck: 'deckThen', ceiling: 'ceiling' },
};
/** Плитка: розтягнута копія лягла б на неї привидом більшої плитки. */
const DRAWN: ReadonlySet<string> = new Set(['tile', 'oldtile', 'deck', 'ceiling']);
/** Без малюнка: колір самої речі вже у вершинах. */
const PLAIN: Readonly<Record<Epoch, readonly string[]>> = { now: ['paint'], then: ['paint', 'white'] };
/** Сюди сонце кидає сітку з води. */
const RIPPLED: ReadonlySet<string> = new Set(['ceiling', 'white']);
const FAR: Readonly<Record<Epoch, Readonly<Record<string, Name>>>> = {
  now: { facade: 'facade', panel: 'panel', roof: 'roof' },
  then: { facade: 'facadeThen', panel: 'panelThen', roof: 'roof' },
};

export interface PoolHeader {
  readonly labels: { readonly jar: readonly [x: number, y: number, z: number, yaw: number] };
}

export const loadLazurnyi: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, guide, , textures, sculpted] = await Promise.all([
    counted(loadPack<PoolHeader>(packUrl)), counted(loadDog()), counted(paperFonts()), loadTextures(FILES, counted), counted(loadPack<Sculpted['header']>(eggsUrl)),
  ]);
  return (materials) => buildLazurnyi(materials, pack, guide, textures, sculpted);
};

function buildLazurnyi(materials: WorldMaterials, pack: Pack<PoolHeader>, guide: Pack, textures: Textures, sculpted: Sculpted): ZoneLocation {
  const words = { rules: rulesTexture(), card: cardTexture(), jar: label('ЛАЗУРНА', '#f2f7f2', '#0f6f8c') };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  // Зала більша за кімнату, та менша за двір.
  uniforms.uSeam.value = 2.2;
  // Дзиґарі ще в плямі, а ферми під дахом уже ні.
  uniforms.uLid.value = 4.4;
  uniforms.uFlock.value.set(10, 26, -80);

  // ── Зала ──
  const light = { now: textures.lightNow, then: textures.lightThen };
  for (const epoch of EPOCHS) {
    const rippled = (name: string) => epoch === 'then' && RIPPLED.has(name);
    for (const [name, map] of Object.entries(DRESS[epoch])) stage.dressed(pack.geometry(`${epoch}/${name}`), { epoch, map: textures[map], light: light[epoch], flat: DRAWN.has(name), rippled: rippled(name) });
    for (const name of PLAIN[epoch]) stage.dressed(pack.geometry(`${epoch}/${name}`), { epoch, map: white, light: light[epoch], flat: true, rippled: rippled(name) });
  }

  // ── Вода: лише там, де басейн живий ──
  const [x0, y0, x1, y1] = places.pool as [number, number, number, number];
  const surface = new THREE.PlaneGeometry(x1 - x0, y1 - y0, 25, 11).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, places.water, -(y0 + y1) / 2);
  stage.raise('then', surface, (cut) => materials.water({ map: textures.tileThen, tank: [x0, -y1, x1, -y0], ...HALL }, cut));

  // ── За вікнами ──
  const area = new THREE.Vector3(17, -60, 300);
  const ground = yardGeometry();
  const yard = {
    now: { asphalt: textures.concrete, soil: textures.soil, mask: textures.yard, light: textures.yardLight },
    then: { asphalt: textures.paving, soil: textures.lawn, mask: textures.yard, light: textures.yardLight },
  };
  for (const epoch of EPOCHS) {
    for (const [name, map] of Object.entries(FAR[epoch])) stage.dressed(pack.geometry(`far/${name}`), { epoch, map: textures[map], facade: name === 'facade' });
    stage.raise(epoch, ground, (cut) => materials.terrain(epoch, yard[epoch], area, cut, true), 1);
    stage.greens(epoch, buildFoliage(pack.header.plants[epoch], pack.header.kinds), textures.leaves);
  }

  // ── Папери, банка ──
  const step = 0.012;
  const rules = spot(places.notice, 1.55), card = spot(places.recipe, 1.5);
  stage.pin(0.62, 0.81, { ...rules, x: rules.x + step }, [0, Math.PI / 2, 0.015], words.rules);
  stage.pin(0.64, 0.84, { ...card, z: card.z - step }, [0, Math.PI, -0.025], words.card);
  stage.add(pack.geometry('props/mask'), materials.textured({ map: white, flat: true, treasure: true }));
  const [x, y, z, yaw] = pack.header.labels.jar;
  stage.add(paper(0.2, 0.1, { x, y, z }, [0, yaw, 0]), materials.textured({ map: words.jar, flat: true }));

  stage.air(textures.sky, POINTS, [], true);

  // Від стіни до води й дно біля того берега.
  stage.hide(SECRETS_AT.lazurnyi!, { 'laz-blob': (at, yaw) => ooze(stage, sculpted, at, yaw, at.z + y0, -1.8, ({ life }) => (life.get('laz-mask') ?? 0) > 0.98) });

  return {
    id: 'lazurnyi',
    root: stage.root,
    points: POINTS,
    targets: TARGETS,
    textures: stage.textures,
    leave: (sheets) => stage.leave(sheets),
    update: (frame: FrameState) => stage.update(frame),
    pose: (lens) => stage.pose(lens),
    keep: (secret, thunder) => stage.keep(secret, thunder),
    rehearse: (draw) => stage.rehearse(draw),
    awaken() {
      stage.dog.joy = 1;
    },
    guide: stage.dog,
    guideTo(place, instant) {
      const { x, z } = stage.dog.position;
      stage.dog.goTo(place.x, place.z, instant, instant ? [] : around({ x, z }, place));
    },
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}

/** Земля довкола будівлі: дно ванни нижче за неї, тож під залою її нема. */
function yardGeometry(): THREE.BufferGeometry {
  const far = 650, wall = 0.4;
  const outline = (left: number, low: number, right: number, high: number) => [[left, low], [right, low], [right, high], [left, high]].map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.Shape(outline(-far, -far, far, far));
  shape.holes.push(new THREE.Path(outline(-wall, depth - wall, width + wall, wall)));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, places.ground, 0);
}

const [, depth, width] = places.hall as [number, number, number, number];
/** Зала очима води: вікна й стеля, які в ній відбиваються. */
const HALL = {
  floor: places.floor as unknown as readonly (readonly [number, number])[],
  lanes: places.lanes,
  hall: [width, -depth, places.roof[0]!, places.roof[1]!],
  bays: [width / places.bays, places.column, places.window[0]!, places.window[1]!],
  ends: places.ends.flat().map((v) => -v).sort((a, b) => a - b) as unknown as readonly [number, number, number, number],
  tiers: places.tiers as unknown as readonly [number, number],
} as const;
