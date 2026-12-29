// Коридор: у проході на сходи стоїть черниця. Спиною. Варто відвернутись — її нема, а
// в рамі на стіні з'являється картина, і щоразу трохи інша. Обличчя не буде ніколи.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { DISPLAY, sheet } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, part, shadow, stand, type Egg, type Sculpted } from './model';

/** Стіна проходу й рама на ній. */
const WALL = 5.985, FRAME = { z: -8.72, y: 1.72, wide: 0.86, high: 1.12 } as const, DOOR = -7.35;
const PATIENCE = 8, DOWN = 3.2, GLIDE = 3.4;

/** Той самий коридор на полотні: `size` — яка вона завбільшки, 0 — її там нема. */
const canvas = (size: number): THREE.CanvasTexture => sheet(420, 546, (c) => {
  const g = c.createRadialGradient(210, 210, 20, 210, 260, 380);
  g.addColorStop(0, '#8c7a4d');
  g.addColorStop(0.45, '#4a4a35');
  g.addColorStop(1, '#17150f');
  c.fillStyle = g;
  c.fillRect(0, 0, 420, 546);
  // Склепіння одне за одним: погляд тягне в глибину.
  for (let i = 0; i < 5; i += 1) {
    const w = 180 - i * 34, top = 60 + i * 38, floor = 510 - i * 46;
    c.strokeStyle = `rgb(24 20 12 / ${0.75 - i * 0.1})`;
    c.lineWidth = 16 - i * 2.4;
    c.beginPath();
    c.moveTo(210 - w, floor);
    c.lineTo(210 - w, top + w * 0.7);
    c.arc(210, top + w * 0.7, w, Math.PI, 0);
    c.lineTo(210 + w, floor);
    c.stroke();
  }
  c.fillStyle = 'rgb(15 12 8 / .5)';
  c.beginPath();
  c.moveTo(0, 546);
  c.lineTo(168, 330);
  c.lineTo(252, 330);
  c.lineTo(420, 546);
  c.fill();
  if (size > 0) {
    const h = 400 * size, foot = 330 + 200 * size, x = 210, w = h * 0.19;
    c.fillStyle = '#0a090a';
    c.beginPath();
    c.moveTo(x - w * 1.15, foot);
    c.bezierCurveTo(x - w * 0.9, foot - h * 0.4, x - w * 1.15, foot - h * 0.62, x - w * 0.62, foot - h * 0.79);
    c.bezierCurveTo(x - w * 0.6, foot - h * 1.04, x + w * 0.6, foot - h * 1.04, x + w * 0.62, foot - h * 0.79);
    c.bezierCurveTo(x + w * 1.15, foot - h * 0.62, x + w * 0.9, foot - h * 0.4, x + w * 1.15, foot);
    c.fill();
    c.strokeStyle = 'rgb(210 196 150 / .28)';
    c.lineWidth = 2.5 * size + 1;
    for (const s of [-0.5, -0.15, 0.22, 0.55]) {
      c.beginPath();
      c.moveTo(x + s * w * 0.7, foot - h * 0.72);
      c.quadraticCurveTo(x + s * w * 1.2, foot - h * 0.4, x + s * w * 1.5, foot - 6);
      c.stroke();
    }
  }
  // Підпис художника — лапа.
  c.fillStyle = '#c9b06a';
  c.font = `700 20px ${DISPLAY}`;
  c.beginPath();
  c.ellipse(384, 520, 8, 6.5, 0, 0, Math.PI * 2);
  for (const [dx, dy] of [[-10, -9], [-3.5, -13], [3.5, -13], [10, -9]] as const) {
    c.moveTo(384 + dx + 3, 520 + dy);
    c.arc(384 + dx, 520 + dy, 3, 0, Math.PI * 2);
  }
  c.fill();
});

export function sister(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const room = stand(stage, { x: 0, y: 0, z: 0 }, 0), figure = new THREE.Group();
  room.add(figure);
  part(stage, pack, 'sister/body', figure);
  const head = part(stage, pack, 'sister/head', figure);
  shadow(stage, figure, 1.15, 1.05);

  // ── Рама й три полотна: порожнє, далека постать, близька ──
  const pictures = [canvas(0), canvas(0.42), canvas(0.95)].map((map) => {
    stage.textures.push(map);
    const hung = new THREE.Group();
    room.add(hung);
    stage.dressed(paper(FRAME.wide, FRAME.high, { x: WALL - 0.03, y: FRAME.y, z: FRAME.z }, [0, -Math.PI / 2, 0]), { epoch: 'then', map, flat: true }, hung);
    return hung;
  });
  const frame = new Model(), gold = 0x9b7a35, w = FRAME.wide / 2 + 0.045, h = FRAME.high / 2 + 0.045;
  for (const s of [-1, 1]) {
    frame.soft(gold, [0.06, 0.10, w * 2 + 0.1], 0.02, { at: [WALL - 0.035, FRAME.y + s * h, FRAME.z] });
    frame.soft(gold, [0.06, h * 2 + 0.1, 0.10], 0.02, { at: [WALL - 0.035, FRAME.y, FRAME.z + s * w] });
    for (const q of [-1, 1]) frame.ball(0xc39c49, 0.05, { at: [WALL - 0.05, FRAME.y + s * h, FRAME.z + q * w], scale: [0.6, 1, 1] });
  }
  stage.dressed(frame.build(false), { epoch: 'then', map: stage.grain, flat: true }, room);

  // ── Тінь без господині: пливе стіною до рами ──
  const ghost = new THREE.Group();
  room.add(ghost);
  ghost.rotation.set(0, 0, Math.PI / 2);
  for (const [high, tall, wide] of [[1.62, 0.36, 0.34], [1.22, 0.78, 0.62], [0.62, 1.25, 0.72], [1.0, 1.7, 0.5]] as const) shadow(stage, ghost, tall * 1.25, wide * 1.25, [high, 0]);

  /** Коли зникла (−1 — ще стоїть), котра картина й чи дивились на неї щойно. */
  let gone = -1, shown = 0, watched = false, left = 0;
  const middle = new THREE.Vector3();
  return {
    id: 'noh-nun',
    update({ eye, yaw: gaze, dt, time }, since) {
      const old = since === Infinity;
      const off = (x: number, z: number) => {
        const want = Math.atan2(eye.x - x, eye.z - z) - gaze;
        return Math.abs(Math.atan2(Math.sin(want), Math.cos(want)));
      };
      if (since < 0) gone = -1;
      // Поки на неї дивляться, вона тут. Дуже терплячим вона сама піде сходами вниз.
      else if (gone < 0 && (old || (since > 0.8 && off(at.x, at.z) > 0.62) || since > PATIENCE + DOWN)) {
        gone = 0;
        left = old ? GLIDE + 1 : 0;
        shown = old ? 2 : 0;
      }
      const walks = gone < 0 ? Math.max(0, since - PATIENCE) / DOWN : 0;
      figure.visible = gone < 0;
      figure.position.set(at.x + walks * 1.9, -walks * 1.55, at.z);
      figure.rotation.set(0, yaw + Math.sin(time * 0.4) * 0.02, Math.sin(time * 0.55) * 0.008);
      // Ледь повертає голову — і спиняється, не дійшовши.
      const hears = ease(since, 0.4, 3.4) * (1 - ease(since, 4.2, 5));
      head.rotation.set(0.05 + Math.sin(time * 0.5) * 0.02, hears * 0.42, hears * 0.05);

      if (gone === 0) {
        // Тінь рушає, щойно ми знову глянули в той бік.
        const looking = off(middle.set(WALL, 0, (DOOR + FRAME.z) / 2).x, middle.z) < 0.5;
        if (left > 0 || looking) left += dt;
        const t = left / GLIDE;
        ghost.visible = t > 0 && t < 1;
        ghost.position.set(WALL - 0.012, 0.04 + Math.abs(Math.sin(t * 14)) * 0.015, THREE.MathUtils.lerp(DOOR, FRAME.z, THREE.MathUtils.smootherstep(t, 0, 1)));
        if (t >= 1 && shown === 0 && !watched) shown = 2;
        // Далі картина живе своїм життям, але тільки за нашою спиною.
        const sees = off(WALL, FRAME.z) < 0.5;
        if (t >= 1 && watched && !sees) shown = (shown + 2) % 3;
        watched = t >= 1 && sees;
      } else ghost.visible = false;
      pictures.forEach((picture, i) => { picture.visible = i === shown; });
    },
  };
}
