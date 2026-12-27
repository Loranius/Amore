// ============================================================
// Димка над озером: безшовна смуга шуму (ADR-0300).
// ------------------------------------------------------------
// Радіальні градієнти давали овали, а не туман. Тут та сама ідея, що в хмарах
// неба: кілька октав плавного шуму, витягнутого вздовж вітру. Рядок замкнений
// сам на себе, тож смуга пливе без шва; згори й знизу вона сходить нанівець.
// Хеш цілочисловий — малюнок однаковий на кожному пристрої.
// ============================================================

export const MIST_WIDTH = 256;
export const MIST_HEIGHT = 96;

type Rgb = readonly [number, number, number];

function lattice(x: number, y: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 0xffffffff;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Плавний шум, що повторюється по x через `period` клітинок. */
function noise(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const u = smooth(x - x0);
  const v = smooth(y - y0);
  const at = (dx: number, dy: number) => lattice((x0 + dx) % period, y0 + dy + seed);
  const top = at(0, 0) * (1 - u) + at(1, 0) * u;
  const low = at(0, 1) * (1 - u) + at(1, 1) * u;
  return top * (1 - v) + low * v;
}

/** Густина туману 0…1 у точці смуги; `u` і `v` — частки ширини й висоти. */
export function mistDensity(u: number, v: number): number {
  let sum = 0;
  let weight = 0;
  let amplitude = 1;
  for (let octave = 0; octave < 4; octave += 1) {
    const period = 3 << octave;
    sum += amplitude * noise(u * period, v * (4 << octave), period, octave * 101);
    weight += amplitude;
    amplitude *= 0.5;
  }
  return sum / weight;
}

/** RGBA смуги: гущавина світла, прогалини — у тон води. */
export function mistPixels(light: Rgb, shade: Rgb): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(MIST_WIDTH * MIST_HEIGHT * 4);
  for (let y = 0; y < MIST_HEIGHT; y += 1) {
    const v = (y + 0.5) / MIST_HEIGHT;
    const edge = smooth(Math.min(1, Math.min(v, 1 - v) / 0.32));
    for (let x = 0; x < MIST_WIDTH; x += 1) {
      const lean = (mistDensity(x / MIST_WIDTH, v) - 0.5) * 3.6;
      const tone = lean > 0 ? light : shade;
      const at = (y * MIST_WIDTH + x) * 4;
      out[at] = tone[0];
      out[at + 1] = tone[1];
      out[at + 2] = tone[2];
      out[at + 3] = 255 * edge * Math.min(1, lean > 0 ? lean : -lean * 0.6);
    }
  }
  return out;
}
