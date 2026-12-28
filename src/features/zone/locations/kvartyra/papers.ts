// Папери справи про рецепт: оголошення курсів краси, рецепт на кухні й
// етикетки на трюмо. Усе малюється кодом; товарні знаки не відтворюються.
import * as THREE from 'three';
import { age, HAND, lines, sheet } from '../papers';

const INK = '#2a2320';
const ROSE = '#b8324a';
const GREEN = '#3f7a3c';
const PEN = '#1d3f8c';

/** Кружальце огірка: шкірка, м'якуш, насіння. */
function slice(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (const [share, color] of [[1, '#2f6a2c'], [0.88, '#bfe08a'], [0.5, '#dcefb0']] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r * share, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#f3f3cf';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    c.beginPath();
    c.ellipse(x + Math.cos(a) * r * 0.34, y + Math.sin(a) * r * 0.34, r * 0.13, r * 0.06, a, 0, Math.PI * 2);
    c.fill();
  }
}

/** Оголошення: обличчя з кружальцями на очах — урок перший. */
export function noticeTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#f1e3cd';
    c.fillRect(0, 0, 640, 840);
    // Рушник на голові, обличчя в масці, усмішка: більше для плаката й не треба.
    c.fillStyle = ROSE;
    c.beginPath();
    c.ellipse(320, 170, 176, 134, 0, Math.PI, 0);
    c.quadraticCurveTo(520, 250, 440, 280);
    c.lineTo(200, 280);
    c.quadraticCurveTo(120, 250, 144, 170);
    c.fill();
    c.fillStyle = '#e9b48f';
    c.fillRect(276, 330, 88, 70);
    c.fillStyle = '#dff0e2';
    c.beginPath();
    c.ellipse(320, 246, 128, 142, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = ROSE;
    c.beginPath();
    c.ellipse(320, 132, 138, 46, 0, 0, Math.PI * 2);
    c.fill();
    slice(c, 266, 226, 42);
    slice(c, 374, 226, 42);
    c.strokeStyle = ROSE;
    c.lineWidth = 12;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(320, 286, 46, 0.22 * Math.PI, 0.78 * Math.PI);
    c.stroke();
    c.textAlign = 'center';
    lines(c, 320, 580, [['КУРСИ КРАСИ', 150, 510, ROSE], ['ПОКАЗОВА КВАРТИРА', 84, 592, INK]]);
    c.fillStyle = GREEN;
    c.fillRect(28, 616, 584, 92);
    lines(c, 320, 550, [['УРОК ПЕРШИЙ: МАСКА', 74, 688, '#f6f0dc']], 750);
    lines(c, 320, 580, [['МАТЕРІАЛИ НА КУХНІ', 74, 784, INK]], 750);
    age(c, 640, 840, [[0.9, 0.1, 0.22], [0.1, 0.86, 0.26]]);
  });
}

/** Рецепт від руки на картці в клітинку. */
export function recipeTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#eee9d6';
    c.fillRect(0, 0, 640, 840);
    c.strokeStyle = 'rgb(90 130 160 / .22)';
    c.lineWidth = 2;
    for (let i = 32; i < 840; i += 32) {
      c.beginPath();
      c.moveTo(0, i);
      c.lineTo(640, i);
      c.moveTo(i, 0);
      c.lineTo(i, 840);
      c.stroke();
    }
    c.textAlign = 'center';
    lines(c, 320, 580, [['РЕЦЕПТ КРАСИ', 138, 136, ROSE]]);
    slice(c, 214, 262, 82);
    slice(c, 426, 262, 82);
    c.fillStyle = PEN;
    c.font = `600 80px ${HAND}`;
    c.fillText('Огірок, 1 шт.', 320, 434, 560);
    c.fillText('Два кружальця — на очі,', 320, 520, 580);
    c.fillText('решта — в салат.', 320, 598, 560);
    c.fillStyle = GREEN;
    c.fillRect(40, 632, 560, 6);
    c.fillStyle = PEN;
    c.fillText('Крем — на трюмо', 320, 716, 560);
    c.fillText('в спальні.', 320, 792, 560);
    age(c, 640, 840, [[0.84, 0.9, 0.2], [0.08, 0.3, 0.16]]);
  });
}

/** Етикетка флакона чи банки: назва в рамці. */
export function label(text: string, ground: string, ink: string): THREE.CanvasTexture {
  return sheet(256, 128, (c) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, 256, 128);
    c.strokeStyle = ink;
    c.lineWidth = 6;
    c.strokeRect(9, 9, 238, 110);
    c.textAlign = 'center';
    lines(c, 128, 212, [[text, 78, 90, ink]]);
  });
}
