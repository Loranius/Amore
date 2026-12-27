// Вальс каруселі: власна мелодія, записана числами. Живий світ грає її сам.

/** [тривалість у чвертях, MIDI-нота або null — пауза]. */
type Note = readonly [number, number | null];

export const BEATS_PER_BAR = 3;
export const TEMPO = 92;

const MELODY: readonly (readonly Note[])[] = [
  [[2, 81], [1, 84]], [[2, 79], [1, 76]], [[1, 77], [1, 81], [1, 86]], [[2, 82], [1, 81]],
  [[2, 81], [1, 84]], [[1, 86], [1, 84], [1, 82]], [[3, 79]], [[1, 72], [1, 74], [1, 76]],
  [[2, 81], [1, 84]], [[2, 88], [1, 84]], [[1, 86], [1, 81], [1, 77]], [[2, 82], [1, 86]],
  [[1, 84], [1, 81], [1, 77]], [[1, 76], [1, 79], [1, 82]], [[3, 77]], [[3, null]],
];

/** Бас і дві верхні ноти акорду на кожен такт. */
const CHORDS: readonly (readonly [number, number, number])[] = [
  [53, 60, 65], [48, 60, 64], [50, 57, 65], [46, 58, 62], [53, 60, 65], [46, 58, 62], [48, 58, 64], [48, 60, 64],
  [53, 60, 65], [48, 60, 67], [50, 57, 65], [46, 58, 65], [53, 60, 65], [48, 58, 64], [53, 60, 65], [53, 57, 65],
];

export interface ScoreEvent {
  /** Чверті від початку. */
  readonly beat: number;
  readonly midi: number;
  readonly velocity: number;
}

export const SCORE_BEATS = MELODY.length * BEATS_PER_BAR;

export function buildScore(): readonly ScoreEvent[] {
  const events: ScoreEvent[] = [];
  MELODY.forEach((bar, index) => {
    const start = index * BEATS_PER_BAR;
    let beat = start;
    for (const [length, midi] of bar) {
      if (midi !== null) events.push({ beat, midi, velocity: 0.9 });
      beat += length;
    }
    const [bass, low, high] = CHORDS[index]!;
    events.push({ beat: start, midi: bass, velocity: 0.5 });
    for (const offbeat of [1, 2]) {
      events.push({ beat: start + offbeat, midi: low, velocity: 0.22 }, { beat: start + offbeat, midi: high, velocity: 0.22 });
    }
  });
  return events.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
}
