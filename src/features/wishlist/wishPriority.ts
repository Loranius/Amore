export type WishPriority = 'high' | 'medium' | 'low';

const LABEL: Readonly<Record<WishPriority, string>> = {
  high: 'Жадане',
  medium: 'Бажане',
  low: 'Приємне',
};

/** Вага мрії з рядка бази. `dream` — стара назва найвищої ваги. */
export function wishPriority(value: unknown): WishPriority {
  if (value === 'high' || value === 'dream') return 'high';
  return value === 'low' ? 'low' : 'medium';
}

export function wishPriorityLabel(value: unknown): string {
  return LABEL[wishPriority(value)];
}
