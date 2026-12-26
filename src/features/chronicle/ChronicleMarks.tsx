import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { placeMarks } from './yearMarks';
import type { YearSpot } from './yearSpots';

/** Наскільки вище за вістря стоїть позначка, пікселі екрана. */
const ABOVE = 24;

/** Веде позначки років за їхніми кристалами чи гілками (ADR-0299). */
export function ChronicleMarks({ spots }: { spots: readonly YearSpot[] }) {
  const canvas = useThree((state) => state.gl.domElement);
  const at = useRef(new THREE.Vector3());
  useFrame(({ camera }) => {
    // Камеру щойно поставив режисер: її матриця — ще з минулого кадру.
    camera.updateMatrixWorld();
    const box = canvas.getBoundingClientRect();
    // Вісь об'єкта — x = z = 0: рік за нею той, що далі від камери.
    const away = Math.hypot(camera.position.x, camera.position.z);
    placeMarks(spots.map(({ year, tip }) => {
      const behind = Math.hypot(camera.position.x - tip[0], camera.position.z - tip[2]) > away;
      const p = at.current.set(tip[0], tip[1], tip[2]).project(camera);
      return { year, behind, x: box.left + ((p.x + 1) / 2) * box.width, y: box.top + ((1 - p.y) / 2) * box.height - ABOVE };
    }), window.innerWidth);
  });
  return null;
}
