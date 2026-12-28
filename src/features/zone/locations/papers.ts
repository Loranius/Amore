// Папір і чорнило для справ: аркуш, старіння, шрифти. Малюється кодом — у
// репозиторії немає жодного чужого зображення.
import * as THREE from 'three';

export const DISPLAY = '"Sofia Sans Extra Condensed Variable"';
export const HAND = '"Caveat Variable"';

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

/** Без цього папери встигли б намалюватись запасним шрифтом. */
export async function paperFonts(): Promise<void> {
  await Promise.all([
    document.fonts.load(`800 100px ${DISPLAY}`, 'СПРАВА'),
    document.fonts.load(`600 76px ${HAND}`, 'Справа'),
  ]);
}
