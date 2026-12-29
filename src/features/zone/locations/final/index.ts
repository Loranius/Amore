// Фінал: та сама площа біля колеса, ціла й увечері. Світло йде за гравчинею —
// де вона стала, там засвітилось, — а біля колеса розгортається все місто.
// Сітки, рослини й фактури позичено в «Прип'яті»; своє — лише нічне світло.
import * as THREE from 'three';
import { between, createRng } from '../../core/rng';
import { loadPack, type Pack, type Plant } from '../../render/assets';
import { haloGeometry, type Halo } from '../../render/builder';
import { buildFoliage } from '../../render/foliage';
import type { WorldMaterials } from '../../render/world';
import { loadDog } from '../dog';
import { paperFonts } from '../papers';
import cityUrl from '../pripyat/assets/city.bin?url';
import concreteUrl from '../pripyat/assets/concrete2.webp?url';
import facadeUrl from '../pripyat/assets/facade2.webp?url';
import lawnUrl from '../pripyat/assets/lawn.webp?url';
import leavesUrl from '../pripyat/assets/leaves.webp?url';
import maskUrl from '../pripyat/assets/mask-then.webp?url';
import metalUrl from '../pripyat/assets/metal2.webp?url';
import panelUrl from '../pripyat/assets/panel2.webp?url';
import pavingUrl from '../pripyat/assets/paving.webp?url';
import roofUrl from '../pripyat/assets/roof.webp?url';
import skyUrl from '../pripyat/assets/sky.webp?url';
import stoneUrl from '../pripyat/assets/stone.webp?url';
import type { CityHeader } from '../pripyat';
import { GROUND } from '../pripyat/layout';
import { FLAT, loadTextures, Stage, tally } from '../stage';
import type { FrameState, HungFrame, HungPhoto, LocationLoader, ZoneLocation } from '../types';
import lightGroundUrl from './assets/light-ground.webp?url';
import lightNearUrl from './assets/light-near.webp?url';
import { FINALE } from '../../content/texts';
import type { Guests } from '../secrets/guests';
import { cornersOf, CROWD, hangings, LAST, POINTS, SUNSET, type Hanging } from './layout';
import places from './places.json';
import { buildCards, buildRigging, drawCell, SHEET } from './rigging';

const FILES = {
  concrete: [concreteUrl], facade: [facadeUrl], metal: [metalUrl], panel: [panelUrl], roof: [roofUrl], stone: [stoneUrl], paving: [pavingUrl], lawn: [lawnUrl],
  leaves: [leavesUrl, { repeat: false }], mask: [maskUrl, FLAT], lightGround: [lightGroundUrl, FLAT], lightNear: [lightNearUrl, FLAT], sky: [skyUrl, { data: true }],
} as const;
type Name = keyof typeof FILES;

const NEAR = ['concrete', 'facade', 'metal', 'panel', 'roof', 'stone'] as const;
const FAR = { brick: 'panel', concrete: 'concrete', facade: 'facade', panel: 'panel', roof: 'roof' } as const;
const EVENING = { epoch: 'then' } as const;

const WHEEL_SPEED = 0.11;
const CABINS = 20;
const IRON = [0.80, 0.79, 0.75] as const;
const LANTERNS = [0xffdf8a, 0x6fc2ff, 0xffa845, 0xff6a4c] as const;
const CABIN = [1.06, 0.66, 0.08] as const;
/** Докуди світить кожна точка, метри, і за скільки секунд розгоряється. */
const REACH = { near: 15, city: 430 } as const;
const KINDLE = { near: 2.6, city: 7.5 } as const;

/** Скільки лампи дають рослині: як у запіканні, лиш без тіней — листя їх сховає. */
function lampLight(x: number, y: number, z: number): number {
  const sum = places.lights.reduce((total, [lx, ly, lz, watts]) => {
    const distance = (lx! - x) ** 2 + (lz! - y) ** 2 + (-ly! - z) ** 2;
    return total + watts! / (39.5 * (distance + 1.5));
  }, 0);
  return Math.min(0.95, sum * 1.3);
}

/** Рослини ті самі, а сонце в них замінено на лампи. */
const atDusk = (plants: readonly Plant[]): readonly Plant[] => plants.map((plant) => {
  const [kind, x, y, z, height, yaw, r, g, b, sky] = plant;
  return [kind, x, y, z, height, yaw, r, g, b, sky, lampLight(x, y + height * 0.55, z)] as unknown as Plant;
});

export const loadFinal: LocationLoader = async (onProgress) => {
  const counted = tally(Object.keys(FILES).length + 3, onProgress);
  const [pack, guide, , textures] = await Promise.all([
    counted(loadPack<CityHeader>(cityUrl)), counted(loadDog()), counted(paperFonts()), loadTextures(FILES, counted),
  ]);
  return (materials) => buildFinal(materials, pack, guide, textures);
};

function buildFinal(materials: WorldMaterials, pack: Pack<CityHeader>, guide: Pack, textures: Readonly<Record<Name, THREE.Texture>>): ZoneLocation {
  materials.dusk = true;
  const canvas = document.createElement('canvas');
  canvas.width = SHEET.columns * SHEET.width;
  canvas.height = SHEET.rows * SHEET.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('zone: no 2d context for the frames');
  const album = new THREE.CanvasTexture(canvas);
  album.colorSpace = THREE.SRGBColorSpace;
  album.anisotropy = 4;

  const stage = new Stage(materials, [], guide, [...Object.values(textures), album]);
  const { white } = stage;
  const { uniforms } = materials;
  const { header } = pack;
  uniforms.uSunDir.value.set(SUNSET.x, SUNSET.y, SUNSET.z).normalize();
  uniforms.uFlock.value.set(6, 24, 26);
  uniforms.uRim.value = header.wheel.radius;

  // ── Місто ──
  for (const name of NEAR) {
    stage.dressed(pack.geometry(`then/${name}`), { ...EVENING, map: textures[name], light: textures.lightNear, facade: name === 'facade', double: name === 'metal' });
  }
  stage.dressed(pack.geometry('then/paint'), { ...EVENING, map: white, light: textures.lightNear, flat: true, double: true });
  stage.raise('then', pack.geometry('then/glass'), (cut) => materials.glass(cut), 7);
  for (const [name, map] of Object.entries(FAR)) stage.dressed(pack.geometry(`far/${name}`), { ...EVENING, map: textures[map], facade: name === 'facade' });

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
  cabins.setAttribute('aAngle', new THREE.InstancedBufferAttribute(Float32Array.from({ length: CABINS }, (_, i) => (i / CABINS) * Math.PI * 2 + header.wheel.phase), 1));
  cabins.instanceCount = CABINS;
  const metal = { ...EVENING, map: textures.metal, double: true, fresh: true } as const;
  stage.dressed(pack.geometry('wheel/frame'), { ...metal, paint: IRON }, wheel);
  stage.dressed(pack.geometry('wheel/rotor'), { ...metal, paint: IRON }, rotor);
  stage.dressed(cabins, { ...metal, paint: CABIN, cabin: true }, wheel);
  // Обід у три кола вогнів і промені на кожній другій спиці.
  const rim = header.wheel.radius;
  stage.points(haloGeometry([
    ...Array.from({ length: CABINS * 4 }, (_, i): Halo => {
      const angle = (i / (CABINS * 4)) * Math.PI * 2;
      return { at: [Math.cos(angle) * (rim - 0.35), Math.sin(angle) * (rim - 0.35), i % 2 === 0 ? 0.95 : -0.95], color: [0xffc271, 0xff8f6b, 0xffe2a6, 0xff7d8f][i % 4]!, size: 1.9, power: 1.7, phase: i * 0.7 };
    }),
    ...Array.from({ length: CABINS / 2 * 7 }, (_, i): Halo => {
      const angle = (Math.floor(i / 7) / (CABINS / 2)) * Math.PI * 2 + header.wheel.phase, radius = 1.6 + (i % 7) * (rim - 2.6) / 7;
      return { at: [Math.cos(angle) * radius, Math.sin(angle) * radius, 0.7], color: 0xffd79a, size: 1.1, power: 1.3, phase: (i % 7) * 0.9 };
    }),
  ]), rotor);

  // ── Земля й зелень ──
  const plain = new THREE.PlaneGeometry(1300, 1300, 32, 32).rotateX(-Math.PI / 2);
  const area = new THREE.Vector3(GROUND.x, GROUND.z, GROUND.size);
  stage.raise('then', plain, (cut) => materials.terrain('then', { asphalt: textures.paving, soil: textures.lawn, mask: textures.mask, light: textures.lightGround }, area, cut), 1);
  stage.greens('then', buildFoliage(atDusk(header.plants.then), header.kinds), textures.leaves);

  // ── Гірлянди, мотузки, ліхтарі, пелюстки світла ──
  const rigging = buildRigging(places.poles, places.ropes);
  stage.dressed(rigging.geometry, { ...EVENING, map: white, lit: true, flat: true });
  const rng = createRng(2027);
  const petals = Array.from({ length: 90 }, (): Halo => {
    const along = rng();
    const { x, z } = { x: 34 - along * 27, z: 58 - along * 30 };
    return { at: [x + between(rng, -11, 11), between(rng, 0.8, 9), z + between(rng, -11, 11)], color: [0xffb7a8, 0xffd9a0, 0xff9db0][Math.floor(rng() * 3)]!, size: 0.13, power: 1.1, phase: rng() * 6, drifting: true };
  });
  stage.air(textures.sky, POINTS, [
    ...header.lamps.map(([x, north, yaw], i): Halo => ({ at: [x + Math.cos(yaw) * 1.8, 7.7, -north - Math.sin(yaw) * 1.8], color: 0xffb765, size: 3.4, power: 1.2, phase: i })),
    // Кольорові ліхтарики місто вже має: удень вони просто кульки, увечері світяться.
    ...places.lanterns.map(([x, north, y, tone], i): Halo => ({ at: [x!, y!, -north!], color: LANTERNS[tone!]!, size: 0.95, power: 1.15, phase: i * 1.3 })),
    ...rigging.halos, ...petals,
  ]);

  // ── Кадри ──
  let hung: readonly Hanging[] = [];
  const cards = new THREE.Group();
  stage.root.add(cards);
  // Світло ламп тепле, а фото мають лишитись у своїх кольорах: фарба це вирівнює.
  const photoCloth = materials.textured({ ...EVENING, map: album, lit: true, flat: true, paint: [0.92, 1.30, 1.85] });
  const rimCloth = materials.textured({ ...EVENING, map: white, lit: true, flat: true });
  const takeDown = () => {
    for (const child of cards.children) if (child instanceof THREE.Mesh) (child.geometry as THREE.BufferGeometry).dispose();
    cards.clear();
  };
  let hanging = 0;

  // ── Світло йде за нею ──
  const lit = POINTS.map(() => 0);
  let reached = -1;
  let angle = 0.12;
  const last = POINTS.length - 1;

  // ── Гості: лише до того, хто зібрав усю секретну плівку ──
  let guests: Guests | null = null, invited = false, gone = false, shining = 0;

  return {
    id: 'final',
    root: stage.root,
    points: POINTS,
    targets: [],
    textures: stage.textures,
    arrive(point) {
      const i = POINTS.findIndex(({ id }) => id === point);
      // Повернулась на збережене місце: усе, що вже світилось, світиться одразу.
      if (reached < 0) for (let k = 0; k < i; k += 1) lit[k] = 1;
      if (i > reached) stage.dog.joy = 1;
      reached = Math.max(reached, i);
    },
    glow: () => (lit[last] === 1 ? 1 : 0.35 + 0.15 * Math.max(0, reached)),
    async hang(photos: readonly HungPhoto[]) {
      const turn = hanging += 1;
      hung = hangings(photos.map(({ id }) => id));
      takeDown();
      const { photos: sheet, rims } = buildCards(hung);
      for (const [geometry, material] of [[sheet, photoCloth], [rims, rimCloth]] as const) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        cards.add(mesh);
      }
      for (const { cell } of hung) drawCell(context, cell, null);
      album.needsUpdate = true;
      const loaded = await Promise.allSettled(photos.map(async ({ photo }) => (photo === null ? null : openPhoto(photo))));
      // Поки фото їхали, могли повісити новіші.
      if (turn !== hanging) return;
      for (const [cell, result] of loaded.entries()) if (result.status === 'fulfilled' && result.value) drawCell(context, cell, result.value);
      album.needsUpdate = true;
      const lost = loaded.filter(({ status }) => status === 'rejected').length;
      if (lost > 0) throw new Error(`zone: ${lost} photos did not load`);
    },
    async gather() {
      if (invited) return;
      invited = true;
      const { gather, loadGuests } = await import('../secrets/guests');
      const packs = await loadGuests();
      // Поки їхали, могли піти з площі.
      if (gone) return;
      const { at } = POINTS[last]!;
      guests = gather(stage, packs, CROWD, Math.atan2(at.x - CROWD.x, at.z - CROWD.z), FINALE.crowd);
    },
    framesAt: (point): readonly HungFrame[] => hung.filter((one) => one.point === point).map((one) => ({ id: one.id, corners: cornersOf(one) })),
    update(frame: FrameState) {
      let wave = 0;
      for (const [i, point] of POINTS.entries()) {
        const city = point.id === LAST;
        if (i <= reached) lit[i] = Math.min(1, lit[i]! + frame.dt / (city ? KINDLE.city : KINDLE.near));
        const share = lit[i]!;
        const { x, z } = point.at;
        uniforms.uZones.value[i]!.set(x, city ? 6 : 1.5, z, share === 0 ? 0 : city ? 6 + (REACH.city - 6) * share ** 2.6 : 5 + (REACH.near - 5) * share * (2 - share));
        if (city) wave = Math.min(1, share * 12) * (1 - share);
      }
      uniforms.uSkyLife.value = 1;
      uniforms.uWaveGlow.value = wave * 0.5;
      // Колесо рушає разом зі світлом.
      angle += WHEEL_SPEED * lit[last]! * frame.dt;
      uniforms.uWheel.value = angle;
      rotor.rotation.z = angle;
      stage.update(frame);
      if (lit[last]! > 0) shining += frame.dt;
      guests?.update(frame, shining);
    },
    pose: (lens) => stage.pose(lens),
    rehearse: (draw) => stage.rehearse(draw),
    awaken: () => undefined,
    guide: stage.dog,
    guideTo: (place, instant) => stage.dog.goTo(place.x, place.z, instant),
    setMist: (share) => stage.setMist(share),
    dispose() {
      hanging += 1;
      gone = true;
      takeDown();
      stage.dispose();
    },
  };
}

async function openPhoto(photo: string): Promise<HTMLImageElement> {
  const image = new Image();
  // Фото прийдуть з іншого домену: без цього полотно з ними не віддасть їх відеокарті.
  if (!/^(blob|data):/.test(photo)) image.crossOrigin = 'anonymous';
  image.src = photo;
  await image.decode();
  return image;
}
