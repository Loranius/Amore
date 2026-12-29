// Аркуші сюжету: що саме висить у минулому й на візитках агента. Малюється кодом.
import type * as THREE from 'three';
import { age, fingerprint, HAND, lines, sheet } from '../locations/papers';
import { drawPortrait, HAIRS } from './portraits';
import { COURSEWORK, CREAM_NOTE, DRAWER_NOTE, EXAMS, PATH, ROUTE, ROUTE_NOTES, TICKET, WALL_LOOKS, WALL_NOTE, withPraise } from './words';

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

function folder(): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#c9a875';
    c.fillRect(0, 0, 720, 900);
    c.fillStyle = 'rgb(70 40 10 / .16)';
    c.fillRect(0, 0, 40, 900);
    c.fillStyle = '#f2ead2';
    c.fillRect(84, 54, 592, 214);
    c.textAlign = 'center';
    lines(c, 380, 560, [[COURSEWORK.title, 74, 134, INK], [COURSEWORK.subject, 66, 216, INK]]);
    c.textAlign = 'left';
    const below = written(c, COURSEWORK.hers, 84, 344, 592, 58, RED);
    written(c, COURSEWORK.his, 84, below + 20, 592, 58);
    age(c, 720, 900, [[0.86, 0.9, 0.24], [0.2, 0.7, 0.14]]);
  });
}

/** Половинка розкладу: дві пересадки, починаючи з `from`; край, де розірвано, — зубцями. */
function half(from: 0 | 2): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#efe6cc';
    c.fillRect(0, 0, 720, 900);
    c.fillStyle = '#33506e';
    c.fillRect(0, from ? 60 : 0, 720, 122);
    c.textAlign = 'center';
    lines(c, 360, 660, [[from ? 'РОЗКЛАД. ДАЛІ' : 'РОЗКЛАД. ДОРОГА ДО Б.', 84, from ? 148 : 90, '#f3ecd8']]);
    c.textAlign = 'left';
    ROUTE.legs.slice(from, from + 2).forEach(({ name, minutes, times }, i) => {
      const y = (from ? 252 : 200) + i * 204;
      lines(c, 48, 440, [[name, 58, y, INK]], 700);
      c.textAlign = 'right';
      lines(c, 672, 170, [[minutes === 120 ? '2 год' : `${minutes} хв`, 54, y, '#5b6673']]);
      c.textAlign = 'left';
      times.forEach((time, at) => lines(c, 48 + at * 160, 150, [[time, 60, y + 76, INK]]));
      c.fillStyle = 'rgb(60 44 24 / .3)';
      c.fillRect(48, y + 104, 624, 2);
    });
    written(c, ROUTE_NOTES[from ? 1 : 0], 48, from ? 690 : 650, 624, from ? 56 : 62);
    // Рваний край: на другій половинці зверху, на першій знизу.
    c.fillStyle = '#8f7a52';
    c.beginPath();
    const edge = from ? 0 : 900, deep = from ? 1 : -1;
    c.moveTo(0, edge);
    for (let i = 0; i <= 18; i += 1) c.lineTo(i * 40, edge + deep * (i % 2 ? 40 : 12 + (i % 3) * 8));
    c.lineTo(720, edge);
    c.closePath();
    c.fill();
    age(c, 720, 900, [[0.9, 0.5, 0.22]]);
  });
}

/** Стіна в ательє: три в ряд, як і в загадці. */
function wall(): THREE.CanvasTexture {
  return sheet(880, 1100, (c) => {
    c.fillStyle = '#e6d9b8';
    c.fillRect(0, 0, 880, 1100);
    WALL_LOOKS.forEach((look, i) => {
      const x = 74 + (i % 3) * 262, y = 34 + Math.floor(i / 3) * 228;
      c.fillStyle = '#fbf6ea';
      c.fillRect(x, y, 208, 216);
      c.save();
      c.beginPath();
      c.rect(x + 8, y + 8, 192, 200);
      c.clip();
      drawPortrait(c, look.hair, x + 8, y + 4, 192, look);
      c.restore();
    });
    written(c, WALL_NOTE, 74, 984, 740, 48);
    age(c, 880, 1100, [[0.92, 0.06, 0.2], [0.06, 0.94, 0.18]]);
  });
}

/** Квиток, якого вони так і не купили. */
function wheelTicket(): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#f3e3b8';
    c.fillRect(0, 0, 720, 900);
    c.strokeStyle = RED;
    c.lineWidth = 8;
    c.strokeRect(34, 34, 652, 832);
    c.textAlign = 'center';
    lines(c, 360, 580, [['КОЛЕСО ОГЛЯДУ', 104, 146, RED]]);
    const x = 360, y = 390, r = 180;
    c.lineWidth = 7;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.moveTo(x - 110, y + 250); c.lineTo(x, y); c.lineTo(x + 110, y + 250);
    for (let i = 0; i < 6; i += 1) {
      const turn = (i * Math.PI) / 6;
      c.moveTo(x - Math.cos(turn) * r, y - Math.sin(turn) * r);
      c.lineTo(x + Math.cos(turn) * r, y + Math.sin(turn) * r);
    }
    c.stroke();
    for (let i = 0; i < 12; i += 1) {
      const turn = (i * Math.PI) / 6;
      c.fillStyle = i === 9 ? RED : '#d9a53c';
      c.beginPath();
      c.arc(x + Math.cos(turn) * r, y + Math.sin(turn) * r, i === 9 ? 30 : 20, 0, Math.PI * 2);
      c.fill();
    }
    lines(c, 360, 580, [['На двох', 96, 736, INK], ['Дійсний завжди', 72, 820, PEN]]);
    age(c, 720, 900, [[0.9, 0.92, 0.18]]);
  });
}

/** Бейдж за всі візитки: підпис агента, лапа провідниці й молот, який таки зрушив. */
function badge(): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#fbfaf4';
    c.fillRect(0, 0, 720, 900);
    c.fillStyle = '#1b2430';
    c.fillRect(0, 0, 720, 250);
    c.fillStyle = '#d8d2c2';
    c.beginPath(); c.roundRect(290, 34, 140, 26, 13); c.fill();
    c.textAlign = 'center';
    lines(c, 360, 640, [['СЛІДЧА ЗОНИ', 132, 196, '#f0b454'], ['Допуск: усюди', 84, 356, INK], ['Візиток знайдено: усі', 56, 432, '#5b6673']]);
    // Молот: важкий прямокутник і коротке руків'я.
    c.save();
    c.translate(200, 560);
    c.rotate(-0.42);
    c.fillStyle = '#7b5a36'; c.fillRect(-13, 20, 26, 150);
    c.fillStyle = '#7d8790'; c.fillRect(-88, -62, 176, 92);
    c.fillStyle = '#aab3ba'; c.fillRect(-88, -62, 176, 22);
    c.fillStyle = '#4f585f'; c.fillRect(-88, -62, 14, 92); c.fillRect(74, -62, 14, 92);
    c.restore();
    c.fillStyle = '#c27737';
    c.beginPath(); c.ellipse(520, 628, 54, 44, 0, 0, Math.PI * 2); c.fill();
    for (const [dx, dy] of [[-62, -46], [-24, -82], [24, -82], [62, -46]] as const) { c.beginPath(); c.ellipse(520 + dx, 628 + dy, 18, 25, dx / 160, 0, Math.PI * 2); c.fill(); }
    c.textAlign = 'left';
    written(c, 'Молот підняла. Засвідчую. Агент К.', 60, 806, 620, 62);
    age(c, 720, 900, [[0.94, 0.94, 0.1]]);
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
    case 'shc-folder': return folder();
    case 'noh-half': return half(0);
    case 'rea-half': return half(2);
    case 'lab-wall': return wall();
    case 'fin-ticket': return wheelTicket();
    case 'agent-badge': return badge();
    default: return agentCard();
  }
}
