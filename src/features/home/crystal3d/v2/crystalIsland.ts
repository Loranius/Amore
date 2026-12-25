// ============================================================
// Острів кристала: давнє святилище в небі (ADR-0221, ADR-0227, ADR-0242).
// ------------------------------------------------------------
// Летючий острів, на ньому кругла підлога святилища, крізь яку виріс
// кристал пари; по краю — п'ять давніх колон (з боків і позаду, спереду
// жодної), лоза й мох, під ним — пласти породи, довкола — уламки.
//
// Частини — окремі модулі в `sanctuary/`, кожен за свою частину:
//   brushes.ts      — малювальник і прості форми (спільні з деревом і озером)
//   platform.ts     — підлога: підняте серце, плити, бордюр, мох у швах
//   columns.ts      — колони з плінтом, барабанами, капітеллю й лозою
//   vegetation.ts   — лози з краю, мох і квіти
//   underside.ts    — підошва пластами, виступи, уламки
//   crystalGround.ts — земля кристала: сяйво швів, шпилі, друзи (світиться)
//
// Усе — оздоблення з хешу дати початку: правила росту (ADR-0217) воно не
// чіпає і від подій не залежить, крім друз (спільні вихідні, ADR-0237).
// Від ADR-0282 це острівець тла входу; на головній кристал стоїть серед
// озера (`diorama/lake/`), там же й пора року. Модуль чистий: лише масиви, без three. Одиниці — сцени, земля
// на y = 0.
// ============================================================
import { Painter, type IslandMesh } from './sanctuary/brushes';
import { buildColumns, columnAngles } from './sanctuary/columns';
import { buildCrystalGround } from './sanctuary/crystalGround';
import { buildPlatform } from './sanctuary/platform';
import { buildDebris, buildUnderside } from './sanctuary/underside';
import { buildVegetation } from './sanctuary/vegetation';

export {
  PAINT,
  Painter,
  box,
  chunk,
  ivy,
  leaf,
  polar,
  type IslandMesh,
  type Paint,
  type V3,
} from './sanctuary/brushes';
export { druseAt, druseOfDay } from './sanctuary/crystalGround';

export interface CrystalIsland {
  island: IslandMesh;
  /** Уламки довкола: окремо, бо повільно гойдаються. */
  debris: IslandMesh;
  /**
   * Земля кристала — сяйво швів, шпилі й друзи. Окремо, бо світиться
   * кольором колонії, а сам острів не світиться (ADR-0227).
   */
  ground: IslandMesh;
  /** Найвища точка руїн — щоб камера не зрізала колони. */
  ruinTop: number;
}

export function buildCrystalIsland(seed: string, radius: number, druses = 0): CrystalIsland {
  const R = radius;
  const p = new Painter();

  const dirt = buildPlatform(p, seed, R, { columnAngles: columnAngles(seed) });
  const { shells } = buildUnderside(p, seed, R, dirt);
  const ruinTop = buildColumns(p, seed, R);
  buildVegetation(p, seed, R, shells);

  return {
    island: p.build(),
    debris: buildDebris(seed, R).build(),
    ground: buildCrystalGround(seed, R, druses),
    ruinTop,
  };
}
