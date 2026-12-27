// Повітря кодом: ореоли ламп і картки туману. Місто й провідниця готові наперед
// (`render/assets.ts`).
import * as THREE from 'three';

type Vec = readonly [number, number, number];

const scratch = new THREE.Color();

export interface Halo {
  readonly at: Vec;
  readonly color: number;
  /** Метри. */
  readonly size: number;
  readonly power: number;
  readonly phase: number;
  readonly drifting?: boolean;
}

export function haloGeometry(halos: readonly Halo[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const data: number[] = [];
  for (const halo of halos) {
    positions.push(...halo.at);
    scratch.setHex(halo.color);
    colors.push(scratch.r, scratch.g, scratch.b);
    data.push(halo.size, halo.phase, halo.power, halo.drifting ? 1 : 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aHalo', new THREE.Float32BufferAttribute(data, 4));
  return geometry;
}

/** Картки для туману й променів: центр, ширина, висота, зерно. */
export function cardGeometry(cards: readonly { readonly at: Vec; readonly w: number; readonly h: number; readonly seed: number }[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const centers: number[] = [];
  const data: number[] = [];
  for (const card of cards) {
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) {
      positions.push(x, y, 0);
      centers.push(...card.at);
      data.push(card.w, card.h, card.seed, 0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aCenter', new THREE.Float32BufferAttribute(centers, 3));
  geometry.setAttribute('aCard', new THREE.Float32BufferAttribute(data, 4));
  return geometry;
}
