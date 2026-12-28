// Папери справи про маску: правила басейну, картка косметолога й етикетка на
// банці. Усе малюється кодом; марку вигадано.
import * as THREE from 'three';
import { age, HAND, lines, sheet } from '../papers';

export { label } from '../kvartyra/papers';

const INK = '#1f2c33';
const SEA = '#0f6f8c';
const SKY = '#8fd3de';
const PEN = '#1d3f8c';

/** Хвилі внизу аркуша. */
function waves(c: CanvasRenderingContext2D, y: number, rows: number): void {
  c.lineCap = 'round';
  c.lineWidth = 9;
  for (let row = 0; row < rows; row += 1) {
    c.strokeStyle = row % 2 ? SKY : SEA;
    c.beginPath();
    for (let x = 30; x <= 610; x += 10) {
      const at = y + row * 24 + Math.sin(x / 26 + row * 1.4) * 8;
      if (x === 30) c.moveTo(x, at);
      else c.lineTo(x, at);
    }
    c.stroke();
  }
}

/** Плавчиня в шапочці й масці: з води видно лише обличчя. */
function swimmer(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.fillStyle = SKY;
  c.beginPath();
  c.ellipse(x, y, r * 0.86, r, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#c8364b';
  c.beginPath();
  c.ellipse(x, y - r * 0.2, r * 0.95, r * 0.98, 0, Math.PI * 1.04, Math.PI * 1.96);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = r * 0.07;
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.fillStyle = '#e9b48f';
    c.beginPath();
    c.ellipse(x + side * r * 0.34, y + r * 0.06, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(x + side * r * 0.34, y + r * 0.02, r * 0.12, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }
  c.strokeStyle = '#c8364b';
  c.beginPath();
  c.arc(x, y + r * 0.32, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
  c.stroke();
}

/** Правила під годинником. */
export function rulesTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#e8f0ea';
    c.fillRect(0, 0, 640, 840);
    c.fillStyle = SEA;
    c.fillRect(0, 0, 640, 132);
    c.textAlign = 'center';
    lines(c, 320, 590, [['ПРАВИЛА БАСЕЙНУ', 122, 108, '#f2f7f2']]);
    swimmer(c, 320, 268, 104);
    waves(c, 352, 2);
    lines(c, 320, 590, [['1. БЕЗ ШАПОЧКИ НЕ ЗАХОДИТИ', 72, 480, INK], ['2. БЕЗ МАСКИ ДЛЯ ОБЛИЧЧЯ', 72, 562, SEA], ['НЕ ПІРНАТИ', 98, 652, '#b8324a']], 750);
    c.fillStyle = SEA;
    c.fillRect(40, 688, 560, 5);
    lines(c, 320, 570, [['Маски: косметолог, під балконом', 60, 770, INK]], 700);
    age(c, 640, 840, [[0.86, 0.12, 0.2], [0.12, 0.82, 0.24]]);
  });
}

/** Картка косметолога на стіні коридору. */
export function cardTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#efe8d4';
    c.fillRect(0, 0, 640, 840);
    c.strokeStyle = SEA;
    c.lineWidth = 8;
    c.strokeRect(22, 22, 596, 796);
    c.textAlign = 'center';
    lines(c, 320, 540, [['КОСМЕТОЛОГ', 128, 144, SEA]]);
    c.fillStyle = SEA;
    c.fillRect(60, 170, 520, 5);
    c.fillStyle = PEN;
    c.font = `700 84px ${HAND}`;
    for (const [text, y] of [['Маска: лазурна глина.', 270], ['Тримати 15 хвилин', 368], ['або доки не засяє.', 446], ['Залишила на вишці,', 572], ['нижній майданчик.', 650]] as const) c.fillText(text, 320, y, 556);
    // Мазок самої глини: по ньому її й упізнають.
    c.strokeStyle = '#3fb9cf';
    c.lineCap = 'round';
    c.lineWidth = 34;
    c.beginPath();
    c.moveTo(150, 742);
    c.bezierCurveTo(250, 700, 330, 780, 480, 728);
    c.stroke();
    c.strokeStyle = 'rgb(255 255 255 / .35)';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(160, 734);
    c.bezierCurveTo(250, 694, 330, 772, 470, 722);
    c.stroke();
    age(c, 640, 840, [[0.12, 0.14, 0.22], [0.88, 0.62, 0.18]]);
  });
}
