// Аркуші сюжету: що саме висить у минулому й на візитках агента. Малюється кодом.
import type * as THREE from 'three';
import { age, fingerprint, HAND, lines, sheet } from '../locations/papers';
import { drawBouquet, drawShot, type Shot } from './comic';
import { drawPortrait, HAIRS } from './portraits';
import { COMIC, COMIC_NOTES, COURSEWORK, CREAM_NOTE, DRAWER_NOTE, EXAMS, FINDS, PATH, TICKET, WALL_LOOKS, WALL_NOTE, withPraise } from './words';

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
    let y = written(c, TICKET.his, 48, 222, 630, 62) + 18;
    for (const row of TICKET.hers) y = written(c, row, 48, y, 630, 54, RED) + 6;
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

/** Обкладинка коміксу, який Д. малював у дорозі. */
function cover(): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#e9b95c';
    c.fillRect(0, 0, 720, 900);
    c.fillStyle = '#f4ead0';
    c.fillRect(34, 34, 652, 832);
    c.textAlign = 'center';
    lines(c, 360, 600, [['ЯК Я ЇХАВ ДО Б.', 104, 160, RED], ['Комікс. Усе насправді', 52, 226, INK]]);
    drawBouquet(c, 360, 540, 6);
    c.textAlign = 'left';
    written(c, COMIC_NOTES[0], 80, 716, 590, 56);
    age(c, 720, 900, [[0.88, 0.16, 0.2]]);
  });
}

/** Його кадри, що розсипались: лежать абияк, як і в загадці. */
function frames(): THREE.CanvasTexture {
  return sheet(720, 900, (c) => {
    c.fillStyle = '#d8c79c';
    c.fillRect(0, 0, 720, 900);
    const spots = [[30, 34, -0.04], [372, 26, 0.05], [24, 296, 0.05], [380, 306, -0.05], [196, 548, 0.03]] as const;
    COMIC.shown.forEach((shot, i) => {
      const [x, y, turn] = spots[i]!;
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillStyle = '#fbf5e6';
      c.fillRect(0, 0, 318, 258);
      drawShot(c, shot as Shot, 10, 10, 298);
      c.restore();
    });
    written(c, COMIC_NOTES[1], 60, 862, 620, 54);
    age(c, 720, 900, [[0.1, 0.72, 0.18]]);
  });
}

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

/** Останній кадр плівки: світлий порожній папір між перфорацією, підпис і лапа. Трохи пожований. */
function lastFrame(): THREE.CanvasTexture {
  return sheet(820, 960, (c) => {
    c.fillStyle = '#e9dcc0';
    c.fillRect(0, 0, 820, 960);
    c.fillStyle = '#2a211b';
    c.beginPath(); c.roundRect(50, 50, 720, 600, 10); c.fill();
    c.fillStyle = '#e9dcc0';
    for (let i = 0; i < 9; i += 1) for (const y of [68, 600]) { c.beginPath(); c.roundRect(76 + i * 77, y, 40, 30, 7); c.fill(); }
    const light = c.createLinearGradient(100, 120, 720, 580);
    light.addColorStop(0, '#fffaf0');
    light.addColorStop(1, '#f1dfbf');
    c.fillStyle = light;
    c.fillRect(100, 122, 620, 452);
    // Лавка на двох ледь проступає: місце є, облич нема.
    c.strokeStyle = 'rgb(150 116 74 / .26)';
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.beginPath();
    for (const y of [420, 448, 366]) { c.moveTo(230, y); c.lineTo(590, y); }
    for (const x of [262, 558]) { c.moveTo(x, 350); c.lineTo(x, 520); }
    c.stroke();
    // Сліди зубів у кутку.
    c.fillStyle = '#e9dcc0';
    for (const [x, y, r] of [[764, 56, 30], [724, 44, 18], [776, 100, 20]] as const) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    written(c, 'Останній кадр лишаємо тій, хто нас знайде.', 64, 742, 700, 78);
    written(c, 'Д. і Б.', 64, 906, 400, 78);
    c.save();
    c.translate(690, 872);
    c.rotate(-0.3);
    c.fillStyle = '#8a5a30';
    c.beginPath();
    c.ellipse(0, 12, 42, 34, 0, 0, Math.PI * 2);
    for (const [x, y] of [[-48, -20], [-18, -46], [18, -46], [48, -20]] as const) { c.moveTo(x + 14, y); c.ellipse(x, y, 14, 20, x / 160, 0, Math.PI * 2); }
    c.fill();
    c.restore();
    age(c, 820, 960, [[0.1, 0.94, 0.12]]);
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
  const paper = drawn(id, praise);
  if (id in FINDS) paw((paper.image as HTMLCanvasElement).getContext('2d')!, id);
  return paper;
}

/** На кожному сліді в куточку відбиток лапи. Провідниця про нього мовчить: розгадка лежить на видноті від першого паперу. */
function paw(c: CanvasRenderingContext2D, id: string): void {
  // На лісовій записці правий куток уже зайнятий рудою долонею.
  const { width, height } = c.canvas, right = id.length % 2 === 0 && id !== 'lis-note';
  c.save();
  c.resetTransform();
  c.translate(width * (right ? 0.91 : 0.09), height * 0.945);
  c.rotate(right ? -0.35 : 0.3);
  c.scale(width / 820, width / 820);
  c.globalAlpha = 0.42;
  c.fillStyle = '#5a3d22';
  c.beginPath();
  c.ellipse(0, 10, 21, 17, 0, 0, Math.PI * 2);
  for (const [x, y, turn] of [[-24, -9, -0.4], [-9, -23, -0.1], [9, -23, 0.1], [24, -9, 0.4]] as const) { c.moveTo(x + 7, y); c.ellipse(x, y, 7.5, 10.5, turn, 0, Math.PI * 2); }
  c.fill();
  c.restore();
}

function drawn(id: string, praise: string): THREE.CanvasTexture {
  switch (id) {
    case 'dyt-portraits': return portraits(praise);
    case 'lis-note': return lined(CREAM_NOTE, true);
    case 'pri-path': return parkPlan();
    case 'kva-note': return lined(DRAWER_NOTE, false);
    case 'laz-ticket': return ticket();
    case 'kiv-exams': return exams();
    case 'shc-folder': return folder();
    case 'noh-half': return cover();
    case 'rea-half': return frames();
    case 'lab-wall': return wall();
    case 'fin-ticket': return wheelTicket();
    case 'agent-badge': return badge();
    case 'lab-last': return lastFrame();
    default: return agentCard();
  }
}
