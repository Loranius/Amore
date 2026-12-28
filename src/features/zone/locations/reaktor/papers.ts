// Папери справи про парфум: журнал проб повітря на пробовідбірнику, паспорт
// аромату на стенді й напис на флаконі. Усе малюється кодом; марку вигадано.
import * as THREE from 'three';
import { age, DISPLAY, HAND, lines, sheet } from '../papers';

const INK = '#20262b';
const RED = '#c2281f';
const PEN = '#1d3f8c';
const PAPER = '#f1ebd8';

/** Флакон: блок зі сходинкою й смугастою трубою. */
function flacon(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.lineWidth = 5;
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  for (let i = 0; i < 6; i += 1) {
    c.fillStyle = i % 2 === 0 ? RED : '#fbf6ea';
    c.fillRect(16, -150 + i * 17, 26, 17);
  }
  c.strokeRect(16, -150, 26, 102);
  c.fillStyle = '#f0a25e';
  c.fillRect(-46, -48, 118, 34);
  c.strokeRect(-46, -48, 118, 34);
  c.fillStyle = '#f7bd83';
  c.fillRect(-88, -14, 176, 92);
  c.strokeRect(-88, -14, 176, 92);
  c.fillStyle = '#fbf6ea';
  c.fillRect(-56, 12, 112, 40);
  c.strokeRect(-56, 12, 112, 40);
  c.restore();
}

/** Журнал проб повітря: замість цифр — ноти. */
export function logTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = PAPER;
    c.fillRect(0, 0, 640, 840);
    c.fillStyle = INK;
    c.fillRect(0, 0, 640, 128);
    c.textAlign = 'center';
    lines(c, 320, 590, [['ПРОБИ ПОВІТРЯ', 118, 104, PAPER]]);
    c.strokeStyle = 'rgb(32 38 43 / .35)';
    c.lineWidth = 3;
    for (let i = 0; i < 5; i += 1) {
      c.beginPath();
      c.moveTo(40, 254 + i * 84);
      c.lineTo(600, 254 + i * 84);
      c.stroke();
    }
    c.font = `700 76px ${HAND}`;
    for (const [i, [hour, note]] of ([['10:00', 'озон'], ['12:00', 'бергамот'], ['14:00', 'півонія'], ['16:00', 'кедр'], ['18:00', 'теплий метал']] as const).entries()) {
      c.textAlign = 'left';
      c.fillStyle = INK;
      c.fillText(hour, 48, 234 + i * 84);
      c.fillStyle = PEN;
      c.fillText(note, 232, 234 + i * 84, 370);
    }
    c.textAlign = 'center';
    lines(c, 320, 570, [['Висновок: це парфум', 78, 682, RED], ['Паспорт — на стенді', 78, 772, INK]], 800);
    age(c, 640, 840, [[0.86, 0.9, 0.2], [0.1, 0.4, 0.14]]);
  });
}

/** Паспорт аромату на стенді. */
export function passportTexture(): THREE.CanvasTexture {
  return sheet(1024, 800, (c) => {
    c.fillStyle = '#f4efdf';
    c.fillRect(0, 0, 1024, 800);
    c.strokeStyle = INK;
    c.lineWidth = 7;
    c.strokeRect(24, 24, 976, 752);
    c.textAlign = 'center';
    lines(c, 512, 900, [['ПАСПОРТ АРОМАТУ', 122, 140, INK], ['«ЧЕТВЕРТИЙ ЕНЕРГОБЛОК»', 112, 248, RED]]);
    flacon(c, 210, 500, 1.36);
    c.textAlign = 'left';
    for (const [row, [name, notes]] of ([['Верх', 'озон, бергамот'], ['Серце', 'півонія'], ['База', 'кедр, метал']] as const).entries()) {
      const y = 372 + row * 92;
      c.fillStyle = INK;
      c.font = `800 76px ${DISPLAY}`;
      c.fillText(name, 400, y, 150);
      c.fillStyle = PEN;
      c.font = `700 80px ${HAND}`;
      c.fillText(notes, 566, y, 410);
    }
    c.textAlign = 'center';
    c.fillStyle = INK;
    c.fillRect(64, 622, 896, 5);
    lines(c, 512, 900, [['Зразок — на столі біля жовтої опори', 82, 720, INK]], 800);
    age(c, 1024, 800, [[0.92, 0.14, 0.16], [0.08, 0.88, 0.16]]);
  });
}

/** Напис на флаконі. */
export function labelTexture(): THREE.CanvasTexture {
  return sheet(512, 192, (c) => {
    c.fillStyle = '#fbf6ea';
    c.fillRect(0, 0, 512, 192);
    c.strokeStyle = '#b98a2e';
    c.lineWidth = 8;
    c.strokeRect(9, 9, 494, 174);
    c.textAlign = 'center';
    lines(c, 256, 464, [['ЧЕТВЕРТИЙ', 84, 88, RED], ['ЕНЕРГОБЛОК', 84, 164, INK]]);
  });
}
