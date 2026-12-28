// Рослини: картки з листям, схрещені навколо стовбура. Тисячі рослин — одна
// сітка: телефонові дешевше намалювати її за раз, ніж тисячі разів спитати.
import * as THREE from 'three';
import type { Cell, Plant } from './assets';

/** Зелень під ногами: дві картки замість трьох. */
export const LOW: ReadonlySet<string> = new Set([
  'grass', 'weeds', 'dry', 'flowers', 'roses', 'tulips',
  'straw', 'straw2', 'sedge', 'fern', 'berry', 'heather', 'chanterelle', 'dock',
  'wheat', 'meadow', 'daisies', 'sunflower', 'sunrow', 'mallow',
]);
/** Цвіт: його колір шейдер не чіпає, а в тихому місті він стулений. */
const BLOOM = new Set(['flowers', 'roses', 'tulips', 'heather', 'chanterelle', 'daisies', 'sunflower', 'sunrow', 'mallow']);

export interface Foliage {
  readonly geometry: THREE.BufferGeometry;
  /** Скільки індексів займають дерева й кущі: дрібну траву можна не домальовувати. */
  readonly woody: number;
}

/**
 * `grounded` — корінь кожної рослини на землі, навіть якщо картка вища: крона
 * сидить на справжньому стовбурі й мусить з'являтись разом із ним.
 */
export function buildFoliage(plants: readonly Plant[], kinds: Readonly<Record<string, Cell>>, grounded = false): Foliage {
  const names = Object.keys(kinds);
  const isLow = (plant: Plant) => LOW.has(names[plant[0]]!);
  const ordered = [...plants.filter((p) => !isLow(p)), ...plants.filter(isLow)];
  const position: number[] = [], normal: number[] = [], uv: number[] = [];
  const root: number[] = [], tint: number[] = [], data: number[] = [], index: number[] = [];
  let woody = 0;
  for (const plant of ordered) {
    const [kind, x, y, z, height, yaw, r, g, b, sky, sun] = plant;
    const name = names[kind]!;
    const [u, v, w, h, wide, high] = kinds[name]!;
    const low = LOW.has(name);
    const half = (height * wide) / high / 2;
    const cards = low ? 2 : 3;
    for (let i = 0; i < cards; i += 1) {
      const angle = yaw + (i * Math.PI) / cards;
      const cos = Math.cos(angle) * half, sin = Math.sin(angle) * half;
      const first = position.length / 3;
      for (const [side, up] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
        position.push(x + cos * side, y + height * up, z - sin * side);
        normal.push(Math.sin(angle), 0, Math.cos(angle));
        uv.push(u + ((side + 1) / 2) * w, 1 - v - h + up * h);
        root.push(x, grounded ? 0 : y, z);
        tint.push(r, g, b, yaw * 7);
        data.push(sky, sun, height * up, BLOOM.has(name) ? 1 : 0);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    if (!low) woody = index.length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 3));
  geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 4));
  geometry.setAttribute('aPlant', new THREE.Float32BufferAttribute(data, 4));
  geometry.setIndex(index);
  return { geometry, woody };
}
