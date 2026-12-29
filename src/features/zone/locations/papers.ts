// Папір і чорнило для справ: аркуш, старіння, шрифти. Малюється кодом — у
// репозиторії немає жодного чужого зображення.
import * as THREE from 'three';

export const DISPLAY = '"Sofia Sans Extra Condensed Variable"';
export const HAND = '"Caveat Variable"';
/** Широкі літери таємного відділу: лише латиниця. */
export const BUREAU = 'Michroma';

export function sheet(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('zone: no 2d context for a paper');
  draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Рядки набірним шрифтом, кожен зі своїм кеглем; задовгий стискається до `width`. */
export function lines(c: CanvasRenderingContext2D, x: number, width: number, rows: readonly (readonly [text: string, size: number, y: number, ink?: string])[], weight = 800): void {
  for (const [text, size, y, ink] of rows) {
    if (ink) c.fillStyle = ink;
    c.font = `${weight} ${size}px ${DISPLAY}`;
    c.fillText(text, x, y, width);
  }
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

/** Старий папір: плями, згини, вицвілі краї. Без випадковості — завжди той самий. */
export function age(c: CanvasRenderingContext2D, w: number, h: number, stains: readonly (readonly [number, number, number])[]): void {
  for (const [x, y, r] of stains) {
    const g = c.createRadialGradient(x * w, y * h, r * w * 0.2, x * w, y * h, r * w);
    g.addColorStop(0, 'rgb(110 72 30 / .20)');
    g.addColorStop(0.86, 'rgb(110 72 30 / .10)');
    g.addColorStop(1, 'rgb(110 72 30 / 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  for (const [x, y, dx, dy] of [[0, h * 0.5, w, 0], [w * 0.5, 0, 0, h]] as const) {
    c.strokeStyle = 'rgb(60 44 24 / .26)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx, y + dy);
    c.stroke();
    c.strokeStyle = 'rgb(255 250 230 / .4)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x + 3, y + 3);
    c.lineTo(x + dx + 3, y + dy + 3);
    c.stroke();
  }
}

/** Відбиток пальця: пляма й папілярні лінії. */
export function fingerprint(c: CanvasRenderingContext2D, x: number, y: number, r: number, stain: string, ink: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.35);
  c.fillStyle = stain;
  c.beginPath();
  c.ellipse(0, 0, r, r * 1.35, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = r * 0.075;
  for (let i = 1; i < 7; i += 1) {
    c.beginPath();
    c.ellipse(0, r * 0.12, r * 0.14 * i, r * 0.19 * i, 0, 0.25 * (i % 2), Math.PI * (1.72 + 0.04 * i));
    c.stroke();
  }
  c.restore();
}

/** Без цього папери встигли б намалюватись запасним шрифтом. */
export async function paperFonts(): Promise<void> {
  await Promise.all([
    document.fonts.load(`800 100px ${DISPLAY}`, 'СПРАВА 0'),
    document.fonts.load(`600 76px ${HAND}`, 'Справа 0'),
    document.fonts.load(`400 40px ${BUREAU}`, 'S.H.I.E.L.D.'),
  ]);
}
