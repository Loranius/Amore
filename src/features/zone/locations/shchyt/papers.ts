// Папери справи про пульт: заявка на колоні, журнал зміни на другому пульті й
// табличка на самій знахідці. Усе малюється кодом; марки вигадано.
import * as THREE from 'three';
import { age, DISPLAY, HAND, lines, sheet } from '../papers';

export { label } from '../kvartyra/papers';

const INK = '#22282e';
const ROSE = '#c22f5c';
const PEN = '#1d3f8c';

/** Пульт очима того, хто заповнював заявку: одна ручка й три лампи. */
function sketch(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.lineWidth = 8;
  c.strokeStyle = INK;
  c.fillStyle = '#fbf6e6';
  c.beginPath();
  c.roundRect(x - 190, y - 88, 380, 176, 26);
  c.fill();
  c.stroke();
  c.fillStyle = ROSE;
  c.beginPath();
  c.arc(x + 66, y, 62, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(x + 66, y);
  c.lineTo(x + 100, y - 40);
  c.stroke();
  for (const [i, on] of [false, false, true].entries()) {
    c.fillStyle = on ? ROSE : '#d8cfba';
    c.beginPath();
    c.arc(x - 128, y - 50 + i * 50, 16, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
}

/** Заявка на колоні біля входу. */
export function orderTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#efe7d0';
    c.fillRect(0, 0, 640, 840);
    c.fillStyle = INK;
    c.fillRect(0, 0, 640, 128);
    c.textAlign = 'center';
    lines(c, 320, 580, [['ЗАЯВКА', 126, 106, '#efe7d0']]);
    lines(c, 320, 580, [['ПУЛЬТ ДО ЛАЗЕРА', 104, 236, INK], ['Кабінет «Гладенько»', 66, 306, ROSE]], 760);
    sketch(c, 320, 430);
    lines(c, 320, 580, [['Ручка одна, зате рожева', 68, 606, INK], ['ВИДАТИ НА ЩИТ', 92, 704, ROSE]], 780);
    c.fillStyle = INK;
    c.fillRect(40, 736, 560, 5);
    lines(c, 320, 570, [['Хто прийняв: див. журнал зміни', 58, 802, INK]], 700);
    age(c, 640, 840, [[0.84, 0.86, 0.22], [0.1, 0.3, 0.16]]);
  });
}

/** Сторінка журналу зміни. */
export function journalTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#f0ead6';
    c.fillRect(0, 0, 640, 840);
    c.strokeStyle = 'rgb(70 110 150 / .35)';
    c.lineWidth = 2;
    c.beginPath();
    for (let y = 212; y < 840; y += 76) {
      c.moveTo(0, y);
      c.lineTo(640, y);
    }
    c.stroke();
    c.strokeStyle = 'rgb(194 47 92 / .6)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(92, 0);
    c.lineTo(92, 840);
    c.stroke();
    c.textAlign = 'center';
    lines(c, 344, 500, [['ЖУРНАЛ ЗМІНИ', 116, 126, INK]]);
    c.textAlign = 'left';
    c.fillStyle = PEN;
    c.font = `700 78px ${HAND}`;
    for (const [text, y] of [['Прийнято: пульт, 1 шт.', 270], ['Режими:', 350], ['1. сильно', 426], ['2. ніжно', 502], ['3. дуже ніжно', 578]] as const) c.fillText(text, 112, y, 510);
    // Обрано третій: обведено двічі, щоб уже точно.
    c.strokeStyle = ROSE;
    c.lineCap = 'round';
    c.lineWidth = 7;
    for (const [dx, dy, r] of [[0, 0, 0.02], [5, 3, -0.03]] as const) {
      c.beginPath();
      c.ellipse(306 + dx, 556 + dy, 236, 46, r, 0.3, Math.PI * 2 + 0.1);
      c.stroke();
    }
    c.fillStyle = ROSE;
    c.font = `800 66px ${DISPLAY}`;
    c.fillText('Стоїть на третьому пульті', 112, 706, 510);
    c.fillStyle = PEN;
    c.font = `700 70px ${HAND}`;
    c.fillText('Не перемикати!', 112, 794, 500);
    age(c, 640, 840, [[0.88, 0.14, 0.2], [0.2, 0.92, 0.2]]);
  });
}
