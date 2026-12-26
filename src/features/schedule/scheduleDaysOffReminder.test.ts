import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Нагадування просить те саме, що й екран: лише вихідні (ADR-0285).

const DIR = join(__dirname, '..', '..', '..', 'supabase', 'migrations');
const latest = readdirSync(DIR).sort()
  .map((name) => readFileSync(join(DIR, name), 'utf8'))
  .filter((sql) => /create or replace function public\.send_schedule_fill_reminder/i.test(sql))
  .at(-1)!;

describe('остання редакція нагадування', () => {
  it('не питає про робочі дні й не рахує їх', () => {
    expect(latest).toContain("ws.mark = 'Х'");
    expect(latest).not.toContain("'Р'");
    expect(latest).toContain('просить додати вихідні дні.');
  });

  it('досі пише лише партнерові зі своєї пари', () => {
    expect(latest).toContain('app_private.user_in_couple(p_recipient_id, v_couple)');
    expect(latest).toContain("set search_path to 'public', 'app_private', 'pg_catalog'");
  });
});
