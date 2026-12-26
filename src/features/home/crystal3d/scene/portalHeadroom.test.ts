import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CrystalV2Snapshot } from '@/engine/species/crystalV2/model';
import { buildTreeV2Geometry } from '@/engine/species/treeV2/geometry';
import { buildTreeV2Model } from '@/engine/species/treeV2/model';
import { CRYSTAL_CENTRE_POSE, type WorldCameraPose } from '@/features/world/crystalAtlas';
import { DIORAMA_FRAME_HEIGHT, dioramaIslandRadius } from '../../diorama/dioramaStyle';
import { LAKE_SHORE_ROOM } from '../../diorama/lake/lakeGeometry';
import { treeIslandBase } from '../treeV2/treeIsland';
import { treeV2Frame, treeV2SceneRadius } from '../treeV2/treeV2Frame';
import { HOME_HEADER_BOTTOM_PX, portalPoseUnderHeader } from './portalHeadroom';
import { PORTAL_GROUND_Y, portalCameraFrame, portalCameraView } from './portalScene';

// Верхівка дерева лежала на «Дерево Amore» (ADR-0271). Перевіряється тією
// самою проєкцією, якою малює three, на справжній геометрії дерева — і в усіх
// поворотах: сцену крутять пальцем, а крона кривобока.

const TWIN = fileURLToPath(new URL('../../../../../tools/crystal_twin/', import.meta.url));
const busy = JSON.parse(readFileSync(`${TWIN}fixtures/busy.json`, 'utf8')) as CrystalV2Snapshot;
const EMPTY = { startDate: '2022-12-26', partners: { red: 2, blue: 1 } };
const SCREENS = [
  { name: 'телефон', width: 412, height: 915, dock: 86 },
  { name: 'планшет', width: 834, height: 1112, dock: 86 },
  { name: 'комп’ютер', width: 1280, height: 800, dock: 0 },
] as const;

function project(
  frame: ReturnType<typeof portalCameraFrame>,
  pose: WorldCameraPose,
  screen: { width: number; height: number },
) {
  const view = portalCameraView(frame, pose);
  const camera = new THREE.PerspectiveCamera(frame.fov, screen.width / screen.height, 0.1, 400);
  camera.position.set(...view.position);
  camera.lookAt(...view.target);
  camera.updateMatrixWorld();
  const v = new THREE.Vector3();
  return (x: number, y: number, z: number) => ((1 - v.set(x, y, z).project(camera).y) / 2) * screen.height;
}

const cases = (['empty', 'busy'] as const).flatMap((history) =>
  [2023, 2026, 2030, 2040, 2062].map((year) => [history, year] as const));

describe.each(cases)('дерево під шапкою: %s, %i', (history, year) => {
  const geometry = buildTreeV2Geometry(
    buildTreeV2Model({ ...(history === 'busy' ? busy : EMPTY), asOf: `${year}-12-20` } as never),
  );
  const tree = treeV2Frame(geometry);
  const island = dioramaIslandRadius(tree.reach * 0.9);
  const base = PORTAL_GROUND_Y + treeIslandBase(island);
  const headroom = { top: base + tree.drawnTop, bottom: PORTAL_GROUND_Y - island * LAKE_SHORE_ROOM };
  const radius = treeV2SceneRadius(tree, island);

  it.each(SCREENS)('$name: крона нижче назви, берег острова над доком', (screen) => {
    const frame = portalCameraFrame(screen.width / screen.height, radius, DIORAMA_FRAME_HEIGHT);
    const pose = portalPoseUnderHeader(frame, CRYSTAL_CENTRE_POSE, headroom, screen);
    const p = geometry.leaves.positions;
    let crown = Infinity;
    for (let turn = 0; turn < 8; turn += 1) {
      const at = project(frame, { ...pose, azimuth: (turn / 8) * Math.PI * 2 }, screen);
      for (let i = 0; i < p.length; i += 3) {
        crown = Math.min(crown, at(p[i]! * tree.scale, base + p[i + 1]! * tree.scale, p[i + 2]! * tree.scale));
      }
    }
    // Гілка, повернута до камери, проєктується трохи вище за вісь; рядок
    // «Історія росту» закінчується на 64 — запасу досить (ADR-0291).
    expect(crown).toBeGreaterThan(64);
    expect(project(frame, pose, screen)(0, headroom.bottom, 0)).toBeLessThanOrEqual(screen.height - screen.dock + 1);
    // Дерево лишається великим (TREE_EMPHASIS): відступ — виняток, а не засіб.
    expect(pose.distance).toBeLessThan(1.25);
  });
});

describe('герой росте на екрані (ADR-0291)', () => {
  it('дерево четвертого, десятого й двадцятого року — щоразу вище на тому самому кадрі', () => {
    const screen = SCREENS[0];
    let previous = 0;
    for (const year of [2026, 2032, 2042]) {
      const geometry = buildTreeV2Geometry(buildTreeV2Model({ ...busy, asOf: `${year}-12-20` } as never));
      const tree = treeV2Frame(geometry);
      const island = dioramaIslandRadius(tree.reach * 0.9);
      const base = PORTAL_GROUND_Y + treeIslandBase(island);
      const frame = portalCameraFrame(screen.width / screen.height, treeV2SceneRadius(tree, island), DIORAMA_FRAME_HEIGHT);
      const at = project(frame, portalPoseUnderHeader(frame, CRYSTAL_CENTRE_POSE, { top: base + tree.drawnTop, bottom: PORTAL_GROUND_Y - island * LAKE_SHORE_ROOM }, screen), screen);
      const share = (at(0, base, 0) - at(0, base + tree.drawnTop, 0)) / screen.height;
      expect(share).toBeGreaterThan(previous * 1.06);
      previous = share;
    }
    // До ADR-0291 двадцятирічне дерево займало 0.27 екрана.
    expect(previous).toBeGreaterThan(0.33);
  });
});

describe('поза під шапкою', () => {
  const frame = portalCameraFrame(412 / 915, 1.23, 1.7);

  it('не чіпає кадр, який і так уміщається', () => {
    const low = { top: PORTAL_GROUND_Y + 0.8, bottom: PORTAL_GROUND_Y - 1.6 };
    expect(portalPoseUnderHeader(frame, CRYSTAL_CENTRE_POSE, low, SCREENS[0])).toBe(CRYSTAL_CENTRE_POSE);
  });

  it('ставить верх рівно на край шапки', () => {
    const tall = { top: PORTAL_GROUND_Y + 3.5, bottom: PORTAL_GROUND_Y - 1.6 };
    const pose = portalPoseUnderHeader(frame, CRYSTAL_CENTRE_POSE, tall, SCREENS[0]);
    expect(project(frame, pose, SCREENS[0])(0, tall.top, 0)).toBeCloseTo(HOME_HEADER_BOTTOM_PX, 3);
  });

  it('лежачи, де шапка вища за пів екрана, не вигадує смуги', () => {
    const tall = { top: PORTAL_GROUND_Y + 2.1, bottom: PORTAL_GROUND_Y - 1.6 };
    expect(portalPoseUnderHeader(frame, CRYSTAL_CENTRE_POSE, tall, { width: 915, height: 412 })).toBe(CRYSTAL_CENTRE_POSE);
  });
});
