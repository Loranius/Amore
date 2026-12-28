// QR малює сам телефон: посилання — секрет, і жодному сайту з кодами його не віддають.
import { encode } from 'uqr';

const MODULE = 24;
/** Білі поля з чотирьох клітинок вимагає стандарт: без них камера коду не бачить. */
const QUIET = 4;

/** Темні клітинки коду разом з полями. `M` — код переживе загнутий кут. */
export const qrCells = (text: string): readonly (readonly boolean[])[] => encode(text, { ecc: 'M', border: QUIET }).data;

export function drawQr(text: string): HTMLCanvasElement {
  const cells = qrCells(text);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cells.length * MODULE;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000';
  cells.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) context.fillRect(x * MODULE, y * MODULE, MODULE, MODULE);
  }));
  return canvas;
}
