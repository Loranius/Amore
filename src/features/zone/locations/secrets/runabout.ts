// Дитятки: червоне авто агента. Стоїть просто неба в обох часах, тож його видно й
// без фотоапарата. Сфотографували — складає колеса, робить коло й сідає на своє місце.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { plate } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, patch, stand, type Egg, type Sculpted } from './model';

/** Осі з `tools/zone_assets/runabout.py`, метри: перед, зад, висота; `HINGE` — де колесо складається. */
const FRONT = 1.34, REAR = -1.26, AXLE = 0.335, HINGE = 0.6, HUB = 0.74;
const CHROME = 0.86, PAINT = 0.02, SILVER = 0.34, SATIN = 0.03;

/** Секунди від знімка. */
const LIFT = 0.7, FOLDED = 2.6, AWAY = 3.4, BACK = 10.6, DOWN = 13.6;
/** Коло праворуч, над порожньою площадкою. */
const LOOP = 4.2, HEIGHT = 5.4, HOVER = 1.5;

export interface Flight {
  readonly height: number;
  /** Скільки кола пройдено, радіани. */
  readonly round: number;
  /** 0 — колеса стоять, 1 — лежать пласко. */
  readonly fold: number;
  readonly bank: number;
  readonly nose: number;
}

/** Уся сценка — функція часу: до знімка й після неї авто стоїть рівно на землі. */
export function flight(since: number): Flight {
  const inAir = ease(since, LIFT, FOLDED) * (1 - ease(since, BACK + 0.6, DOWN)), high = ease(since, AWAY, AWAY + 2.4) * (1 - ease(since, BACK - 2.6, BACK));
  const part = Math.min(1, Math.max(0, (since - AWAY) / (BACK - AWAY))), along = part * part * part * (part * (part * 6 - 15) + 10);
  const speed = inAir * Math.sin(Math.PI * part) ** 2;
  return {
    height: inAir * HOVER + high * (HEIGHT - HOVER),
    round: along * Math.PI * 2 * (since < DOWN ? 1 : 0),
    fold: ease(since, LIFT + 0.7, FOLDED) * (1 - ease(since, BACK, BACK + 1.2)),
    bank: 0.6 * speed,
    nose: 0.2 * (ease(since, AWAY - 0.4, AWAY + 0.6) - ease(since, AWAY + 1.4, AWAY + 2.6)) - 0.1 * (ease(since, BACK - 2.8, BACK - 1.8) - ease(since, BACK - 1, BACK)),
  };
}

export function runabout(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const { materials, white } = stage;
  const group = stand(stage, at, yaw), car = new THREE.Group();
  group.add(car);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = car, order = 0): THREE.Mesh => {
    const mesh = stage.add(geometry, material, order, parent);
    mesh.frustumCulled = true;
    return mesh;
  };
  const coat = (shine: number) => materials.textured({ map: white, flat: true, shine });
  const chrome = coat(CHROME), satin = coat(SATIN), silver = coat(SILVER);
  const light = (paint: readonly [number, number, number]) => materials.textured({ map: white, flat: true, lamps: 0, paint });
  add(pack.geometry('car/paint'), coat(PAINT));
  add(pack.geometry('car/chrome'), chrome);
  add(pack.geometry('car/trim'), satin);
  add(pack.geometry('car/pane'), materials.glass(false, undefined), car, 7);
  const beams = add(pack.geometry('car/beams'), light([9, 8.2, 6]));
  add(new Model().rod(0xc8ccce, 0.004, 0.007, 0.62, { at: [-1.42, 1.2, -0.6], turn: [0, 0, 0.06] }, 6).ball(0xc8ccce, 0.014, { at: [-1.44, 1.51, -0.6] }).build(false), satin);

  const number = plate('НЕ АГЕНТ', '#15171a', '#e8b83a', 512, 180);
  stage.textures.push(number);
  const tag = materials.textured({ map: number, flat: true });
  add(paper(0.37, 0.13, { x: 2.325, y: 0.36, z: 0 }, [-0.06, Math.PI / 2, 0]), tag);
  add(paper(0.37, 0.13, { x: -2.3, y: 0.5, z: 0 }, [-0.06, -Math.PI / 2, 0]), tag);

  // Колесо висить на петлі ближче до днища: згинаємо петлю — диск дивиться в землю.
  const tyre = pack.geometry('car/tyre'), cover = pack.geometry('car/cover'), ring = new Model().rod(0xffffff, 0.3, 0.3, 0.01, { turn: [Math.PI / 2, 0, 0] }, 28).build(false), blue = light([0.25, 1.5, 4.2]);
  const wheels = [FRONT, REAR].flatMap((x) => [1, -1].map((side) => {
    const hinge = new THREE.Group(), wheel = new THREE.Group();
    hinge.position.set(x, AXLE, HINGE * side);
    wheel.position.z = (HUB - HINGE) * side;
    wheel.rotation.y = side > 0 ? 0 : Math.PI;
    hinge.add(wheel);
    car.add(hinge);
    add(tyre, satin, wheel);
    add(cover, silver, wheel);
    const jet = add(ring, blue, wheel);
    jet.position.z = 0.1;
    return { hinge, jet, side };
  }));
  const shade = add(patch(5.3, 2.5), materials.contact(), group, 5);

  return {
    id: 'dyt-car',
    update({ time }, since) {
      const { height, round, fold, bank, nose } = flight(since);
      car.position.set(LOOP * Math.sin(round), height + Math.sin(time * 2.3) * 0.05 * Math.min(1, height), LOOP * (1 - Math.cos(round)));
      car.rotation.set(bank, -round, nose, 'YZX');
      for (const { hinge, jet, side } of wheels) {
        hinge.rotation.x = side * fold * (Math.PI / 2);
        jet.visible = fold > 0.35;
        jet.scale.setScalar(Math.max(0.01, ease(fold, 0.35, 1) * (0.92 + 0.08 * Math.sin(time * 31))));
      }
      // Спершу блимає фарами: помітила, що її знімають.
      beams.visible = (since > 0.1 && since < 0.3) || (since > 0.5 && since < DOWN + 0.8);
      shade.position.set(car.position.x, 0, car.position.z);
      shade.rotation.y = -round;
      shade.scale.setScalar(Math.max(0.01, 1 - ease(height, 0.1, 4.5)));
    },
  };
}
