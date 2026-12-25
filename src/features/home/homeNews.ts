// ============================================================
// Новина Головної — найбільший текст на екрані (ADR-0279).
// ------------------------------------------------------------
// `PRODUCT.md` міряє успіх Головної одним питанням: чи видно, що життя
// пари змінилось. Тому заголовок — те, що з'явилось із минулого візиту;
// немає нового — найближчий план; немає й планів — дні разом.
//
// Чисто, без React і мережі: помилка тут не падає, а тихо бреше парі.
// Дієслів немає навмисно — «додала/додав» залежить від роду, якого
// портал не знає; ім'я стоїть у називному.
// ============================================================
import type { PlanRow } from '@/types';
import { formatDateUA } from '@/features/_shared/month';
import { nextPlan, planWhen } from '@/features/plans/planModel';
import { plural } from '@/lib/plural';
import { capitalizeFirst } from '@/lib/utils';
import { momentPhrase, type GrowthSummary } from './growthSinceLastVisit';

export interface HomeNews {
  kind: 'growth' | 'plan' | 'days' | 'start';
  title: string;
  detail: string | null;
  to: string;
}

/** Що вдалось дізнатись про нові фото; `null`, поки не прочитано. */
export interface NewMemoryDetails {
  authorIds: readonly number[];
  title: string | null;
  date: string;
  to: string;
}

interface KindWords {
  one: string;
  few: string;
  many: string;
  to: string;
}

/** Порядок — вага новини: фото пара хоче побачити першим. */
const KINDS: readonly (readonly [string, KindWords])[] = [
  ['memory', { one: 'нове фото', few: 'нові фото', many: 'нових фото', to: '/memories' }],
  ['wish', { one: 'здійснене бажання', few: 'здійснені бажання', many: 'здійснених бажань', to: '/wishlist' }],
  ['plan', { one: 'прожитий план', few: 'прожиті плани', many: 'прожитих планів', to: '/plans' }],
  ['place', { one: 'нове місце', few: 'нові місця', many: 'нових місць', to: '/memories' }],
  ['media', { one: 'переглянута історія', few: 'переглянуті історії', many: 'переглянутих історій', to: '/media' }],
  ['calendar', { one: 'нова подія', few: 'нові події', many: 'нових подій', to: '/plans' }],
];

const kindOf = (id: string) => id.slice(0, Math.max(0, id.indexOf(':')));

/** Номери рядків `memories`, яких пара ще не бачила. */
export function newMemoryIds(growth: GrowthSummary | null): number[] {
  return (growth?.newIds ?? [])
    .filter((id) => kindOf(id) === 'memory')
    .map((id) => Number(id.split(':')[1]))
    .filter((id) => Number.isSafeInteger(id) && id > 0);
}

function growthNews(
  growth: GrowthSummary,
  memory: NewMemoryDetails | null,
  partner: { id: number; displayName: string } | null,
): HomeNews | null {
  if (growth.firstVisit) return null;
  const found = KINDS
    .map(([kind, words]) => ({ kind, words, count: growth.newIds.filter((id) => kindOf(id) === kind).length }))
    .find(({ count }) => count > 0);
  if (!found) return null;

  const { kind, words, count } = found;
  const noun = plural(count, words.one, words.few, words.many);
  const about = kind === 'memory' && memory !== null;
  const authors = about ? memory.authorIds : growth.actorIds;
  const byPartner = partner !== null && authors.length === 1 && authors[0] === partner.id;
  const rest = growth.newCount - count;
  const parts = [
    byPartner ? partner.displayName : null,
    about && memory.title ? `«${memory.title}»` : null,
    about ? formatDateUA(memory.date, { year: false }) : null,
  ].filter((part): part is string => Boolean(part));
  const more = rest > 0 ? `і ще ${rest} ${momentPhrase(rest)}` : null;

  return {
    kind: 'growth',
    title: count === 1 ? capitalizeFirst(noun) : `${count} ${noun}`,
    detail: [parts.join(', '), more].filter(Boolean).join(' ') || null,
    to: about ? memory.to : words.to,
  };
}

export function daysTogether(days: number): string {
  return `${days.toLocaleString('uk-UA')} ${plural(days, 'день', 'дні', 'днів')} разом`;
}

export function homeNews({ growth, memory, partner, plans, days, today }: {
  growth: GrowthSummary | null;
  memory: NewMemoryDetails | null;
  partner: { id: number; displayName: string } | null;
  plans: readonly PlanRow[];
  days: number | null;
  today: Date;
}): HomeNews {
  const grown = growth === null ? null : growthNews(growth, memory, partner);
  if (grown) return grown;

  const plan = nextPlan(plans, today);
  if (plan) return { kind: 'plan', title: plan.title, detail: planWhen(plan, today), to: `/plans/${plan.id}` };

  if (days !== null) return { kind: 'days', title: daysTogether(days), detail: null, to: '/journey' };
  return { kind: 'start', title: 'Перший спогад', detail: 'Додайте фото — з нього почне рости ваша історія.', to: '/memories' };
}
