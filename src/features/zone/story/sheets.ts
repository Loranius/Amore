// Аркуші сюжету: що саме висить у минулому й на візитках агента. Малюється кодом.
import type * as THREE from 'three';
import { age, fingerprint, HAND, lines, sheet } from '../locations/papers';
import { drawPortrait } from './portraits';
import { blend, answerOf } from './rules';
import { CREAM, CREAM_NOTE, EXAMS, PORTRAITS, withPraise } from './words';

const INK = '#26221d', PEN = '#1d3f8c', RED = '#a8323a';

/** Рядки від руки з переносом за шириною. Повертає, де закінчив. */
function written(c: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, ink = PEN): number {
  c.fillStyle = ink;
  c.font = `600 ${size}px ${HAND}`;
  let row = '';
  for (const word of text.split(' ')) {
    const longer = row ? `${row} ${word}` : word;
    if (row && c.measureText(longer).width > width) {
      c.fillText(row, x, y);
      y += size * 0.98;
      row = word;
    } else row = longer;
  }
  c.fillText(row, x, y);
  return y + size;
}

function portraits(praise: string): THREE.CanvasTexture {
  return sheet(800, 1000, (c) => {
    c.fillStyle = '#efe3c6';
    c.fillRect(0, 0, 800, 1000);
    c.textAlign = 'center';
    lines(c, 400, 720, [['ФОТОКЛУБ. ПОРТРЕТ МІСЯЦЯ', 92, 96, RED]]);
    PORTRAITS.start.forEach((hair, i) => {
      const x = i % 2 ? 430 : 70, y = i < 2 ? 130 : 556;
      c.fillStyle = '#fbf6ea';
      c.fillRect(x - 8, y - 8, 316, 336);
      drawPortrait(c, hair as 'braid', x, y, 256);
      c.fillStyle = '#fbf6ea';
      c.fillRect(x - 8, y + 320, 316, 78);
      c.textAlign = 'left';
      c.fillStyle = PEN;
      c.font = `600 44px ${HAND}`;
      c.fillText(withPraise('{praise} Д.', praise), x + 4, y + 366, 292);
    });
    age(c, 800, 1000, [[0.1, 0.9, 0.24], [0.9, 0.08, 0.2]]);
  });
}

function creamNote(): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#f2ead2';
    c.fillRect(0, 0, 720, 900);
    c.strokeStyle = 'rgb(70 110 150 / .28)';
    c.lineWidth = 2;
    for (let y = 90; y < 900; y += 66) { c.beginPath(); c.moveTo(0, y); c.lineTo(720, y); c.stroke(); }
    written(c, CREAM_NOTE, 48, 96, 630, 67);
    const [r, g, b] = blend(CREAM, answerOf(CREAM))!;
    fingerprint(c, 566, 770, 66, `rgb(${r} ${g} ${b})`, `rgb(${r - 46} ${g - 40} ${b - 24})`);
    age(c, 720, 900, [[0.14, 0.86, 0.26]]);
  });
}

function exams(): THREE.CanvasTexture {
  return sheet(816, 1020, (c) => {
    c.scale(816 / 780, 1);
    c.fillStyle = '#ece4cd';
    c.fillRect(0, 0, 780, 1020);
    c.fillStyle = '#2c5f4a';
    c.fillRect(0, 0, 780, 132);
    c.textAlign = 'center';
    lines(c, 390, 720, [['АВТОШКОЛА. УЧЕНЬ Д.', 112, 104, '#f3ecd8']]);
    c.textAlign = 'left';
    EXAMS.forEach(({ month, note }, i) => {
      const y = 214 + i * 96;
      lines(c, 40, 210, [[month, 62, y, INK]], 700);
      c.fillStyle = PEN;
      c.font = `600 60px ${HAND}`;
      c.fillText(note, 262, y, 380);
      c.fillStyle = 'rgb(60 44 24 / .3)';
      c.fillRect(30, y + 26, 720, 2);
    });
    for (const [text, x, y, turn] of [['Ну?', 652, 330, -0.2], ['Ну???', 612, 620, -0.14]] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillStyle = RED;
      c.font = `700 74px ${HAND}`;
      c.fillText(text, 0, 0);
      c.restore();
    }
    c.fillStyle = RED;
    c.font = `600 58px ${HAND}`;
    c.fillText('Їздить краще, ніж складає. Б.', 60, 978, 660);
    age(c, 780, 1020, [[0.9, 0.9, 0.22], [0.06, 0.3, 0.18]]);
  });
}

/** Візитка: темний костюм, краватка й більше нічого. */
function agentCard(): THREE.CanvasTexture {
  return sheet(480, 304, (c) => {
    c.fillStyle = '#fbfaf4';
    c.fillRect(0, 0, 480, 304);
    c.fillStyle = '#1b2430';
    c.fillRect(0, 0, 178, 304);
    c.fillStyle = '#fbfaf4';
    c.beginPath(); c.moveTo(52, 0); c.lineTo(126, 0); c.lineTo(89, 178); c.closePath(); c.fill();
    c.fillStyle = '#33506e';
    c.beginPath(); c.moveTo(78, 0); c.lineTo(100, 0); c.lineTo(94, 26); c.lineTo(106, 128); c.lineTo(89, 158); c.lineTo(72, 128); c.lineTo(84, 26); c.closePath(); c.fill();
    c.textAlign = 'left';
    lines(c, 206, 250, [['АГЕНТ К.', 104, 134, '#1b2430'], ['Спостерігаю', 62, 214, '#5b6673']]);
  });
}

/** Аркуш слідом за кадром: з десятка кроків слів не розібрати, а на папері — все. */
export const closeUp = (id: string, praise: string): string =>
  (drawFind(id, praise).image as HTMLCanvasElement).toDataURL('image/jpeg', 0.9);

export function drawFind(id: string, praise: string): THREE.CanvasTexture {
  switch (id) {
    case 'dyt-portraits': return portraits(praise);
    case 'lis-note': return creamNote();
    case 'kiv-exams': return exams();
    default: return agentCard();
  }
}
