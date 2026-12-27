// Спільні для всієї гри матеріали. Уніформи світла спільні за посиланням: один
// запис перед проходом перемикає весь світ між «тихо» і «живе».
import * as THREE from 'three';
import {
  BIRD_FRAGMENT, BIRD_VERTEX, CONTACT_FRAGMENT, CONTACT_VERTEX, HALO_FRAGMENT, HALO_VERTEX,
  MAX_ZONES, MIST_FRAGMENT, MIST_VERTEX, SHAFT_FRAGMENT, SHAFT_VERTEX, SKY_FRAGMENT, SKY_VERTEX,
  SURFACE_FRAGMENT, SURFACE_VERTEX,
} from './shaders';
import {
  FOLIAGE_FRAGMENT, FOLIAGE_VERTEX, TERRAIN_FRAGMENT, TERRAIN_VERTEX, TEXTURED_FRAGMENT, TEXTURED_VERTEX,
} from './textured';

/** Чим обклеєно й чим освітлено поверхню з фактурою. */
export interface Textured {
  readonly map: THREE.Texture;
  /** Карта запеченого світла; без неї світло рахується з нормалі. */
  readonly light?: THREE.Texture;
  /** Фактура без малюнка: повторів не видно, тож і ховати нічого. */
  readonly flat?: boolean;
  /** Вікна позначено прозорістю, у живому світі вони світяться. */
  readonly facade?: boolean;
  /** Кабіна колеса: їх двадцять однакових, місце кожної рахує шейдер. */
  readonly cabin?: boolean;
  /** Тонкий метал видно з обох боків. */
  readonly double?: boolean;
  /** Знахідка: світиться сама й кольорова навіть у тиші. */
  readonly treasure?: boolean;
}

type Uniform<T> = { value: T };

export interface WorldUniforms {
  readonly uTime: Uniform<number>;
  readonly uLens: Uniform<number>;
  readonly uDim: Uniform<number>;
  readonly uWaveGlow: Uniform<number>;
  readonly uSkyLife: Uniform<number>;
  readonly uZones: Uniform<THREE.Vector4[]>;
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
    uZones: { value: Array.from({ length: MAX_ZONES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uWheel: { value: 0 },
    uRim: { value: 1 },
    uFlock: { value: new THREE.Vector3() },
    uPointScale: { value: 800 },
  };

  private readonly owned: THREE.Material[] = [];

  private make(
    vertexShader: string,
    fragmentShader: string,
    options: THREE.ShaderMaterialParameters = {},
    baseLife = 0,
  ): THREE.ShaderMaterial {
    const { uniforms: extra, ...rest } = options;
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      // Посилання, а не копії: інакше кожен матеріал жив би у своєму часі.
      uniforms: { ...this.uniforms, uBaseLife: { value: baseLife }, ...extra },
      ...rest,
    });
    this.owned.push(material);
    return material;
  }

  /** Колір у вершинах, без фактури. `baseLife` — для пса: він тут працює, тож кольоровий завжди. */
  surface(baseLife = 0): THREE.ShaderMaterial {
    return this.make(SURFACE_VERTEX, SURFACE_FRAGMENT, {}, baseLife);
  }

  textured(options: Textured): THREE.ShaderMaterial {
    const { map, light, flat, facade, cabin, double, treasure } = options;
    return this.make(TEXTURED_VERTEX, TEXTURED_FRAGMENT, {
      uniforms: { uMap: { value: map }, uLight: { value: light ?? null } },
      defines: {
        ...(light ? { BAKED: '' } : {}), ...(flat ? { FLAT: '' } : {}), ...(facade ? { FACADE: '' } : {}),
        ...(cabin ? { CABIN: '' } : {}), ...(treasure ? { TREASURE: '' } : {}),
      },
      side: treasure || double ? THREE.DoubleSide : THREE.FrontSide,
    }, treasure ? 0.7 : 0);
  }

  terrain(textures: { readonly asphalt: THREE.Texture; readonly soil: THREE.Texture; readonly mask: THREE.Texture; readonly light: THREE.Texture }, area: THREE.Vector3): THREE.ShaderMaterial {
    return this.make(TERRAIN_VERTEX, TERRAIN_FRAGMENT, {
      uniforms: {
        uAsphalt: { value: textures.asphalt }, uSoil: { value: textures.soil }, uMask: { value: textures.mask },
        uLight: { value: textures.light }, uArea: { value: area },
      },
    });
  }

  foliage(map: THREE.Texture): THREE.ShaderMaterial {
    return this.make(FOLIAGE_VERTEX, FOLIAGE_FRAGMENT, {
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
  }
}
