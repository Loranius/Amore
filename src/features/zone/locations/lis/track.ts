// Колія як лінійка: відстань від її початку ↔ місце на плані.

export interface Track {
  readonly points: readonly (readonly [number, number])[];
  /** Відстань до кожної точки від початку. */
  readonly marks: readonly number[];
  readonly length: number;
}

export function measureTrack(points: readonly (readonly [number, number])[]): Track {
  if (points.length < 2) throw new Error('zone: track needs two points');
  const marks = [0];
  for (let i = 1; i < points.length; i += 1) {
    marks.push(marks[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  }
  return { points, marks, length: marks.at(-1)! };
}

/** За краями колія йде далі прямо: поїзд виїжджає з туману, а не з повітря. */
export function alongTrack({ points, marks }: Track, distance: number): { readonly x: number; readonly z: number } {
  let i = 1;
  while (i < points.length - 1 && marks[i]! < distance) i += 1;
  const [ax, az] = points[i - 1]!, [bx, bz] = points[i]!;
  const share = (distance - marks[i - 1]!) / (marks[i]! - marks[i - 1]!);
  return { x: ax + (bx - ax) * share, z: az + (bz - az) * share };
}
