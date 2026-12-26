// ============================================================
// Історія року (ADR-0299): чому елемент року виріс саме таким.
// ------------------------------------------------------------
// Кожен рік разом — один кристал чи одна гілка. Тут її розмір розкладено
// назад на причини: скільки дав час і скільки — записи кожного модуля.
//
// Числа не вигадуються й не наближуються: «час» — це розмір, який та сама
// формула моделі дає цьому року БЕЗ записів, решта — те, що додали записи.
// Між модулями вона ділиться за їхньою вагою в моделі (`ACTIVITY_WEIGHTS`).
//
// Модуль чистий: без three, без React, без годинника.
// ============================================================
import { anniversary, parseDay, type CivilDay } from '../crystalV2/calendar';
import {
  ACTIVITY_KINDS,
  ACTIVITY_WEIGHTS,
  PLACES_LEAN,
  crystalYearSize,
  type ActivityCounts,
  type ActivityKind,
  type CrystalV2Model,
} from '../crystalV2/model';
import { treeV2Skeleton, treeV2YearHabit, type TreeForm } from '../treeV2/geometry';
import type { TreeV2Model } from '../treeV2/model';
import { yearElements } from './grammar';
import type { CrystalV2Snapshot } from '../crystalV2/model';

export type YearCause = 'time' | ActivityKind;

export interface YearPart {
  cause: YearCause;
  /** Скільки записів; для часу — нуль. */
  count: number;
  /** Частка розміру елемента, 0…1; усі разом — рівно одиниця. */
  share: number;
}

export interface YearStory {
  /** Номер року: 0 — перший. */
  year: number;
  /** Перший і останній день року, `YYYY-MM-DD`. */
  from: string;
  to: string;
  /** Рік ще триває. */
  current: boolean;
  /** Висота кристала чи довжина гілки, одиниці моделі. */
  size: number;
  /** Місце за розміром серед усіх років, від 1. */
  rank: number;
  of: number;
  /** Скільки свого розміру елемент уже набрав з віком, 0…1. */
  grown: number;
  /** Записи, від найвагомішого, і час останнім: він — корінь. */
  parts: YearPart[];
  /** Переглянуте розміру не додає, але рік його має. */
  media: number;
  crystal?: {
    /** У скільки разів товщий, ніж був би того ж віку без записів. */
    thicker: number;
    /** Нахил назовні, градуси, і скільки з нього дали місця. */
    lean: number;
    leanFromPlaces: number;
    /** Уперся в стелю: кристал року не вищий за частку головного. */
    capped: boolean;
    /** Іскор у камені. */
    sparks: number;
  };
  tree?: {
    /** Скільки купок листя на гілці. */
    tufts: number;
    /** На скільки градусів записи нахилили гілку до землі. */
    droop: number;
  };
}

/** Вид і його модель: усе, з чого рахується історія. */
export type YearSubject =
  | { species: 'crystal'; model: CrystalV2Model }
  | { species: 'tree'; model: TreeV2Model; form: TreeForm };

const iso = ({ year, month, day }: CivilDay): string =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** День перед датою — без годинника й часових поясів. */
function dayBefore(date: CivilDay): CivilDay {
  if (date.day > 1) return { ...date, day: date.day - 1 };
  const month = date.month === 1 ? 12 : date.month - 1;
  const year = date.month === 1 ? date.year - 1 : date.year;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return { year, month, day: [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]! };
}

/**
 * Записи року за вагою. Віха в моделі лежить двічі — як подія і як віха, —
 * тож тут вона одна, але з обома вагами, а в подіях лишаються звичайні.
 */
function weighed(mix: ActivityCounts): { cause: ActivityKind; count: number; weight: number }[] {
  return ACTIVITY_KINDS
    .map((cause) => {
      const count = cause === 'events' ? mix.events - mix.milestones : mix[cause];
      const each = ACTIVITY_WEIGHTS[cause] + (cause === 'milestones' ? ACTIVITY_WEIGHTS.events : 0);
      return { cause, count, weight: count * each };
    })
    .filter((row) => row.weight > 0)
    .sort((a, b) => b.weight - a.weight || ACTIVITY_KINDS.indexOf(a.cause) - ACTIVITY_KINDS.indexOf(b.cause));
}

function partsOf(mix: ActivityCounts, time: number): YearPart[] {
  const rows = weighed(mix);
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  return [
    ...rows.map(({ cause, count, weight }) => ({ cause, count, share: ((1 - time) * weight) / total })),
    { cause: 'time' as const, count: 0, share: rows.length > 0 ? time : 1 },
  ];
}

/** Історії всіх років, від першого. */
export function yearStories(subject: YearSubject, snapshot: CrystalV2Snapshot): YearStory[] {
  const start = parseDay(snapshot.startDate.slice(0, 10));
  const elements = new Map(yearElements(snapshot).map((e) => [e.year, e]));
  const base = (year: number, size: number) => {
    const element = elements.get(year)!;
    return {
      year,
      from: iso(anniversary(start, year)),
      to: iso(dayBefore(anniversary(start, year + 1))),
      current: element.lived < 1,
      size,
      rank: 0,
      of: 0,
      media: element.mix.media,
    };
  };

  let stories: YearStory[];
  if (subject.species === 'crystal') {
    const { model } = subject;
    stories = model.children.map((child) => {
      const full = crystalYearSize(model.monarch.height, child.activity, child.age);
      const quiet = crystalYearSize(model.monarch.height, 0, child.age);
      return {
        ...base(child.year, child.height),
        grown: full.grown,
        parts: partsOf(child.mix, quiet.height / full.height),
        crystal: {
          thicker: full.radius / quiet.radius,
          lean: child.lean,
          leanFromPlaces: child.activity > 0 ? (PLACES_LEAN * ACTIVITY_WEIGHTS.places * child.mix.places) / child.activity : 0,
          capped: full.capped,
          sparks: child.sparks,
        },
      };
    });
  } else {
    const { model, form } = subject;
    const skeleton = treeV2Skeleton(model, form);
    stories = model.yearBranches.map((yb) => {
      const limb = treeYearLimb(skeleton, yb.year);
      const habit = treeV2YearHabit(model, form, yb);
      return {
        ...base(yb.year, limb.length),
        grown: habit.grown,
        parts: partsOf(elements.get(yb.year)!.mix, habit.quiet / habit.stretch),
        tree: { tufts: limb.tufts.length, droop: habit.droop },
      };
    });
  }

  const order = [...stories].sort((a, b) => b.size - a.size || a.year - b.year);
  return stories.map((story) => ({ ...story, rank: order.indexOf(story) + 1, of: stories.length }));
}

type V3 = [number, number, number];

/** Гілка року в кістяку дерева: звідки росте, де кінчик, яка завдовжки, де її листя. */
export interface TreeYearLimb { start: V3; end: V3; length: number; tufts: { centre: V3; radius: number }[] }

export function treeYearLimb(skeleton: ReturnType<typeof treeV2Skeleton>, year: number): TreeYearLimb {
  const key = `y${year}`;
  const bough = skeleton.branches.find((b) => b.key === key)!;
  // Дуб і сакура виходять зі стовбура окремим плавним коліном `y3~`.
  const exit = skeleton.branches.find((b) => b.key === `${key}~`);
  return {
    start: exit?.start ?? bough.start,
    end: bough.end,
    length: span(bough) + (exit ? span(exit) : 0),
    tufts: skeleton.clusters.filter((c) => c.key === key || c.key.startsWith(`${key}.`) || c.key.startsWith(`${key}:`)),
  };
}

const span = ({ start: a, end: b }: { start: V3; end: V3 }): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

/** Частки цілими відсотками, що разом дають рівно сто (метод найбільшої остачі). */
export function wholePercents(shares: readonly number[]): number[] {
  const floors = shares.map((s) => Math.floor(s * 100));
  let left = 100 - floors.reduce((sum, n) => sum + n, 0);
  const byRemainder = shares.map((s, i) => [s * 100 - floors[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of byRemainder) {
    if (left <= 0) break;
    floors[i]! += 1;
    left -= 1;
  }
  return floors;
}
