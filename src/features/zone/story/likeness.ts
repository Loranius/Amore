// Фоторобот Д.: яким він прибіг до колеса. П'ять частин згори вниз, кожна
// гортається окремо. Малюється кодом, тим самим контуром, що й комікс.
import { bow, disc, fill, inked, peony, stroke } from './comic';

export const PARTS = ['hair', 'cheek', 'shirt', 'hands', 'shoes'] as const;
export type Part = (typeof PARTS)[number];

type C = CanvasRenderingContext2D;
const SKIN = '#e8c9a6', BLANK = '#f3e6d0', DARK = '#33261d', LINE = '#2c241c', SHIRT = '#7fa3b5', LEAF = '#5d7a45';

const HAIR: Readonly<Record<string, (c: C) => void>> = {
  neat(c) {
    inked(c, DARK, () => { c.moveTo(32, 38); c.bezierCurveTo(28, 8, 72, 8, 68, 38); c.bezierCurveTo(64, 26, 54, 24, 40, 25); c.bezierCurveTo(36, 28, 34, 32, 32, 38); });
    stroke(c, '#6b523f', 1.2, [[41, 24], [44, 16]]);
  },
  up(c) {
    inked(c, DARK, () => {
      c.moveTo(32, 38);
      for (const [x, y] of [[25, 24], [34, 25], [31, 8], [42, 19], [46, 2], [53, 18], [64, 4], [62, 20], [76, 14], [67, 26], [68, 38]] as const) c.lineTo(x, y);
      c.bezierCurveTo(62, 27, 40, 27, 32, 38);
    });
  },
  cap(c) {
    fill(c, DARK, () => { c.rect(32, 28, 4, 12); c.rect(64, 28, 4, 12); });
    inked(c, '#8a7a5c', () => { c.moveTo(30, 29); c.bezierCurveTo(26, 6, 74, 6, 70, 29); c.closePath(); });
    inked(c, '#6d5f45', () => { c.moveTo(30, 28); c.lineTo(80, 28); c.quadraticCurveTo(78, 34, 66, 32); c.lineTo(30, 32); c.closePath(); });
  },
  curls(c) {
    for (const [x, y] of [[33, 34], [32, 25], [38, 18], [46, 14], [55, 14], [62, 18], [68, 25], [67, 34], [44, 23], [56, 23]] as const) inked(c, '#7a4a2c', disc(c, x, y, 6.6), 0.9);
  },
};

const CHEEK: Readonly<Record<string, (c: C) => void>> = {
  clean() { /* щока як щока */ },
  pillow(c) {
    // Складки наволочки: навскоси через усю щоку.
    for (const [ax, ay, bx, by] of [[52, 36, 64, 42], [51, 41, 64, 47.5], [51, 46.5, 61, 52]] as const) stroke(c, '#dc9a84', 2.6, [[ax, ay], [bx, by]]);
  },
  kiss(c) {
    fill(c, '#c2344e', () => { c.moveTo(52, 45); c.quadraticCurveTo(54, 40, 57.5, 43); c.quadraticCurveTo(61, 40, 63, 45); c.quadraticCurveTo(57.5, 52, 52, 45); });
    stroke(c, BLANK, 0.9, [[53, 45], [62, 45]]);
  },
  plaster(c) {
    c.save();
    c.translate(58, 45);
    c.rotate(-0.5);
    inked(c, '#e3b184', () => c.roundRect(-8, -3, 16, 6, 3), 0.9);
    fill(c, '#f1d3b0', () => c.rect(-2.6, -2.4, 5.2, 4.8));
    c.restore();
  },
};

const torso = (c: C, color: string) => inked(c, color, () => { c.moveTo(26, 112); c.bezierCurveTo(24, 78, 28, 66, 42, 62); c.lineTo(58, 62); c.bezierCurveTo(72, 66, 76, 78, 74, 112); c.closePath(); });
const SHIRTS: Readonly<Record<string, (c: C) => void>> = {
  neat(c) {
    torso(c, SHIRT);
    inked(c, '#dfe9ec', () => { c.moveTo(42, 61); c.lineTo(50, 70); c.lineTo(58, 61); c.lineTo(62, 68); c.lineTo(53, 76); c.lineTo(50, 71); c.lineTo(47, 76); c.lineTo(38, 68); c.closePath(); }, 0.9);
    stroke(c, LINE, 1, [[50, 72], [50, 111]]);
    for (const y of [80, 89, 98, 107]) fill(c, '#fbf5e6', disc(c, 53, y, 1.7));
  },
  askew(c) {
    torso(c, SHIRT);
    // Комір стирчить з одного боку, а права пола вийшла довша.
    inked(c, SHIRT, () => { c.moveTo(50, 70); c.lineTo(74, 96); c.lineTo(75, 122); c.lineTo(51, 120); c.closePath(); });
    inked(c, '#dfe9ec', () => { c.moveTo(41, 63); c.lineTo(49, 72); c.lineTo(45, 79); c.lineTo(35, 70); c.closePath(); }, 0.9);
    inked(c, '#dfe9ec', () => { c.moveTo(58, 57); c.lineTo(50, 67); c.lineTo(56, 72); c.lineTo(66, 61); c.closePath(); }, 0.9);
    stroke(c, LINE, 1, [[50, 70], [51, 120]]);
    for (const [ax, ay, bx, by] of [[46, 82, 54, 76], [46, 93, 54, 87], [46, 104, 54, 98]] as const) { stroke(c, LINE, 0.9, [[ax, ay], [bx, by]]); fill(c, '#fbf5e6', disc(c, bx, by, 1.8)); fill(c, LINE, disc(c, ax, ay, 1)); }
  },
  sailor(c) {
    torso(c, '#fbf7ec');
    c.save();
    c.beginPath();
    c.moveTo(26, 112); c.bezierCurveTo(24, 78, 28, 66, 42, 62); c.lineTo(58, 62); c.bezierCurveTo(72, 66, 76, 78, 74, 112);
    c.clip();
    for (let y = 68; y < 112; y += 8) fill(c, '#34597a', () => c.rect(20, y, 60, 3.4));
    c.restore();
  },
  jumper(c) {
    torso(c, '#b8503c');
    inked(c, '#9c4030', () => c.roundRect(40, 58, 20, 8, 3), 0.9);
    c.strokeStyle = '#f0dcae';
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 28; x <= 72; x += 4) c.lineTo(x, 84 + (((x - 28) / 4) % 2 ? 6 : 0));
    c.stroke();
  },
};

const arm = (c: C, sleeve: string) => {
  stroke(c, LINE, 11.6, [[71, 74], [77, 90], [64, 98]]);
  stroke(c, sleeve, 9.4, [[71, 74], [77, 90], [64, 98]]);
};
const HANDS: Readonly<Record<string, (c: C) => void>> = {
  one(c) {
    stroke(c, LEAF, 2, [[62, 106], [60, 78]]);
    inked(c, LEAF, disc(c, 65, 90, 5, 2.2, -0.7), 0.7);
    peony(c, 60, 74, 8);
  },
  bunch(c) {
    const spots = [[44, 84], [57, 78], [70, 80], [80, 88], [38, 94], [50, 92], [63, 90], [74, 97]] as const;
    for (const [x, y] of spots) stroke(c, LEAF, 1.8, [[62, 120], [62, 106], [x, y]]);
    for (const [x, y] of spots) peony(c, x, y, 8);
    bow(c, 62, 110, 6);
  },
  daisies(c) {
    const spots = [[50, 80], [61, 74], [72, 80], [55, 90], [67, 90]] as const;
    for (const [x, y] of spots) stroke(c, LEAF, 1.6, [[62, 116], [62, 104], [x, y]]);
    for (const [x, y] of spots) {
      for (let i = 0; i < 8; i += 1) inked(c, '#fffdf5', disc(c, x + Math.cos(i * 0.785) * 4.6, y + Math.sin(i * 0.785) * 4.6, 2.9, 1.7, i * 0.785), 0.5);
      inked(c, '#e8b23c', disc(c, x, y, 2.6), 0.5);
    }
  },
  umbrella(c) {
    stroke(c, LINE, 2.4, [[62, 118], [62, 58]]);
    inked(c, '#2f7fa8', () => { c.moveTo(62, 60); c.lineTo(70, 96); c.lineTo(66, 93); c.lineTo(62, 97); c.lineTo(58, 93); c.lineTo(54, 96); c.closePath(); });
  },
};

const shoe = (c: C, x: number, color: string, sole: string) => {
  inked(c, color, () => { c.moveTo(x - 8, 150); c.lineTo(x - 7, 141); c.lineTo(x + 4, 141); c.bezierCurveTo(x + 6, 146, x + 14, 145, x + 14, 152); c.lineTo(x - 8, 152); c.closePath(); });
  inked(c, sole, () => c.rect(x - 9, 151, 24, 3.4), 0.9);
};
const laces = (c: C, x: number) => { for (const y of [143, 146]) stroke(c, '#fbf5e6', 1.3, [[x - 1, y], [x + 6, y + 1]]); };
const SHOES: Readonly<Record<string, (c: C) => void>> = {
  pair(c) { for (const x of [36, 60]) { shoe(c, x, '#6b4630', '#3a2a1e'); laces(c, x); } },
  odd(c) {
    shoe(c, 36, '#6b4630', '#3a2a1e');
    laces(c, 36);
    shoe(c, 60, '#d9e4e8', '#c2453a');
    stroke(c, '#c2453a', 2, [[60, 149], [67, 144]]);
  },
  slippers(c) {
    for (const x of [36, 60]) {
      fill(c, SKIN, () => c.rect(x - 7, 138, 11, 10));
      inked(c, '#c98a9a', () => { c.moveTo(x - 9, 153); c.lineTo(x - 2, 144); c.bezierCurveTo(x + 6, 141, x + 15, 144, x + 15, 153); c.closePath(); });
      inked(c, '#fbf5e6', disc(c, x + 6, 145, 3.2), 0.8);
    }
  },
  wellies(c) { for (const x of [36, 60]) inked(c, '#4f7a4a', () => { c.moveTo(x - 9, 154); c.lineTo(x - 9, 126); c.lineTo(x + 6, 126); c.lineTo(x + 6, 143); c.bezierCurveTo(x + 14, 143, x + 16, 148, x + 16, 154); c.closePath(); }); },
};
const SLEEVES: Readonly<Record<string, string>> = { neat: SHIRT, askew: SHIRT, sailor: '#fbf7ec', jumper: '#b8503c' };

/** Що можна вибрати для кожної частини, у порядку гортання. */
export const CHOICES: Readonly<Record<Part, readonly string[]>> = {
  hair: Object.keys(HAIR), cheek: Object.keys(CHEEK), shirt: Object.keys(SHIRTS), hands: Object.keys(HANDS), shoes: Object.keys(SHOES),
};

/** Малює постать 100×160, розтягнуту до `width`; `look` — вибір за порядком `PARTS`. */
export function drawLikeness(c: C, look: readonly string[], width: number): void {
  const [hair, cheek, shirt, hands, shoes] = look as readonly [string, string, string, string, string];
  c.save();
  c.scale(width / 100, width / 100);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  fill(c, '#e6dabd', () => c.rect(0, 0, 100, 160));
  fill(c, '#d3c4a0', disc(c, 50, 155, 42, 4));
  for (const x of [32, 52]) inked(c, '#4a5560', () => c.rect(x, 106, 15, 37));
  SHOES[shoes]!(c);
  fill(c, SKIN, () => c.rect(44, 52, 12, 12));
  stroke(c, LINE, 11.6, [[29, 74], [23, 92], [27, 106]]);
  stroke(c, SLEEVES[shirt]!, 9.4, [[29, 74], [23, 92], [27, 106]]);
  inked(c, SKIN, disc(c, 27.5, 110, 5));
  SHIRTS[shirt]!(c);
  inked(c, SKIN, disc(c, 50, 38, 18, 20));
  fill(c, BLANK, disc(c, 50, 40, 14, 15.6));
  CHEEK[cheek]!(c);
  HAIR[hair]!(c);
  arm(c, SLEEVES[shirt]!);
  HANDS[hands]!(c);
  inked(c, SKIN, disc(c, 62, 102, 5));
  c.restore();
}
