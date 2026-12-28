// Папери справи про крем: картка клієнта на першій колоні, рецепт на другій і
// напис на самій баночці. Усе малюється кодом; марки вигадано.
import * as THREE from 'three';
import { age, DISPLAY, HAND, lines, sheet } from '../papers';

const INK = '#22282e';
const ROSE = '#c22f5c';
const PEN = '#1d3f8c';

/** Слоняча ніжка з трьома нігтиками: знак кабінету й портрет клієнта. */
function ankle(c: CanvasRenderingContext2D, x: number, y: number, s: number, polished: boolean): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineWidth = 7;
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.fillStyle = '#b9b2bd';
  c.beginPath();
  c.moveTo(-62, -100);
  c.bezierCurveTo(-52, -30, -70, 10, -92, 66);
  c.bezierCurveTo(-102, 104, 102, 104, 92, 66);
  c.bezierCurveTo(70, 10, 52, -30, 62, -100);
  c.closePath();
  c.fill();
  c.stroke();
  c.lineWidth = 5;
  for (const at of [-62, -30, 2]) {
    c.beginPath();
    c.moveTo(-40, at);
    c.quadraticCurveTo(0, at + 16, 40, at);
    c.stroke();
  }
  for (const [at, wide] of [[-52, 19], [0, 23], [52, 19]] as const) {
    c.fillStyle = polished ? ROSE : '#e6dfd0';
    c.beginPath();
    c.ellipse(at, 68, wide, 20, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.restore();
}

/** Картка клієнта на першій колоні. */
export function cardTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#efe7d0';
    c.fillRect(0, 0, 640, 840);
    c.fillStyle = ROSE;
    c.fillRect(0, 0, 640, 128);
    c.textAlign = 'center';
    lines(c, 320, 580, [['КАРТКА КЛІЄНТА', 112, 102, '#fbf3e0']]);
    lines(c, 320, 580, [['Кабінет педикюру «Легка хода»', 60, 190, INK]], 720);
    ankle(c, 320, 330, 1.12, false);
    c.textAlign = 'left';
    c.fillStyle = PEN;
    c.font = `700 72px ${HAND}`;
    for (const [text, y] of [['Клієнт: нога, 1 шт.', 526], ['Розмір: слоновий', 602], ['Шкіра: як кора', 678]] as const) c.fillText(text, 56, y, 530);
    c.textAlign = 'center';
    lines(c, 320, 570, [['Рецепт — на другій колоні', 70, 790, ROSE]], 780);
    age(c, 640, 840, [[0.86, 0.82, 0.22], [0.12, 0.26, 0.16]]);
  });
}

/** Рецепт на другій колоні. */
export function recipeTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#f0ead6';
    c.fillRect(0, 0, 640, 840);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.strokeRect(24, 24, 592, 792);
    c.textAlign = 'center';
    lines(c, 320, 560, [['РЕЦЕПТ', 132, 146, INK]]);
    lines(c, 320, 560, [['Крем для ніг', 72, 226, INK], ['«СЛОНОВА НІЖКА»', 96, 318, ROSE]], 800);
    c.textAlign = 'left';
    c.fillStyle = PEN;
    c.font = `700 72px ${HAND}`;
    for (const [text, y] of [['1. Мастити щедро', 416], ['2. Чекати', 492], ['3. Лак — рожевий', 568]] as const) c.fillText(text, 64, y, 520);
    c.textAlign = 'center';
    c.fillStyle = INK;
    c.fillRect(64, 606, 512, 5);
    lines(c, 320, 540, [['Стоїть на ящику', 80, 692, INK], ['біля самої «ноги»', 80, 772, INK]], 780);
    age(c, 640, 840, [[0.88, 0.12, 0.2], [0.16, 0.9, 0.2]]);
  });
}

/** Напис на баночці. */
export function jarTexture(): THREE.CanvasTexture {
  return sheet(384, 192, (c) => {
    c.fillStyle = '#fbf3e0';
    c.fillRect(0, 0, 384, 192);
    c.strokeStyle = ROSE;
    c.lineWidth = 8;
    c.strokeRect(9, 9, 366, 174);
    c.textAlign = 'center';
    c.fillStyle = ROSE;
    c.font = `800 82px ${DISPLAY}`;
    c.fillText('СЛОНОВА', 192, 86, 336);
    c.fillText('НІЖКА', 192, 160, 336);
  });
}
