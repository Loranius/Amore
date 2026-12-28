// Папери ательє: бланк замовлення, контрольний аркуш із порожнім десятим кадром
// і етикетка проявника. Малюється кодом; кадри на аркуші зняла сама гра
// (`scripts/live/zone-frames.mjs`).
import type * as THREE from 'three';
import { age, DISPLAY, HAND, lines, sheet } from '../papers';

const INK = '#20262b';
const RED = '#b3271d';
const PEN = '#1d3f8c';

/** Скільки кадрів уже є на плівці; наступний — порожній. */
const SHOT = 9;

/** Бланк замовлення на дошці біля каси. */
export function orderTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#efe6cb';
    c.fillRect(0, 0, 640, 840);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.strokeRect(20, 20, 600, 800);
    c.textAlign = 'center';
    c.fillStyle = INK;
    lines(c, 320, 560, [['ФОТОРОБОТИ', 104, 118], ['Замовлення № 10', 70, 192]]);
    c.fillRect(48, 218, 544, 5);
    c.textAlign = 'left';
    for (const [row, [label, value, ink]] of ([['Плівка', '10 кадрів', PEN], ['Готово', '9 кадрів', PEN], ['Десятий', 'за замовницею', RED]] as const).entries()) {
      const y = 316 + row * 104;
      c.fillStyle = INK;
      c.font = `800 58px ${DISPLAY}`;
      c.fillText(label, 52, y, 190);
      c.fillStyle = ink;
      c.font = `700 80px ${HAND}`;
      c.fillText(value, 246, y, 350);
      c.fillStyle = 'rgb(32 38 43 / .3)';
      c.fillRect(246, y + 16, 346, 3);
    }
    c.textAlign = 'center';
    lines(c, 320, 560, [['Контрольний аркуш', 82, 652, RED], ['у темній кімнаті', 82, 736, INK]]);
    age(c, 640, 840, [[0.88, 0.12, 0.18], [0.16, 0.8, 0.14]]);
  });
}

/** Контрольний аркуш: дев'ять відбитків поспіль і місце для десятого. */
export function contactTexture(shots: CanvasImageSource): THREE.CanvasTexture {
  return sheet(860, 1000, (c) => {
    c.fillStyle = '#17181a';
    c.fillRect(0, 0, 860, 1000);
    c.textAlign = 'center';
    lines(c, 430, 800, [['КОНТРОЛЬНИЙ АРКУШ', 78, 84, '#f3ead2']]);
    const [w, h] = [190, 237];
    for (let i = 0; i <= SHOT; i += 1) {
      const x = 26 + (i % 4) * (w + 16), y = 116 + Math.floor(i / 4) * (h + 54);
      if (i < SHOT) c.drawImage(shots, (i % 4) * 240, Math.floor(i / 4) * 300, 240, 300, x, y, w, h);
      else {
        c.fillStyle = '#f6efdc';
        c.fillRect(x, y, w, h);
        c.fillStyle = RED;
        c.font = `700 150px ${HAND}`;
        c.fillText('?', x + w / 2, y + 166);
      }
      c.fillStyle = '#f3ead2';
      c.font = `800 40px ${DISPLAY}`;
      c.fillText(String(i + 1), x + w / 2, y + h + 38);
    }
    c.fillStyle = '#ffd08a';
    c.font = `700 62px ${HAND}`;
    for (const [i, line] of ['десятого ще', 'нема. Проявник', 'на мокрому столі'].entries()) c.fillText(line, 640, 790 + i * 62, 400);
  });
}

export function bottleTexture(): THREE.CanvasTexture {
  return sheet(420, 420, (c) => {
    c.fillStyle = '#f6eed8';
    c.fillRect(0, 0, 420, 420);
    c.strokeStyle = INK;
    c.lineWidth = 8;
    c.strokeRect(16, 16, 388, 388);
    c.textAlign = 'center';
    lines(c, 210, 350, [['ПРОЯВНИК', 100, 122, INK], ['СЯЙВА', 124, 230, RED]]);
    c.fillStyle = INK;
    c.fillRect(60, 254, 300, 5);
    lines(c, 210, 340, [['для обличчя, рук', 52, 312, INK], ['і фотопаперу', 52, 368, INK]], 600);
  });
}
