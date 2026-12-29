// Квартира на п'ятому поверсі: тиха — з облупленою фарбою й розваленою стінкою,
// у видошукачі — показова, прибрана до уроку краси. Фактури, меблі й світло —
// `tools/zone_assets/kvartyra.py`; за вікнами — двір із позиченими в міста
// фасадами й деревами, п'ятьма поверхами нижче.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { loadPack, type Pack } from '../../render/assets';
import { buildFoliage } from '../../render/foliage';
import type { Epoch, WorldMaterials } from '../../render/world';
import { SECRETS_AT } from '../../story/secrets';
import { loadDog } from '../dog';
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
import { caller, chase } from '../secrets/flat';
import eggsUrl from '../secrets/assets/flat.bin?url';
import type { Sculpted } from '../secrets/model';
import { EPOCHS, FLAT, loadTextures, paper, Stage, tally } from '../stage';
import type { FrameState, LocationLoader, ZoneLocation } from '../types';
import boardsUrl from './assets/boards.webp?url';
import checkUrl from './assets/check.webp?url';
import clothUrl from './assets/cloth.webp?url';
import daisyUrl from './assets/daisy.webp?url';
import daisyThenUrl from './assets/daisy2.webp?url';
import enamelUrl from './assets/enamel.webp?url';
import goldUrl from './assets/gold.webp?url';
import packUrl from './assets/kva.bin?url';
import lightNowUrl from './assets/light-now.webp?url';
import lightThenUrl from './assets/light-then.webp?url';
import limeUrl from './assets/lime.webp?url';
import linoUrl from './assets/lino.webp?url';
import mirrorNowUrl from './assets/mirror-now.webp?url';
import mirrorThenUrl from './assets/mirror-then.webp?url';
import mortarUrl from './assets/mortar.webp?url';
import oilUrl from './assets/oil.webp?url';
import parquetUrl from './assets/parquet.webp?url';
import redfloorUrl from './assets/redfloor.webp?url';
import rugUrl from './assets/rug.webp?url';
import veneerUrl from './assets/veneer.webp?url';
import yardLightUrl from './assets/yard-light.webp?url';
import yardUrl from './assets/yard.webp?url';
import { doorways, POINTS, SUN, TARGETS } from './layout';
import { label, noticeTexture, recipeTexture } from './papers';
import places from './places.json';

const FILES = {
  mortar: [mortarUrl], oil: [oilUrl], daisy: [daisyUrl], lime: [limeUrl], boards: [boardsUrl], lino: [linoUrl], redfloor: [redfloorUrl], enamel: [enamelUrl],
  gold: [goldUrl], daisyThen: [daisyThenUrl], parquet: [parquetUrl], check: [checkUrl], rug: [rugUrl], veneer: [veneerUrl], cloth: [clothUrl],
  facade: [facadeUrl], facadeThen: [facadeThenUrl], panel: [panelUrl], panelThen: [panelThenUrl], roof: [roofUrl],
  soil: [soilUrl], lawn: [lawnUrl], concrete: [concreteUrl], paving: [pavingUrl],
  leaves: [leavesUrl, { repeat: false }],
  yard: [yardUrl, FLAT], yardLight: [yardLightUrl, FLAT], lightNow: [lightNowUrl, FLAT], lightThen: [lightThenUrl, FLAT],
  mirrorNow: [mirrorNowUrl, FLAT], mirrorThen: [mirrorThenUrl, FLAT],
  sky: [skyUrl, { data: true }],
} as const;
type Name = keyof typeof FILES;
type Textures = Readonly<Record<Name, THREE.Texture>>;

/** Чим укрито кімнати; назви — ті, що й у `tools/zone_assets/kvartyra.py`. */
const DRESS: Readonly<Record<Epoch, Readonly<Record<string, Name>>>> = {
  now: { mortar: 'mortar', oil: 'oil', daisy: 'daisy', lime: 'lime', boards: 'boards', lino: 'lino', redfloor: 'redfloor', enamel: 'enamel', veneer: 'veneer', cloth: 'cloth' },
  then: { gold: 'gold', daisy: 'daisyThen', parquet: 'parquet', check: 'check', rug: 'rug', veneer: 'veneer', cloth: 'cloth' },
};
/** Малюнок великий або накриває кімнату цілком: розтягнута копія лягла б на нього привидом. */
const DRAWN: ReadonlySet<string> = new Set(['gold', 'daisy', 'parquet', 'check', 'rug', 'lino', 'cloth', 'veneer']);
/** Без малюнка: колір самої речі вже у вершинах. */
const PLAIN: Readonly<Record<Epoch, readonly string[]>> = { now: ['paint'], then: ['paint', 'white'] };
const FAR: Readonly<Record<Epoch, Readonly<Record<string, Name>>>> = {
  now: { facade: 'facade', panel: 'panel', roof: 'roof' },
  then: { facade: 'facadeThen', panel: 'panelThen', roof: 'roof' },
};

type Tag = readonly [x: number, y: number, z: number, yaw: number];

export interface FlatHeader {
  /** Де на трюмо стоять речі з етикетками. */
  readonly labels: { readonly dzintars: Tag; readonly spray: Tag; readonly cream: Tag };
  /** Кути дзеркал трюмо: низ ліворуч, низ праворуч, верх праворуч, верх ліворуч. */
  readonly mirrors: readonly (readonly (readonly [x: number, y: number, z: number])[])[];
}

export const loadKvartyra: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 4, onProgress);
  const [pack, guide, , textures, sculpted] = await Promise.all([
    counted(loadPack<FlatHeader>(packUrl)), counted(loadDog()), counted(paperFonts()), loadTextures(FILES, counted), counted(loadPack<Sculpted['header']>(eggsUrl)),
  ]);
  return (materials) => buildKvartyra(materials, pack, guide, textures, sculpted);
};

function buildKvartyra(materials: WorldMaterials, pack: Pack<FlatHeader>, guide: Pack, textures: Textures, sculpted: Sculpted): ZoneLocation {
  // Надворі день, а за цими вікнами завжди ніч: інакше гостеві на кухні нічого не можна.
  materials.night = true;
  const words = {
    notice: noticeTexture(), recipe: recipeTexture(),
    dzintars: label('ДЗІНТАРС', '#7c1414', '#f0c860'), spray: label('ХМАРИНКА', '#e8f2ee', '#2c6a72'), cream: label('ЛАГІДНА', '#f3ead2', '#2f6a4c'),
  };
  const stage = new Stage(materials, TARGETS, guide, [...Object.values(textures), ...Object.values(words)]);
  const { white } = stage;
  const { uniforms } = materials;
  uniforms.uSunDir.value.set(SUN.x, SUN.y, SUN.z).normalize();
  uniforms.uSeam.value = 3.5;
  uniforms.uFlock.value.set(6, 16, 60);

  // ── Кімнати ──
  const light = { now: textures.lightNow, then: textures.lightThen };
  for (const epoch of EPOCHS) {
    for (const [name, map] of Object.entries(DRESS[epoch])) stage.dressed(pack.geometry(`${epoch}/${name}`), { epoch, map: textures[map], light: light[epoch], flat: DRAWN.has(name) });
    for (const name of PLAIN[epoch]) stage.dressed(pack.geometry(`${epoch}/${name}`), { epoch, map: white, light: light[epoch], flat: true });
  }

  // ── Дзеркала трюмо: у кожному часі свій відбиток ──
  const mirrors = mirrorGeometry(pack.header.mirrors);
  stage.raise('now', mirrors, (cut) => materials.mirror('now', textures.mirrorNow, cut));
  stage.raise('then', mirrors, (cut) => materials.mirror('then', textures.mirrorThen, cut));

  // ── За вікнами ──
  const area = new THREE.Vector3(0, 90, 300);
  const plain = new THREE.PlaneGeometry(1300, 1300, 32, 32).rotateX(-Math.PI / 2).translate(0, places.ground, 0);
  const yard = {
    now: { asphalt: textures.concrete, soil: textures.soil, mask: textures.yard, light: textures.yardLight },
    then: { asphalt: textures.paving, soil: textures.lawn, mask: textures.yard, light: textures.yardLight },
  };
  for (const epoch of EPOCHS) {
    for (const [name, map] of Object.entries(FAR[epoch])) stage.dressed(pack.geometry(`far/${name}`), { epoch, map: textures[map], facade: name === 'facade' });
    stage.raise(epoch, plain, (cut) => materials.terrain(epoch, yard[epoch], area, cut, true), 1);
    stage.greens(epoch, buildFoliage(pack.header.plants[epoch], pack.header.kinds), textures.leaves);
  }

  // ── Папери: на стінах і на самому трюмо ──
  const step = 0.006;
  stage.pin(0.6, 0.79, shifted(spot(places.notice, 1.5), step, 0), [0, Math.PI / 2, 0.02], words.notice);
  stage.pin(0.5, 0.66, shifted(spot(places.recipe, 1.5), 0, -step), [0, Math.PI, -0.03], words.recipe);
  stage.add(pack.geometry('props/beauty'), materials.textured({ map: white, flat: true, treasure: true }));
  const { dzintars, spray, cream } = pack.header.labels;
  for (const [tag, width, height, map] of [[dzintars, 0.094, 0.047, words.dzintars], [spray, 0.052, 0.03, words.spray], [cream, 0.06, 0.028, words.cream]] as const) {
    const [x, y, z, yaw] = tag;
    stage.add(paper(width, height, { x, y, z }, [0, yaw, 0]), materials.textured({ map, flat: true }));
  }

  stage.air(textures.sky, POINTS, [], true);

  // Кіт на підвіконні — учасник секрету: він там прокидається.
  stage.hide(SECRETS_AT.kvartyra!, {
    'kva-cat': () => chase(stage, sculpted, pack.geometry('then/cat')),
    'kva-guest': (at, yaw) => caller(stage, sculpted, at, yaw),
  });

  return {
    id: 'kvartyra',
    night: true,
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
      stage.dog.goTo(place.x, place.z, instant, instant ? [] : doorways({ x, z }, place));
    },
    setMist: (share) => stage.setMist(share),
    dispose: () => stage.dispose(),
  };
}

const shifted = ({ x, y, z }: Spot, dx: number, dz: number): Spot => ({ x: x + dx, y, z: z + dz });

/** Частка ширини знімка, що припадає кожному дзеркалу: середнє, ліве, праве. */
const COLUMNS = [[0, 0.4], [0.4, 0.7], [0.7, 1]] as const;

function mirrorGeometry(quads: FlatHeader['mirrors']): THREE.BufferGeometry {
  const uv = quads.flatMap((_, i) => {
    const [a, b] = COLUMNS[i]!;
    return [a, 0, b, 0, b, 1, a, 1];
  });
  const count = quads.length * 4;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(quads.flat(2), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(new Float32Array(count * 4).fill(0.5), 4));
  geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  geometry.setIndex(quads.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)));
  geometry.computeVertexNormals();
  return geometry;
}
