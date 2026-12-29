// Портрети з вицвілими обличчями: лишились зачіски, сукні й руки. Та, кого шукають,
// крутить пасмо; решта в ательє робить щось інше. Малюються кодом: і для аркуша в минулому, і для загадки.
export type Hair = 'braid' | 'scarf' | 'loose' | 'tail';
/** Що роблять руки. */
export type Pose = 'twist' | 'chin' | 'wave' | 'flower' | 'none';
export interface Look { readonly pose: Pose; readonly dress: string }

const HAIR = '#4a3222', LOCK = '#5d4230', SKIN = '#e8d3b8', FADED = '#f4ead6';
const DRESS: Readonly<Record<Hair, string>> = { braid: '#5f7f8c', scarf: '#8c5a4a', loose: '#7a8456', tail: '#a8894a' };
const GROUND: Readonly<Record<Hair, string>> = { braid: '#c9bd9e', scarf: '#bcc0ae', loose: '#cfc0a2', tail: '#c2b697' };

export const HAIRS: readonly Hair[] = ['braid', 'scarf', 'loose', 'tail'];

/** Малює в прямокутник 100×125, розтягнутий до `width`. */
export function drawPortrait(c: CanvasRenderingContext2D, hair: Hair, x: number, y: number, width: number, { pose, dress }: Look = { pose: 'twist', dress: DRESS[hair] }): void {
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
  shape(dress, () => { c.moveTo(10, 125); c.bezierCurveTo(14, 98, 32, 92, 50, 92); c.bezierCurveTo(68, 92, 86, 98, 90, 125); });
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
  drawHand(c, shape, pose);
  // Подих старого фото.
  c.fillStyle = 'rgb(150 104 48 / .16)';
  c.fillRect(0, 0, 100, 125);
  c.restore();
}

type Shape = (color: string, draw: () => void) => void;

function drawHand(c: CanvasRenderingContext2D, shape: Shape, pose: Pose): void {
  c.lineCap = 'round';
  if (pose === 'none') return;
  if (pose === 'chin') {
    // Підперла щоку: кулак під підборіддям, лікоть унизу.
    shape(SKIN, () => { c.moveTo(74, 125); c.lineTo(62, 90); c.bezierCurveTo(56, 84, 56, 76, 64, 75); c.bezierCurveTo(72, 74, 76, 80, 75, 88); c.lineTo(90, 125); });
    knuckles(c, [[61, 79, 66, 78], [61, 83, 67, 82]]);
    return;
  }
  if (pose === 'wave') {
    // Махає: розкрита долоня збоку.
    shape(SKIN, () => { c.moveTo(80, 125); c.lineTo(82, 84); c.lineTo(90, 84); c.lineTo(94, 125); });
    shape(SKIN, () => c.ellipse(86, 76, 7.4, 8.6, 0, 0, Math.PI * 2));
    c.strokeStyle = SKIN;
    c.lineWidth = 3.4;
    for (const [bx, by, ex, ey] of [[80, 72, 76, 60], [84, 69, 82, 55], [88, 69, 89, 55], [92, 72, 96, 60]] as const) { c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke(); }
    return;
  }
  if (pose === 'flower') {
    // Поправляє квітку біля скроні.
    shape(SKIN, () => { c.moveTo(92, 125); c.bezierCurveTo(98, 100, 92, 76, 84, 60); c.lineTo(75, 48); c.lineTo(71, 50); c.lineTo(78, 64); c.bezierCurveTo(82, 82, 82, 106, 80, 125); });
    for (let i = 0; i < 6; i += 1) shape('#f4e4ea', () => c.ellipse(70 + Math.cos((i * Math.PI) / 3) * 6, 40 + Math.sin((i * Math.PI) / 3) * 6, 4.6, 3.4, (i * Math.PI) / 3, 0, Math.PI * 2));
    shape('#d9a53c', () => c.arc(70, 40, 3.6, 0, Math.PI * 2));
    return;
  }
  // Крутить пасмо: те, за чим її впізнати.
  c.strokeStyle = LOCK;
  c.lineWidth = 3.4;
  c.beginPath();
  c.moveTo(71, 48);
  c.bezierCurveTo(80, 58, 66, 64, 76, 70);
  c.bezierCurveTo(84, 75, 70, 80, 77, 84);
  c.stroke();
  shape(SKIN, () => { c.moveTo(92, 125); c.bezierCurveTo(96, 104, 88, 92, 80, 84); c.lineTo(73, 70); c.lineTo(68, 66); c.lineTo(67, 70); c.lineTo(72, 82); c.bezierCurveTo(74, 94, 80, 108, 80, 125); });
  knuckles(c, [[73, 74, 70, 68], [77, 76, 74, 69]]);
}

function knuckles(c: CanvasRenderingContext2D, marks: readonly (readonly [number, number, number, number])[]): void {
  c.strokeStyle = 'rgb(120 84 50 / .55)';
  c.lineWidth = 1;
  for (const [ax, ay, bx, by] of marks) { c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); }
}
