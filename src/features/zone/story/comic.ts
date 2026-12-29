// Комікс Д. про дорогу до Б.: у кожному кадрі хтось потроху обкрадає букет.
// Порядок читається лише з нього: що зникло, те вже не повернеться. Малюється
// кодом — і для аркушів у минулому, і для загадки.
export const SHOTS = ['tram', 'coach', 'van', 'stop', 'bus', 'home'] as const;
export type Shot = (typeof SHOTS)[number];

/** Що лишилось від букета в кожному кадрі. */
export interface Bouquet { readonly blooms: number; readonly paper: boolean; readonly bow: boolean }
export const BOUQUETS: Readonly<Record<Shot, Bouquet>> = {
  tram: { blooms: 5, paper: true, bow: true },
  coach: { blooms: 5, paper: false, bow: true },
  van: { blooms: 5, paper: false, bow: false },
  stop: { blooms: 4, paper: false, bow: false },
  bus: { blooms: 1, paper: false, bow: false },
  home: { blooms: 1, paper: false, bow: false },
};

type C = CanvasRenderingContext2D;
const SKIN = '#e8c9a6', BLANK = '#f3e6d0', DARK = '#33261d', COAT = '#3f6478', PEONY = '#d2506a', DEEP = '#a8334e', LEAF = '#5d7a45', RIBBON = '#2f7fa8', LINE = '#2c241c';

export function fill(c: C, color: string, draw: () => void): void {
  c.fillStyle = color;
  c.beginPath();
  draw();
  c.fill();
}
/** Те саме з обведенням: комікс тримається на контурі. */
export function inked(c: C, color: string, draw: () => void, width = 1.1): void {
  fill(c, color, draw);
  c.strokeStyle = LINE;
  c.lineWidth = width;
  c.stroke();
}
export function stroke(c: C, color: string, width: number, points: readonly (readonly [number, number])[]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
export const disc = (c: C, x: number, y: number, rx: number, ry = rx, turn = 0) => () => c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);

export function peony(c: C, x: number, y: number, r: number): void {
  inked(c, PEONY, () => {
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      c.moveTo(x + Math.cos(a) * r * 0.55 + r * 0.52, y + Math.sin(a) * r * 0.55);
      c.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.52, r * 0.52, 0, 0, Math.PI * 2);
    }
  }, 0.9);
  fill(c, PEONY, disc(c, x, y, r * 0.9));
  c.strokeStyle = DEEP;
  c.lineWidth = r * 0.14;
  for (const [size, from] of [[0.62, 0.4], [0.36, 2.6]] as const) { c.beginPath(); c.arc(x, y, r * size, from, from + 4); c.stroke(); }
}

export function bow(c: C, x: number, y: number, size: number): void {
  for (const side of [-1, 1]) {
    inked(c, RIBBON, () => { c.moveTo(x, y); c.lineTo(x + side * size, y - size * 0.62); c.lineTo(x + side * size, y + size * 0.5); c.closePath(); }, 0.8);
    stroke(c, RIBBON, size * 0.34, [[x, y], [x + side * size * 0.55, y + size * 1.35]]);
  }
  inked(c, RIBBON, disc(c, x, y, size * 0.3), 0.8);
}

/** Букет у руці; `x`, `y` — де його тримають. */
function bouquet(c: C, x: number, y: number, { blooms, paper, bow: tied }: Bouquet): void {
  const spots = ([[0, -27], [-11, -22], [11, -22], [-6, -35], [7, -36]] as const).slice(0, blooms);
  for (const [bx, by] of spots) stroke(c, LEAF, 1.8, [[x + bx * 0.1, y + 10], [x, y], [x + bx, y + by]]);
  if (blooms > 1) for (const side of [-1, 1]) inked(c, LEAF, disc(c, x + side * 9, y - 12, 5.5, 2.4, side * -0.9), 0.7);
  if (paper) inked(c, '#f2e2b4', () => { c.moveTo(x - 17, y - 21); c.lineTo(x - 5, y + 9); c.lineTo(x + 5, y + 9); c.lineTo(x + 17, y - 21); c.lineTo(x + 8, y - 15); c.lineTo(x, y - 20); c.lineTo(x - 8, y - 15); c.closePath(); });
  for (const [bx, by] of [...spots].reverse()) peony(c, x + bx, y + by, 7.6);
  if (tied) bow(c, x, y - 2, 7);
}

/** Д.: чуб, куртка, а обличчя, як і всюди, нема. */
function him(c: C, x: number, y: number, hand: readonly [number, number]): void {
  inked(c, COAT, () => { c.moveTo(x - 15, y + 48); c.bezierCurveTo(x - 16, y + 18, x - 10, y + 13, x, y + 13); c.bezierCurveTo(x + 10, y + 13, x + 16, y + 18, x + 15, y + 48); });
  inked(c, SKIN, disc(c, x, y, 10.5, 12));
  fill(c, BLANK, disc(c, x + 1, y + 2, 7.6, 8.4));
  inked(c, DARK, () => { c.moveTo(x - 11, y + 1); c.bezierCurveTo(x - 14, y - 17, x + 13, y - 18, x + 11, y - 1); c.bezierCurveTo(x + 6, y - 7, x - 2, y - 4, x - 6, y - 7); c.bezierCurveTo(x - 8, y - 4, x - 9, y - 2, x - 11, y + 1); });
  c.lineCap = 'round';
  stroke(c, LINE, 9.6, [[x + 10, y + 22], [x + 13, y + 34], [hand[0], hand[1]]]);
  stroke(c, COAT, 7.6, [[x + 10, y + 22], [x + 13, y + 34], [hand[0], hand[1]]]);
}
const fist = (c: C, x: number, y: number) => inked(c, SKIN, disc(c, x, y, 4.4));

/** Салон: стіна, вікна з краєвидом і поручень. */
function cabin(c: C, wall: string, view: string, windows: readonly (readonly [number, number])[], top: number, height: number): void {
  fill(c, wall, () => c.rect(0, 0, 120, 96));
  for (const [x, width] of windows) {
    inked(c, view, () => c.roundRect(x, top, width, height, 3));
    c.save();
    c.beginPath();
    c.roundRect(x, top, width, height, 3);
    c.clip();
    fill(c, '#9dac74', () => { c.moveTo(x, top + height); c.lineTo(x, top + height * 0.72); c.quadraticCurveTo(x + width / 2, top + height * 0.5, x + width, top + height * 0.74); c.lineTo(x + width, top + height); });
    c.restore();
  }
}

function granny(c: C, x: number, y: number, scarf: string, dress: string): void {
  inked(c, dress, () => { c.moveTo(x - 14, 97); c.bezierCurveTo(x - 14, y + 14, x - 8, y + 9, x, y + 9); c.bezierCurveTo(x + 8, y + 9, x + 14, y + 14, x + 14, 97); });
  inked(c, scarf, () => { c.moveTo(x - 10, y + 7); c.bezierCurveTo(x - 14, y - 16, x + 14, y - 16, x + 10, y + 7); c.lineTo(x + 3, y + 13); c.lineTo(x - 3, y + 13); c.closePath(); });
  fill(c, BLANK, disc(c, x, y + 1, 6.2, 7));
  peony(c, x + 7, y - 8, 5.6);
}

const SCENES: Readonly<Record<Shot, (c: C) => void>> = {
  tram(c) {
    cabin(c, '#e0c27a', '#cfe0dc', [[6, 48], [62, 52]], 12, 40);
    fill(c, '#b8503c', () => c.rect(0, 62, 120, 34));
    fill(c, '#e9d8a4', () => c.rect(0, 60, 120, 3));
    // Місто за вікном і петлі поручнів.
    for (const [x, h] of [[12, 16], [24, 22], [38, 14], [92, 18], [103, 24]] as const) fill(c, '#a9b7b4', () => c.rect(x, 44 - h, 9, h));
    stroke(c, LINE, 1.6, [[0, 7], [120, 7]]);
    for (const x of [16, 56, 104]) { stroke(c, LINE, 1, [[x, 7], [x, 15]]); c.beginPath(); c.arc(x, 19, 4, 0, Math.PI * 2); c.stroke(); }
    him(c, 42, 46, [70, 72]);
    bouquet(c, 74, 70, BOUQUETS.tram);
    fist(c, 74, 72);
  },
  coach(c) {
    cabin(c, '#b9c4c0', '#d6e6ea', [[4, 112]], 10, 36);
    fill(c, '#5d7470', () => c.rect(0, 70, 120, 26));
    for (const x of [22, 100]) inked(c, '#6f8f8a', () => c.roundRect(x - 19, 34, 38, 62, 7));
    him(c, 24, 46, [48, 74]);
    bouquet(c, 53, 72, BOUQUETS.coach);
    fist(c, 53, 74);
    // Сусід лускає насіння з кулька. Кульок колись був обгорткою.
    inked(c, '#8a6a4a', () => { c.moveTo(82, 97); c.bezierCurveTo(82, 62, 90, 58, 99, 58); c.bezierCurveTo(110, 58, 116, 64, 116, 97); });
    inked(c, SKIN, disc(c, 99, 46, 10, 11.4));
    fill(c, BLANK, disc(c, 98, 48, 7.2, 8));
    inked(c, '#6d6a62', () => { c.moveTo(86, 41); c.bezierCurveTo(88, 28, 110, 28, 112, 41); c.closePath(); });
    inked(c, '#f2e2b4', () => { c.moveTo(74, 64); c.lineTo(95, 62); c.lineTo(83, 86); c.closePath(); });
    for (const [x, y] of [[78, 63], [82, 61], [86, 62.4], [90, 61], [70, 74], [67, 84], [73, 89]] as const) fill(c, LINE, disc(c, x, y, 1.9, 1.1, 0.7));
    inked(c, SKIN, disc(c, 90, 73, 4.2));
  },
  van(c) {
    cabin(c, '#d9d2c0', '#cfe0e4', [[6, 44]], 16, 28);
    fill(c, '#8d8574', () => c.rect(0, 74, 120, 22));
    him(c, 34, 48, [58, 74]);
    bouquet(c, 62, 72, BOUQUETS.van);
    fist(c, 62, 74);
    // Двері зачинились, а стрічка лишилась у них.
    inked(c, '#e8a33c', () => c.roundRect(84, 5, 32, 90, 4), 1.6);
    inked(c, '#cfe0e4', () => c.roundRect(89, 12, 22, 28, 3));
    inked(c, '#5a5348', () => c.roundRect(89, 50, 4, 14, 2), 0.8);
    bow(c, 83, 66, 8);
    for (const [ax, ay, bx, by] of [[72, 52, 76, 57], [70, 62, 75, 63], [74, 80, 78, 76]] as const) stroke(c, LINE, 1.3, [[ax, ay], [bx, by]]);
  },
  stop(c) {
    fill(c, '#d5e3dd', () => c.rect(0, 0, 120, 96));
    fill(c, '#a9b77c', () => { c.moveTo(0, 62); c.quadraticCurveTo(60, 50, 120, 62); c.lineTo(120, 96); c.lineTo(0, 96); });
    fill(c, '#c9b48a', () => { c.moveTo(0, 84); c.lineTo(120, 80); c.lineTo(120, 96); c.lineTo(0, 96); });
    inked(c, '#c4d3d6', () => c.rect(5, 26, 44, 50));
    inked(c, '#4f8393', () => { c.moveTo(0, 26); c.lineTo(6, 16); c.lineTo(52, 16); c.lineTo(56, 26); c.closePath(); });
    him(c, 23, 48, [44, 74]);
    bouquet(c, 48, 70, BOUQUETS.stop);
    fist(c, 48, 72);
    // Гуска. І півонія, якої бракує.
    stroke(c, '#d98a2c', 2.4, [[96, 80], [96, 90], [91, 91]]);
    stroke(c, '#d98a2c', 2.4, [[104, 80], [104, 90], [99, 91]]);
    inked(c, '#fbf7ec', () => { c.moveTo(84, 66); c.bezierCurveTo(86, 84, 108, 86, 118, 64); c.bezierCurveTo(108, 68, 100, 62, 95, 58); c.bezierCurveTo(90, 50, 98, 40, 92, 34); c.bezierCurveTo(85, 29, 79, 36, 83, 42); c.bezierCurveTo(88, 48, 83, 56, 84, 66); });
    fill(c, LINE, disc(c, 87, 37, 1.3));
    inked(c, '#e08a2c', () => { c.moveTo(82, 36); c.lineTo(74, 39); c.lineTo(82, 42); c.closePath(); }, 0.9);
    peony(c, 76, 46, 6.4);
  },
  bus(c) {
    cabin(c, '#c9d2b4', '#f0c98e', [[6, 32], [44, 32], [82, 32]], 8, 26);
    fill(c, '#7f8a68', () => c.rect(0, 76, 120, 20));
    him(c, 22, 42, [36, 74]);
    bouquet(c, 40, 76, BOUQUETS.bus);
    fist(c, 40, 78);
    granny(c, 65, 50, '#c25a45', '#6d7f9a');
    granny(c, 104, 50, '#4f8393', '#8c5a4a');
    granny(c, 85, 62, '#d9a94a', '#6f7d4e');
  },
  home(c) {
    fill(c, '#f3cf97', () => c.rect(0, 0, 120, 96));
    fill(c, '#f7e2b4', disc(c, 98, 30, 13));
    fill(c, '#a9b06c', () => { c.moveTo(0, 66); c.quadraticCurveTo(60, 56, 120, 68); c.lineTo(120, 96); c.lineTo(0, 96); });
    inked(c, '#f4ecd8', () => c.rect(4, 40, 34, 34));
    inked(c, '#a8543c', () => { c.moveTo(0, 42); c.lineTo(21, 20); c.lineTo(42, 42); c.closePath(); });
    inked(c, '#8fb3bf', () => c.rect(14, 50, 13, 12));
    him(c, 56, 48, [76, 68]);
    // Б.: коса, сукня, і вже тягнеться до квітки.
    inked(c, '#8c5a4a', () => { c.moveTo(84, 97); c.bezierCurveTo(88, 70, 92, 66, 100, 66); c.bezierCurveTo(108, 66, 113, 72, 117, 97); });
    inked(c, '#4a3222', disc(c, 100, 53, 12, 13.6));
    fill(c, BLANK, disc(c, 98.6, 56, 8, 9));
    for (let i = 0; i < 4; i += 1) inked(c, '#5d4230', disc(c, 110 + i * 0.6, 64 + i * 6.4, 3.6, 3.8), 0.7);
    stroke(c, LINE, 7.6, [[93, 76], [82, 72]]);
    stroke(c, SKIN, 5.6, [[93, 76], [82, 72]]);
    bouquet(c, 79, 66, BOUQUETS.home);
    fist(c, 79, 70);
  },
};

/** Малює кадр 120×96, розтягнутий до `width`. */
export function drawShot(c: C, shot: Shot, x: number, y: number, width: number): void {
  c.save();
  c.translate(x, y);
  c.scale(width / 120, width / 120);
  c.beginPath();
  c.rect(0, 0, 120, 96);
  c.clip();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  SCENES[shot](c);
  c.restore();
}

/** Букет окремо, для обкладинки: `x`, `y` — де його тримають. */
export function drawBouquet(c: C, x: number, y: number, scale: number): void {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.lineCap = 'round';
  bouquet(c, 0, 0, BOUQUETS.tram);
  c.restore();
}
