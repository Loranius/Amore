import type { GiftMemoryArchiveItem } from './wishlistRpc';

export interface ArchiveGroup {
  key: string;
  label: string;
  items: GiftMemoryArchiveItem[];
}

export function momentValue(item: GiftMemoryArchiveItem): string | null {
  return item.completed_at ?? item.fulfilled_at;
}

function momentDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatMoment(value: string | null): string {
  return momentDate(value)?.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' })
    ?? 'Дата не вказана';
}

/** Виконані за роками, найновіші першими; без дати — окремо в кінці. */
export function groupArchive(items: readonly GiftMemoryArchiveItem[]): ArchiveGroup[] {
  const time = (item: GiftMemoryArchiveItem) => momentDate(momentValue(item))?.getTime() ?? 0;
  const groups = new Map<string, ArchiveGroup>();
  for (const item of [...items].sort((a, b) => time(b) - time(a))) {
    const label = momentDate(momentValue(item))?.getFullYear().toString() ?? 'Без дати';
    const group = groups.get(label) ?? { key: label, label, items: [] };
    group.items.push(item);
    groups.set(label, group);
  }
  return [...groups.values()];
}
