// Підозрювані у справі про останній кадр. Кожного намальовано кодом: свій вигляд, свої кольори.
export type Suspect = 'agent' | 'goose' | 'forester' | 'robot' | 'guide';

type C = CanvasRenderingContext2D;
type Shape = (color: string, draw: () => void) => void;

const GROUND: Readonly<Record<Suspect, string>> = { agent: '#b9c4c6', goose: '#d8c896', forester: '#b4bd92', robot: '#c9b9a4', guide: '#e3c49a' };

const DRAW: Readonly<Record<Suspect, (c: C, shape: Shape) => void>> = {
  // Костюм є, краватка є, обличчя ніхто не роздивився.
  agent(c, shape) {
    shape('#1b2430', () => { c.moveTo(4, 100); c.bezierCurveTo(8, 74, 26, 70, 50, 70); c.bezierCurveTo(74, 70, 92, 74, 96, 100); });
    shape('#fbfaf4', () => { c.moveTo(38, 70); c.lineTo(62, 70); c.lineTo(50, 98); });
    shape('#33506e', () => { c.moveTo(46, 72); c.lineTo(54, 72); c.lineTo(55, 92); c.lineTo(50, 99); c.lineTo(45, 92); });
    shape('#d9b793', () => { c.ellipse(50, 44, 18, 23, 0, 0, Math.PI * 2); c.rect(43, 60, 14, 12); });
    shape('#3b3430', () => { c.moveTo(31, 42); c.bezierCurveTo(28, 14, 72, 14, 69, 42); c.bezierCurveTo(64, 30, 40, 28, 31, 42); });
    shape('#14181d', () => { c.roundRect(32, 38, 16, 10, 3); c.roundRect(52, 38, 16, 10, 3); c.rect(46, 40, 8, 3); });
    shape('#8a5f48', () => c.rect(44, 57, 12, 1.8));
  },
  goose(c, shape) {
    shape('#f6f2e6', () => { c.moveTo(10, 100); c.bezierCurveTo(14, 78, 32, 76, 40, 70); c.lineTo(38, 36); c.lineTo(60, 36); c.lineTo(62, 72); c.bezierCurveTo(74, 78, 88, 84, 90, 100); });
    shape('#f6f2e6', () => c.ellipse(49, 30, 17, 15, 0, 0, Math.PI * 2));
    shape('#e0872e', () => { c.moveTo(61, 24); c.lineTo(88, 32); c.lineTo(62, 38); });
    shape('#a85a1c', () => { c.moveTo(63, 31); c.lineTo(86, 32); c.lineTo(63, 33.4); });
    shape('#1f1c18', () => c.arc(54, 26, 2.8, 0, Math.PI * 2));
    // Брова, що все про тебе знає.
    shape('#1f1c18', () => { c.moveTo(47, 21); c.lineTo(60, 17.4); c.lineTo(60, 19.8); c.lineTo(48, 23); });
    shape('#3f8f8c', () => { c.moveTo(37, 62); c.lineTo(63, 62); c.lineTo(64, 71); c.lineTo(36, 71); });
    shape('#3f8f8c', () => { c.moveTo(42, 68); c.lineTo(34, 88); c.lineTo(44, 86); c.lineTo(50, 70); });
  },
  // Капелюх із мохом і борода до пояса: рудий, як сам ліс.
  forester(c, shape) {
    shape('#5d5236', () => { c.moveTo(0, 100); c.bezierCurveTo(6, 72, 26, 68, 50, 68); c.bezierCurveTo(74, 68, 94, 72, 100, 100); });
    shape('#d6a27c', () => c.ellipse(50, 46, 25, 25, 0, 0, Math.PI * 2));
    shape('#a4552a', () => { c.moveTo(24, 46); c.bezierCurveTo(22, 78, 36, 98, 50, 100); c.bezierCurveTo(64, 98, 78, 78, 76, 46); c.bezierCurveTo(70, 58, 60, 57, 50, 58); c.bezierCurveTo(40, 57, 30, 58, 24, 46); });
    shape('#c0714a', () => c.ellipse(50, 50, 7, 5.6, 0, 0, Math.PI * 2));
    shape('#7a3d1c', () => { c.moveTo(34, 38); c.lineTo(46, 41); c.lineTo(46, 44); c.lineTo(34, 41.6); c.moveTo(66, 38); c.lineTo(54, 41); c.lineTo(54, 44); c.lineTo(66, 41.6); });
    shape('#26201a', () => { c.arc(41, 46, 2.2, 0, Math.PI * 2); c.arc(59, 46, 2.2, 0, Math.PI * 2); });
    shape('#6b4a2c', () => { c.ellipse(50, 30, 38, 7, 0, 0, Math.PI * 2); });
    shape('#7d5834', () => { c.moveTo(28, 29); c.bezierCurveTo(30, 6, 70, 6, 72, 29); });
    shape('#6f8d3c', () => { c.ellipse(36, 23, 10, 5, -0.2, 0, Math.PI * 2); c.ellipse(48, 26, 9, 4, 0, 0, Math.PI * 2); });
    shape('#d9572e', () => c.ellipse(63, 13, 8, 5, 0.2, Math.PI, Math.PI * 2));
    shape('#f3ead6', () => c.rect(61, 13, 4, 8));
  },
  // Чорна, руда шия, бейдж. І дуже чесні очі.
  guide(c, shape) {
    shape('#1f1b1a', () => { c.moveTo(8, 100); c.bezierCurveTo(12, 78, 28, 72, 50, 72); c.bezierCurveTo(72, 72, 88, 78, 92, 100); });
    shape('#b9682f', () => { c.moveTo(24, 82); c.bezierCurveTo(32, 66, 68, 66, 76, 82); c.bezierCurveTo(68, 96, 32, 96, 24, 82); });
    shape('#1f1b1a', () => { c.moveTo(22, 40); c.lineTo(17, 4); c.lineTo(44, 24); c.moveTo(78, 40); c.lineTo(83, 4); c.lineTo(56, 24); });
    shape('#c98a66', () => { c.moveTo(26, 30); c.lineTo(22, 13); c.lineTo(36, 25); c.moveTo(74, 30); c.lineTo(78, 13); c.lineTo(64, 25); });
    shape('#1f1b1a', () => c.ellipse(50, 46, 30, 27, 0, 0, Math.PI * 2));
    shape('#b9682f', () => { c.ellipse(29, 57, 9, 11, 0.5, 0, Math.PI * 2); c.moveTo(80, 57); c.ellipse(71, 57, 9, 11, -0.5, 0, Math.PI * 2); });
    shape('#c97a3c', () => { c.ellipse(38, 35, 4.2, 3, -0.3, 0, Math.PI * 2); c.moveTo(66, 35); c.ellipse(62, 35, 4.2, 3, 0.3, 0, Math.PI * 2); });
    shape('#efe2cd', () => c.ellipse(50, 61, 15, 12.5, 0, 0, Math.PI * 2));
    shape('#5b3418', () => { c.arc(38, 44, 5, 0, Math.PI * 2); c.moveTo(67, 44); c.arc(62, 44, 5, 0, Math.PI * 2); });
    shape('#0d0b0b', () => { c.arc(39.5, 44, 3, 0, Math.PI * 2); c.moveTo(66.5, 44); c.arc(63.5, 44, 3, 0, Math.PI * 2); });
    shape('#ffffff', () => { c.arc(40.5, 42.4, 1.2, 0, Math.PI * 2); c.moveTo(65.7, 42.4); c.arc(64.5, 42.4, 1.2, 0, Math.PI * 2); });
    shape('#15110f', () => c.ellipse(50, 55, 5.6, 4.2, 0, 0, Math.PI * 2));
    shape('#5b3f33', () => { c.moveTo(41, 64); c.bezierCurveTo(46, 68, 54, 68, 59, 64); c.lineTo(59, 65.4); c.bezierCurveTo(54, 70, 46, 70, 41, 65.4); });
    shape('#fbfaf4', () => c.roundRect(40, 82, 20, 15, 2));
    shape('#33506e', () => c.rect(40, 82, 20, 4.4));
    shape('#8b8479', () => { c.rect(43, 89, 14, 1.6); c.rect(43, 92.4, 9, 1.6); });
  },
  robot(c, shape) {
    shape('#b7703f', () => { c.roundRect(20, 72, 60, 34, 6); });
    shape('#8d9490', () => c.rect(44, 62, 12, 12));
    shape('#c9ccc2', () => c.roundRect(22, 22, 56, 42, 9));
    shape('#2a3230', () => c.roundRect(29, 30, 42, 22, 5));
    shape('#58645f', () => { c.rect(35, 40, 9, 2.4); c.rect(56, 40, 9, 2.4); });
    shape('#8d9490', () => { c.rect(48.8, 10, 2.4, 13); c.arc(50, 9, 3.4, 0, Math.PI * 2); });
    shape('#8d9490', () => { for (let i = 0; i < 5; i += 1) c.rect(36 + i * 6, 56, 3, 4); });
  },
};

/** Фото до протоколу: квадрат, `size` пікселів. */
export function drawSuspect(c: C, who: Suspect, size: number): void {
  c.save();
  c.scale(size / 100, size / 100);
  const shape: Shape = (color, draw) => { c.fillStyle = color; c.beginPath(); draw(); c.fill(); };
  shape(GROUND[who], () => c.rect(0, 0, 100, 100));
  DRAW[who](c, shape);
  c.fillStyle = 'rgb(150 104 48 / .1)';
  c.fillRect(0, 0, 100, 100);
  c.restore();
}
