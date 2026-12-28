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

it('річ із коренем не ділиться: поруч або вся, або жодного трикутника', () => {
  // Два стовбури по 20 м: один корінням у колі, другий поза ним, хоч верхівка й нависає.
  const trunk = (x: number, lean: number) => {
    const g = new THREE.PlaneGeometry(0.4, 20, 1, 10).translate(x, 10, 0);
    const at = g.getAttribute('position');
    for (let i = 0; i < at.count; i += 1) at.setX(i, at.getX(i) + (lean * at.getY(i)) / 20);
    g.setAttribute('aStand', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, () => [x, 0, 1]).flat(), 3));
    return g;
  };
  const near = (g: THREE.BufferGeometry) => {
    const split = createSplit(g);
    resplit(split, g, [{ x: 0, y: 1, z: 0, radius: 6 }]);
    return split.near;
  };
  const inside = trunk(5, 4), outside = trunk(8, -8);
  expect(near(inside)).toBe(inside.getIndex()!.count);
  expect(near(outside)).toBe(0);
});

it('перерозклад іде від джерела, а не від попереднього розкладу', () => {
  const source = plane();
  const split = createSplit(source);
  resplit(split, source, [{ x: 0, y: 0, z: 0, radius: 9 }]);
  resplit(split, source, []);
  expect(split.near).toBe(0);
  expect(triangles(split.geometry)).toEqual(triangles(source));
});
