// Сцена локації: те, що однакове скрізь. Два світи на одному плані (`now` і
// `then`), перехід між ними, туман, порошинки, птахи й провідниця. Самі
// будівлі, дерева й речі кожна локація приносить свої.
import * as THREE from 'three';
import type { Spot } from '../core/look';
import { between, createRng } from '../core/rng';
import { loadTexture, type Pack, type TextureOptions } from '../render/assets';
import { cardGeometry, haloGeometry, type Halo } from '../render/builder';
import type { Foliage } from '../render/foliage';
import { createSplit, resplit, type Island, type Split } from '../render/islands';
import type { Cloth, Epoch, Textured, WorldMaterials } from '../render/world';
import { Dog } from './dog';
import type { Secret } from '../story/secrets';
import type { Egg, Thunder } from './secrets/model';
import type { FrameState, LeftSheet, PhotoTarget, Viewpoint } from './types';

export const EPOCHS: readonly Epoch[] = ['now', 'then'];
/** Маска, карта світла: числа, а не малюнок. */
export const FLAT = { data: true, repeat: false, mipmaps: false } as const;

/** Котрий світ одягнено: один цілий, обидва з межею або тихий із живими латками. */
type Worn = Epoch | 'border' | 'islands';

interface Layer {
  readonly mesh: THREE.Mesh;
  readonly cloth: Cloth;
  readonly source: THREE.BufferGeometry;
  /** Рухоме ділити нема як; острівці доказів до нього й не сягають. */
  readonly solid: boolean;
  /** Чий це секрет: знятий, він стоїть уже в обох часах. */
  readonly secret: string | null;
  split?: Split;
}

export class Stage {
  readonly root = new THREE.Group();
  readonly dog: Dog;
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly layers: Record<Epoch, Layer[]> = { now: [], then: [] };
  private readonly greenery: Foliage[] = [];
  private readonly dogShadow: THREE.Mesh;
  private mist: { readonly geometry: THREE.BufferGeometry; readonly count: number } | null = null;
  private readonly eggs: Egg[] = [];
  /** Знятий секрет → скільки секунд тому. */
  private readonly kept = new Map<string, number>();
  private thunder: Thunder = () => undefined;
  private hiding: string | null = null;
  private outside: Worn = 'now';
  private worn: Worn | null = null;
  /** Біле полотно: колір самого предмета вже у вершинах. */
  readonly white = blank();
  /** Дрібне зерно на виліпленому: тканина й шкіра без нього блищать пластмасою. */
  readonly grain = grainy();
  readonly textures: THREE.Texture[];
  private islanded = '';

  constructor(
    private readonly materials: WorldMaterials,
    private readonly targets: readonly PhotoTarget[],
    guide: Pack,
    textures: readonly THREE.Texture[],
  ) {
    this.textures = [...textures, this.white, this.grain];
    this.dog = new Dog(guide, materials.fur());
    this.root.add(this.dog.root);
    this.dogShadow = this.add(contactDisc(), materials.contact(), 5);
  }

  /** Спільне для обох світів. */
  add(geometry: THREE.BufferGeometry, material: THREE.Material, order = 0, parent: THREE.Object3D = this.root): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    // Сітки накривають усю локацію: відсікати їх цілком нема коли.
    mesh.frustumCulled = false;
    this.geometries.add(geometry);
    parent.add(mesh);
    return mesh;
  }

  /** Річ одного зі світів. `parent` — рухома група, якої межа не ріже. */
  raise(epoch: Epoch, source: THREE.BufferGeometry, make: (cut: boolean) => THREE.Material, order = 0, parent?: THREE.Object3D): void {
    const cloth = this.materials.cloth(make);
    const mesh = this.add(source, cloth.whole, order, parent);
    // Секрет малий і стоїть осторонь: поза кадром його не малюємо.
    if (this.hiding) mesh.frustumCulled = parent !== undefined && parent !== this.root;
    this.layers[epoch].push({ mesh, cloth, source, solid: parent !== undefined, secret: this.hiding });
  }

  dressed(geometry: THREE.BufferGeometry, options: Textured & { readonly epoch: Epoch }, parent?: THREE.Object3D): void {
    this.raise(options.epoch, geometry, (cut) => this.materials.textured(options, cut), 0, parent);
  }

  /** Сховати секрети місця: доки не зняті, вони є лише в минулому. */
  hide(secrets: readonly Secret[], makers: Readonly<Record<string, (at: Spot, yaw: number) => Egg>>): void {
    for (const { id, base, yaw } of secrets) {
      const make = makers[id];
      if (!make) throw new Error(`zone: секрет «${id}» нема з чого зробити`);
      this.hiding = id;
      this.eggs.push(make(base, yaw));
      this.hiding = null;
    }
  }

  /** Секрет знято: він лишається тут у кольорі, хоч би яке тихе місце довкола. */
  keep(id: string, thunder?: Thunder): void {
    // Без грому — це старий знімок: сценка давно скінчилась, лишився її слід.
    this.kept.set(id, thunder ? 0 : Infinity);
    if (thunder) this.thunder = thunder;
    this.worn = null;
  }

  /** Тінь під річчю минулого. */
  shade(geometry: THREE.BufferGeometry, parent: THREE.Object3D): void {
    this.raise('then', geometry, () => this.materials.contact(), 5, parent);
  }

  /** Кольорова пара минулого: клуби ростуть і тануть самі. */
  steam(puffs: readonly { readonly at: readonly [number, number, number]; readonly size: number; readonly seed: number }[]): void {
    this.raise('then', cardGeometry(puffs.map(({ at, size, seed }) => ({ at, w: size, h: size, seed }))), () => this.materials.steam(), 7, this.root);
  }

  /** Аркуш в обох часах: справа жива завжди. Зі спини він чистий: двобічна картинка просвічувала б дзеркальним написом. */
  pin(width: number, height: number, at: Spot, [pitch, yaw, roll]: readonly [pitch: number, yaw: number, roll: number], map: THREE.Texture): void {
    this.add(paper(width, height, at, [pitch, yaw, roll]), this.materials.textured({ map, flat: true }));
    this.add(paper(width, height, at, [-pitch, yaw + Math.PI, -roll]), this.materials.textured({ map: this.white, flat: true, paint: [0.62, 0.52, 0.34] }));
  }

  /** Візитка висить завжди, а слід — лише в минулому: крізь фотоапарат його видно, а так ні. */
  leave(sheets: readonly LeftSheet[]): void {
    for (const { find: { kind, at, size: [width, height], turn }, picture } of sheets) {
      this.textures.push(picture);
      if (kind === 'card') {
        this.pin(width, height, at, turn, picture);
        continue;
      }
      const [pitch, yaw, roll] = turn;
      this.dressed(paper(width, height, at, turn), { epoch: 'then', map: picture, flat: true });
      this.dressed(paper(width, height, at, [-pitch, yaw + Math.PI, -roll]), { epoch: 'then', map: this.white, flat: true, paint: [0.62, 0.52, 0.34] });
    }
  }

  greens(epoch: Epoch, foliage: Foliage, leaves: THREE.Texture, wild = false): void {
    this.greenery.push(foliage);
    this.raise(epoch, foliage.geometry, (cut) => this.materials.foliage(epoch, leaves, cut, wild), 2);
  }

  points(geometry: THREE.BufferGeometry, parent: THREE.Object3D = this.root): void {
    const points = new THREE.Points(geometry, this.materials.halo());
    points.frustumCulled = false;
    points.renderOrder = 8;
    this.geometries.add(geometry);
    parent.add(points);
  }

  /** Небо, порошинки у світлі, прошарки туману й пташина зграя. У кімнаті (`indoors`) порох дрібний і поруч, а туман лишається надворі. */
  air(clouds: THREE.Texture, viewpoints: readonly Viewpoint[], lamps: readonly Halo[] = [], indoors = false): void {
    this.add(new THREE.SphereGeometry(1, 24, 16), this.materials.sky(clouds), 3).name = 'sky';
    const rng = createRng(404);
    const halos: Halo[] = [...lamps];
    for (const { at } of viewpoints) {
      for (let i = 0; i < 14; i += 1) {
        halos.push({
          at: indoors
            ? [at.x + between(rng, -1.8, 1.8), between(rng, 0.4, 2.3), at.z + between(rng, -1.8, 1.8)]
            : [at.x + between(rng, -14, 14), between(rng, 0.6, 5), at.z + between(rng, -14, 14)],
          color: 0xffd9a0, size: indoors ? 0.018 : 0.1, power: 0.9, phase: rng() * 6, drifting: true,
        });
      }
    }
    this.points(haloGeometry(halos));
    if (!indoors) this.fog(viewpoints, rng);
    const birds = new THREE.BufferGeometry();
    const flock = birdShapes();
    birds.setAttribute('position', new THREE.Float32BufferAttribute(flock.position, 3));
    birds.setAttribute('aOrbit', new THREE.Float32BufferAttribute(flock.orbit, 4));
    this.add(birds, this.materials.birds(), 4);
  }

  private fog(viewpoints: readonly Viewpoint[], rng: () => number): void {
    const cards = Array.from({ length: 22 }, (_, i) => {
      const { at } = viewpoints[i % viewpoints.length]!;
      return {
        at: [at.x + between(rng, -45, 45), between(rng, 1.4, 5), at.z + between(rng, -45, 45)] as const,
        w: between(rng, 26, 44), h: between(rng, 5, 10), seed: rng(),
      };
    });
    this.mist = { geometry: this.add(cardGeometry(cards), this.materials.mist(), 6).geometry, count: cards.length };
  }

  /**
   * Який світ малювати: один цілий; обидва, поки між ними біжить хвиля; або
   * тихий і латки живого довкола знайдених доказів.
   */
  private show(state: Worn): void {
    if (state === this.worn) return;
    this.worn = state;
    for (const epoch of EPOCHS) {
      for (const { mesh, cloth, source, split, secret } of this.layers[epoch]) {
        if (secret !== null && this.kept.has(secret)) {
          mesh.visible = true;
          mesh.material = cloth.whole;
          continue;
        }
        const near = state === 'islands' ? split?.near ?? 0 : 0;
        mesh.geometry = near > 0 ? split!.geometry : source;
        if (near > 0) split!.geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
        mesh.visible = state === 'border' || state === epoch || (state === 'islands' && (epoch === 'now' || near > 0));
        if (near > 0) mesh.material = epoch === 'now' ? [cloth.cut, cloth.whole] : [cloth.cut];
        else mesh.material = state === 'border' ? cloth.cut : cloth.whole;
      }
    }
  }

  private settleIslands(alive: readonly PhotoTarget[]): void {
    const key = alive.map(({ id }) => id).join();
    if (key === this.islanded) return;
    this.islanded = key;
    this.worn = null;
    const islands: Island[] = alive.map(({ origin, spread }) => ({ ...origin, radius: spread + 0.5 }));
    for (const layer of [...this.layers.now, ...this.layers.then]) {
      if (layer.solid) continue;
      layer.split ??= createSplit(layer.source);
      this.geometries.add(layer.split.geometry);
      resplit(layer.split, layer.source, islands);
    }
  }

  update(frame: FrameState): void {
    const life = (target: PhotoTarget) => frame.life.get(target.id) ?? 0;
    const wave = Math.max(0, ...this.targets.filter(({ kind }) => kind === 'artefact').map(life));
    const alive = this.targets.filter((target) => life(target) > 0);
    // Без знахідок місце живе від початку.
    this.outside = wave === 1 || this.targets.length === 0 ? 'then' : wave > 0 ? 'border' : alive.length > 0 ? 'islands' : 'now';
    if (this.outside === 'islands') this.settleIslands(alive);
    for (const egg of this.eggs) {
      const since = this.kept.get(egg.id);
      if (since !== undefined) this.kept.set(egg.id, since + frame.dt);
      egg.update?.(frame, since ?? -1, this.thunder);
    }
    this.dog.update(frame);
    this.dogShadow.position.set(this.dog.position.x, 0, this.dog.position.z);
    this.dogShadow.rotation.y = this.dog.root.rotation.y;
  }

  pose(lens: boolean): void {
    this.show(lens ? 'then' : this.outside);
  }

  rehearse(compile: () => void): void {
    for (const state of this.targets.length === 0 ? ['then'] as const : ['border', 'then', 'now'] as const) {
      this.show(state);
      compile();
    }
  }

  /** Слабшому телефону — менше туману й трави; дерева лишаються всі. */
  setMist(share: number): void {
    this.mist?.geometry.setDrawRange(0, Math.round(this.mist.count * share) * 6);
    for (const { geometry, woody } of this.greenery) {
      const whole = geometry.index!.count;
      geometry.setDrawRange(0, Math.round((woody + (whole - woody) * share) / 6) * 6);
    }
    this.worn = null;
  }

  dispose(): void {
    this.dog.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const texture of this.textures) texture.dispose();
    this.root.removeFromParent();
    this.root.clear();
  }
}

export type TextureFiles = Readonly<Record<string, readonly [url: string, options?: TextureOptions]>>;

/** Рахує, скільки файлів уже приїхало, і дає смузі завантаження частку. */
export function tally(total: number, onProgress: (share: number) => void): <T>(work: Promise<T>) => Promise<T> {
  let done = 0;
  return async (work) => {
    const value = await work;
    done += 1;
    onProgress(done / total);
    return value;
  };
}

export async function loadTextures<F extends TextureFiles>(files: F, counted: <T>(work: Promise<T>) => Promise<T>): Promise<Readonly<Record<keyof F, THREE.Texture>>> {
  const entries = await Promise.all(Object.entries(files).map(async ([name, [url, options]]) => [name, await counted(loadTexture(url, options))] as const));
  return Object.fromEntries(entries) as Record<keyof F, THREE.Texture>;
}

/** Аркуш лицем до +z, верх угорі. `root` — на чому він тримається: з тим і з'являється. */
export const paper = (width: number, height: number, at: Spot, turn: readonly [pitch: number, yaw: number, roll: number], root?: Spot): THREE.BufferGeometry =>
  mounted(new THREE.PlaneGeometry(width, height), at, turn, root);

/** Те саме для будь-якої пласкої форми: круглий знак теж треба кудись повісити. */
export function mounted(geometry: THREE.BufferGeometry, at: Spot, turn: readonly [pitch: number, yaw: number, roll: number], root?: Spot): THREE.BufferGeometry {
  const count = geometry.attributes.position!.count;
  geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0.5, 0.5, 0.5, 0]).flat(), 4));
  geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  if (root) geometry.setAttribute('aStand', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [root.x, root.z, 1]).flat(), 3));
  const place = new THREE.Object3D();
  place.position.set(at.x, at.y, at.z);
  place.rotation.set(...turn, 'YXZ');
  place.updateMatrix();
  return geometry.applyMatrix4(place.matrix);
}

function blank(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

function grainy(): THREE.DataTexture {
  const rng = createRng(19), size = 64, data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    const weave = ((i % size) + Math.floor(i / size)) % 2 ? 0 : 12;
    data.fill(255 - weave - Math.floor(rng() * 34), i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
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
