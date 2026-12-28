import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  callerKind,
  namedKey,
  sameSecret,
  WEBHOOK_TOKEN_HEADER,
} from '../../supabase/functions/_shared/serverKeys';
import { TELEGRAM_SECRET_HEADER, telegramWebhookSecret } from '../../supabase/functions/tg-commands/telegramWebhook';

// ============================================================
// Нові ключі Supabase й «хто кличе функцію» (ADR-0275). Старий ключ сервера
// п'ять місяців лежав у публічному репозиторії всередині міграції, і ним
// скористались. Перша половина перевіряє правила, друга — що ключ не
// повернеться у файли й що функції не читають старих змінних.
// ============================================================

const root = join(__dirname, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const SECRET = 'secret-key-for-test';

describe('ключ з оточення функції', () => {
  it('береться зі словника за назвою', () => {
    const raw = JSON.stringify({ default: 'a', other: 'b' });
    expect(namedKey(raw, 'KEYS')).toBe('a');
    expect(namedKey(raw, 'KEYS', 'other')).toBe('b');
  });

  it.each([undefined, '', 'не json', 'null', '{}', '{"default":""}', '{"default":5}'])(
    'нема ключа (%s) — помилка з назвою змінної',
    (raw) => expect(() => namedKey(raw, 'KEYS')).toThrowError(/^KEYS:/),
  );

  it('помилка не показує самого значення', () => {
    expect(() => namedKey('таємниця', 'KEYS')).toThrowError(/^((?!таємниця).)*$/);
  });
});

describe('хто кличе функцію', () => {
  const yes = async () => true;
  const no = async () => false;

  it('секретний ключ в apikey — сервер, і базу не питають', async () => {
    const ask = vi.fn(yes);
    expect(await callerKind(new Headers({ apikey: SECRET }), SECRET, ask)).toBe('server');
    expect(ask).not.toHaveBeenCalled();
  });

  it('токен, який визнала база, — база', async () => {
    const ask = vi.fn(yes);
    expect(await callerKind(new Headers({ [WEBHOOK_TOKEN_HEADER]: 't' }), 'key', ask)).toBe('database');
    expect(ask).toHaveBeenCalledWith('t');
  });

  it('чужий токен, публічний ключ чи ключ у Bearer — ззовні', async () => {
    expect(await callerKind(new Headers({ [WEBHOOK_TOKEN_HEADER]: 't' }), 'key', no)).toBe('outside');
    expect(await callerKind(new Headers({ apikey: 'public' }), 'key', yes)).toBe('outside');
    expect(await callerKind(new Headers({ authorization: 'Bearer key' }), 'key', yes)).toBe('outside');
    expect(await callerKind(new Headers(), 'key', yes)).toBe('outside');
  });

  it('помилка бази летить далі, а не стає «ні»', async () => {
    const broken = async () => { throw new Error('база мовчить'); };
    await expect(callerKind(new Headers({ [WEBHOOK_TOKEN_HEADER]: 't' }), 'key', broken)).rejects.toThrow('база мовчить');
  });

  it('порожній ключ не збігається ні з чим', () => {
    expect(sameSecret('', '')).toBe(false);
    expect(sameSecret('ab', 'ac')).toBe(false);
    expect(sameSecret('ab', 'ab')).toBe(true);
  });
});

describe('tg-commands слухає лише Telegram (ADR-0276)', () => {
  it('таємниця вебхука стала для того самого бота й інша для іншого', async () => {
    const secret = await telegramWebhookSecret('111:bot');
    expect(await telegramWebhookSecret('111:bot')).toBe(secret);
    expect(await telegramWebhookSecret('222:bot')).not.toBe(secret);
  });

  it('Telegram її прийме: 1–256 знаків із A-Z a-z 0-9 _ -', async () => {
    expect(await telegramWebhookSecret('111:bot')).toMatch(/^[A-Za-z0-9_-]{64}$/);
  });

  it('без токена бота — помилка, а не таємниця від порожнього рядка', async () => {
    await expect(telegramWebhookSecret('')).rejects.toThrow(/TG_BOT_TOKEN/);
  });

  it('заголовок — той, що його шле Telegram', () => {
    expect(TELEGRAM_SECRET_HEADER).toBe('x-telegram-bot-api-secret-token');
  });

  it('відмова стоїть до фото, кнопок і команд, а керування вебхуком — лише для бази', () => {
    const src = read('supabase/functions/tg-commands/index.ts');
    const manage = src.indexOf('!== "database") return unauthorized();');
    const guard = src.indexOf('if (!await fromTelegram(req.headers)) return unauthorized();');
    expect(manage).toBeGreaterThan(-1);
    expect(manage).toBeLessThan(src.indexOf('await manageWebhook(update.webhook)'));
    expect(guard).toBeGreaterThan(manage);
    for (const work of ['update.channel_post', 'update.callback_query', 'update.message']) {
      expect(guard).toBeLessThan(src.indexOf(work));
    }
  });
});

describe('функції самі перевіряють виклик там, де вимкнено verify_jwt', () => {
  it('db-notify: кнопки — лише від tg-commands, рядки таблиць — лише від бази', () => {
    const src = read('supabase/functions/db-notify/index.ts');
    const callback = src.indexOf('if (caller !== "server") return unauthorized();');
    const webhook = src.indexOf('if (caller !== "database") return unauthorized();');
    expect(callback).toBeGreaterThan(-1);
    expect(callback).toBeLessThan(src.indexOf('await handleCallback(payload.callback_query)'));
    expect(webhook).toBeGreaterThan(-1);
    expect(webhook).toBeLessThan(src.indexOf('const table     = payload.table;'));
  });

  it('event-reminders: відмова стоїть до читання подій', () => {
    const src = read('supabase/functions/event-reminders/index.ts');
    const guard = src.indexOf('=== "outside"');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(src.indexOf('.from("events")'));
  });

  it('zone: без перепустки не читає нічого, без перепустки власника не міняє нічого (ADR-0303)', () => {
    const src = read('supabase/functions/zone/index.ts');
    const photo = src.indexOf('if (kind !== "owner") return json({ error: "not_owner" }, 401);');
    expect(photo).toBeGreaterThan(-1);
    expect(photo).toBeLessThan(src.indexOf('await req.arrayBuffer()'));
    expect(photo).toBeLessThan(src.indexOf('files.upload('));
    const pass = src.indexOf('if (kinds.every((kind) => kind === null)) return json({ error: "no_pass" }, 401);');
    expect(pass).toBeGreaterThan(photo);
    expect(pass).toBeLessThan(src.indexOf('.from("zone_state")'));
    const owner = src.indexOf('if (!owner) return json({ error: "not_owner" }, 401);');
    expect(owner).toBeGreaterThan(pass);
    for (const work of ['desk', 'set-stage', 'caption', 'drop-photo', 'letter', 'forget']) {
      expect(owner).toBeLessThan(src.indexOf(`case "${work}"`));
    }
  });

  it('config.toml вимикає verify_jwt рівно цим чотирьом', () => {
    const off = [...read('supabase/config.toml').matchAll(/\[functions\.([\w-]+)\]\nverify_jwt = false/g)].map((m) => m[1]);
    expect(off.sort()).toEqual(['db-notify', 'event-reminders', 'tg-commands', 'zone']);
  });
});

describe('старих ключів більше нема', () => {
  it('жодна функція не читає SERVICE_ROLE_KEY чи ANON_KEY', () => {
    const dirs = readdirSync(join(root, 'supabase/functions'));
    const offenders = dirs.filter((dir) =>
      readdirSync(join(root, 'supabase/functions', dir)).some((file) =>
        /SUPABASE_(?:SERVICE_ROLE|ANON)_KEY/.test(read(`supabase/functions/${dir}/${file}`))));
    expect(offenders).toEqual([]);
  });

  /** JWT або секретний ключ Supabase. Публічний `sb_publishable_…` дозволено. */
  const LEAK = 'eyJ[A-Za-z0-9_-]{10,}\\.eyJ|sb_secret_[A-Za-z0-9_-]{10,}';

  it('у файлах репозиторію нема ні JWT, ні секретного ключа', () => {
    let hits = '';
    try {
      hits = execFileSync('git', ['grep', '-lIE', LEAK], { cwd: root, encoding: 'utf8' });
    } catch (error) {
      // `git grep` без збігів виходить із кодом 1; будь-що інше — справжня помилка.
      if ((error as { status?: number }).status !== 1) throw error;
    }
    expect(hits.split('\n').filter(Boolean)).toEqual([]);
  });

  it('сам сторож щось ловить', () => {
    const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJyb2xlIjoidGVzdCJ9', 'c2lnbmF0dXJlLXRlc3Q'].join('.');
    expect(new RegExp(LEAK).test(`"Authorization":"Bearer ${jwt}"`)).toBe(true);
    expect(new RegExp(LEAK).test(`sb_${'secret'}_0123456789abcdef`)).toBe(true);
    expect(new RegExp(LEAK).test('sb_publishable_0123456789abcdef')).toBe(false);
  });
});
