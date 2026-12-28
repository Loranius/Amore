// Папери справи про маніпулу: оголошення кабінету краси й картка складу.
// Усе малюється кодом.
import * as THREE from 'three';
import { age, HAND, lines, sheet } from '../papers';

const INK = '#26221d';
const RUBY = '#c4182f';
const PEN = '#1d3f8c';

/** Оголошення на сосні: рубіновий промінь зверху, відривні талони знизу. */
export function noticeTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#f3e6d6';
    c.fillRect(0, 0, 640, 840);
    // Промінь падає на дугу шкіри й розходиться зірочкою.
    const beam = c.createLinearGradient(0, 30, 0, 214);
    beam.addColorStop(0, 'rgb(196 24 47 / .15)');
    beam.addColorStop(1, RUBY);
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(262, 28);
    c.lineTo(378, 28);
    c.lineTo(330, 214);
    c.lineTo(310, 214);
    c.closePath();
    c.fill();
    c.strokeStyle = RUBY;
    c.lineWidth = 9;
    for (let i = 0; i < 9; i += 1) {
      const a = Math.PI + (i / 8) * Math.PI;
      const far = i % 2 ? 58 : 84;
      c.beginPath();
      c.moveTo(320 + Math.cos(a) * 26, 222 + Math.sin(a) * 26);
      c.lineTo(320 + Math.cos(a) * far, 222 + Math.sin(a) * far);
      c.stroke();
    }
    c.strokeStyle = '#d99a78';
    c.lineWidth = 16;
    c.beginPath();
    c.moveTo(60, 268);
    c.quadraticCurveTo(320, 204, 580, 268);
    c.stroke();
    c.textAlign = 'center';
    lines(c, 320, 580, [['ГЛАДЕНЬКО', 168, 414, RUBY], ['ЛАЗЕРНА ЕПІЛЯЦІЯ', 84, 498, INK], ['ПРОСТО НЕБА', 84, 576, INK]]);
    c.fillStyle = RUBY;
    c.fillRect(28, 604, 584, 104);
    lines(c, 320, 550, [['МАНІПУЛА НА СКЛАДІ', 76, 682, '#f3e6d6']], 750);
    // Талони: чотири вже хтось відірвав.
    const torn = new Set([1, 2, 5, 6]);
    for (let i = 0; i < 8; i += 1) {
      const x = i * 80;
      if (torn.has(i)) {
        c.fillStyle = '#6b5b49';
        c.beginPath();
        c.moveTo(x, 726);
        c.lineTo(x + 26, 734);
        c.lineTo(x + 52, 724);
        c.lineTo(x + 80, 731);
        c.lineTo(x + 80, 840);
        c.lineTo(x, 840);
        c.closePath();
        c.fill();
        continue;
      }
      c.strokeStyle = 'rgb(60 44 24 / .55)';
      c.lineWidth = 3;
      c.strokeRect(x, 724, 80, 130);
      c.save();
      c.translate(x + 54, 830);
      c.rotate(-Math.PI / 2);
      c.textAlign = 'left';
      lines(c, 0, 98, [['ГЛАДЕНЬКО', 40, 0, INK]], 700);
      c.restore();
    }
    age(c, 640, 720, [[0.12, 0.16, 0.24], [0.92, 0.66, 0.26]]);
  });
}

/** Картка складу. Замість підпису — три подряпини від пелюсток. */
export function cardTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#d9d2b4';
    c.fillRect(0, 0, 640, 840);
    c.textAlign = 'center';
    lines(c, 320, 580, [['КАРТКА СКЛАДУ', 116, 116, INK]]);
    c.strokeStyle = INK;
    c.lineWidth = 3;
    for (const y of [146, 268, 390, 512]) {
      c.beginPath();
      c.moveTo(40, y);
      c.lineTo(600, y);
      c.stroke();
    }
    c.textAlign = 'left';
    lines(c, 48, 210, [['Що', 68, 230], ['Видано', 68, 352], ['Навіщо', 68, 474], ['Підпис', 68, 596]], 650);
    c.fillStyle = PEN;
    c.font = `600 78px ${HAND}`;
    c.fillText('маніпула, 1 шт.', 236, 230, 360);
    c.fillText('Ківш', 236, 352, 360);
    c.fillText('хоче гладенько', 236, 474, 360);
    // Подряпини крізь папір: темний проріз, світлий край і завиток.
    for (const [i, shift] of [0, 92, 186].entries()) {
      const from = [222 + shift, 566] as const, bend = [170 + shift, 676] as const, to = [196 + shift + i * 6, 800] as const;
      for (const [width, dx, stroke] of [[22, 5, '#f2edd8'], [16, 0, '#4a3a2a']] as const) {
        c.strokeStyle = stroke;
        c.lineWidth = width;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(from[0] + dx, from[1]);
        c.quadraticCurveTo(bend[0] + dx, bend[1], to[0] + dx, to[1]);
        c.stroke();
      }
    }
    // І трохи його ж іржі.
    const rust = c.createRadialGradient(500, 700, 10, 500, 700, 110);
    rust.addColorStop(0, 'rgb(150 74 26 / .42)');
    rust.addColorStop(1, 'rgb(150 74 26 / 0)');
    c.fillStyle = rust;
    c.fillRect(380, 580, 240, 240);
    age(c, 640, 840, [[0.88, 0.12, 0.24], [0.1, 0.8, 0.22]]);
  });
}
