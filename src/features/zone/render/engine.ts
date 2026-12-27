// Рушій: один рендерер, дві проходки. Спершу весь екран — місто таке, яким
// воно зараз є; далі прямокутник видошукача — те саме місто, але живе.
import * as THREE from 'three';
import { createQuality, LEVELS, sampleFrame, type QualityState } from '../core/quality';
import type { LookState, Spot } from '../core/look';
import type { LocationFactory, ZoneLocation } from '../locations/types';
import { SUN, WorldMaterials } from './world';

const SHADOW_SIZE = 2048;
const SHADOW_SPAN = 46;

/** Прямокутник у пікселях CSS від лівого верхнього кута. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface View {
  readonly eye: Spot;
  readonly look: LookState;
  /** Видошукач, коли фотоапарат піднято. */
  readonly lens: Rect | null;
  /** 0…1: наскільки пригасити місто довкола видошукача. */
  readonly dim: number;
}

export interface EngineStats {
  readonly fps: number;
  readonly frameMs: number;
  readonly level: number;
  readonly settled: boolean;
  readonly pixelRatio: number;
  readonly calls: number;
  readonly triangles: number;
}

export interface EngineOptions {
  readonly canvas: HTMLCanvasElement;
  readonly level?: number;
  readonly lockLevel?: boolean;
}

export class Engine {
  readonly materials = new WorldMaterials();
  readonly camera = new THREE.PerspectiveCamera(66, 1, 0.12, 260);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly sunCamera = new THREE.OrthographicCamera(-SHADOW_SPAN, SHADOW_SPAN, SHADOW_SPAN, -SHADOW_SPAN, 1, 190);
  private readonly shadowTarget: THREE.WebGLRenderTarget;
  private quality: QualityState;
  private location: ZoneLocation | null = null;
  private width = 1;
  private height = 1;
  private frame = 0;
  private shadowDirty = true;
  private calls = 0;
  private triangles = 0;

  constructor(options: EngineOptions) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.quality = createQuality(options.level ?? 0, options.lockLevel ?? false);

    const depth = new THREE.DepthTexture(SHADOW_SIZE, SHADOW_SIZE, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = THREE.LinearFilter;
    depth.magFilter = THREE.LinearFilter;
    this.shadowTarget = new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthTexture: depth });
    this.materials.uniforms.uShadow.value = depth;
  }

  get pixelRatio(): number {
    return Math.min(window.devicePixelRatio || 1, LEVELS[this.quality.level]!.pixelRatio);
  }

  /** Вертикальне поле зору, поділене на висоту: скільки радіанів у пікселі пальця. */
  get radiansPerPixel(): number {
    return THREE.MathUtils.degToRad(this.camera.fov) / this.height;
  }

  /** Половини кутів видошукача. */
  lensHalfAngles(lens: Rect): { readonly horizontal: number; readonly vertical: number } {
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    return {
      horizontal: Math.atan(half * (lens.width / this.height)),
      vertical: Math.atan(half * (lens.height / this.height)),
    };
  }

  /**
   * Спершу звільняємо попередню локацію, тоді будуємо нову: дві водночас у
   * пам'яті телефона — саме той пік, через який Safari вбиває вкладку.
   */
  enter(factory: LocationFactory): ZoneLocation {
    this.location?.dispose();
    this.location = null;
    this.materials.dispose();
    const location = factory(this.materials);
    this.location = location;
    this.scene.add(location.root);
    location.setMist(LEVELS[this.quality.level]!.mist);
    const { x, y, z } = location.center;
    this.sunCamera.position.set(x + SUN.x * 90, y + SUN.y * 90, z + SUN.z * 90);
    this.sunCamera.lookAt(x, y, z);
    this.sunCamera.updateMatrixWorld();
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.materials.uniforms.uShadowMatrix.value
      .copy(bias)
      .multiply(this.sunCamera.projectionMatrix)
      .multiply(this.sunCamera.matrixWorldInverse);
    this.shadowDirty = true;
    return location;
  }

  /** Скільки геометрій і програм тримає відеопам'ять. */
  get memory(): { readonly geometries: number; readonly textures: number; readonly programs: number } {
    const { memory, programs } = this.renderer.info;
    return { geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? 0 };
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    // Широкий екран (комп'ютер) бачить менше вгору-вниз, а не риб'яче око.
    this.camera.fov = this.width > this.height ? 52 : 66;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.applySize();
  }

  private applySize(): void {
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    const { uniforms } = this.materials;
    this.renderer.getDrawingBufferSize(uniforms.uResolution.value);
    uniforms.uPointScale.value =
      uniforms.uResolution.value.y / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  }

  /** Чи знизилась якість цього кадру. */
  measure(frameMs: number): void {
    const before = this.quality.level;
    this.quality = sampleFrame(this.quality, frameMs);
    if (this.quality.level === before) return;
    this.applySize();
    this.location?.setMist(LEVELS[this.quality.level]!.mist);
    this.shadowDirty = true;
  }

  render(view: View, time: number, anyLife: boolean): void {
    const location = this.location;
    if (!location) return;
    const { uniforms } = this.materials;
    this.renderer.info.reset();
    this.frame += 1;
    uniforms.uTime.value = time;

    this.camera.position.set(view.eye.x, view.eye.y, view.eye.z);
    this.camera.rotation.set(view.look.pitch, view.look.yaw, 0, 'YXZ');
    this.camera.updateMatrixWorld();

    // Сонце є лише в живому світі: доки він не потрібен, тінь не оновлюємо.
    // Перша — обов'язкова: порожню текстуру глибини шейдер прочитати не може.
    const every = LEVELS[this.quality.level]!.shadowEvery;
    const due = every > 0 && this.frame % every === 0;
    if (this.shadowDirty || (due && (view.lens !== null || anyLife))) {
      location.pose(view.lens !== null);
      this.renderShadow(location);
      this.shadowDirty = false;
    }

    uniforms.uDim.value = 1 - view.dim * 0.42;
    uniforms.uLens.value = 0;
    location.pose(false);
    this.renderer.setRenderTarget(null);
    this.renderer.setScissorTest(false);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);

    if (view.lens) this.renderLens(view.lens, location);
    this.calls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }

  private renderLens(lens: Rect, location: ZoneLocation): void {
    const { uniforms } = this.materials;
    uniforms.uLens.value = 1;
    location.pose(true);
    this.renderer.setScissor(lens.x, this.height - lens.y - lens.height, lens.width, lens.height);
    this.renderer.setScissorTest(true);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setScissorTest(false);
    uniforms.uLens.value = 0;
  }

  /** Знімок із видошукача: малюємо й копіюємо в тій самій миті, поки буфер цілий. */
  capture(view: View & { readonly lens: Rect }, time: number, width: number): HTMLCanvasElement {
    this.render(view, time, true);
    const ratio = this.renderer.getPixelRatio();
    const { x, y, width: w, height: h } = view.lens;
    const photo = document.createElement('canvas');
    photo.width = width;
    photo.height = Math.round((width * h) / w);
    const context = photo.getContext('2d');
    if (!context) throw new Error('zone: no 2d context for the photo');
    context.imageSmoothingQuality = 'high';
    context.drawImage(this.renderer.domElement, x * ratio, y * ratio, w * ratio, h * ratio, 0, 0, photo.width, photo.height);
    return photo;
  }

  private renderShadow(location: ZoneLocation): void {
    const original = new Map<THREE.Mesh, THREE.Material>();
    const hidden: THREE.Object3D[] = [];
    location.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
      const depth = location.casters.get(object);
      if (depth && object instanceof THREE.Mesh) {
        original.set(object, object.material as THREE.Material);
        object.material = depth;
      } else if (object.visible) {
        object.visible = false;
        hidden.push(object);
      }
    });
    this.renderer.setRenderTarget(this.shadowTarget);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.sunCamera);
    this.renderer.setRenderTarget(null);
    for (const [mesh, material] of original) mesh.material = material;
    for (const object of hidden) object.visible = true;
  }

  /** Куди на екрані припадає точка світу; null — за спиною. */
  project(spot: Spot): { readonly x: number; readonly y: number } | null {
    const v = new THREE.Vector3(spot.x, spot.y, spot.z).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z > -0.1) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (0.5 - v.y * 0.5) * this.height };
  }

  get stats(): EngineStats {
    const ms = this.quality.averageMs;
    return {
      fps: ms > 0 ? 1000 / ms : 0,
      frameMs: ms,
      level: this.quality.level,
      settled: this.quality.settled,
      pixelRatio: this.renderer.getPixelRatio(),
      calls: this.calls,
      triangles: this.triangles,
    };
  }

  dispose(): void {
    this.location?.dispose();
    this.location = null;
    this.shadowTarget.depthTexture?.dispose();
    this.shadowTarget.dispose();
    this.materials.dispose();
    this.renderer.dispose();
  }
}
