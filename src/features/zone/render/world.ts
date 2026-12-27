// Спільні для всієї гри матеріали. Уніформи світла спільні за посиланням: один
// запис перед проходом перемикає весь світ між «тихо» і «живе».
import * as THREE from 'three';
import {
  BIRD_FRAGMENT, BIRD_VERTEX, CONTACT_FRAGMENT, CONTACT_VERTEX, DEPTH_FRAGMENT, HALO_FRAGMENT, HALO_VERTEX,
  MAX_ZONES, MIST_FRAGMENT, MIST_VERTEX, SHAFT_FRAGMENT, SHAFT_VERTEX, SKY_FRAGMENT, SKY_VERTEX,
  SURFACE_FRAGMENT, SURFACE_VERTEX,
} from './shaders';

/** Низьке сонце зліва за спиною: колесо освітлене, а не чорне на світлому. */
export const SUN = new THREE.Vector3(-0.74, 0.44, 0.50).normalize();

type Uniform<T> = { value: T };
type SurfaceKind = 'solid' | 'ground' | 'foliage' | 'wheel';

export interface WorldUniforms {
  readonly uTime: Uniform<number>;
  readonly uLens: Uniform<number>;
  readonly uDim: Uniform<number>;
  readonly uWaveGlow: Uniform<number>;
  readonly uSkyLife: Uniform<number>;
  readonly uZones: Uniform<THREE.Vector4[]>;
  readonly uSunDir: Uniform<THREE.Vector3>;
  readonly uResolution: Uniform<THREE.Vector2>;
  readonly uShadow: Uniform<THREE.Texture | null>;
  readonly uShadowMatrix: Uniform<THREE.Matrix4>;
  readonly uWheel: Uniform<number>;
  readonly uHub: Uniform<THREE.Vector4>;
  readonly uFlock: Uniform<THREE.Vector3>;
  readonly uPointScale: Uniform<number>;
}

const DEFINES: Record<SurfaceKind, Record<string, string>> = {
  solid: {},
  ground: { GROUND: '' },
  foliage: { GROW: '' },
  wheel: { WHEEL: '' },
};

export class WorldMaterials {
  readonly uniforms: WorldUniforms = {
    uTime: { value: 0 },
    uLens: { value: 0 },
    uDim: { value: 1 },
    uWaveGlow: { value: 0 },
    uSkyLife: { value: 0 },
    uZones: { value: Array.from({ length: MAX_ZONES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uSunDir: { value: SUN.clone() },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uShadow: { value: null },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uWheel: { value: 0 },
    uHub: { value: new THREE.Vector4() },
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

  /** `baseLife` — для пса: він тут працює, тож кольоровий завжди. */
  surface(kind: SurfaceKind, baseLife = 0): THREE.ShaderMaterial {
    return this.make(SURFACE_VERTEX, SURFACE_FRAGMENT, {
      defines: { ...DEFINES[kind] },
      side: kind === 'foliage' ? THREE.DoubleSide : THREE.FrontSide,
    }, baseLife);
  }

  depth(kind: SurfaceKind): THREE.ShaderMaterial {
    return this.make(SURFACE_VERTEX, DEPTH_FRAGMENT, {
      defines: { ...DEFINES[kind], DEPTH_ONLY: '' },
      side: THREE.DoubleSide,
    });
  }

  sky(): THREE.ShaderMaterial {
    return this.make(SKY_VERTEX, SKY_FRAGMENT, { side: THREE.BackSide, depthWrite: false });
  }

  mist(): THREE.ShaderMaterial {
    return this.make(MIST_VERTEX, MIST_FRAGMENT, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  }

  shaft(): THREE.ShaderMaterial {
    return this.make(SHAFT_VERTEX, SHAFT_FRAGMENT, {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
  }

  halo(onWheel: boolean): THREE.ShaderMaterial {
    return this.make(HALO_VERTEX, HALO_FRAGMENT, {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      defines: onWheel ? { WHEEL: '' } : {},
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
