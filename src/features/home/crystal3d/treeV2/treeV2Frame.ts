// ============================================================
// Дерево v2 у кадрі порталу (ADR-0218).
// ------------------------------------------------------------
// Камера стоїть, а росте дерево (ADR-0291): висота на екрані — пряма від
// висоти моделі з невеликою основою, тож молоде дерево видно, а доросле
// (40-річне) заповнює кадр. Дуже широка крона стискається до рамки.
// ============================================================
import { ARTIFACT_FIT_WIDTH } from '@/engine/renderer/three';
import type { TreeV2Geometry } from '@/engine/species/treeV2/geometry';

/** Висота намальованого дерева: основа паростка й приріст на одиницю моделі. */
const SPROUT_HEIGHT = 0.55;
const SCENE_PER_UNIT = 0.35;

export interface TreeV2Frame {
  /** Одиниці моделі → сцени: з цим масштабом дерево малюється. */
  scale: number;
  /** Висота й розмах для кадру камери й розміру острова (без `TREE_EMPHASIS`). */
  height: number;
  reach: number;
  /**
   * Справжній розмах намальованого дерева в сцені: найдальша вершина листя
   * з `TREE_EMPHASIS`. Маси крони виходять за кластери, тож `crownRadius`
   * моделі його недооцінює. За ним камера тримає крону в кадрі.
   */
  drawnReach: number;
  /** Верх намальованої крони над землею дерева, у сцені, з `TREE_EMPHASIS`. */
  drawnTop: number;
}

/**
 * Дерево більше в композиції на чверть (власник, 2026-10-05: «збільш
 * дерево на 20–30% у композиції»). Камера кадрує за висотою предмета, а
 * острів росте з його розмахом, тож просто більший масштаб лише відсунув би
 * камеру. Тому дерево МАЛЮЄТЬСЯ більшим, а кадр і острів рахуються з
 * масштабу без цього множника.
 */
export const TREE_EMPHASIS = 1.25;

/**
 * Розмах, з якого камера дерева не підходить ближче: крона десяти-двадцяти
 * років. Інакше на вузькому телефоні камера відступала рівно за кроною, і
 * дерево чотирьох і десяти років було на екрані одного зросту (ADR-0291).
 */
const GROWN_REACH = 1.8;

/** Радіус сцени дерева для камери: крона ціла в кадрі, камера стоїть. */
export function treeV2SceneRadius(frame: Pick<TreeV2Frame, 'drawnReach'>, island: number): number {
  return Math.max(GROWN_REACH, frame.drawnReach, island * 0.95);
}

export function treeV2Frame(geometry: TreeV2Geometry): TreeV2Frame {
  const reference = SPROUT_HEIGHT / Math.max(1e-3, geometry.height) + SCENE_PER_UNIT;
  const contain = ARTIFACT_FIT_WIDTH / Math.max(1e-3, geometry.crownRadius * 2);
  const base = Math.min(reference, contain);
  // Камера кадрує з запасом (крона 12-річного дуба бере ~58% ширини кадру),
  // тож +25% лягають у кадр і для широкої крони.
  const scale = base * TREE_EMPHASIS;
  let leaves = 0;
  let top = geometry.height;
  const p = geometry.leaves.positions;
  for (let i = 0; i < p.length; i += 3) {
    leaves = Math.max(leaves, Math.hypot(p[i]!, p[i + 2]!));
    top = Math.max(top, p[i + 1]!);
  }
  return {
    scale,
    height: geometry.height * base,
    reach: geometry.crownRadius * base,
    drawnReach: Math.max(geometry.crownRadius, leaves) * scale,
    drawnTop: top * scale,
  };
}
