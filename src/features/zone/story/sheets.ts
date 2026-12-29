// Аркуші сюжету: що саме висить у минулому й на візитках агента. Малюється кодом.
import type * as THREE from 'three';
import { age, fingerprint, HAND, lines, sheet } from '../locations/papers';
import { drawPortrait, HAIRS } from './portraits';
import { CREAM_NOTE, DRAWER_NOTE, EXAMS, PATH, TICKET, withPraise } from './words';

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
    HAIRS.forEach((hair, i) => {
      const x = i % 2 ? 430 : 70, y = i < 2 ? 130 : 556;
      c.fillStyle = '#fbf6ea';
      c.fillRect(x - 8, y - 8, 316, 336);
      drawPortrait(c, hair, x, y, 256);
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

function lined(text: string, print: boolean): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#f2ead2';
    c.fillRect(0, 0, 720, 900);
    c.strokeStyle = 'rgb(70 110 150 / .28)';
    c.lineWidth = 2;
    for (let y = 90; y < 900; y += 66) { c.beginPath(); c.moveTo(0, y); c.lineTo(720, y); c.stroke(); }
    written(c, text, 48, 96, 630, 67);
    if (print) fingerprint(c, 600, 806, 58, 'rgb(194 119 55)', 'rgb(148 79 31)');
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
    EXAMS.forEach((note, i) => {
      const y = 186 + i * 56;
      lines(c, 40, 60, [[`${i + 1}.`, 48, y, INK]], 700);
      c.fillStyle = PEN;
      c.font = `600 48px ${HAND}`;
      c.fillText(note, 108, y, 500);
      c.fillStyle = 'rgb(60 44 24 / .3)';
      c.fillRect(30, y + 15, 720, 2);
    });
    for (const [text, x, y, turn] of [['Ну?', 632, 330, -0.2], ['Ну???', 588, 700, -0.14]] as const) {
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
    c.fillText('Їздить краще, ніж складає. Б.', 60, 992, 660);
    age(c, 780, 1020, [[0.9, 0.9, 0.22], [0.06, 0.3, 0.18]]);
  });
}

/** План парку: ліхтарі, дерева й перші кроки олівцем. */
function parkPlan(): THREE.CanvasTexture {
  return sheet(800, 1000, (c) => {
    c.fillStyle = '#e6ecd2';
    c.fillRect(0, 0, 800, 1000);
    c.textAlign = 'center';
    lines(c, 400, 720, [['ПЛАН ПАРКУ', 96, 100, '#2c5f4a']]);
    const cell = 112, left = 64, top = 136;
    const middle = (at: number) => [left + (at % PATH.width + 0.5) * cell, top + (Math.floor(at / PATH.width) + 0.5) * cell] as const;
    for (let at = 0; at < PATH.width * PATH.height; at += 1) {
      const [x, y] = middle(at), tree = PATH.trees.includes(at);
      c.fillStyle = tree ? '#6f9a54' : '#d9a53c';
      c.beginPath();
      c.arc(x, y, tree ? 44 : 13, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = PEN;
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    const [x0, y0] = middle(PATH.from);
    c.moveTo(x0, y0);
    for (const at of [25, 24]) c.lineTo(...middle(at));
    c.stroke();
    const [x, y] = middle(PATH.to);
    c.strokeStyle = RED;
    c.beginPath();
    c.arc(x, y, 42, 0, Math.PI * 2);
    for (let i = 0; i < 4; i += 1) {
      const turn = (i * Math.PI) / 4;
      c.moveTo(x - Math.cos(turn) * 42, y - Math.sin(turn) * 42);
      c.lineTo(x + Math.cos(turn) * 42, y + Math.sin(turn) * 42);
    }
    c.stroke();
    c.textAlign = 'left';
    written(c, 'Понесу повз кожен ліхтар. Хай усі бачать, кому. Д.', 64, 872, 690, 66);
    age(c, 800, 1000, [[0.9, 0.86, 0.24], [0.08, 0.12, 0.16]]);
  });
}

function ticket(): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#f0e3c4';
    c.fillRect(0, 0, 720, 900);
    c.fillStyle = '#33506e';
    c.fillRect(0, 0, 720, 150);
    c.textAlign = 'center';
    lines(c, 360, 640, [['АВТОБУС. ОДИН КВИТОК', 104, 112, '#f3ecd8']]);
    c.textAlign = 'left';
    let y = 236;
    for (const [i, row] of TICKET.entries()) y = written(c, row, 48, y, 630, 60, i === 0 ? RED : PEN) + 22;
    written(c, 'Д.', 600, 852, 100, 84);
    age(c, 720, 900, [[0.2, 0.88, 0.22], [0.86, 0.3, 0.2]]);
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
    case 'lis-note': return lined(CREAM_NOTE, true);
    case 'pri-path': return parkPlan();
    case 'kva-note': return lined(DRAWER_NOTE, false);
    case 'laz-ticket': return ticket();
    case 'kiv-exams': return exams();
    default: return agentCard();
  }
}
