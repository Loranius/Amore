import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { coupleHasAiAccess } from '../../supabase/functions/_shared/aiAccess.ts';
import { AI_SECTIONS, isAiSection } from '@/features/ai/aiAccess';
import { MORE_ITEMS } from '@/app/nav';

const FUNCTIONS = join(__dirname, '../../supabase/functions');
const signedIn = new Headers({ authorization: 'Bearer person' });
const says = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe('ШІ — лише парі, якій його відкрито (ADR-0301)', () => {
  it('питає базу токеном людини й вірить лише прямому «так»', async () => {
    const yes = says(true);
    expect(await coupleHasAiAccess(signedIn, 'https://db', 'pub', yes)).toBe(true);
    const [url, init] = yes.mock.calls[0]!;
    expect(url).toBe('https://db/rest/v1/rpc/couple_ai_access');
    expect(new Headers(init!.headers).get('authorization')).toBe('Bearer person');
    expect(await coupleHasAiAccess(signedIn, 'https://db', 'pub', says(false))).toBe(false);
    expect(await coupleHasAiAccess(signedIn, 'https://db', 'pub', says(null))).toBe(false);
  });

  it('без токена — ні, без жодного запиту; збій бази — помилка, а не «так»', async () => {
    const request = says(true);
    expect(await coupleHasAiAccess(new Headers(), 'https://db', 'pub', request)).toBe(false);
    expect(request).not.toHaveBeenCalled();
    await expect(coupleHasAiAccess(signedIn, 'https://db', 'pub', says({}, 500))).rejects.toThrow('500');
  });

  it.each(['culinary-ai', 'shopping-parse', 'events-finder'])('%s відмовляє до того, як кличе ШІ', (name) => {
    const src = readFileSync(join(FUNCTIONS, name, 'index.ts'), 'utf8');
    const gate = src.indexOf('if (!await coupleHasAiAccess(');
    expect(gate).toBeGreaterThan(0);
    expect(gate).toBeLessThan(src.indexOf('fetch(ANTHROPIC_URL'));
    expect(src).toContain('return json({ error: AI_CLOSED_TEXT }, 403)');
  });

  it('замок має рівно ті розділи меню, що живуть зі ШІ, і під тією ж назвою', () => {
    const locked = MORE_ITEMS.filter((item) => isAiSection(item.to));
    expect(locked.map((item) => [item.to, item.label])).toEqual(
      Object.entries(AI_SECTIONS).map(([path, section]) => [path, section.title]),
    );
  });
});
