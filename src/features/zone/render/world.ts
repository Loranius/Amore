// Спільні для всієї гри матеріали. Уніформи світла спільні за посиланням: один
// запис перед проходом перемикає весь світ між «тихо» і «живе».
import * as THREE from 'three';
import { FUR_FRAGMENT, FUR_VERTEX } from './fur';
import {
  BIRD_FRAGMENT, BIRD_VERTEX, CONTACT_FRAGMENT, CONTACT_VERTEX, HALO_FRAGMENT, HALO_VERTEX,
  MAX_ZONES, MIST_FRAGMENT, MIST_VERTEX, SHAFT_FRAGMENT, SHAFT_VERTEX, SKY_FRAGMENT, SKY_VERTEX, STEAM_FRAGMENT, STEAM_VERTEX,
} from './shaders';
import {
  FOLIAGE_FRAGMENT, FOLIAGE_VERTEX, GLASS_FRAGMENT, MIRROR_FRAGMENT, TERRAIN_FRAGMENT, TERRAIN_VERTEX, TEXTURED_FRAGMENT, TEXTURED_VERTEX,
} from './textured';
import { WATER_FRAGMENT } from './water';

/** Чим обклеєно й чим освітлено поверхню з фактурою. */
export interface Textured {
  readonly map: THREE.Texture;
  /** Карта запеченого світла; без неї світло рахується з нормалі. */
  readonly light?: THREE.Texture;
  /** Світло запечено у вершини: у лісі предмети дрібні, карта їм зайва. */
  readonly lit?: boolean;
  /** Рухоме на вечірній площі: лампи світять у лице, бо запеченого світла в нього нема. */
  readonly guest?: boolean;
  /** У вершин є `aStand`: дерево чи табличка з'являється цілою, межа її не ріже. */
  readonly rooted?: boolean;
  /** Фактура без малюнка: повторів не видно, тож і ховати нічого. */
  readonly flat?: boolean;
  /** Вікна позначено прозорістю, у живому світі вони світяться. */
  readonly facade?: boolean;
  /** Кабіна колеса: їх двадцять однакових, місце кожної рахує шейдер. */
  readonly cabin?: boolean;
  /** Тонкий метал видно з обох боків. */
  readonly double?: boolean;
  /** Котре з двох міст. Без нього річ спільна й сама переходить із тиші в життя. */
  readonly epoch?: Epoch;
  /** Фарба поверх тону вершин. */
  readonly paint?: readonly [number, number, number];
  /** Щойно пофарбоване: іржавий тон вершин лишає тільки світлотінь. */
  readonly fresh?: boolean;
  /** Стеля чи стіна над водою: сонце кидає сюди рухому сітку. */
  readonly rippled?: boolean;
  /** Світиться само; число — скільки лампочок уздовж сторони картинки блимає нарізно, 0 — світло рівне. */
  readonly lamps?: number;
  /** Мокрий блиск на ліпленому без карти світла: гума, слиз. */
  readonly gloss?: boolean;
  /** Полірування, 0…1: яку частку неба й землі повертає річ. Фарба авто — мало, хром — майже все. */
  readonly shine?: number;
  /** Знахідка: світиться сама й кольорова навіть у тиші. */
  readonly treasure?: boolean;
}

/** Зала з ванною: вода сама рахує, що в ній відбилось і що під нею. Метри, осі гри. */
export interface Pool {
  /** Плитка дна. */
  readonly map: THREE.Texture;
  /** x і z ванни: від і до. */
  readonly tank: readonly [x0: number, z0: number, x1: number, z1: number];
  /** Чотири зломи дна: x і висота. */
  readonly floor: readonly (readonly [x: number, y: number])[];
  readonly lanes: number;
  /** Довжина, ширина, висота стелі біля вікон, її нахил. */
  readonly hall: readonly [length: number, width: number, top: number, slope: number];
  /** Скляна стіна: крок колон, ширина колони, низ вікон, відступ верху від стелі. */
  readonly bays: readonly [step: number, column: number, sill: number, beam: number];
  /** Два вікна торців: z від і до. */
  readonly ends: readonly [number, number, number, number];
  /** Висоти поперечин. */
  readonly tiers: readonly [number, number];
}

/** `now` — місто, яке стоїть зараз; `then` — воно ж, поки було цілим. */
export type Epoch = 'now' | 'then';

/** Дві викрійки одного матеріалу: `cut` — поки крізь місто йде межа, `whole` — решту часу. */
export interface Cloth {
  readonly whole: THREE.Material;
  readonly cut: THREE.Material;
}

const seasons = (epoch: Epoch | undefined, cut: boolean): Record<string, string> => ({
  ...(epoch ? { [epoch.toUpperCase()]: '' } : {}), ...(epoch && cut ? { CUT: '' } : {}),
});

type Uniform<T> = { value: T };

export interface WorldUniforms {
  readonly uTime: Uniform<number>;
  readonly uLens: Uniform<number>;
  readonly uDim: Uniform<number>;
  readonly uWaveGlow: Uniform<number>;
  readonly uSkyLife: Uniform<number>;
  /** У скільки разів вужче сяє межа острівця: надворі метр світла гарний, у кімнаті це вже вся стіна. */
  readonly uSeam: Uniform<number>;
  readonly uLid: Uniform<number>;
  readonly uZones: Uniform<THREE.Vector4[]>;
  readonly uStir: Uniform<number[]>;
  readonly uSunDir: Uniform<THREE.Vector3>;
  readonly uResolution: Uniform<THREE.Vector2>;
  readonly uWheel: Uniform<number>;
  readonly uRim: Uniform<number>;
  readonly uFlock: Uniform<THREE.Vector3>;
  readonly uPointScale: Uniform<number>;
}

export class WorldMaterials {
  readonly uniforms: WorldUniforms = {
    uTime: { value: 0 },
    uLens: { value: 0 },
    uDim: { value: 1 },
    uWaveGlow: { value: 0 },
    uSkyLife: { value: 0 },
    uSeam: { value: 1 },
    uLid: { value: 99 },
    uZones: { value: Array.from({ length: MAX_ZONES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uStir: { value: Array.from({ length: MAX_ZONES }, () => 0) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uWheel: { value: 0 },
    uRim: { value: 1 },
    uFlock: { value: new THREE.Vector3() },
    uPointScale: { value: 800 },
  };

  private readonly owned: THREE.Material[] = [];
  /** Вечір замість дня: локація вмикає його до першого матеріалу, від'їзд — вимикає. */
  dusk = false;
  /** Ніч: сонце стає місяцем, а кімнати світять лампами. Вмикається так само, як вечір. */
  night = false;

  private make(
    vertexShader: string,
    fragmentShader: string,
    options: THREE.ShaderMaterialParameters = {},
    baseLife = 0,
  ): THREE.ShaderMaterial {
    const { uniforms: extra, defines, ...rest } = options;
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      // Посилання, а не копії: інакше кожен матеріал жив би у своєму часі.
      uniforms: { ...this.uniforms, uBaseLife: { value: baseLife }, ...extra },
      defines: { ...defines, ...(this.dusk ? { DUSK: '' } : {}), ...(this.night ? { NIGHT: '' } : {}) },
      ...rest,
    });
    this.owned.push(material);
    return material;
  }

  /** Провідниця тут працює, тож кольорова завжди: `baseLife` не дає їй вицвісти. */
  fur(): THREE.ShaderMaterial {
    return this.make(FUR_VERTEX, FUR_FRAGMENT, { side: THREE.DoubleSide }, 0.62);
  }

  textured(options: Textured, cut = false): THREE.ShaderMaterial {
    const { map, light, lit, rooted, flat, facade, cabin, guest, double, rippled, lamps, treasure, epoch, paint, fresh, gloss, shine } = options;
    return this.make(TEXTURED_VERTEX, TEXTURED_FRAGMENT, {
      uniforms: { uMap: { value: map }, uLight: { value: light ?? null }, uPaint: { value: new THREE.Vector3(...(paint ?? [1, 1, 1])) } },
      defines: {
        ...(light ? { BAKED: '' } : {}), ...(lit ? { LIT_VERTICES: '' } : {}), ...(rooted ? { ROOTED: '' } : {}), ...(flat ? { FLAT: '' } : {}), ...(facade ? { FACADE: '' } : {}),
        ...(cabin ? { CABIN: '' } : {}), ...(guest ? { GUEST: '' } : {}), ...(rippled ? { RIPPLED: '' } : {}), ...(lamps === undefined ? {} : { LAMPS: lamps }), ...(treasure ? { TREASURE: '' } : {}), ...(fresh ? { FRESH: '' } : {}), ...(gloss ? { GLOSS: '' } : {}), ...(shine === undefined ? {} : { SHINE: shine.toFixed(2) }), ...seasons(epoch, cut),
      },
      side: treasure || double ? THREE.DoubleSide : THREE.FrontSide,
    }, treasure ? 0.7 : 0);
  }

  /** Одне вбрання на обидва стани міста. */
  cloth(make: (cut: boolean) => THREE.Material): Cloth {
    return { whole: make(false), cut: make(true) };
  }

  /** Без `epoch` шибка спільна для обох часів: скло авта, що стоїть і тут, і там. */
  glass(cut = false, epoch: Epoch | undefined = 'then'): THREE.ShaderMaterial {
    return this.make(TEXTURED_VERTEX, GLASS_FRAGMENT, {
      defines: seasons(epoch, cut), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
  }

  water({ map, tank, floor, lanes, hall, bays, ends, tiers }: Pool, cut = false): THREE.ShaderMaterial {
    return this.make(TERRAIN_VERTEX, WATER_FRAGMENT, {
      defines: seasons('then', cut),
      uniforms: {
        uMap: { value: map }, uTank: { value: new THREE.Vector4(...tank) }, uFloor: { value: floor.map(([x, y]) => new THREE.Vector2(x, y)) }, uLanes: { value: lanes },
        uHall: { value: new THREE.Vector4(...hall) }, uBays: { value: new THREE.Vector4(...bays) }, uEnds: { value: new THREE.Vector4(...ends) }, uTiers: { value: new THREE.Vector2(...tiers) },
      },
    });
  }

  /** `map` — готовий кадр, а не фактура: вантажити його треба як числа (`data`). */
  mirror(epoch: Epoch, map: THREE.Texture, cut = false): THREE.ShaderMaterial {
    return this.make(TEXTURED_VERTEX, MIRROR_FRAGMENT, { defines: seasons(epoch, cut), uniforms: { uMap: { value: map } } });
  }

  terrain(epoch: Epoch, textures: { readonly asphalt: THREE.Texture; readonly soil: THREE.Texture; readonly mask: THREE.Texture; readonly light: THREE.Texture }, area: THREE.Vector3, cut = false, wild = false): THREE.ShaderMaterial {
    return this.make(TERRAIN_VERTEX, TERRAIN_FRAGMENT, {
      defines: { ...seasons(epoch, cut), ...(wild ? { WILD: '' } : {}) },
      uniforms: {
        uAsphalt: { value: textures.asphalt }, uSoil: { value: textures.soil }, uMask: { value: textures.mask },
        uLight: { value: textures.light }, uArea: { value: area },
      },
    });
  }

  foliage(epoch: Epoch, map: THREE.Texture, cut = false, wild = false): THREE.ShaderMaterial {
    return this.make(FOLIAGE_VERTEX, FOLIAGE_FRAGMENT, {
      defines: { ...seasons(epoch, cut), ...(wild ? { WILD: '' } : {}) },
      uniforms: { uMap: { value: map } }, side: THREE.DoubleSide, alphaToCoverage: true,
    });
  }

  sky(clouds: THREE.Texture): THREE.ShaderMaterial {
    return this.make(SKY_VERTEX, SKY_FRAGMENT, { uniforms: { uClouds: { value: clouds } }, side: THREE.BackSide, depthWrite: false });
  }

  mist(): THREE.ShaderMaterial {
    return this.make(MIST_VERTEX, MIST_FRAGMENT, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  }

  shaft(): THREE.ShaderMaterial {
    return this.make(SHAFT_VERTEX, SHAFT_FRAGMENT, {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }

  steam(): THREE.ShaderMaterial {
    return this.make(STEAM_VERTEX, STEAM_FRAGMENT, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  }

  halo(): THREE.ShaderMaterial {
    return this.make(HALO_VERTEX, HALO_FRAGMENT, {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
  }

  birds(): THREE.ShaderMaterial {
    return this.make(BIRD_VERTEX, BIRD_FRAGMENT, { side: THREE.DoubleSide });
  }

  contact(): THREE.ShaderMaterial {
    return this.make(CONTACT_VERTEX, CONTACT_FRAGMENT, {
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
  }

  dispose(): void {
    for (const material of this.owned) material.dispose();
    this.owned.length = 0;
    this.dusk = false;
    this.night = false;
  }
}
