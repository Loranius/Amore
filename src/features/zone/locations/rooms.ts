// Кілька кімнат на одному плані: у якій стоять і крізь які двері йти. Крізь
// стіну провідниця не ходить — навіть службова.
type Flat = { readonly x: number; readonly z: number };

/** Кімнати — [x0, y0, x1, y1] у метрах плану; двері — звідки, куди й де саме. */
interface Plan {
  readonly rooms: Readonly<Record<string, readonly number[]>>;
  readonly doors: readonly (readonly (string | number)[])[];
}

export function roomsOf(plan: Plan): { readonly roomAt: (at: Flat) => string; readonly doorways: (from: Flat, to: Flat) => readonly Flat[] } {
  const rooms = Object.entries(plan.rooms) as unknown as readonly (readonly [name: string, bounds: readonly [x0: number, y0: number, x1: number, y1: number]])[];
  const doors = plan.doors as unknown as readonly (readonly [from: string, to: string, x: number, y: number])[];

  /** Кімната, у якій стоять; на порозі — найближча. */
  function roomAt({ x, z }: Flat): string {
    const outside = ([, [x0, y0, x1, y1]]: (typeof rooms)[number]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 + z, 0, -z - y1));
    return rooms.reduce((best, room) => (outside(room) < outside(best) ? room : best))[0];
  }

  /** Двері, які треба пройти дорогою від одного місця до іншого, по порядку. */
  function doorways(from: Flat, to: Flat): readonly Flat[] {
    const goal = roomAt(to);
    const queue: { readonly room: string; readonly path: readonly Flat[] }[] = [{ room: roomAt(from), path: [] }];
    const seen = new Set<string>();
    for (const { room, path } of queue) {
      if (room === goal) return path;
      if (seen.has(room)) continue;
      seen.add(room);
      for (const [a, b, x, y] of doors) {
        if (a === room || b === room) queue.push({ room: a === room ? b : a, path: [...path, { x, z: -y }] });
      }
    }
    throw new Error(`zone: no doors to ${goal}`);
  }

  return { roomAt, doorways };
}
