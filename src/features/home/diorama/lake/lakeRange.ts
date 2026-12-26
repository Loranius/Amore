// ============================================================
// Гори довкола озера (ADR-0282, ADR-0292): форма.
// ------------------------------------------------------------
// Гора — це не конус із шумом. Від вершини розходяться гребені, між ними
// вода вирізала кулуари; сніг лежить у кулуарах і на пологому, а гострий
// гребінь стоїть голим каменем. Тому кожна точка схилу знає, чи вона на
// гребені, чи в западині (`hollow`), і з цього ж числа беруться сніг, тінь
// у виїмці й місце для лісу.
//
// Гори стоять на всі 360°, а екран бачить із них кілька десятків градусів,
// тож ряд поділено на клини: відеочип бере лише ті, що в кадрі.
// ============================================================
import type { V3 } from '@/features/home/crystal3d/v2/sanctuary/brushes';
import { grainOf } from './lakeGrain';

const TAU = Math.PI * 2;

/** Скільки клинів у кожному колі: гір, хребта й лісу. */
export const LAKE_WEDGES = 12;

/** Клин, у якому лежить точка берега. */
export const wedgeOf = (x: number, z: number) => Math.floor((((Math.atan2(z, x) / TAU) % 1 + 1) % 1) * LAKE_WEDGES) % LAKE_WEDGES;

export interface MountainWedge {
  positions: Float32Array;
  /** 1 — засніжена грань, 0 — камінь; однаковий на всі три вершини. */
  snow: Float32Array;
  tone: Float32Array;
}

export interface MountainRange {
  wedges: MountainWedge[];
  /** Внутрішній край гряди, її підошва й висота найвищої вершини. */
  radius: number;
  base: number;
  height: number;
}

export interface LandPoint {
  y: number;
  /** 0 — гострий гребінь, 1 — дно кулуара; на рівному березі 0.5. */
  hollow: number;
}

interface RangeShape {
  radius: number;
  depth: number;
  height: number;
  peaks: number;
  /** Частка висоти, нижче якої вершин немає: хребет удалині має бути видно. */
  low: number;
  snowLine: number;
  columns: number;
  rows: number;
  /** Смуга рівного берега перед горами: лише в ближчого ряду. */
  bank: number;
}

const NEAR: RangeShape = { radius: 82, depth: 44, height: 13, peaks: 46, low: 0.3, snowLine: 0.42, columns: 1200, rows: 30, bank: 9 };
const FAR: RangeShape = { radius: 150, depth: 52, height: 21.5, peaks: 40, low: 0.56, snowLine: 0.5, columns: 1080, rows: 22, bank: 0 };

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** На скільки секторів поділено перелік вершин для швидкого пошуку. */
const SLICES = 72;
/** Шум, у якого гострий верх: 1 — гребінь. */
const crest = (n: number) => 1 - Math.abs(2 * n - 1);

/** Поверхня гряди: одна формула на сітку гір і на коріння дерев. */
function landOf(seed: string, key: string, base: number, shape: RangeShape): (x: number, z: number) => LandPoint {
  const { radius, depth, height, bank } = shape;
  const dice = grainOf(seed, `range:${key}`);
  const cracks = grainOf(seed, `range:${key}:cracks`);
  const peaks: { x: number; z: number; top: number; width: number; spurs: number; id: number }[] = [];
  for (let k = 0; k < shape.peaks; k += 1) {
    const s = dice.at(k, 1);
    const a = ((k + 0.7 * dice.at(k, 2)) / shape.peaks) * TAU;
    const r = radius + depth * (0.66 + 0.2 * dice.at(k, 3));
    const top = height * (shape.low + (0.9 - shape.low) * s * s + 0.1 * dice.at(k, 4));
    const width = ((TAU * radius) / shape.peaks) * (1.45 + 0.9 * s);
    peaks.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, top, width, spurs: 8 + Math.floor(dice.at(k, 5) * 4), id: k });
    // Плечі: нижчі вершини на гребенях, інакше кожна гора — намет.
    for (let m = 0; m < 3; m += 1) {
      const side = a + ((m - 1) * (0.55 + 0.3 * dice.at(k, 10 + m)) * width) / r;
      const back = r - width * (m === 1 ? 0.42 : 0.14) * (0.6 + 0.6 * dice.at(k, 20 + m));
      const share = (m === 1 ? 0.44 : 0.6) + 0.2 * dice.at(k, 30 + m);
      peaks.push({ x: Math.cos(side) * back, z: Math.sin(side) * back, top: top * share, width: width * (0.5 + 0.2 * share), spurs: 5 + Math.floor(dice.at(k, 40 + m) * 3), id: 100 + k * 4 + m });
    }
  }
  // Точка дивиться лише на гори свого сектора: їх півтори сотні на коло.
  const near = Array.from({ length: SLICES }, (_, i) => peaks.filter((p) => {
    const away = Math.abs((((Math.atan2(p.z, p.x) / TAU - (i + 0.5) / SLICES + 0.5) % 1) + 1) % 1 - 0.5) * TAU;
    return away < Math.asin(Math.min(1, p.width / Math.hypot(p.x, p.z))) + TAU / SLICES;
  }).sort((a, b) => b.top - a.top));
  return (x, z) => {
    const r = Math.hypot(x, z);
    const turn = Math.atan2(z, x) / TAU;
    let y = 0;
    let hollow = 0.5;
    for (const p of near[Math.floor((((turn % 1) + 1) % 1) * SLICES) % SLICES]!) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (Math.abs(dx) > p.width || Math.abs(dz) > p.width) continue;
      const d = Math.hypot(dx, dz) / p.width;
      if (d >= 1) continue;
      const body = (1 - d) ** 1.5;
      // На самій вершині гребені сходяться, біля підніжжя — розпливаються.
      const cut = Math.min(1, d * 5) * (1 - d) ** 1.3;
      // Навіть найвищий гребінь цієї гори нижчий за вже знайдений схил.
      if (p.top * (body + cut * 0.46) <= y) continue;
      const around = Math.atan2(dz, dx) / TAU;
      // Гребені звиваються: кут зсувається з відстанню від вершини.
      const bend = 0.05 * (cracks.plane(d * 5, p.id) - 0.5);
      const main = crest(dice.ring(around + bend, p.spurs, p.id * 7 + d * 1.1));
      const fine = crest(cracks.ring(around + bend * 2, p.spurs * 3, p.id * 7 + d * 2.6));
      const h = p.top * (body + cut * (0.62 * (main - 0.5) + 0.3 * (fine - 0.5)));
      if (h > y) {
        y = h;
        hollow = 1 - (0.68 * main + 0.32 * fine);
      }
    }
    const rough = 0.6 * crest(cracks.plane(x * 0.34, z * 0.34)) + 0.4 * crest(cracks.plane(x * 0.8, z * 0.8)) - 0.5;
    const rise = smooth(radius + bank * 0.6, radius + bank + depth * 0.16, r);
    const top = Math.max(0, y * rise + rough * Math.min(1, y / (height * 0.2)) * height * 0.075);
    if (bank === 0) return { y: base + top * smooth(radius, radius + depth * 0.1, r), hollow };
    // Берег: миси й затоки, далі земля полого піднімається до гір.
    const edge = radius + 1.5 + bank * 0.42 * dice.ring(turn, 46, 900) + 1.4 * dice.ring(turn, 130, 901);
    const shore = 0.72 * smooth(edge - 1, edge + 1.6, r) + 0.9 * smooth(edge, edge + bank * 1.6, r) * (0.4 + dice.plane(x * 0.13, z * 0.13));
    return { y: base + shore + top, hollow };
  };
}

function buildRange(seed: string, key: string, base: number, shape: RangeShape): MountainRange {
  const { radius, depth, height, snowLine, columns, rows } = shape;
  const land = landOf(seed, key, base, shape);
  const jig = grainOf(seed, `range:${key}:grid`);
  interface Node { at: V3; hollow: number }
  const grid: Node[][] = [];
  for (let i = 0; i < rows; i += 1) {
    const ring: Node[] = [];
    for (let j = 0; j < columns; j += 1) {
      const a = ((j + (i % 2) * 0.5 + 0.5 * (jig.at(i, j) - 0.5)) / columns) * TAU;
      const r = radius + depth * ((i + (i === 0 ? 0 : 0.55 * (jig.at(i, j + 5000) - 0.5))) / (rows - 1));
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const { y, hollow } = land(x, z);
      ring.push({ at: [x, y, z], hollow });
    }
    grid.push(ring);
  }
  const faces = 2 * (rows - 1) * columns;
  const per = columns / LAKE_WEDGES;
  const wedges = Array.from({ length: LAKE_WEDGES }, (_, w): MountainWedge => {
    const from = Math.round(w * per);
    const to = Math.round((w + 1) * per);
    const count = (faces / columns) * (to - from);
    const positions = new Float32Array(count * 9);
    const snow = new Float32Array(count * 3);
    const tone = new Float32Array(count * 3);
    let t = 0;
    const face = (a: Node, b: Node, c: Node, q: number) => {
      const [ax, ay, az] = a.at;
      const [ux, uy, uz] = [b.at[0] - ax, b.at[1] - ay, b.at[2] - az];
      const [vx, vy, vz] = [c.at[0] - ax, c.at[1] - ay, c.at[2] - az];
      const ny = uz * vx - ux * vz;
      const flat = Math.abs(ny) / (Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) || 1);
      const h = ((a.at[1] + b.at[1] + c.at[1]) / 3 - base) / height;
      const hollow = (a.hollow + b.hollow + c.hollow) / 3;
      // Сніг: вище, положистіше, у западині. Гострий гребінь здуває вітер.
      const white = h + (flat - 0.7) * 0.36 + (hollow - 0.5) * 0.7 + (q - 0.5) * 0.07 > snowLine ? 1 : 0;
      positions.set(a.at, t * 9);
      positions.set(b.at, t * 9 + 3);
      positions.set(c.at, t * 9 + 6);
      const shade = 1.12 - (white ? 0.14 : 0.34) * hollow + 0.12 * (q - 0.5);
      for (let k = 0; k < 3; k += 1) { snow[t * 3 + k] = white; tone[t * 3 + k] = shade; }
      t += 1;
    };
    for (let i = 0; i + 1 < rows; i += 1) {
      for (let j = from; j < to; j += 1) {
        const k = (j + 1) % columns;
        const [a, b, c, d] = [grid[i]![j]!, grid[i]![k]!, grid[i + 1]![j]!, grid[i + 1]![k]!];
        const [p, q] = [jig.at(i, j + 10_000), jig.at(i, j + 20_000)];
        if (i % 2 === 0) { face(a, b, c, p); face(b, d, c, q); }
        else { face(a, d, c, p); face(a, b, d, q); }
      }
    }
    return { positions, snow, tone };
  });
  return { wedges, radius, base, height };
}

const baseOf = (water: number) => water - 0.5;

/** Два ряди гір: ближчий із берегом і лісом та далекий хребет у серпанку. */
export function buildMountains(seed: string, water: number): { near: MountainRange; far: MountainRange } {
  const base = baseOf(water);
  return { near: buildRange(seed, 'near', base, NEAR), far: buildRange(seed, 'far', base, FAR) };
}

/** Земля ближчого берега: на ній стоїть ліс. */
export function lakeShoreLand(seed: string, water: number): { at: (x: number, z: number) => LandPoint; radius: number; height: number } {
  return { at: landOf(seed, 'near', baseOf(water), NEAR), radius: NEAR.radius, height: NEAR.height };
}
