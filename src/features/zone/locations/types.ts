// Контракт локації. Рушій знає лише його: кожна локація — окремий модуль, який
// вантажиться, коли до нього доходять, і звільняє за собою пам'ять.
import type * as THREE from 'three';
import type { Spot } from '../core/look';
import type { WorldMaterials } from '../render/world';
import type { Find } from '../story/finds';
import type { Dog } from './dog';

export interface Viewpoint {
  readonly id: string;
  readonly label: string;
  readonly at: Spot;
  /** Куди дивитись, коли йти далі нікуди: на кадр або просто на гарне. */
  readonly facing: Spot;
  /** Сусідні точки, до яких можна перейти. */
  readonly links: readonly string[];
  /** Де дорога до сусідньої точки обходить дерево чи колону. Досить записати в одній із двох. */
  readonly via?: Readonly<Record<string, readonly { readonly x: number; readonly z: number }[]>>;
  /** Де сидить провідниця, поки ми тут. Без цього вона чекає на дорозі попереду — у кімнаті там стіна. */
  readonly post?: Spot;
}

export interface PhotoTarget {
  /** Він же — ідентифікатор доказу чи спогаду. */
  readonly id: string;
  /** Доказ веде далі, артефакт відкриває спогад і оживляє все місце. */
  readonly kind: 'clue' | 'artefact';
  readonly at: Spot;
  /** Звідки дістає фотоапарат, метри. */
  readonly reach: number;
  /** Точки, з яких його видно; без цього — з усіх, звідки дістає. */
  readonly sees?: readonly string[];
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
  /** Куди вона дивиться; рахунок той самий, що в `aim`. */
  readonly yaw: number;
  /** Скільки життя вже повернулось до кожного кадру, 0…1. */
  readonly life: ReadonlyMap<string, number>;
}

export interface HungPhoto {
  readonly id: string;
  /** null — ще не знято. */
  readonly photo: string | null;
}

export interface HungFrame {
  readonly id: string;
  /** Протилежні кути картки: з них видно, де вона на екрані. */
  readonly corners: readonly [Spot, Spot];
}

/** Аркуш сюжету на своєму місці. */
export interface LeftSheet {
  readonly find: Find;
  readonly picture: THREE.Texture;
}

export interface ZoneLocation {
  readonly id: string;
  readonly root: THREE.Object3D;
  readonly points: readonly Viewpoint[];
  readonly targets: readonly PhotoTarget[];
  /** Надворі ніч: замість пташок чути цвіркунів. */
  readonly night?: boolean;
  /** Обидва світи — тихий і живий — живуть далі. */
  update(frame: FrameState): void;
  /** Перед кожним проходом: поставити рухоме так, як воно стоїть у цьому світі. */
  pose(lens: boolean): void;
  /** Вдягнути місто в кожен його стан і дати рушієві зібрати шейдери — поки екран ще закритий. */
  rehearse(draw: () => void): void;
  /** Кадр зроблено: тихий світ підхоплює живий із тієї самої миті. */
  awaken(target: string): void;
  /** Сама провідниця: радіє, лягає, спить. Де їй стояти, каже `guideTo`. */
  readonly guide: Pick<Dog, 'joy' | 'asleep' | 'lie' | 'rise'>;
  guideTo(place: { readonly x: number; readonly z: number }, instant: boolean): void;
  setMist(share: number): void;
  /** Лише фінал: дійшли до точки — засвітилось довкола неї. */
  arrive?(point: string): void;
  /** Лише фінал: скільки вже сяє, 0…1. */
  glow?(): number;
  /** Лише фінал: розвісити кадри; без фото — чистий папір. */
  hang?(photos: readonly HungPhoto[]): Promise<void>;
  /** Лише фінал: секретну плівку зібрано, і ті, хто на ній, приходять на спільне фото. */
  gather?(): Promise<void>;
  /** Кадри, які звідси можна торкнутись. */
  framesAt?(point: string): readonly HungFrame[];
  /** Розкласти сліди минулого й візитки: слова на них особисті, тож малює їх гра. */
  leave?(sheets: readonly LeftSheet[]): void;
  /** Секрет знято: відтепер він тут завжди. */
  keep?(secret: string, thunder?: () => void): void;
  /** Усе, що треба завезти у відеопам'ять до першого кадру. */
  readonly textures: readonly THREE.Texture[];
  dispose(): void;
}

export type LocationFactory = (materials: WorldMaterials) => ZoneLocation;

/** Файли локації вантажаться окремо від побудови: рушій лишається синхронним. */
export type LocationLoader = (onProgress: (share: number) => void) => Promise<LocationFactory>;
