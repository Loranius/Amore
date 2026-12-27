import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLeakedPassword, listsSuffix } from './leakedPassword';

// SHA-1('password') = 5BAA6 1E4C9B93F3F0682250B6CF8331B7EE68FD8
const SUFFIX = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';
const answer = (body: string, status = 200) => vi.fn<typeof fetch>(async () => new Response(body, { status }));

afterEach(() => vi.restoreAllMocks());

describe('пароль із витоків (ADR-0301)', () => {
  it('назовні йде лише початок відбитка, не пароль', async () => {
    const request = answer(`${SUFFIX}:9545824\r\n`);
    expect(await isLeakedPassword('password', request)).toBe(true);
    expect(request.mock.calls[0]![0]).toBe('https://api.pwnedpasswords.com/range/5BAA6');
    expect(JSON.stringify(request.mock.calls)).not.toContain(SUFFIX);
  });

  it('чужі хвости й нульовий наповнювач — не збіг', async () => {
    expect(await isLeakedPassword('password', answer('0018A45C4D1DEF81644B54AB7F969B88D65:3\r\n'))).toBe(false);
    expect(listsSuffix(`${SUFFIX}:0`, SUFFIX)).toBe(false);
  });

  it('служба впала — реєстрація йде далі, а причина видна в консолі', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await isLeakedPassword('password', answer('', 503))).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
  });
});
