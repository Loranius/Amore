// Площа з оглядовим колесом — друга локація гри й перша, яку збудовано.
import * as THREE from 'three';
import { cardGeometry } from '../../render/builder';
import type { WorldMaterials } from '../../render/world';
import { between, createRng } from '../../core/rng';
import type { FrameState, LocationFactory, ZoneLocation } from '../types';
import { Dog } from './dog';
import { birdShapes, buildGreenery } from './greenery';
import { POINTS, TARGETS, WHEEL, WHEEL_MEMORY } from './layout';
import { buildTown } from './town';
import { buildWheel } from './wheel';

/** Обертів за секунду: живе колесо пливе, а не крутиться. */
const WHEEL_SPEED = 0.085;

export const createSquare: LocationFactory = (materials: WorldMaterials): ZoneLocation => {
  const root = new THREE.Group();
  const casters = new Map<THREE.Object3D, THREE.Material>();
  const geometries: THREE.BufferGeometry[] = [];

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    // Вершини рухає шейдер, а сітки накривають усю площу: відсікати нічого.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    geometries.push(geometry);
    root.add(mesh);
    return mesh;
  };
  const addPoints = (geometry: THREE.BufferGeometry, onWheel: boolean) => {
    const points = new THREE.Points(geometry, materials.halo(onWheel));
    points.frustumCulled = false;
    points.renderOrder = 8;
    geometries.push(geometry);
    root.add(points);
  };

  const { uniforms } = materials;
  uniforms.uHub.value.set(WHEEL.x, WHEEL.y, WHEEL.z, WHEEL.radius);
  uniforms.uFlock.value.set(WHEEL.x, 17, WHEEL.z + 6);

  const town = buildTown();
  const body = add(town.body, materials.surface('solid'));
  casters.set(body, materials.depth('solid'));
  const wheel = buildWheel();
  const wheelMesh = add(wheel.body, materials.surface('wheel'));
  casters.set(wheelMesh, materials.depth('wheel'));
  const greenery = add(buildGreenery(), materials.surface('foliage'));
  casters.set(greenery, materials.depth('foliage'));
  add(town.ground, materials.surface('ground'), 1);
  add(town.contacts, materials.contact(), 3);

  const sky = add(new THREE.SphereGeometry(1, 24, 16), materials.sky(), 2);
  sky.name = 'sky';

  const birds = birdShapes();
  const flock = new THREE.BufferGeometry();
  flock.setAttribute('position', new THREE.Float32BufferAttribute(birds.position, 3));
  flock.setAttribute('aOrbit', new THREE.Float32BufferAttribute(birds.orbit, 4));
  add(flock, materials.birds());

  const rng = createRng(404);
  const mistCards = Array.from({ length: 16 }, (_, i) => ({
    at: [between(rng, -16, 16), between(rng, 1.2, 4.2), 16 - i * 3.9] as const,
    w: between(rng, 20, 34),
    h: between(rng, 5, 10),
    seed: rng(),
  }));
  // Від дальніх до ближніх: прозоре змішується в порядку малювання.
  mistCards.sort((p, q) => p.at[2] - q.at[2]);
  const mist = add(cardGeometry(mistCards), materials.mist(), 5);
  add(cardGeometry([
    { at: [-9, 9, 8], w: 3.2, h: 34, seed: 0.1 },
    { at: [-3, 9, -3], w: 2.2, h: 36, seed: 0.35 },
    { at: [5, 9, -12], w: 4.2, h: 36, seed: 0.6 },
    { at: [-11, 9, -20], w: 3.0, h: 34, seed: 0.8 },
    { at: [10, 9, 2], w: 2.4, h: 34, seed: 0.45 },
    { at: [1, 10, -29], w: 5.0, h: 38, seed: 0.9 },
  ]), materials.shaft(), 6);
  addPoints(town.halos, false);
  addPoints(wheel.halos, true);

  const dogMaterial = materials.surface('solid', 0.62);
  const dogDepth = materials.depth('solid');
  const dog = new Dog(dogMaterial);
  for (const mesh of dog.meshes) casters.set(mesh, dogDepth);
  const start = POINTS[0]!;
  dog.goTo(start.guide.x, start.guide.z, true);
  root.add(dog.root);
  const dogShadow = new THREE.Mesh(contactDisc(), materials.contact());
  dogShadow.renderOrder = 3;
  geometries.push(dogShadow.geometry);
  root.add(dogShadow);

  // Два колеса в одному: живе крутиться завжди, тихе — рівно настільки, скільки
  // життя до нього вже дійшло.
  let liveAngle = 0.12;
  let stillAngle = 0.12;

  return {
    id: 'square',
    root,
    center: { x: 0, y: 0, z: -8 },
    points: POINTS,
    targets: TARGETS,
    casters,

    update(frame: FrameState) {
      liveAngle += WHEEL_SPEED * frame.dt;
      const life = frame.life.get(WHEEL_MEMORY) ?? 0;
      stillAngle += WHEEL_SPEED * life * frame.dt;
      dog.update(frame);
      dogShadow.position.set(dog.position.x, 0, dog.position.z);
    },
    pose(lens) {
      uniforms.uWheel.value = lens ? liveAngle : stillAngle;
    },
    awaken(target) {
      if (target !== WHEEL_MEMORY) return;
      stillAngle = liveAngle;
      dog.joy = 1;
    },
    guideTo(place, instant) {
      dog.goTo(place.x, place.z, instant);
    },
    setMist(share) {
      mist.geometry.setDrawRange(0, Math.round(mistCards.length * share) * 6);
    },
    dispose() {
      dog.dispose();
      for (const geometry of geometries) geometry.dispose();
      root.removeFromParent();
      root.clear();
      casters.clear();
    },
  };
};

function contactDisc(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const r = 0.62;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -r, 0.014, -r, -r, 0.014, r, r, 0.014, r, -r, 0.014, -r, r, 0.014, r, r, 0.014, -r,
  ], 3));
  geometry.setAttribute('aDisc', new THREE.Float32BufferAttribute([-1, -1, -1, 1, 1, 1, -1, -1, 1, 1, 1, -1], 2));
  return geometry;
}
