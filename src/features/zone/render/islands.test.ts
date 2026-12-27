import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createSplit, resplit } from './islands';

const triangles = (geometry: THREE.BufferGeometry, from = 0, count = Infinity) => {
  const array = Array.from(geometry.getIndex()!.array).slice(from, from + count);
  return Array.from({ length: array.length / 3 }, (_, i) => array.slice(i * 3, i * 3 + 3).join());
};
const plane = () => new THREE.PlaneGeometry(100, 100, 20, 20).rotateX(-Math.PI / 2);

it('ділить сітку без втрат: біля острівця — усе, що він може зачепити', () => {
  const source = plane();
  const split = createSplit(source);
  resplit(split, source, [{ x: 20, y: 0, z: -10, radius: 8 }]);
  expect(split.near).toBeGreaterThan(0);
  expect(split.near).toBeLessThan(source.getIndex()!.count / 4);
  expect(triangles(split.geometry).sort()).toEqual(triangles(source).sort());
  // Жодна вершина решти не лежить усередині острівця.
  const at = source.getAttribute('position');
  for (const vertex of Array.from(split.geometry.getIndex()!.array).slice(split.near)) {
    expect(Math.hypot(at.getX(vertex) - 20, at.getZ(vertex) + 10)).toBeGreaterThanOrEqual(8 - 1e-6);
  }
});

it('довга стіна, що проходить крізь острівець, — біля нього, хоч кути й далеко', () => {
  const wall = new THREE.PlaneGeometry(200, 4);
  const split = createSplit(wall);
  resplit(split, wall, [{ x: 0, y: 0, z: 1, radius: 3 }]);
  expect(split.near).toBe(6);
});

it('перерозклад іде від джерела, а не від попереднього розкладу', () => {
  const source = plane();
  const split = createSplit(source);
  resplit(split, source, [{ x: 0, y: 0, z: 0, radius: 9 }]);
  resplit(split, source, []);
  expect(split.near).toBe(0);
  expect(triangles(split.geometry)).toEqual(triangles(source));
});
