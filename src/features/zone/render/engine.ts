// Рушій: один рендерер, дві проходки. Спершу весь екран — місто таке, яким
// воно зараз є; далі прямокутник видошукача — те саме місто, але живе.
import * as THREE from 'three';
import { createQuality, LEVELS, sampleFrame, type QualityState } from '../core/quality';
import type { Rect } from '../core/lens';
import type { LookState, Spot } from '../core/look';
import type { LocationFactory, ZoneLocation } from '../locations/types';
import { WorldMaterials } from './world';

export type { Rect };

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
  readonly pace: number;
}

export interface EngineOptions {
  readonly canvas: HTMLCanvasElement;
  readonly level?: number;
  readonly lockLevel?: boolean;
  /** Скільки телефон дає на кадр, мс. */
  readonly pace?: number;
}

export class Engine {
  readonly materials = new WorldMaterials();
  readonly camera = new THREE.PerspectiveCamera(66, 1, 0.12, 620);
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private quality: QualityState;
  private location: ZoneLocation | null = null;
  private width = 1;
  private height = 1;
  private calls = 0;
  private triangles = 0;

  constructor(options: EngineOptions) {
    this.canvas = options.canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.quality = createQuality(options.level ?? 0, options.lockLevel ?? false, options.pace);
  }

  get pixelRatio(): number {
    return Math.min(window.devicePixelRatio || 1, LEVELS[this.quality.level]!.pixelRatio);
  }

  /** Вертикальне поле зору, поділене на висоту: скільки радіанів у пікселі пальця. */
  get radiansPerPixel(): number {
    return THREE.MathUtils.degToRad(this.camera.fov) / this.height;
  }

  /** Половини кутів видошукача. */
  /** `lift` — наскільки центр рамки вище за центр екрана: під рамкою стоїть панель. */
  lensHalfAngles(lens: Rect): { readonly horizontal: number; readonly vertical: number; readonly lift: number } {
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    return {
      horizontal: Math.atan(half * (lens.width / this.height)),
      vertical: Math.atan(half * (lens.height / this.height)),
      lift: Math.atan(half * (1 - (2 * lens.y + lens.height) / this.height)),
    };
  }

  /**
   * Спершу звільняємо попередню локацію, тоді будуємо нову: дві водночас у
   * пам'яті телефона — саме той пік, через який Safari вбиває вкладку.
   */
  enter(factory: LocationFactory): ZoneLocation {
    this.leave();
    const location = factory(this.materials);
    this.location = location;
    this.scene.add(location.root);
    location.setMist(LEVELS[this.quality.level]!.mist);
    // Текстури їдуть у відеопам'ять тут, під екраном завантаження, а не посеред ходи.
    for (const texture of location.textures) this.renderer.initTexture(texture);
    // Шейдери й форми теж: інакше перша ж хвиля завмирає, поки телефон їх збирає.
    location.rehearse(() => this.warm());
    return location;
  }

  /**
   * Намалювати геть усе в один піксель. Самого `compile` мало: він лише замовляє
   * програми, а чекає їх телефон на першому справжньому малюнку (iPhone 13
   * стояв 0,4 с, щойно рушала хвиля).
   */
  private warm(): void {
    const was: (readonly [thing: THREE.Object3D, visible: boolean, culled: boolean])[] = [];
    this.scene.traverse((thing) => {
      was.push([thing, thing.visible, thing.frustumCulled]);
      thing.visible = true;
      thing.frustumCulled = false;
    });
    this.renderer.setScissor(0, 0, 1, 1);
    this.renderer.setScissorTest(true);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setScissorTest(false);
    for (const [thing, visible, culled] of was) {
      thing.visible = visible;
      thing.frustumCulled = culled;
    }
  }

  /** Від'їзд: нічого старого не лишаємо, поки їде нове, і починаємо з тиші. */
  leave(): void {
    this.location?.dispose();
    this.location = null;
    this.materials.dispose();
    const { uZones, uStir, uSkyLife, uSeam, uLid, uWaveGlow } = this.materials.uniforms;
    uStir.value.fill(0);
    for (const zone of uZones.value) zone.set(0, 0, 0, 0);
    uSkyLife.value = 0;
    uSeam.value = 1;
    uLid.value = 99;
    uWaveGlow.value = 0;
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
  }

  render(view: View, time: number): void {
    const location = this.location;
    if (!location) return;
    const { uniforms } = this.materials;
    this.renderer.info.reset();
    uniforms.uTime.value = time;

    this.camera.position.set(view.eye.x, view.eye.y, view.eye.z);
    this.camera.rotation.set(view.look.pitch, view.look.yaw, 0, 'YXZ');
    this.camera.updateMatrixWorld();

    uniforms.uDim.value = 1 - view.dim * 0.42;
    uniforms.uLens.value = 0;
    location.pose(false);
    this.renderer.setScissorTest(false);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);

    if (view.lens) this.renderLens(view.lens, location);
    this.calls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }

  /** Дочекатись, доки відеокарта справді домалює. Лише для перевірки телефона: гру це гальмувало б. */
  finish(): void {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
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
    this.render(view, time);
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
      pace: this.quality.pace,
    };
  }

  dispose(): void {
    this.leave();
    this.renderer.dispose();
  }
}
