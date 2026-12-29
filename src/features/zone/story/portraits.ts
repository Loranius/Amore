// Чотири портрети однієї дівчини. Обличчя вицвіли, лишились зачіски й рука, що
// крутить пасмо. Малюються кодом: і для аркуша в минулому, і для загадки.
export type Hair = 'braid' | 'scarf' | 'loose' | 'tail';

const HAIR = '#4a3222', LOCK = '#5d4230', SKIN = '#e8d3b8', FADED = '#f4ead6';
const DRESS: Readonly<Record<Hair, string>> = { braid: '#5f7f8c', scarf: '#8c5a4a', loose: '#7a8456', tail: '#a8894a' };
const GROUND: Readonly<Record<Hair, string>> = { braid: '#c9bd9e', scarf: '#bcc0ae', loose: '#cfc0a2', tail: '#c2b697' };

export const isHair = (id: string): id is Hair => Object.hasOwn(DRESS, id);

/** Малює в прямокутник 100×125, розтягнутий до `width`. */
export function drawPortrait(c: CanvasRenderingContext2D, hair: Hair, x: number, y: number, width: number): void {
  c.save();
  c.translate(x, y);
  c.scale(width / 100, width / 100);
  c.beginPath();
  c.rect(0, 0, 100, 125);
  c.clip();
  const shape = (color: string, draw: () => void) => { c.fillStyle = color; c.beginPath(); draw(); c.fill(); };
  shape(GROUND[hair], () => c.rect(0, 0, 100, 125));
  // Волосся за плечима.
  if (hair === 'loose') shape(HAIR, () => { c.moveTo(26, 48); c.bezierCurveTo(14, 84, 20, 108, 28, 112); c.lineTo(74, 112); c.bezierCurveTo(82, 106, 86, 82, 74, 48); });
  if (hair === 'tail') shape(HAIR, () => { c.moveTo(62, 20); c.bezierCurveTo(96, 14, 96, 58, 84, 84); c.bezierCurveTo(84, 60, 78, 42, 62, 34); });
  shape(DRESS[hair], () => { c.moveTo(10, 125); c.bezierCurveTo(14, 98, 32, 92, 50, 92); c.bezierCurveTo(68, 92, 86, 98, 90, 125); });
  shape(SKIN, () => c.rect(43, 74, 14, 22));
  shape(HAIR, () => c.ellipse(50, 48, 27, 31, 0, 0, Math.PI * 2));
  shape(SKIN, () => c.ellipse(50, 55, 20, 25, 0, 0, Math.PI * 2));
  // Вицвіле обличчя: світла пляма, що розтеклась за край.
  const fade = c.createRadialGradient(50, 54, 6, 50, 54, 31);
  fade.addColorStop(0, FADED);
  fade.addColorStop(0.62, 'rgb(244 234 214 / .94)');
  fade.addColorStop(1, 'rgb(244 234 214 / 0)');
  shape(HAIR, () => { c.moveTo(27, 50); c.bezierCurveTo(26, 14, 74, 14, 73, 50); c.bezierCurveTo(68, 34, 56, 30, 47, 31); c.bezierCurveTo(38, 32, 30, 40, 27, 50); });
  c.fillStyle = fade;
  c.fillRect(0, 0, 100, 125);
  if (hair === 'braid') {
    for (let i = 0; i < 6; i += 1) shape(i % 2 ? HAIR : LOCK, () => c.ellipse(29 - i * 0.6, 70 + i * 8.4, 6.4 - i * 0.5, 6, i % 2 ? 0.5 : -0.5, 0, Math.PI * 2));
    shape('#a8323a', () => c.rect(22, 116, 8, 4));
  }
  if (hair === 'scarf') {
    shape('#b4473c', () => { c.moveTo(22, 54); c.bezierCurveTo(18, 8, 82, 8, 78, 54); c.bezierCurveTo(74, 30, 60, 26, 50, 26); c.bezierCurveTo(40, 26, 26, 30, 22, 54); });
    shape('#b4473c', () => { c.moveTo(24, 50); c.lineTo(31, 74); c.lineTo(48, 86); c.lineTo(52, 86); c.lineTo(69, 74); c.lineTo(76, 50); c.lineTo(72, 80); c.lineTo(56, 94); c.lineTo(44, 94); c.lineTo(28, 80); });
    for (const [px, py] of [[34, 22], [50, 16], [66, 22], [27, 38], [73, 38], [42, 22], [58, 22]] as const) shape('#f0dcae', () => c.arc(px, py, 1.7, 0, Math.PI * 2));
  }
  if (hair === 'tail') shape('#a8323a', () => c.ellipse(66, 24, 4, 7, 0.5, 0, Math.PI * 2));
  // Рука крутить пасмо: те, за чим її впізнати.
  c.strokeStyle = LOCK;
  c.lineWidth = 3.4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(71, 48);
  c.bezierCurveTo(80, 58, 66, 64, 76, 70);
  c.bezierCurveTo(84, 75, 70, 80, 77, 84);
  c.stroke();
  shape(SKIN, () => { c.moveTo(92, 125); c.bezierCurveTo(96, 104, 88, 92, 80, 84); c.lineTo(73, 70); c.lineTo(68, 66); c.lineTo(67, 70); c.lineTo(72, 82); c.bezierCurveTo(74, 94, 80, 108, 80, 125); });
  c.strokeStyle = 'rgb(120 84 50 / .55)';
  c.lineWidth = 1;
  for (const [ax, ay, bx, by] of [[73, 74, 70, 68], [77, 76, 74, 69]] as const) { c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); }
  // Подих старого фото.
  c.fillStyle = 'rgb(150 104 48 / .16)';
  c.fillRect(0, 0, 100, 125);
  c.restore();
}
