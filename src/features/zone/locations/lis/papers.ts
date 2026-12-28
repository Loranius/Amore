// Написи Рудого лісу: справжні попереджувальні таблички, стара лісова й папери
// справи. Усе малюється кодом.
import * as THREE from 'three';
import { age, DISPLAY, HAND, sheet } from '../papers';

const RUST = '#8f3f16';
const COPPER = '#b85a1c';

/** Трафарет по фарбі: літери трохи нерівні за тоном, унизу потьоки іржі. */
function stencil(paint: string, ink: string, lines: readonly (readonly [text: string, size: number, y: number])[]): THREE.CanvasTexture {
  return sheet(768, 384, (c) => {
    c.fillStyle = paint;
    c.fillRect(0, 0, 768, 384);
    c.textAlign = 'center';
    c.fillStyle = ink;
    for (const [text, size, y] of lines) {
      c.font = `800 ${size}px ${DISPLAY}`;
      c.fillText(text, 384, y, 720);
    }
    // Трафарет тримається на перемичках: тонкі смужки фарби крізь літери.
    c.fillStyle = paint;
    for (const [, size, y] of lines) c.fillRect(0, y - size * 0.36, 768, 3);
    for (const [x, y, w, h] of [[36, 0, 9, 150], [118, 0, 5, 90], [402, 0, 6, 70], [655, 0, 10, 190], [728, 0, 6, 120], [250, 300, 8, 84]] as const) {
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, 'rgb(92 44 14 / .42)');
      g.addColorStop(1, 'rgb(92 44 14 / 0)');
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
    }
    c.strokeStyle = 'rgb(80 44 14 / .5)';
    c.lineWidth = 7;
    c.strokeRect(2, 2, 764, 380);
  });
}

export const orangeBoard = (): THREE.CanvasTexture =>
  stencil('#d9831f', '#1c1712', [['ПТЛРВ', 128, 116], ['РУДИЙ', 134, 238], ['ЛІС', 134, 360]]);

export const yellowBoard = (): THREE.CanvasTexture =>
  stencil('#e2b32c', '#a3271b', [['ПТЛРВ', 158, 162], ['РУДИЙ ЛІС', 176, 332]]);

/** Те саме місце, поки тут стояв бір. */
export function placard(): THREE.CanvasTexture {
  return sheet(768, 410, (c) => {
    c.fillStyle = '#5d3a1c';
    c.fillRect(0, 0, 768, 410);
    c.strokeStyle = 'rgb(38 22 8 / .55)';
    c.lineWidth = 4;
    for (const y of [103, 206, 309]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(768, y);
      c.stroke();
    }
    c.textAlign = 'center';
    c.fillStyle = '#f0dfae';
    c.font = `800 200px ${DISPLAY}`;
    c.fillText('БЕРЕЖІТЬ', 384, 192, 700);
    c.fillText('ЛІС', 384, 370);
    // Обабіч слова — дві сосни.
    for (const x of [130, 638]) {
      c.fillStyle = '#9fc07a';
      for (const [w, y] of [[46, 236], [64, 276], [82, 318]] as const) {
        c.beginPath();
        c.moveTo(x, y - 34);
        c.lineTo(x + w, y + 24);
        c.lineTo(x - w, y + 24);
        c.closePath();
        c.fill();
      }
      c.fillRect(x - 7, 340, 14, 34);
    }
  });
}

/** Відбиток пальця тим самим кремом. */
function fingerprint(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.35);
  c.fillStyle = 'rgb(200 96 24 / .34)';
  c.beginPath();
  c.ellipse(0, 0, r, r * 1.35, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgb(158 66 14 / .75)';
  c.lineWidth = r * 0.075;
  for (let i = 1; i < 7; i += 1) {
    c.beginPath();
    c.ellipse(0, r * 0.12, r * 0.14 * i, r * 0.19 * i, 0, 0.25 * (i % 2), Math.PI * (1.72 + 0.04 * i));
    c.stroke();
  }
  c.restore();
}

export function leafletTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#ead9ad';
    c.fillRect(0, 0, 640, 840);
    // Сонце, яке тут не знадобилось.
    c.fillStyle = COPPER;
    c.beginPath();
    c.arc(320, 236, 104, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 13;
    c.strokeStyle = COPPER;
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      c.beginPath();
      c.moveTo(320 + Math.cos(a) * 126, 236 + Math.sin(a) * 126);
      c.lineTo(320 + Math.cos(a) * (i % 2 ? 158 : 178), 236 + Math.sin(a) * (i % 2 ? 158 : 178));
      c.stroke();
    }
    c.strokeStyle = '#2d2a24';
    c.lineWidth = 14;
    c.beginPath();
    c.moveTo(180, 96);
    c.lineTo(460, 376);
    c.stroke();
    c.textAlign = 'center';
    c.fillStyle = RUST;
    c.font = `800 122px ${DISPLAY}`;
    c.fillText('РУДИЙ ЛІС', 320, 520, 590);
    c.fillStyle = '#2d2a24';
    c.font = `750 72px ${DISPLAY}`;
    c.fillText('КРЕМ-АВТОЗАСМАГА', 320, 592, 590);
    c.font = `650 52px ${DISPLAY}`;
    c.fillText('Рівний тон', 320, 662);
    c.fillText('за одну прогулянку', 320, 712);
    c.fillStyle = RUST;
    c.fillRect(28, 742, 584, 72);
    c.fillStyle = '#ead9ad';
    c.font = `750 56px ${DISPLAY}`;
    c.fillText('СКЛАД: БІЛЯ КОЛІЇ', 320, 798);
    age(c, 640, 840, [[0.14, 0.12, 0.28], [0.9, 0.5, 0.3], [0.3, 0.96, 0.26]]);
  });
}

export function waybillTexture(): THREE.CanvasTexture {
  return sheet(640, 860, (c) => {
    c.fillStyle = '#e6dfc8';
    c.fillRect(0, 0, 640, 860);
    c.fillStyle = '#3a3227';
    c.textAlign = 'center';
    c.font = `800 104px ${DISPLAY}`;
    c.fillText('НАКЛАДНА', 320, 118);
    c.strokeStyle = '#3a3227';
    c.lineWidth = 3;
    for (const y of [152, 272, 392, 512, 632]) {
      c.beginPath();
      c.moveTo(44, y);
      c.lineTo(596, y);
      c.stroke();
    }
    c.textAlign = 'left';
    c.fillStyle = '#1d3f8c';
    c.font = `600 78px ${HAND}`;
    c.fillText('Крем, 1 туба', 54, 248);
    c.fillText('Відтінок: мідний', 54, 368);
    c.fillText('Здати в', 54, 488);
    c.fillText('березовий гай', 54, 608);
    fingerprint(c, 470, 742, 62);
    age(c, 640, 860, [[0.12, 0.84, 0.3], [0.82, 0.24, 0.24]]);
  });
}

/** Етикетка обходить тубу двічі: з лиця й зі спини те саме. */
export function labelTexture(): THREE.CanvasTexture {
  const texture = sheet(768, 900, (c) => {
    c.fillStyle = '#f1e6cd';
    c.fillRect(0, 0, 768, 900);
    const band = c.createLinearGradient(0, 560, 0, 900);
    band.addColorStop(0, '#e39a45');
    band.addColorStop(1, RUST);
    c.fillStyle = band;
    c.fillRect(0, 560, 768, 340);
    c.fillStyle = COPPER;
    c.beginPath();
    c.arc(384, 560, 150, Math.PI, 0);
    c.fill();
    // Три сосни на тлі сонця.
    c.fillStyle = '#4c2410';
    for (const [x, k] of [[300, 0.8], [384, 1.1], [462, 0.7]] as const) {
      for (const [w, y] of [[26, -150], [38, -108], [50, -62]] as const) {
        c.beginPath();
        c.moveTo(x, 566 + (y - 34) * k);
        c.lineTo(x + w * k, 566 + (y + 26) * k);
        c.lineTo(x - w * k, 566 + (y + 26) * k);
        c.closePath();
        c.fill();
      }
      c.fillRect(x - 5, 530, 10, 36);
    }
    c.textAlign = 'center';
    c.fillStyle = RUST;
    c.font = `800 176px ${DISPLAY}`;
    c.fillText('РУДИЙ', 384, 206);
    c.fillText('ЛІС', 384, 358);
    c.fillStyle = '#f6ead0';
    c.font = `750 84px ${DISPLAY}`;
    c.fillText('КРЕМ-АВТОЗАСМАГА', 384, 676, 560);
    c.font = `650 62px ${DISPLAY}`;
    c.fillText('відтінок мідний', 384, 756);
    c.fillText('2 літри', 384, 832);
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}
