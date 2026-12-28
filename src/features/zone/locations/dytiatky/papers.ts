// Написи Дитяток: справжній жовтий щит пропускного пункту, сільські таблички
// й мозаїка зупинки, папери справи. Усе малюється кодом.
import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { age, DISPLAY, fingerprint, HAND, sheet } from '../papers';

const INK = '#1d1a17';
const SIGNAL = '#c8281b';

function lines(c: CanvasRenderingContext2D, x: number, width: number, rows: readonly (readonly [text: string, size: number, y: number, ink?: string])[], weight = 800): void {
  for (const [text, size, y, ink] of rows) {
    if (ink) c.fillStyle = ink;
    c.font = `${weight} ${size}px ${DISPLAY}`;
    c.fillText(text, x, y, width);
  }
}

/** Щит на стовпі: червоне «КПП», чорні «ДИТЯТКИ», темна рамка. */
export function checkpointBoard(): THREE.CanvasTexture {
  return sheet(1024, 592, (c) => {
    c.fillStyle = '#eeb312';
    c.fillRect(0, 0, 1024, 592);
    c.strokeStyle = '#8e2a18';
    c.lineWidth = 22;
    c.strokeRect(11, 11, 1002, 570);
    c.textAlign = 'center';
    c.letterSpacing = '44px';
    lines(c, 534, 900, [['КПП', 330, 276, SIGNAL]], 900);
    c.letterSpacing = '6px';
    lines(c, 515, 940, [['ДИТЯТКИ', 300, 526, INK]]);
    // Фарба ледь вигоріла згори й потекла з болтів.
    for (const [x, y, h] of [[70, 60, 120], [956, 60, 150], [512, 24, 60], [70, 520, 50]] as const) {
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, 'rgb(96 40 14 / .5)');
      g.addColorStop(1, 'rgb(96 40 14 / 0)');
      c.fillStyle = g;
      c.fillRect(x - 5, y, 10, h);
    }
  });
}

export function dangerDisc(): THREE.CanvasTexture {
  return sheet(384, 384, (c) => {
    c.fillStyle = SIGNAL;
    c.fillRect(0, 0, 384, 384);
    c.fillStyle = '#f0a51a';
    c.beginPath();
    c.arc(192, 192, 166, 0, Math.PI * 2);
    c.fill();
    c.textAlign = 'center';
    lines(c, 192, 270, [['DANGER', 104, 160, INK], ['НЕБЕЗПЕКА', 100, 292, INK]]);
    c.fillRect(38, 188, 308, 16);
  });
}

/** Вивіска: одне-два слова на тлі. */
export function plate(text: string, ground: string, ink: string, width = 1024, height = 160): THREE.CanvasTexture {
  return sheet(width, height, (c) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, width, height);
    c.textAlign = 'center';
    lines(c, width / 2, width * 0.94, [[text, height * 0.86, height * 0.8, ink]]);
  });
}

/** Покажчик села, яким його ставили біля доріг: біле поле, чорна рамка. */
export function villageSign(): THREE.CanvasTexture {
  return sheet(800, 260, (c) => {
    c.fillStyle = '#f3f1ea';
    c.fillRect(0, 0, 800, 260);
    c.strokeStyle = INK;
    c.lineWidth = 12;
    c.strokeRect(16, 16, 768, 228);
    c.textAlign = 'center';
    lines(c, 400, 700, [['ДИТЯТКИ', 216, 206, INK]]);
  });
}

/** Стенд пропускного пункту: правила ліворуч, схема дороги праворуч, унизу місце для аркуша. */
export function rulesBoard(): THREE.CanvasTexture {
  return sheet(1024, 686, (c) => {
    c.fillStyle = '#e9ece9';
    c.fillRect(0, 0, 1024, 686);
    c.fillStyle = '#24508c';
    c.fillRect(0, 0, 1024, 112);
    c.textAlign = 'center';
    lines(c, 512, 960, [['ЗОНА ВІДЧУЖЕННЯ', 112, 94, '#ffffff']]);
    c.textAlign = 'left';
    lines(c, 40, 400, [['ПРАВИЛА', 74, 186, '#24508c'], ['не з’їжджати', 60, 262, INK], ['з дороги', 60, 318, INK], ['нічого не брати', 60, 394, INK], ['слухати', 60, 470, INK], ['супровід', 60, 526, INK]], 700);
    c.fillStyle = '#cfdcbb';
    c.fillRect(640, 142, 352, 512);
    c.lineCap = 'round';
    const road = (points: readonly (readonly [number, number])[], ink: string, width: number) => {
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    };
    road([[976, 160], [930, 260], [940, 380], [880, 460], [900, 640]], '#8fb6d6', 34);
    road([[800, 636], [812, 520], [842, 420], [800, 330], [742, 250], [716, 170]], SIGNAL, 10);
    c.textAlign = 'center';
    for (const [x, y, name, dy] of [[800, 630, 'Дитятки', -22], [842, 420, 'Чорнобиль', -20], [716, 196, 'Прип’ять', 62]] as const) {
      c.fillStyle = INK;
      c.beginPath();
      c.arc(x, y, 12, 0, Math.PI * 2);
      c.fill();
      lines(c, x + 6, 200, [[name, 50, y + dy]], 700);
    }
  });
}

/** Сільська дошка оголошень на тому самому місці. */
export function villageBoard(): THREE.CanvasTexture {
  return sheet(1024, 686, (c) => {
    c.fillStyle = '#2f62a0';
    c.fillRect(0, 0, 1024, 686);
    c.textAlign = 'center';
    lines(c, 512, 940, [['ОГОЛОШЕННЯ', 118, 104, '#f5f0df']]);
    const note = (x: number, y: number, w: number, h: number, turn: number, paper: string, ink: string, rows: readonly (readonly [string, number, number])[]) => {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillStyle = paper;
      c.fillRect(-w / 2, 0, w, h);
      lines(c, 0, w * 0.9, rows.map(([text, size, dy]) => [text, size, dy, ink] as const), 700);
      c.restore();
    };
    note(214, 146, 336, 420, -0.03, '#f4e6b8', '#7c1f14', [['СУБОТА', 92, 96], ['ТАНЦІ', 128, 214], ['клуб, о 19:00', 64, 294], ['баян буде', 58, 372]]);
    note(822, 150, 326, 330, 0.025, '#eef0ea', '#1f3d2a', [['АВТОБУС', 88, 90], ['Київ 7:10', 72, 176], ['Чорнобиль', 72, 248], ['9:40', 72, 310]]);
    note(820, 506, 320, 140, -0.02, '#f6d9c4', '#4a2412', [['Віддам кошенят', 60, 62], ['Гарних', 60, 120]]);
  });
}

function mosaicArt(c: CanvasRenderingContext2D): void {
  const sky = c.createLinearGradient(0, 0, 0, 44);
  sky.addColorStop(0, '#2f78b5');
  sky.addColorStop(1, '#a9d3e0');
  c.fillStyle = sky;
  c.fillRect(0, 0, 124, 44);
  c.strokeStyle = '#f3c33c';
  c.lineWidth = 2;
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2;
    c.beginPath();
    c.moveTo(62 + Math.cos(a) * 14, 20 + Math.sin(a) * 14);
    c.lineTo(62 + Math.cos(a) * (i % 2 ? 19 : 23), 20 + Math.sin(a) * (i % 2 ? 19 : 23));
    c.stroke();
  }
  for (const [r, ink] of [[12, '#e8552a'], [9, '#f39a2b'], [5, '#fbe08a']] as const) {
    c.fillStyle = ink;
    c.beginPath();
    c.arc(62, 20, r, 0, Math.PI * 2);
    c.fill();
  }
  // Поле хвилями й дорога крізь нього.
  for (const [y, ink] of [[34, '#d9a531'], [38, '#7fa23a'], [42, '#3f7436']] as const) {
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(0, 48);
    for (let x = 0; x <= 124; x += 2) c.lineTo(x, y + Math.sin(x * 0.12 + y) * 1.8);
    c.lineTo(124, 48);
    c.fill();
  }
  for (const [x, y] of [[12, 16], [30, 23], [95, 22], [113, 15]] as const) {
    c.strokeStyle = '#2f6a35';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, 46);
    c.stroke();
    c.fillStyle = '#3f8a3f';
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + side * 5, y + 15, 5, 2.4, side * -0.5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#f5b91f';
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      c.beginPath();
      c.ellipse(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 3.4, 1.9, a, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#5a2f17';
    c.beginPath();
    c.arc(x, y, 4.6, 0, Math.PI * 2);
    c.fill();
  }
}

/** Мозаїка зупинки: малюнок, складений із плиток по п'ять сантиметрів. */
export function mosaic(): THREE.CanvasTexture {
  const columns = 124, rows = 44, tile = 10;
  const art = document.createElement('canvas');
  art.width = columns;
  art.height = rows;
  const pen = art.getContext('2d');
  if (!pen) throw new Error('zone: no 2d context for the mosaic');
  mosaicArt(pen);
  const { data } = pen.getImageData(0, 0, columns, rows);
  const rng = createRng(61);
  return sheet(columns * tile, rows * tile, (c) => {
    c.fillStyle = '#b9b3a4';
    c.fillRect(0, 0, columns * tile, rows * tile);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        const i = (y * columns + x) * 4;
        const k = 0.82 + rng() * 0.32;
        c.fillStyle = `rgb(${data[i]! * k} ${data[i + 1]! * k} ${data[i + 2]! * k})`;
        c.fillRect(x * tile + 0.5 + rng(), y * tile + 0.5 + rng(), tile - 1.6, tile - 1.6);
      }
    }
  });
}

// ── Папери справи ──
const PEACH = 'rgb(226 122 104 / .34)';
const ROSE = 'rgb(186 66 58 / .72)';

export function permitTexture(): THREE.CanvasTexture {
  return sheet(640, 840, (c) => {
    c.fillStyle = '#f0e8d2';
    c.fillRect(0, 0, 640, 840);
    c.fillStyle = '#24508c';
    c.fillRect(28, 28, 584, 12);
    c.textAlign = 'center';
    lines(c, 320, 580, [['ВИДАТИ', 158, 176, SIGNAL], ['набір слідчої', 94, 268, INK]]);
    c.fillStyle = '#c9bfa4';
    c.fillRect(44, 300, 552, 4);
    c.textAlign = 'left';
    c.fillStyle = '#1d3f8c';
    c.font = `600 82px ${HAND}`;
    for (const [text, y] of [['Кому: тій, що прийде', 384], ['з фотокамерою', 462], ['й собакою', 540]] as const) c.fillText(text, 48, y, 550);
    c.fillStyle = SIGNAL;
    c.fillRect(28, 606, 584, 176);
    c.textAlign = 'center';
    lines(c, 320, 540, [['СПЕРШУ', 80, 684, '#f0e8d2'], ['ДОЗИМЕТРИЧНИЙ КОНТРОЛЬ', 74, 756, '#f0e8d2']], 750);
    age(c, 640, 840, [[0.86, 0.1, 0.24], [0.12, 0.62, 0.22]]);
  });
}

export function reportTexture(): THREE.CanvasTexture {
  return sheet(640, 860, (c) => {
    c.fillStyle = '#e8e4d4';
    c.fillRect(0, 0, 640, 860);
    c.textAlign = 'center';
    lines(c, 320, 580, [['ДОЗИМЕТРИЧНИЙ', 100, 104, INK], ['КОНТРОЛЬ', 100, 194, INK]]);
    c.strokeStyle = '#3a3227';
    c.lineWidth = 3;
    for (const y of [222, 336, 450, 564]) {
      c.beginPath();
      c.moveTo(40, y);
      c.lineTo(600, y);
      c.stroke();
    }
    c.textAlign = 'left';
    lines(c, 48, 250, [['Фон', 70, 302, INK], ['Рум’янець', 70, 416, INK], ['Висновок', 70, 530, INK]], 650);
    c.fillStyle = '#1d3f8c';
    c.font = `600 78px ${HAND}`;
    c.fillText('у нормі', 330, 306, 270);
    c.fillText('вище норми', 330, 420, 270);
    c.fillText('сяє', 330, 534, 270);
    c.fillText('Набір: стіл', 48, 660, 400);
    c.fillText('під навісом', 48, 742, 400);
    fingerprint(c, 516, 716, 66, PEACH, ROSE);
    // Печатка «Пропустити».
    c.save();
    c.translate(250, 806);
    c.rotate(-0.04);
    c.strokeStyle = 'rgb(200 40 27 / .8)';
    c.lineWidth = 6;
    c.strokeRect(-206, -42, 412, 78);
    c.textAlign = 'center';
    lines(c, 0, 380, [['ПРОПУСТИТИ', 80, 26, 'rgb(200 40 27 / .85)']]);
    c.restore();
    age(c, 640, 860, [[0.1, 0.92, 0.26], [0.9, 0.32, 0.2]]);
  });
}

/** Пудра з відбитком: вона ж — картинка на знахідці. */
export function powderTexture(): THREE.CanvasTexture {
  return sheet(512, 512, (c) => {
    const g = c.createRadialGradient(256, 256, 20, 256, 256, 256);
    g.addColorStop(0, '#f6b79c');
    g.addColorStop(1, '#df8a70');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
    fingerprint(c, 256, 250, 132, 'rgb(250 214 190 / .5)', '#a5443a');
  });
}

export function lidTexture(): THREE.CanvasTexture {
  return sheet(1024, 468, (c) => {
    c.fillStyle = '#7c2f3a';
    c.fillRect(0, 0, 1024, 468);
    c.strokeStyle = '#e9b75c';
    c.lineWidth = 8;
    c.strokeRect(24, 24, 976, 420);
    c.textAlign = 'center';
    c.letterSpacing = '14px';
    lines(c, 519, 900, [['ДАКТИЛЬ', 236, 218, '#f3cf82']]);
    // Нижче стоять самі речі: інших слів там не прочитати.
  });
}
