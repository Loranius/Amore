// Ательє: двоє дуже малих детективів міряють слід на дивані, а перед камерою
// військовий і лікарка знімаються на листівку. Море за ними — намальоване. Було.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import { sheet } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, part, person, shadow, stand, type Egg, type Sculpted } from './model';

/** Кімната: сонця тут менше, ніж надворі. */
const INSIDE = { paint: [0.92, 0.88, 0.8] } as const;

// ── Детективи ─────────────────────────────────────────────

const SMALL = 0.38, SEAT = 0.455;
const JUMPS = 0.7, TRIES = 1.2, SHRUGS = 2.6, CLIMBS = 3.4, TOWER = 4.4, SPOTS = 6.6, FALLS = 7.2, POINTS = 8;

/** Аркуш із відбитком: чия лапа, видно й без лупи. */
const print = (): THREE.CanvasTexture => sheet(200, 200, (c) => {
  c.fillStyle = '#efe6cd';
  c.fillRect(0, 0, 200, 200);
  c.fillStyle = '#3b2c20';
  c.beginPath();
  c.ellipse(100, 128, 36, 29, 0, 0, Math.PI * 2);
  c.fill();
  for (const [x, y, r] of [[48, 88, 15], [80, 60, 17], [120, 60, 17], [152, 88, 15]] as const) {
    c.beginPath();
    c.ellipse(x, y, r, r * 1.3, 0, 0, Math.PI * 2);
    c.fill();
  }
});

export function sleuths(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const group = stand(stage, { ...at, y: SEAT }, yaw);
  const [grave, merry] = (['grave', 'merry'] as const).map((name) => {
    const root = new THREE.Group();
    root.scale.setScalar(SMALL);
    group.add(root);
    part(stage, pack, `${name}/body`, root, INSIDE);
    const [head, tail, armR, armL, legR, legL] = ['head', 'tail', 'arm-r', 'arm-l', 'leg-r', 'leg-l'].map((limb) => part(stage, pack, `${name}/${limb}`, root, INSIDE)) as [THREE.Group, THREE.Group, THREE.Group, THREE.Group, THREE.Group, THREE.Group];
    shadow(stage, root, 1, 0.9);
    return { root, head, tail, armR, armL, legR, legL };
  }) as [Sleuth, Sleuth];
  const found = print();
  stage.textures.push(found);
  stage.dressed(paper(0.17, 0.17, { x: 0, y: 0.006, z: 0.12 }, [-Math.PI / 2, 0, 0.2]), { epoch: 'then', map: found, flat: true, double: true, ...INSIDE }, group);

  const target = new THREE.Vector3();
  /** Куди повернутись, щоб дивитись на провідницю. */
  const toGuide = (root: THREE.Object3D) => {
    group.updateWorldMatrix(true, false);
    group.worldToLocal(target.set(stage.dog.position.x, SEAT, stage.dog.position.z));
    return Math.atan2(target.x - root.position.x, target.z - root.position.z);
  };
  return {
    id: 'lab-duo',
    update({ time }, since) {
      const hop = Math.sin(ease(since, 0.05, JUMPS) * Math.PI) * 0.07;
      const tries = ease(since, TRIES, TRIES + 0.4) * (1 - ease(since, SHRUGS + 0.5, SHRUGS + 0.9)), stamp = tries * Math.max(0, Math.sin(since * 9));
      const climb = ease(since, CLIMBS, TOWER), fall = ease(since, FALLS, FALLS + 0.45), up = climb * (1 - fall), points = ease(since, POINTS, POINTS + 0.35), scan = up * (1 - ease(since, SPOTS - 0.2, SPOTS));

      // Малий: спершу над слідом із лупою, потім — підставка для старшого друга.
      grave.root.position.set(-0.15 + 0.13 * climb - 0.15 * points, hop, 0.02);
      const guide = points > 0 ? toGuide(grave.root) : 0;
      grave.root.rotation.set(0.10 * (1 - climb), THREE.MathUtils.lerp(0.75 * (1 - climb), guide, points), Math.sin(since * 5) * 0.05 * up);
      grave.head.rotation.set(0.32 * (1 - climb) + 0.16 * up, Math.sin(time * 1.1) * 0.12 * (1 - points), 0);
      grave.armR.rotation.set(THREE.MathUtils.lerp(0.25 + Math.sin(time * 1.4) * 0.12, -0.5, climb) * (1 - points), 0, 0);
      grave.armL.rotation.set(-0.55 * points - 0.3 * up, 0, 0);
      grave.legR.rotation.x = grave.legL.rotation.x = 0;

      // Довгий: приміряє до сліду свою ногу — не та. Лізе вище, щоб краще бачити.
      const high = 0.335 * up + Math.sin(climb * Math.PI) * 0.05 + Math.sin(fall * Math.PI) * 0.08;
      merry.root.position.set(0.14 - 0.16 * climb + 0.18 * fall, hop * 1.3 + high + (points > 0 ? Math.max(0, Math.sin(since * 9)) * 0.02 * (1 - ease(since, POINTS + 2.2, POINTS + 2.8)) : 0), 0.02 - 0.012 * up);
      const other = points > 0 ? toGuide(merry.root) : 0;
      merry.root.rotation.set(0, THREE.MathUtils.lerp(-0.7 * (1 - climb) + Math.sin(since * 1.9) * 0.9 * scan, other, points), Math.sin(since * 6.1) * 0.10 * up + fall * (1 - fall) * 2.2);
      merry.head.rotation.set(0.25 * (1 - climb) - 0.05 * up, Math.sin(time * 1.7) * 0.18 * (1 - points), Math.sin(time * 1.3) * 0.08);
      const lost = ease(since, SHRUGS, SHRUGS + 0.3) * (1 - ease(since, CLIMBS - 0.3, CLIMBS));
      merry.armR.rotation.set(-0.9 * scan - 0.7 * lost - 0.55 * points, 0, -0.5 * lost);
      merry.armL.rotation.set(-0.7 * lost, 0, 0.5 * lost);
      merry.legR.rotation.x = -0.9 * stamp;
      merry.legL.rotation.x = 0;
      for (const [i, { tail }] of [grave, merry].entries()) tail.rotation.set(0, 0, Math.sin(time * (i ? 5 : 2.2)) * 0.22);
    },
  };
}

interface Sleuth {
  readonly root: THREE.Group;
  readonly head: THREE.Group;
  readonly tail: THREE.Group;
  readonly armR: THREE.Group;
  readonly armL: THREE.Group;
  readonly legR: THREE.Group;
  readonly legL: THREE.Group;
}

// ── Листівка ──────────────────────────────────────────────

/** Тло: висить на тому самому валу, що й колесо. Метри кімнати. */
const CLOTH = { x: 5.97, z: -2.2, wide: 2.9, low: 0.14, high: 2.68 } as const;
const SHORE = 1.02;

/** Бухта з білою галькою, скелі й старий корабель на березі. */
const bay = (): THREE.CanvasTexture => sheet(1024, 897, (c) => {
  const fill = (color: string | CanvasGradient, points: readonly (readonly [number, number])[]) => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.fill();
  };
  const sky = c.createLinearGradient(0, 0, 0, 430);
  sky.addColorStop(0, '#6fb4d8');
  sky.addColorStop(0.7, '#cfe6e2');
  sky.addColorStop(1, '#f7dfb4');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1024, 897);
  const sun = c.createRadialGradient(560, 330, 10, 560, 330, 260);
  sun.addColorStop(0, 'rgb(255 250 225 / 1)');
  sun.addColorStop(0.16, 'rgb(255 236 180 / .85)');
  sun.addColorStop(1, 'rgb(255 226 160 / 0)');
  c.fillStyle = sun;
  c.fillRect(0, 0, 1024, 700);
  const sea = c.createLinearGradient(0, 400, 0, 640);
  sea.addColorStop(0, '#3a93b5');
  sea.addColorStop(1, '#5fd0c6');
  c.fillStyle = sea;
  c.fillRect(0, 400, 1024, 300);
  c.fillStyle = 'rgb(255 246 210 / .55)';
  for (let i = 0; i < 26; i += 1) c.fillRect(560 - 60 - i * 3 + ((i * 37) % 60), 404 + i * 8, 70 + ((i * 53) % 70), 2.5);
  // Скелі: світлі, шаруваті, з тінню з одного боку.
  fill('#cdbf9f', [[0, 60], [120, 90], [190, 210], [250, 330], [262, 470], [0, 620]]);
  fill('#b3a27f', [[0, 130], [90, 160], [140, 290], [200, 400], [206, 480], [0, 560]]);
  fill('#7f8f58', [[0, 60], [120, 90], [150, 128], [70, 110], [0, 112]]);
  fill('#d6c9aa', [[1024, 20], [900, 70], [850, 200], [806, 330], [790, 470], [1024, 600]]);
  fill('#bba985', [[1024, 120], [950, 150], [900, 300], [866, 400], [850, 476], [1024, 560]]);
  fill('#7f8f58', [[1024, 20], [900, 70], [880, 112], [960, 82], [1024, 76]]);
  c.strokeStyle = 'rgb(120 100 66 / .35)';
  c.lineWidth = 3;
  for (let i = 0; i < 7; i += 1) {
    c.beginPath();
    c.moveTo(0, 180 + i * 46);
    c.lineTo(110 + i * 16, 210 + i * 40);
    c.moveTo(1024, 150 + i * 50);
    c.lineTo(930 - i * 12, 184 + i * 44);
    c.stroke();
  }
  // Берег: біла галька.
  const sand = c.createLinearGradient(0, 570, 0, 897);
  sand.addColorStop(0, '#fbf4e2');
  sand.addColorStop(1, '#e3d3b2');
  fill(sand, [[0, 600], [300, 574], [700, 580], [1024, 560], [1024, 897], [0, 897]]);
  c.fillStyle = 'rgb(168 150 118 / .35)';
  const rng = createRng(26);
  for (let i = 0; i < 1500; i += 1) {
    const y = 600 + rng() * 297, near = (y - 560) / 337;
    c.fillStyle = i % 3 ? `rgb(150 132 100 / ${0.12 + near * 0.18})` : 'rgb(255 252 244 / .6)';
    c.beginPath();
    c.ellipse(rng() * 1024, y, 1 + near * between(rng, 1.5, 5), 0.8 + near * between(rng, 1, 3), 0, 0, Math.PI * 2);
    c.fill();
  }
  // Корабель: давно на мілині, іржавий і трохи набік.
  c.save();
  c.translate(262, 742);
  c.scale(1.12, 1.12);
  c.rotate(-0.07);
  c.fillStyle = 'rgb(90 74 50 / .28)';
  c.beginPath();
  c.ellipse(10, 42, 190, 16, 0, 0, Math.PI * 2);
  c.fill();
  fill('#7d4a30', [[-150, -70], [150, -92], [118, 34], [-118, 40]]);
  fill('#5f3522', [[-132, -6], [136, -24], [118, 34], [-118, 40]]);
  fill('#a9764f', [[-150, -70], [150, -92], [146, -78], [-146, -56]]);
  fill('#cbb894', [[-92, -74], [-12, -80], [-16, -138], [-86, -132]]);
  fill('#6b4a34', [[-80, -122], [-58, -124], [-57, -104], [-79, -102]]);
  fill('#6b4a34', [[-46, -126], [-26, -128], [-25, -107], [-45, -105]]);
  c.strokeStyle = '#5a3a28';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(56, -84);
  c.lineTo(66, -230);
  c.moveTo(66, -224);
  c.lineTo(140, -92);
  c.moveTo(66, -224);
  c.lineTo(-40, -140);
  c.stroke();
  c.restore();
});

const STEPS = 44;

/** Хвиля: смуга води з гребенем, що ходить. Лежить у площині тла. */
class Wave {
  readonly geometry = new THREE.BufferGeometry();
  private readonly position = new THREE.BufferAttribute(new Float32Array(STEPS * 18), 3).setUsage(THREE.DynamicDrawUsage);

  constructor(color: readonly [number, number, number], private readonly low: number, private readonly thick: number, private readonly phase: number) {
    const count = STEPS * 6, fill = (size: number, of: readonly number[]) => new THREE.BufferAttribute(new Float32Array(count * size).map((_, i) => of[i % size]!), size);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', fill(3, [-1, 0, 0]));
    this.geometry.setAttribute('uv', fill(2, [0.5, 0.5]));
    this.geometry.setAttribute('aTint', fill(4, [...color, 0]));
    this.geometry.setAttribute('aLight', fill(2, [0, 0]));
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(CLOTH.x, 1, CLOTH.z), 2);
  }

  /** `reach` — наскільки набігла на берег. */
  flow(time: number, x: number, life: number): void {
    const edge = (i: number) => this.low + Math.sin(time * 0.9 + this.phase) * 0.055 * life + Math.sin(i * 0.31 + time * 1.3 + this.phase * 2) * 0.016 + Math.sin(i * 0.77 - time * 0.8) * 0.007;
    const { position } = this;
    for (let i = 0; i < STEPS; i += 1) {
      const a = CLOTH.z - CLOTH.wide / 2 + (i / STEPS) * CLOTH.wide, b = a + CLOTH.wide / STEPS, p = edge(i), q = edge(i + 1), o = i * 6;
      position.setXYZ(o, x, p, a);
      position.setXYZ(o + 1, x, p + this.thick, a);
      position.setXYZ(o + 2, x, q, b);
      position.setXYZ(o + 3, x, q, b);
      position.setXYZ(o + 4, x, p + this.thick, a);
      position.setXYZ(o + 5, x, q + this.thick, b);
    }
    position.needsUpdate = true;
  }
}

const SALUTES = 0.7, LOWERS = 2, STEPS_IN = 2.3, MEET = 3.8, OFFERS = 4.1, GIVES = 5.4, HUGS = 6.4, HOLDS = 7.2, PARTS = 11.4, SIDE = 12.6, LEAVES = 13.4;
/** Де стають: за стільцем, він праворуч, вона ліворуч. */
const LINE_X = 5.6, HE = -1.62, SHE = -2.80, MIDDLE = -2.2;

export function postcard(stage: Stage, pack: Sculpted): Egg {
  const room = stand(stage, { x: 0, y: 0, z: 0 }, 0), view = bay();
  stage.textures.push(view);
  stage.dressed(paper(CLOTH.wide, CLOTH.high - CLOTH.low, { x: CLOTH.x, y: (CLOTH.high + CLOTH.low) / 2, z: CLOTH.z }, [0, -Math.PI / 2, 0]), { epoch: 'then', map: view, flat: true, double: true, paint: [1.08, 1.05, 1] }, room);
  // Біла рамка листівки з рейок.
  const border = new Model(), mid = (CLOTH.high + CLOTH.low) / 2, tall = CLOTH.high - CLOTH.low;
  for (const s of [-1, 1]) border.box(0xf6f1e4, [0.03, 0.09, CLOTH.wide + 0.09], { at: [CLOTH.x - 0.02, mid + (s * tall) / 2, CLOTH.z] }).box(0xf6f1e4, [0.03, tall, 0.09], { at: [CLOTH.x - 0.02, mid, CLOTH.z + (s * CLOTH.wide) / 2] });
  stage.dressed(border.build(false), { epoch: 'then', map: stage.white, flat: true }, room);
  const waves = [new Wave([0.10, 0.42, 0.42], SHORE - 0.02, 0.16, 0), new Wave([0.16, 0.50, 0.47], SHORE - 0.10, 0.09, 1.1), new Wave([0.52, 0.56, 0.54], SHORE - 0.125, 0.028, 1.1)];
  for (const { geometry } of waves) stage.dressed(geometry, { epoch: 'then', map: stage.white, flat: true, double: true }, room);
  const gull = new THREE.Group();
  room.add(gull);
  const wings = [-1, 1].map((s) => {
    const wing = new THREE.Group();
    gull.add(wing);
    stage.dressed(new Model().box(0xf8f8f4, [0.005, 0.014, 0.12], { at: [0, 0.018, s * 0.055], turn: [s * -0.35, 0, 0] }).box(0x6e7780, [0.006, 0.010, 0.05], { at: [0, 0.024, s * 0.135], turn: [s * 0.3, 0, 0] }).build(false), { epoch: 'then', map: stage.white, flat: true }, wing);
    return { wing, s };
  });

  const he = person(stage, pack, 'soldier', room, [LINE_X, HE, -Math.PI / 2, 1.0], INSIDE), she = person(stage, pack, 'doctor', room, [LINE_X, SHE, -Math.PI / 2, 0.95], INSIDE);
  // Зігнуті руки: лікоть не гнеться, тож на жест пряму підміняє готова.
  const bent = (who: THREE.Group, name: string) => part(stage, pack, name, who, INSIDE);
  const saluting = bent(he.root, 'soldier/salute'), holds = [bent(he.root, 'soldier/hold-r'), bent(he.root, 'soldier/hold-l'), bent(she.root, 'doctor/hold-r'), bent(she.root, 'doctor/hold-l')];
  const stone = new THREE.Group();
  room.add(stone);
  stage.dressed(new Model().ball(0xffffff, 0.036, { scale: [1.2, 0.72, 0.95] }).build(false), { epoch: 'then', map: stage.white, flat: true, lamps: 0 }, stone);

  const hand = new THREE.Vector3(), palm = new THREE.Vector3(), SEATED = new THREE.Vector3(5.1, 0.045, -2.55);
  return {
    id: 'lab-card',
    update({ time }, since) {
      const alive = ease(since, 0, 1.6);
      waves.forEach((wave, i) => wave.flow(time, CLOTH.x - 0.008 - i * 0.004, 0.25 + alive));
      const fly = (time * 0.11) % 1;
      gull.position.set(CLOTH.x - 0.03, 2.2 + Math.sin(time * 0.6) * 0.12, CLOTH.z - 1.3 + fly * 2.6);
      for (const { wing, s } of wings) wing.rotation.x = s * -Math.sin(time * 5) * 0.4;

      const salute = ease(since, SALUTES, SALUTES + 0.35) * (1 - ease(since, LOWERS, LOWERS + 0.3)), nod = ease(since, SALUTES + 0.5, SALUTES + 0.9) * (1 - ease(since, LOWERS, LOWERS + 0.4));
      const near = ease(since, STEPS_IN, MEET), offer = ease(since, OFFERS, OFFERS + 0.5) * (1 - ease(since, GIVES + 0.5, HUGS)), takes = ease(since, OFFERS + 0.4, GIVES) * (1 - ease(since, GIVES + 0.5, HUGS));
      const hug = ease(since, HUGS, HOLDS) * (1 - ease(since, PARTS, SIDE)), turn = ease(since, STEPS_IN - 0.3, STEPS_IN + 0.3) * (1 - ease(since, PARTS + 0.2, SIDE)), done = ease(since, PARTS, SIDE);
      const stride = Math.sin(since * 7.4) * 0.42 * near * (1 - near) * 4;

      const gap = THREE.MathUtils.lerp(0.34, 0.155, hug), between = THREE.MathUtils.lerp(gap, 0.25, done);
      const sway = Math.sin(time * 1.3) * 0.035 * hug;
      he.root.position.set(LINE_X, Math.abs(stride) * 0.03, THREE.MathUtils.lerp(HE, MIDDLE + between, near));
      she.root.position.set(LINE_X - 0.02 * hug, Math.abs(stride) * 0.03 + Math.sin(hug * Math.PI / 2) * 0.02, THREE.MathUtils.lerp(SHE, MIDDLE - between, near));
      // Лицем до нас — чверть оберту від «одне до одного». Наприкінці стають пліч-о-пліч, ледь одне до одного.
      he.root.rotation.set(0, -Math.PI / 2 - (Math.PI / 2) * turn - 0.28 * done, sway);
      she.root.rotation.set(0, -Math.PI / 2 + (Math.PI / 2) * turn + 0.28 * done, sway);
      she.root.rotation.x = 0.10 * hug;
      he.root.rotation.x = 0.05 * hug + 0.03 * nod;

      he.armR.rotation.set(-1.4 * salute - 1.05 * offer - 1.4 * hug + stride * 0.6, 0, -0.5 * salute);
      he.armL.rotation.set(-1.4 * hug - stride * 0.6, 0, -0.30 * done);
      she.armR.rotation.set(-1.9 * hug - stride * 0.6 + 0.10 * nod, 0, 0.30 * done);
      she.armL.rotation.set(-1.9 * hug - 1.0 * takes + stride * 0.6, 0, 0);
      saluting.visible = salute > 0.45;
      saluting.rotation.set(0.9 * (1 - salute), 0, 0.3 * (1 - salute));
      for (const arm of holds) {
        arm.visible = hug > 0.5;
        arm.rotation.x = 0.7 * (1 - hug);
      }
      he.armR.visible = !saluting.visible && hug <= 0.5;
      he.armL.visible = she.armR.visible = she.armL.visible = hug <= 0.5;
      for (const [leg, s] of [[he.legR, 1], [he.legL, -1], [she.legR, -1], [she.legL, 1]] as const) leg.rotation.x = stride * s;

      // Камінець: з його долоні — в її, а наприкінці — нам до ніг.
      stone.visible = since > OFFERS;
      if (stone.visible) {
        he.root.updateWorldMatrix(true, true);
        she.root.updateWorldMatrix(true, true);
        he.armR.localToWorld(hand.set(-0.115, -0.60, 0.155));
        she.armL.localToWorld(palm.set(0.065, -0.585, 0.14));
        const given = ease(since, GIVES - 0.2, GIVES + 0.2), laid = ease(since, SIDE, LEAVES);
        stone.position.copy(hand).lerp(palm, given).lerp(SEATED, laid);
        stone.position.y += Math.sin(laid * Math.PI) * 0.18;
        stone.scale.setScalar(1 + laid * (0.7 + Math.sin(time * 2.4) * 0.06));
        stone.rotation.y = time * 0.3 * laid;
      }
    },
  };
}
