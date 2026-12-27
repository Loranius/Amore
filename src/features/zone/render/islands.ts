// Поки живі лише острівці довкола доказів, друге місто потрібне тільки там.
// Тут сітку ділять надвоє: трикутники біля острівців і решта. Решта малюється
// звичайним матеріалом, без відкидання фрагментів, — інакше телефон до самого
// артефакта тягнув би обидва міста цілком.
import * as THREE from 'three';

export interface Island {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

export interface Split {
  /** Ті самі вершини, інший порядок: спершу трикутники біля острівців. */
  readonly geometry: THREE.BufferGeometry;
  /** Скільки індексів біля острівців. */
  near: number;
}

export function createSplit(source: THREE.BufferGeometry): Split {
  const index = source.getIndex();
  if (!index) throw new Error('zone: a split needs an indexed geometry');
  const geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  // Масив свій і повного розміру: перерозклад лише переписує його на місці.
  geometry.setIndex(new THREE.BufferAttribute(index.array.slice(), 1));
  return { geometry, near: 0 };
}

/** Рослина цілком належить тому місту, де її корінь, тож міряємо від кореня. */
const anchor = (geometry: THREE.BufferGeometry) => geometry.getAttribute('aRoot') ?? geometry.getAttribute('position');

export function resplit(split: Split, source: THREE.BufferGeometry, islands: readonly Island[]): void {
  const at = anchor(source);
  const from = source.getIndex()!.array;
  const index = split.geometry.getIndex()!;
  const to = index.array;
  const isNear = (first: number): boolean => {
    const a = from[first]!, b = from[first + 1]!, c = from[first + 2]!;
    const ax = at.getX(a), bx = at.getX(b), cx = at.getX(c);
    const ay = at.getY(a), by = at.getY(b), cy = at.getY(c);
    const az = at.getZ(a), bz = at.getZ(b), cz = at.getZ(c);
    return islands.some(({ x, y, z, radius }) => {
      // До коробки трикутника: довга стіна сягає острівця й тоді, коли кути її далеко.
      const dx = Math.max(Math.min(ax, bx, cx) - x, 0, x - Math.max(ax, bx, cx));
      const dy = Math.max(Math.min(ay, by, cy) - y, 0, y - Math.max(ay, by, cy));
      const dz = Math.max(Math.min(az, bz, cz) - z, 0, z - Math.max(az, bz, cz));
      return dx * dx + dy * dy + dz * dz < radius * radius;
    });
  };
  const near: number[] = [];
  const away: number[] = [];
  for (let i = 0; i < from.length; i += 3) (isNear(i) ? near : away).push(i);
  let write = 0;
  for (const first of [...near, ...away]) {
    for (let k = 0; k < 3; k += 1) { to[write] = from[first + k]!; write += 1; }
  }
  index.needsUpdate = true;
  split.near = near.length * 3;
  split.geometry.clearGroups();
  split.geometry.addGroup(0, split.near, 0);
  split.geometry.addGroup(split.near, from.length - split.near, 1);
}
