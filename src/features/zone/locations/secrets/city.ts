// Прип'ять: хтось із червоними кульками між деревами й ящики, до яких усі біжать.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import { DISPLAY, plate, sheet } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, part, person, shadow, stand, type Egg, type Sculpted } from './model';

const RED = 0xc4161a;

/** Кулька з вузликом; мотузка — окремо, бо в кожної своя довжина. */
const balloon = (model: Model, x: number, y: number, z: number, size: number): Model => model
  .put(new THREE.SphereGeometry(0.17 * size, 20, 15), RED, { at: [x, y, z], scale: [1, 1.18, 1] })
  .cone(RED, 0.075 * size, 0.13 * size, { at: [x, y - 0.19 * size, z], turn: [Math.PI, 0, 0] }, 14)
  .cone(0x8e0f12, 0.026 * size, 0.035 * size, { at: [x, y - 0.262 * size, z] }, 8);

/** Махає, відпускає кульки — і за ними його вже нема. */
const LETS_GO = 3.2, GONE = 5.1, SKY = 13, COMES = 5.4, NEAR = 10.4, BURSTS = 11.6, LIES = 14.5;

export function jester(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const rng = createRng(1927);
  const group = stand(stage, at, yaw);
  const guest = person(stage, pack, 'jester', group, [0, 0, 0, 1.08]);
  const shiny = (model: Model, parent: THREE.Object3D) => stage.dressed(model.build(false), { epoch: 'then', map: stage.white, flat: true, gloss: true }, parent);
  const strings = (model: Model, parent: THREE.Object3D) => stage.dressed(model.build(false), { epoch: 'then', map: stage.white, flat: true }, parent);

  // У руці — п'ять, і всі тягнуться не за вітром, а до нас.
  const held = new THREE.Group();
  held.position.set(-0.27, 1.46, 0.31);
  group.add(held);
  const five = new Model(), lines = new Model();
  for (const [x, y, z] of [[-0.24, 1.02, 0.05], [0.14, 1.1, -0.12], [-0.05, 1.42, 0.02], [0.3, 0.86, 0.1], [-0.4, 0.74, -0.08]] as const) {
    balloon(five, x, y, z, 1);
    const top = new THREE.Vector3(x, y - 0.27, z), turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().normalize()), 'YXZ');
    lines.rod(0xe9e2d0, 0.004, 0.004, top.length(), { at: [top.x / 2, top.y / 2, top.z / 2], turn: [turn.x, turn.y, turn.z] }, 4);
  }
  shiny(five, held);
  strings(lines, held);

  // Хмара кульок: піднімається зграйками, щоб кожна йшла своїм кроком.
  const flocks = Array.from({ length: 6 }, (_, i) => {
    const flock = new THREE.Group(), model = new Model();
    for (let n = 0; n < 7; n += 1) balloon(model, between(rng, -0.75, 0.75), between(rng, -0.9, 0.9), between(rng, -0.35, 0.35), between(rng, 1, 1.35));
    shiny(model, flock);
    group.add(flock);
    return { flock, x: between(rng, -0.5, 0.5), late: i * 0.33, drift: between(rng, -1.6, 1.6) };
  });

  const lone = new THREE.Group();
  group.add(lone);
  shiny(balloon(new Model(), 0, 0, 0, 1.25), lone);
  strings(new Model().rod(0xe9e2d0, 0.004, 0.004, 1.1, { at: [0, -0.86, 0] }, 4), lone);

  // Луснула — а всередині пелюстки.
  const petals = new THREE.Group(), blown = new Model();
  for (let i = 0; i < 46; i += 1) {
    const turn = between(rng, 0, Math.PI * 2), rise = between(rng, -1, 1), far = between(rng, 0.35, 1);
    blown.put(new THREE.CircleGeometry(between(rng, 0.035, 0.06), 7), [0xd8344a, 0xe86a80, 0xb81f30][i % 3]!, { at: [Math.cos(turn) * far, rise * 0.8, Math.sin(turn) * far], turn: [between(rng, -1, 1), between(rng, 0, 6), between(rng, 0, 6)], scale: [1, 0.72, 1] });
  }
  stage.dressed(blown.build(false), { epoch: 'then', map: stage.white, flat: true, double: true }, petals);
  group.add(petals);

  return {
    id: 'pri-clown',
    update({ time }, since) {
      const { root, armR, armL } = guest;
      root.visible = since < GONE;
      const hail = since < 0 ? 0 : ease(since, 0.5, 1.3) * (1 - ease(since, 3.4, 4));
      armL.rotation.set(-2.1 * hail, 0, 0.25 * hail + Math.sin(time * 4.2) * 0.22 * hail);
      const give = ease(since, LETS_GO - 0.7, LETS_GO);
      armR.rotation.x = -0.5 * give;
      // Стоїть нерухомо, лише голова з усім тілом хилиться, ніби прислухається.
      root.rotation.z = Math.sin(time * 0.6) * 0.035;
      held.rotation.set(0.12 + Math.sin(time * 0.9) * 0.05, 0, Math.sin(time * 0.7) * 0.06);
      const up = Math.max(0, since - LETS_GO);
      held.position.y = 1.46 + up * 0.7 + up * up * 0.34;
      held.visible = since < SKY;

      for (const { flock, x, late, drift } of flocks) {
        const t = since - LETS_GO - 0.1 - late;
        flock.visible = t > 0 && since < SKY;
        if (!flock.visible) continue;
        const grown = ease(t, 0, 0.7);
        flock.scale.setScalar(grown);
        flock.position.set(x + drift * ease(t, 1.5, 7), 0.5 + t * 0.95 + t * t * 0.28, 0.75 + Math.sin(t + late) * 0.15);
        flock.rotation.y = Math.sin(t * 0.7 + late) * 0.35;
      }

      lone.visible = since > COMES && since < BURSTS;
      const way = ease(since, COMES, NEAR);
      lone.position.set(Math.sin(way * 5) * 0.7 * (1 - way), 1.9 - way * 0.35 + Math.sin(time * 1.4) * 0.05, 0.6 + way * 7.6);
      lone.rotation.z = Math.sin(time * 1.1) * 0.07;

      petals.visible = since > BURSTS;
      const open = ease(since, BURSTS, BURSTS + 0.5), down = ease(since, BURSTS + 0.3, LIES);
      petals.position.set(0, 1.55 * (1 - down) + 0.07 * down, 8.2);
      petals.scale.set(0.15 + open * 0.75 + down * 0.5, (0.15 + open * 0.85) * (1 - down) + 0.03 * down, 0.15 + open * 0.75 + down * 0.5);
      petals.rotation.y = down * 0.9;
    },
  };
}

/** Дошки, рама, перекладина навскіс: ящик з усіх старих мап. */
function crateTexture(): THREE.CanvasTexture {
  const rng = createRng(16);
  return sheet(512, 512, (c) => {
    const board = (x: number, y: number, w: number, h: number, tone: number, along: boolean) => {
      c.fillStyle = `hsl(33 ${38 + tone * 6}% ${36 + tone * 9}%)`;
      c.fillRect(x, y, w, h);
      for (let i = 0; i < 26; i += 1) {
        const k = rng();
        c.fillStyle = `rgb(58 34 14 / ${0.05 + rng() * 0.13})`;
        if (along) c.fillRect(x + rng() * w * 0.6, y + k * h, w * (0.25 + rng() * 0.6), 1.6);
        else c.fillRect(x + k * w, y + rng() * h * 0.6, 1.6, h * (0.25 + rng() * 0.6));
      }
      c.strokeStyle = 'rgb(30 17 6 / .75)';
      c.lineWidth = 3;
      c.strokeRect(x, y, w, h);
    };
    for (let i = 0; i < 6; i += 1) board((i * 512) / 6, 0, 512 / 6, 512, rng(), false);
    c.save();
    c.translate(256, 256);
    c.rotate(-Math.PI / 4);
    c.shadowColor = 'rgb(20 10 2 / .6)';
    c.shadowBlur = 12;
    board(-340, -36, 680, 72, 0.9, true);
    c.restore();
    board(0, 0, 512, 62, 1.1, true);
    board(0, 450, 512, 62, 0.9, true);
    board(0, 0, 62, 512, 1, false);
    board(450, 0, 62, 512, 1, false);
    c.fillStyle = '#2a2420';
    for (const [x, y] of [[31, 31], [481, 31], [31, 481], [481, 481], [31, 256], [481, 256]] as const) {
      c.beginPath();
      c.arc(x, y, 6, 0, Math.PI * 2);
      c.fill();
    }
  });
}

/** План двору згори: прямокутні ходи, дві цілі й стрілка — хто грав, той упізнає. */
const planTexture = (): THREE.CanvasTexture => sheet(512, 512, (c) => {
  c.fillStyle = '#17221a';
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#7f9a6c';
  for (const [x, y, w, h] of [[40, 50, 130, 120], [170, 86, 170, 44], [320, 50, 150, 130], [80, 170, 46, 190], [380, 180, 46, 150], [40, 350, 170, 110], [210, 390, 120, 40], [320, 330, 150, 130], [232, 130, 48, 262]] as const) c.fillRect(x, y, w, h);
  c.fillStyle = '#c9a052';
  for (const [x, y] of [[56, 66], [350, 66], [430, 200], [240, 250]] as const) c.fillRect(x, y, 34, 34);
  c.font = `800 108px ${DISPLAY}`;
  c.textAlign = 'center';
  c.fillStyle = '#d8452e';
  c.fillText('А', 416, 158);
  c.fillText('Б', 126, 158);
  c.strokeStyle = '#ffd34d';
  c.lineWidth = 11;
  c.setLineDash([26, 15]);
  c.beginPath();
  c.moveTo(395, 420);
  c.lineTo(256, 410);
  c.lineTo(256, 108);
  c.lineTo(196, 108);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#ffd34d';
  c.beginPath();
  c.moveTo(166, 108);
  c.lineTo(204, 82);
  c.lineTo(204, 134);
  c.fill();
  c.strokeStyle = '#0c130e';
  c.lineWidth = 18;
  c.strokeRect(0, 0, 512, 512);
});

/** Фарба з балончика просто по дошках. */
const sprayed = (word: string, arrow: boolean): THREE.CanvasTexture => sheet(512, 512, (c) => {
  c.drawImage(crateTexture().image as HTMLCanvasElement, 0, 0);
  c.fillStyle = c.strokeStyle = 'rgb(196 38 24 / .92)';
  c.shadowColor = 'rgb(196 38 24 / .8)';
  c.shadowBlur = 16;
  c.textAlign = 'center';
  c.font = `800 ${arrow ? 300 : 400}px ${DISPLAY}`;
  c.fillText(word, 256, arrow ? 290 : 395);
  if (!arrow) return;
  c.lineWidth = 34;
  c.beginPath();
  c.moveTo(420, 386);
  c.lineTo(110, 386);
  c.moveTo(178, 326);
  c.lineTo(104, 386);
  c.lineTo(178, 446);
  c.stroke();
});

const SIDE = 1.32, FROM = 3.4, TO = -3.3, RUN = 2.5, FIRST = 1.5, GAP = 0.75, RISES = 7.6;

/** Команда за ящиками. Зняли — і всі біжать на Б, підстрибуючи. */
export function crates(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  const plain = crateTexture(), toB = sprayed('Б', false), arrow = sprayed('Б', true), siteA = sprayed('А', false), plan = planTexture(), treat = plate('Б — БУФЕТ', '#f1e6cc', '#b3261c', 1024, 260);
  stage.textures.push(plain, toB, arrow, siteA, plan, treat);
  const box = (map: THREE.Texture, x: number, y: number, z: number, turn: number, side = SIDE) =>
    stage.dressed(new Model().box(0xffffff, [side, side, side], { at: [x, y + side / 2, z], turn: [0, turn, 0] }).build(false), { epoch: 'then', map, flat: true }, group);
  box(toB, -2.2, 0, 0.1, 0.06);
  box(plain, -3.58, 0, -0.1, -0.1);
  box(plain, -2.75, SIDE, 0, 0.22);
  box(arrow, 2.2, 0, 0, -0.05);
  box(siteA, 3.58, 0, 0.1, 0.1);
  box(plain, 2.72, SIDE, 0.05, -0.12);
  box(plain, 1.32, 0, 0.75, 0.5, 0.62);
  stage.dressed(paper(1.02, 1.02, { x: 2.64, y: SIDE * 1.5, z: 0.735 }, [0, -0.12, -0.03]), { epoch: 'then', map: plan, flat: true, double: true }, group);
  for (const x of [-2.9, 2.9]) shadow(stage, group, 4, 2.6, [x, 0]);

  const flag = new THREE.Group();
  group.add(flag);
  stage.dressed(new Model().rod(0x7a6046, 0.03, 0.03, 1.7, { at: [0, 0.85, 0] }, 8).build(false), { epoch: 'then', map: stage.white, flat: true }, flag);
  stage.dressed(paper(1.7, 0.43, { x: 0, y: 1.75, z: 0.04 }, [0, 0, 0.03]), { epoch: 'then', map: treat, flat: true, double: true }, flag);
  const links = new Model();
  for (let i = 0; i < 5; i += 1) links.put(new THREE.CapsuleGeometry(0.055, 0.17, 5, 10), 0xa5402a, { at: [-0.5 + i * 0.25, 1.44 - Math.sin((i / 4) * Math.PI) * 0.1, 0.05], turn: [0, 0, Math.PI / 2 + (i - 2) * 0.2] });
  stage.dressed(links.build(false), { epoch: 'then', map: stage.white, flat: true, gloss: true }, flag);

  // Останній — командир: стоїть на видноті, махає рештою й біжить сам.
  const team = Array.from({ length: 4 }, (_, i) => {
    const fighter = person(stage, pack, 'squad', group, [0, -1.25 - (i % 2) * 0.45, 0, 1.02 + (i % 3) * 0.02]);
    part(stage, pack, 'squad/knee-r', fighter.legR).position.set(0, 0, 0);
    part(stage, pack, 'squad/knee-l', fighter.legL).position.set(0, 0, 0);
    return { fighter, i, last: i === 3 };
  });
  return {
    id: 'pri-crates',
    update({ time }, since) {
      const up = ease(since, RISES, RISES + 0.7);
      flag.visible = up > 0;
      flag.position.set(-2.05, -0.4 + up * 1.7, -0.95);
      flag.rotation.z = Math.sin(up * Math.PI * 2) * 0.12;
      for (const { fighter: { root, armR, armL, legR, legL }, i, last } of team) {
        const t = since - FIRST - i * GAP - (last ? 1 : 0), run = Math.min(1, Math.max(0, t / RUN));
        root.visible = run < 1;
        if (!root.visible) continue;
        const start = last ? 0.2 : FROM - i * 0.45, going = ease(t, 0, 0.35);
        // Визирають із-за ящиків, доки не почалось.
        const peek = last ? 0 : Math.max(0, Math.sin(time * 0.8 + i * 2.1)) * 0.55 * (1 - going);
        const x = start + (TO - start) * run, stride = Math.sin(t * 13) * 0.95 * going;
        const hop = Math.abs(Math.sin(run * Math.PI * (last ? 2 : 3))) ** 1.4 * 0.62 * going;
        root.position.set(x - peek * (i === 1 ? 2.6 : 0), hop + (last ? 0 : peek * (i === 0 ? 0.5 : 0)), root.position.z);
        root.rotation.set(0.16 * going, THREE.MathUtils.lerp(last ? Math.sin(time * 0.9) * 0.5 : -0.3, -Math.PI / 2, going), 0);
        const order = last && since > 0 ? ease(since, 0.3, 0.8) * (1 - going) : 0;
        armR.rotation.set(-stride * 0.8 - 1.5 * order + Math.sin(time * 9) * 0.35 * order, 0, -0.4 * order);
        armL.rotation.set(stride * 0.8, 0, 0);
        legR.rotation.x = stride;
        legL.rotation.x = -stride;
      }
    },
  };
}
