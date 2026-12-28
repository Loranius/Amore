// Папери справи: афіша й квитанція. Малюються кодом — у репозиторії немає
// жодного чужого зображення, а слова лишаються словами, які легко змінити.
import type * as THREE from 'three';
import { age, DISPLAY, HAND, sheet } from '../papers';

function peony(c: CanvasRenderingContext2D, x: number, y: number, r: number, colors: readonly string[]): void {
  for (let ring = 4; ring >= 0; ring -= 1) {
    const petals = 5 + ring * 2;
    for (let i = 0; i < petals; i += 1) {
      const angle = (i / petals) * Math.PI * 2 + ring * 0.7;
      const d = r * (0.12 + ring * 0.17);
      c.save();
      c.translate(x + Math.cos(angle) * d, y + Math.sin(angle) * d);
      c.rotate(angle);
      c.fillStyle = colors[(ring + i) % colors.length]!;
      c.beginPath();
      c.ellipse(0, 0, r * 0.3, r * 0.24, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
}

export function posterTexture(): THREE.CanvasTexture {
  return sheet(768, 900, (c) => {
    c.fillStyle = '#d9c79a';
    c.fillRect(0, 0, 768, 900);
    c.fillStyle = '#8f2f24';
    c.fillRect(34, 34, 700, 150);
    c.textAlign = 'center';
    c.fillStyle = '#ecdcb2';
    c.font = `800 128px ${DISPLAY}`;
    c.fillText('СЬОГОДНІ', 384, 152);
    for (const [x, y, r] of [[384, 352, 104], [236, 396, 78], [532, 396, 78], [310, 296, 62], [462, 296, 62]] as const) {
      peony(c, x, y, r, ['#b0483f', '#c4655a', '#a53a38', '#d08a78']);
    }
    c.fillStyle = '#2d2a24';
    c.font = `800 104px ${DISPLAY}`;
    c.fillText('БУКЕТ, ЯКИЙ', 384, 586);
    c.fillText('НЕ В’ЯНЕ', 384, 676);
    c.font = `650 60px ${DISPLAY}`;
    c.fillText('Єдиний показ. Вхід вільний.', 384, 752);
    c.fillStyle = '#8f2f24';
    c.fillRect(34, 786, 700, 80);
    c.fillStyle = '#ecdcb2';
    c.font = `750 62px ${DISPLAY}`;
    c.fillText('ШУКАТИ НА АВТОДРОМІ  →', 384, 846);
    age(c, 768, 900, [[0.15, 0.2, 0.3], [0.86, 0.62, 0.36], [0.4, 0.95, 0.28]]);
  });
}

export function receiptTexture(): THREE.CanvasTexture {
  return sheet(640, 860, (c) => {
    c.fillStyle = '#e8e0c6';
    c.fillRect(0, 0, 640, 860);
    c.fillStyle = '#31425e';
    c.textAlign = 'center';
    c.font = `800 74px ${DISPLAY}`;
    c.fillText('КВІТКОВА КРАМНИЦЯ', 320, 96);
    c.font = `600 50px ${DISPLAY}`;
    c.fillText('КВИТАНЦІЯ', 320, 154);
    c.strokeStyle = '#31425e';
    c.lineWidth = 3;
    for (const y of [186, 306, 426, 546, 666]) {
      c.beginPath();
      c.moveTo(44, y);
      c.lineTo(596, y);
      c.stroke();
    }
    c.textAlign = 'left';
    c.fillStyle = '#1d3f8c';
    c.font = `600 76px ${HAND}`;
    c.fillText('Півонії, 11 шт.', 54, 282);
    c.fillText('Упакувати у свинець', 54, 402);
    c.fillText('Доставка: колесо,', 54, 522);
    c.fillText('біля посадки', 54, 642);
    c.save();
    c.translate(452, 752);
    c.rotate(-0.2);
    c.strokeStyle = 'rgb(150 40 44 / .82)';
    c.fillStyle = 'rgb(150 40 44 / .82)';
    c.lineWidth = 7;
    c.strokeRect(-150, -52, 300, 104);
    c.textAlign = 'center';
    c.font = `800 76px ${DISPLAY}`;
    c.fillText('СПЛАЧЕНО', 0, 27);
    c.restore();
    age(c, 640, 860, [[0.12, 0.84, 0.3], [0.8, 0.3, 0.24]]);
  });
}
