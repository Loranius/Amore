import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MORE_ITEMS, MORE_PREFIXES } from '@/app/nav';
import { qk, realtimeInvalidation } from '@/lib/queryKeys';
import type { UserFavoriteRow } from '@/types';
import {
  FAVORITE_GROUPS,
  FAVORITE_KINDS,
  FAVORITE_MAX_LENGTH,
  favoriteBoard,
  favoriteChange,
  favoriteMatch,
  favoritesFilled,
  groupFavorites,
  inkOn,
  namedColor,
  seasonOf,
  writtenByOther,
} from './favoritesModel';

const ROOT = join(__dirname, '..', '..', '..');
const migration = readFileSync(
  join(ROOT, 'supabase', 'migrations', '20261209120000_user_favorites.sql'),
  'utf8',
);
const realtimeMigration = readFileSync(
  join(ROOT, 'supabase', 'migrations', '20261209130000_user_favorites_realtime.sql'),
  'utf8',
);
const routes = readFileSync(join(ROOT, 'src', 'app', 'routes.tsx'), 'utf8');

const row = (over: Partial<UserFavoriteRow>): UserFavoriteRow => ({
  user_id: 1,
  kind: 'color',
  value: 'синій',
  updated_by: 1,
  updated_at: '2026-12-09T10:00:00Z',
  ...over,
});

describe('каталог улюбленого (ADR-0264)', () => {
  it('починається шістьма категоріями власника в його порядку', () => {
    expect(FAVORITE_KINDS.slice(0, 6).map((kind) => kind.label)).toEqual([
      'Колір', 'Пісня', 'Їжа', 'Місце', 'Місто', 'Мрія',
    ]);
  });

  it('має ще дев\'ять — разом п\'ятнадцять, без повторів', () => {
    expect(FAVORITE_KINDS).toHaveLength(15);
    expect(new Set(FAVORITE_KINDS.map((kind) => kind.key)).size).toBe(15);
    expect(new Set(FAVORITE_KINDS.map((kind) => kind.label)).size).toBe(15);
  });

  it('ключі проходять перевірку бази, а межа довжини — та сама', () => {
    // Ключ, що не проходить `check`, мовчки не зберігся б — і пара
    // побачила б лише тост про помилку на одній категорії.
    const pattern = /kind ~ '\^\[a-z_\]\{1,32\}\$'/;
    expect(migration).toMatch(pattern);
    for (const kind of FAVORITE_KINDS) expect(kind.key).toMatch(/^[a-z_]{1,32}$/);
    expect(migration).toContain(`char_length(value) between 1 and ${FAVORITE_MAX_LENGTH}`);
  });
});

describe('писати можуть обоє (ADR-0264)', () => {
  it('у міграції немає правила «лише свій рядок»', () => {
    expect(migration).not.toContain('portal_me()))\n  with check (user_id =');
    expect(migration).not.toMatch(/user_id = \(select id from public\.portal_me\(\)\)/);
  });

  it('але людина рядка — лише зі своєї пари, а «хто вписав» ставить база', () => {
    expect(migration).toContain('user_id in (select public.current_couple_user_ids())');
    expect(migration).toContain('new.updated_by := (select id from public.portal_me())');
  });
});

describe('groupFavorites', () => {
  it('розкладає за людиною й категорією і обрізає пробіли', () => {
    const map = groupFavorites([
      row({ user_id: 1, kind: 'color', value: ' синій ' }),
      row({ user_id: 2, kind: 'city', value: 'Львів' }),
    ]);
    expect(map.get(1)?.get('color')?.value).toBe('синій');
    expect(map.get(2)?.get('city')?.value).toBe('Львів');
    expect(favoritesFilled(map, 1)).toBe(1);
    expect(favoritesFilled(map, 3)).toBe(0);
  });

  it('пропускає категорію, якої вже немає в каталозі, і порожнє', () => {
    const map = groupFavorites([
      row({ kind: 'removed_kind' }),
      row({ kind: 'song', value: '   ' }),
    ]);
    expect(favoritesFilled(map, 1)).toBe(0);
  });
});

describe('favoriteChange', () => {
  it('без змін — нічого не пише (і не переписує, хто вписав)', () => {
    expect(favoriteChange('синій', ' синій ')).toEqual({ type: 'none' });
    expect(favoriteChange(null, '   ')).toEqual({ type: 'none' });
  });

  it('стерте — видаляє рядок, а не зберігає порожній', () => {
    expect(favoriteChange('синій', '')).toEqual({ type: 'clear' });
  });

  it('стискає пробіли й тримає межу довжини', () => {
    expect(favoriteChange(null, '  піца   з  ананасом ')).toEqual({ type: 'set', value: 'піца з ананасом' });
    const long = favoriteChange(null, 'а'.repeat(FAVORITE_MAX_LENGTH + 50));
    expect(long.type === 'set' && long.value.length).toBe(FAVORITE_MAX_LENGTH);
  });
});

describe('writtenByOther', () => {
  it('мовчить, коли вписала сама людина або автор невідомий', () => {
    expect(writtenByOther(row({ updated_by: 1 }))).toBeNull();
    expect(writtenByOther(row({ updated_by: null }))).toBeNull();
    expect(writtenByOther(undefined)).toBeNull();
  });

  it('називає партнера, коли вписав він', () => {
    expect(writtenByOther(row({ user_id: 1, updated_by: 2 }))).toBe(2);
  });
});

describe('вхід у «Улюблене»', () => {
  it('один пункт у «Ще», поруч із замірами, і лінивий роут', () => {
    const items = MORE_ITEMS.filter((item) => item.to === '/favorites');
    expect(items).toHaveLength(1);
    expect(items[0]!.label).toBe('Улюблене');
    const labels = MORE_ITEMS.map((item) => item.label);
    expect(labels.indexOf('Улюблене') - labels.indexOf('Заміри')).toBe(1);
    expect(MORE_PREFIXES).toContain('/favorites');
    expect(routes).toContain("path: 'favorites'");
    expect(routes).toContain("import('@/features/favorites/FavoritesPage')");
  });
});

describe('зміни партнера видно одразу (ADR-0264, поправка)', () => {
  it('таблиця в публікації realtime, і клієнт скидає саме кеш улюбленого', () => {
    // Без публікації канал мовчить, а без ключа в мапі подія приходить і
    // нічого не оновлює — обидві половини мусять бути на місці.
    expect(realtimeMigration).toContain('alter publication supabase_realtime add table public.user_favorites');
    expect(realtimeInvalidation.user_favorites).toEqual([qk.favorites()]);
  });
});

describe('дошка (ADR-0288)', () => {
  const map = groupFavorites([
    row({ user_id: 1, kind: 'food', value: 'Вареники' }),
    row({ user_id: 2, kind: 'food', value: 'вареники!' }),
    row({ user_id: 2, kind: 'city', value: 'Львів' }),
  ]);

  it('групи покривають увесь каталог рівно раз', () => {
    const keys = FAVORITE_GROUPS.flatMap((group) => [...group.kinds]);
    expect([...keys].sort()).toEqual(FAVORITE_KINDS.map((kind) => kind.key).sort());
  });

  it('місце плитки не залежить від того, чию сторону видно', () => {
    expect(favoriteBoard(map, [1, 2])).toEqual(favoriteBoard(map, [2, 1]));
    const world = favoriteBoard(map, [1, 2]).find((group) => group.key === 'world')!;
    expect(world.tiles.map((kind) => kind.key)).toEqual(['city']);
    expect(world.unknown.map((kind) => kind.key)).toEqual(['place', 'dream']);
  });

  it('збіг — однакова відповідь обох, без огляду на регістр і розділові', () => {
    expect(favoriteMatch(map, [1, 2], 'food')).toBe(true);
    expect(favoriteMatch(map, [1, 2], 'city')).toBe(false);
    expect(favoriteMatch(map, [1, 2], 'book')).toBe(false);
  });
});

describe('колір словами', () => {
  it('упізнає корінь у будь-якій формі, а в складеній назві — головне слово', () => {
    expect(namedColor('Смарагдовий')).toBe(namedColor('темно-смарагдова'));
    expect(namedColor('бузковий')).not.toBeNull();
    expect(namedColor("м'ятний")).toBe('#8fd0b4');
    expect(namedColor('жовто-зелений')).toBe(namedColor('зелений'));
  });

  it('невідоме не вигадує', () => {
    expect(namedColor('мобільний')).toBeNull();
    expect(namedColor('колір першого снігу')).toBeNull();
  });

  it('напис на кожній плитці читається', () => {
    expect(inkOn('#f5f3ee')).toBe('#101417');
    expect(inkOn('#17181a')).toBe('#ffffff');
    expect(inkOn('#6d1f2c')).toBe('#ffffff');
  });
});

it('пора року впізнається за словом', () => {
  expect(['рання осінь', 'Літо', 'весна', 'зима', 'усі'].map(seasonOf)).toEqual(['autumn', 'summer', 'spring', 'winter', null]);
});
