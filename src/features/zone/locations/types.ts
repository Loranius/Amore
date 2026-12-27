// Контракт локації. Рушій знає лише його: кожна локація — окремий модуль, який
// вантажиться, коли до нього доходять, і звільняє за собою пам'ять.
import type * as THREE from 'three';
import type { Spot } from '../core/look';
import type { WorldMaterials } from '../render/world';

export interface Viewpoint {
  readonly id: string;
  readonly label: string;
  readonly at: Spot;
  /** Куди дивитись, щойно дійшли. */
  readonly facing: Spot;
  /** Сусідні точки, до яких можна перейти. */
  readonly links: readonly string[];
  /** Місце пса, поки гравчиня тут. */
  readonly guide: { readonly x: number; readonly z: number };
  /** Точка відкривається лише після цього спогаду. */
  readonly after?: string;
}

export interface PhotoTarget {
  /** Він же — ідентифікатор спогаду. */
  readonly id: string;
  readonly at: Spot;
  /** Звідки дістає фотоапарат, метри. */
  readonly reach: number;
  /** Звідки котиться хвиля життя. */
  readonly origin: Spot;
  /** Докуди докочується, метри. */
  readonly spread: number;
}

export interface FrameState {
  readonly time: number;
  readonly dt: number;
  /** Очі гравчині. */
  readonly eye: Spot;
  /** Скільки життя вже повернулось до кожного кадру, 0…1. */
  readonly life: ReadonlyMap<string, number>;
}

export interface ZoneLocation {
  readonly id: string;
  readonly root: THREE.Object3D;
  /** Тіні сонця рахуються навколо цієї точки. */
  readonly center: Spot;
  readonly points: readonly Viewpoint[];
  readonly targets: readonly PhotoTarget[];
  /** Обидва світи — тихий і живий — живуть далі. */
  update(frame: FrameState): void;
  /** Перед кожним проходом: поставити рухоме так, як воно стоїть у цьому світі. */
  pose(lens: boolean): void;
  /** Кадр зроблено: тихий світ підхоплює живий із тієї самої миті. */
  awaken(target: string): void;
  guideTo(place: { readonly x: number; readonly z: number }, instant: boolean): void;
  setMist(share: number): void;
  /** Матеріали глибини для тіні: сітка → чим її малювати. */
  readonly casters: ReadonlyMap<THREE.Object3D, THREE.Material>;
  dispose(): void;
}

export type LocationFactory = (materials: WorldMaterials) => ZoneLocation;
