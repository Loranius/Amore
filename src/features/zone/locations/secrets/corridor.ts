// Коридор: у проході на сходи стоїть черниця. Спиною. Сфотографована — повільно обертається
// й дивиться. Варто відвернутись — її нема, а в рамі на стіні вже її портрет.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { DISPLAY, sheet } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, part, shadow, stand, type Egg, type Sculpted } from './model';

/** Стіна проходу й рама на ній. */
const WALL = 5.985, FRAME = { z: -8.72, y: 1.72, wide: 0.86, high: 1.12 } as const, DOOR = -7.35;
/** Секунди, поки на неї дивляться: голова пішла, за нею вся, стоїть лицем. */
const HEARS = 1, TURNS = 2.6, FACES = 5.2, PATIENCE = 14, DOWN = 4, GLIDE = 3.4;

/** Той самий коридор на полотні, поки її там нема. З нього ж складено обидві картини (`portrait.py`). */
const blank = (): THREE.CanvasTexture => sheet(420, 546, (c) => {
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

export interface Paintings {
  readonly distant: THREE.Texture;
  readonly portrait: THREE.Texture;
}

export function sister(stage: Stage, pack: Sculpted, paintings: Paintings, at: Spot, yaw: number): Egg {
  const room = stand(stage, { x: 0, y: 0, z: 0 }, 0), figure = new THREE.Group();
  room.add(figure);
  part(stage, pack, 'sister/body', figure);
  const head = part(stage, pack, 'sister/head', figure);
  shadow(stage, figure, 1.15, 1.05);

  // ── Рама й три полотна: порожнє, далека постать, портрет ──
  const canvas = blank();
  stage.textures.push(canvas);
  const pictures = [canvas, paintings.distant, paintings.portrait].map((map) => {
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
  /** Її власний час: обертається вона, лише поки на неї дивляться. */
  let hers = 0;
  return {
    id: 'noh-nun',
    update({ eye, yaw: gaze, dt, time }, since) {
      const old = since === Infinity;
      const off = (x: number, z: number) => {
        const want = Math.atan2(eye.x - x, eye.z - z) - gaze;
        return Math.abs(Math.atan2(Math.sin(want), Math.cos(want)));
      };
      const seen = off(at.x, at.z) < 0.62;
      if (since < 0) { gone = -1; hers = 0; }
      else if (gone < 0) {
        if (seen || hers > FACES) hers += dt;
        // Лице вже бачили: відвернись — і її нема. Дуже терплячим вона сама відпливе сходами вниз.
        if (old || (hers > FACES && !seen) || hers > PATIENCE + DOWN) {
          gone = 0;
          left = old ? GLIDE + 1 : 0;
          shown = old ? 2 : 0;
        }
      }
      const drifts = gone < 0 ? Math.max(0, hers - PATIENCE) / DOWN : 0;
      // Тулуб обертається до очей гравчині, а голова вирушає раніше й чекає на нього.
      const want = Math.atan2(eye.x - at.x, eye.z - at.z) - yaw, half = Math.atan2(Math.sin(want), Math.cos(want));
      const turned = ease(hers, TURNS, FACES), ahead = ease(hers, HEARS, TURNS + 0.4) * (1 - ease(hers, TURNS + 0.4, FACES));
      figure.visible = gone < 0;
      figure.position.set(at.x + drifts * 1.9, -drifts * 1.55, at.z);
      figure.rotation.set(0, yaw + half * turned + Math.sin(time * 0.4) * 0.02, Math.sin(time * 0.55) * 0.008);
      // Наостанок схиляє голову набік і опускає підборіддя: погляд з-під брів.
      const stares = ease(hers, FACES + 0.4, FACES + 2.2);
      head.rotation.set(0.05 + stares * 0.10 + Math.sin(time * 0.5) * 0.015, Math.sign(half) * ahead * 1.05, Math.sign(half) * (ahead * 0.06 + stares * 0.13), 'YXZ');

      if (gone === 0) {
        // Тінь рушає, щойно ми знову глянули в той бік.
        const looking = off(WALL, (DOOR + FRAME.z) / 2) < 0.5;
        if (left > 0 || looking) left += dt;
        const t = left / GLIDE;
        ghost.visible = t > 0 && t < 1;
        ghost.position.set(WALL - 0.012, 0.04 + Math.abs(Math.sin(t * 14)) * 0.015, THREE.MathUtils.lerp(DOOR, FRAME.z, THREE.MathUtils.smootherstep(t, 0, 1)));
        if (t >= 1 && shown === 0 && !watched) shown = 2;
        // Далі портрет то відступає вглиб коридора, то вертається, але тільки за нашою спиною.
        const sees = off(WALL, FRAME.z) < 0.5;
        if (t >= 1 && watched && !sees) shown = shown === 2 ? 1 : 2;
        watched = t >= 1 && sees;
      } else ghost.visible = false;
      pictures.forEach((picture, i) => { picture.visible = i === shown; });
    },
  };
}
