// ============================================================
// Ключі сервера й перевірка, хто кличе функцію (ADR-0275)
// ------------------------------------------------------------
// Без імпортів і без Deno: ці правила перевіряє vitest
// (`src/lib/edgeServerKeys.test.ts`), бо самі функції там не запускаються.
//
// Ключі `sb_secret_…` / `sb_publishable_…` — не JWT. Вони йдуть лише в
// заголовку `apikey`, ніколи в `Authorization: Bearer`.
// ============================================================

/** Заголовок, яким база доводить, що виклик справді від неї. */
export const WEBHOOK_TOKEN_HEADER = "x-webhook-token";

/**
 * Ключ із `SUPABASE_SECRET_KEYS` чи `SUPABASE_PUBLISHABLE_KEYS` — словника
 * JSON за назвами. Нема ключа — помилка з назвою змінної, а не тихий відступ
 * до старого `service_role`. Саме значення в помилку не потрапляє.
 */
export function namedKey(raw: string | undefined, variable: string, name = "default"): string {
  if (!raw) throw new Error(`${variable}: змінної нема в оточенні функції`);
  let keys: unknown;
  try {
    keys = JSON.parse(raw);
  } catch {
    throw new Error(`${variable}: очікувався словник JSON`);
  }
  const key = keys && typeof keys === "object" ? (keys as Record<string, unknown>)[name] : undefined;
  if (typeof key !== "string" || key === "") throw new Error(`${variable}: нема ключа «${name}»`);
  return key;
}

/** Порівняння, час якого не видає, на якому символі рядки розійшлися. */
export function sameSecret(given: string, expected: string): boolean {
  if (expected === "" || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/**
 * Хто кличе:
 *  - `server`   — інша функція цього проєкту, із секретним ключем в `apikey`;
 *  - `database` — тригер чи cron, із токеном зі сховища бази;
 *  - `outside`  — усі інші, зокрема портал із публічним ключем.
 *
 * `tokenMatches` питає базу (`webhook_token_matches`): токен живе лише в її
 * сховищі, тож функція його не знає. Помилка бази летить далі, а не стає «ні».
 */
export async function callerKind(
  headers: Headers,
  secretKey: string,
  tokenMatches: (token: string) => Promise<boolean>,
): Promise<"server" | "database" | "outside"> {
  if (sameSecret(headers.get("apikey") ?? "", secretKey)) return "server";
  const token = headers.get(WEBHOOK_TOKEN_HEADER);
  if (token && await tokenMatches(token)) return "database";
  return "outside";
}
