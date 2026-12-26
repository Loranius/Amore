// ============================================================
// Історія року словами (ADR-0299).
// ------------------------------------------------------------
// Кожне речення тут — переказ числа з моделі (`yearStory.ts`). Чого рік не
// зробив, про те не сказано нічого: порожніх похвал і вигаданих причин нема.
// ============================================================
import type { ActivityKind, CrystalV2Model } from '@/engine/species/crystalV2/model';
import type { YearStory } from '@/engine/species/grammar/yearStory';
import type { TreeForm } from '@/engine/species/treeV2/geometry';
import type { TreeV2Model } from '@/engine/species/treeV2/model';
import { plural } from '@/lib/plural';

export type Species = 'crystal' | 'tree';

const HE = ['Перший', 'Другий', 'Третій', 'Четвертий', 'П’ятий', 'Шостий', 'Сьомий', 'Восьмий', 'Дев’ятий', 'Десятий'];
const SHE = ['Перша', 'Друга', 'Третя', 'Четверта', 'П’ята', 'Шоста', 'Сьома', 'Восьма', 'Дев’ята', 'Десята'];

/** «Третій рік», далі десятого — «11-й рік». */
export function yearTitle(year: number): string {
  return `${HE[year] ?? `${year + 1}-й`} рік`;
}

export const KIND_TITLE: Record<ActivityKind, string> = {
  memories: 'Спогади',
  plans: 'Плани',
  wishes: 'Бажання',
  milestones: 'Віхи',
  events: 'Події',
  places: 'Місця',
  media: 'Переглянуте',
  daysOff: 'Вихідні',
};

const MONTHS_OF = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];

export function dayLabel(date: string): string {
  return `${Number(date.slice(8, 10))} ${MONTHS_OF[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
}

export function periodLabel({ from, to, current }: Pick<YearStory, 'from' | 'to' | 'current'>): string {
  return current ? `від ${dayLabel(from)}, ще триває` : `${dayLabel(from)} – ${dayLabel(to)}`;
}

export const SIZE_OF: Record<Species, string> = { crystal: 'З чого склалась висота', tree: 'З чого склалась довжина' };

/** Де цей рік серед інших і чому він такий. */
export function verdict(species: Species, story: YearStory, recordsPercent: number): string {
  const he = species === 'crystal';
  const all = he ? plural(story.of, 'кристала', 'кристалів', 'кристалів') : plural(story.of, 'гілки', 'гілок', 'гілок');
  const place = story.of === 1
    ? (he ? 'Поки що єдиний кристал року.' : 'Поки що єдина гілка року.')
    : story.rank === 1
      ? `${he ? 'Найвищий' : 'Найдовша'} з ${story.of} ${all}.`
      : `${(he ? HE : SHE)[story.rank - 1] ?? `${story.rank}-${he ? 'й' : 'та'}`} за ${he ? 'висотою' : 'довжиною'} з ${story.of}.`;
  const [top] = story.parts;
  if (!top || top.cause === 'time') return `${place} Записів за цей рік немає, тож ${he ? 'він виріс' : 'вона виросла'} лише від часу.`;
  const measure = he ? 'висоти' : 'довжини';
  if (story.parts.length === 2) return `${place} ${KIND_TITLE[top.cause]} дали ${recordsPercent}% ${measure}, решту — час.`;
  return `${place} Записи дали ${recordsPercent}% ${measure}, найбільше — ${KIND_TITLE[top.cause].toLowerCase()}.`;
}

const times = (x: number) => x.toFixed(1).replace('.', ',');

const WISH_MARK: Record<TreeForm, [string, string, string]> = {
  oak: ['яблуко', 'яблука', 'яблук'],
  sakura: ['квітка', 'квітки', 'квіток'],
  spruce: ['шишка', 'шишки', 'шишок'],
};

/** Що ще видно на елементі року, крім розміру. */
export function yearTraits(species: Species, story: YearStory, form: TreeForm): string[] {
  const out: string[] = [];
  const count = (cause: ActivityKind) => story.parts.find((p) => p.cause === cause)?.count ?? 0;
  const { crystal, tree } = story;
  if (crystal) {
    if (crystal.thicker >= 1.05) out.push(`Записи зробили його в ${times(crystal.thicker)} раза товщим, ніж він був би без них.`);
    if (crystal.capped) out.push('Вище вже не росте: кристал року не переростає трьох чвертей головного.');
    if (crystal.sparks > 0) out.push(`${crystal.sparks} ${plural(crystal.sparks, 'іскра', 'іскри', 'іскор')} всередині — від ${plural(count('milestones'), 'віхи', 'віх', 'віх')} цього року.`);
    if (crystal.leanFromPlaces >= 0.5) {
      const deg = Math.round(crystal.leanFromPlaces);
      out.push(`Місця на мапі нахилили його назовні ще на ${deg}°.`);
    }
  }
  if (tree) {
    out.push(`На ній ${tree.tufts} ${plural(tree.tufts, 'купка', 'купки', 'купок')} листя.`);
    if (tree.droop >= 1) out.push(`Записи нахилили її до землі на ${Math.round(tree.droop)}°: порожня гілка тягнеться вгору, повна лягає.`);
    const wishes = count('wishes');
    if (wishes > 0) out.push(`Виконані бажання — ${wishes} ${plural(wishes, ...WISH_MARK[form])} ${form === 'sakura' ? 'по всій кроні' : 'на ній'}.`);
  }
  if (story.media > 0) {
    const what = `${story.media} ${plural(story.media, 'фільм чи серіал', 'фільми й серіали', 'фільмів і серіалів')}`;
    out.push(species === 'crystal'
      ? `${what} цього року розміру не додають: вони живлять сяйво головного кристала.`
      : `${what} цього року довжини не додають: вони — світлячки довкола крони.`);
  }
  if (story.current) out.push('Рік триває: кожен новий запис ще змінить цей розклад.');
  else if (story.grown < 0.97) out.push(`Ще дорослішає: з віком ${species === 'crystal' ? 'набрав' : 'набрала'} ${Math.round(story.grown * 100)}% свого розміру.`);
  return out;
}

/** Рядок «що видно — від чого» для всього об'єкта. */
export interface WholeRow { part: string; from: string }

const from = (kind: ActivityKind, count: number) => `${KIND_TITLE[kind].toLowerCase()} · ${count}`;

/** Те, що ростуть усі роки разом: головний кристал чи стовбур із кроною. */
export function wholeRows(subject: { species: 'crystal'; model: CrystalV2Model } | { species: 'tree'; model: TreeV2Model; form: TreeForm }): WholeRow[] {
  const { counts } = subject.model;
  const years = Math.floor(subject.model.years);
  const rows: [string, ActivityKind][] = subject.species === 'crystal'
    ? [
      ['Ширина й самоцвіти внизу', 'memories'],
      ['Грані вершини', 'plans'],
      ['Колір усіх кристалів', 'wishes'],
      ['Сяйво всередині', 'media'],
      ['Друзи на острові', 'daysOff'],
    ]
    : [
      ['Пишність крони', 'memories'],
      ['Гілки верхівки', 'plans'],
      ['Ягоди, що світяться', 'milestones'],
      ['Коріння', 'places'],
      ['Світлячки', 'media'],
      ['Квіти на лузі', 'daysOff'],
    ];
  return [
    { part: subject.species === 'crystal' ? 'Висота головного' : 'Висота й стовбур', from: years > 0 ? `${years} ${plural(years, 'рік', 'роки', 'років')} разом` : 'час разом' },
    ...rows.filter(([, kind]) => counts[kind] > 0).map(([part, kind]) => ({ part, from: from(kind, counts[kind]) })),
  ];
}
