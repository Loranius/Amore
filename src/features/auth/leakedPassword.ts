// ============================================================
// Чи був пароль у відомих витоках (ADR-0301).
// ------------------------------------------------------------
// Те саме, що перемикач «leaked password protection» у Supabase, але він є лише
// на платному плані. Джерело те саме — Pwned Passwords. Назовні йдуть тільки
// перші п'ять знаків відбитка SHA-1; ні пароля, ні пошти там немає, а збіг
// портал шукає в себе.
// ============================================================

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const PATIENCE_MS = 4000;

async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Чи є в переліку «РЕШТА:СКІЛЬКИ» цей хвіст. Нуль — рядок-наповнювач, не збіг. */
export function listsSuffix(body: string, suffix: string): boolean {
  return body.split('\n').some((line) => {
    const [tail, count] = line.trim().split(':');
    return tail === suffix && Number(count) > 0;
  });
}

/**
 * Служба мовчить — реєстрацію не спиняємо: перевірка допоміжна, решта правил
 * пароля діють. Причина лишається в консолі.
 */
export async function isLeakedPassword(password: string, request: typeof fetch = fetch): Promise<boolean> {
  try {
    const hash = await sha1Hex(password);
    const res = await request(RANGE_URL + hash.slice(0, 5), { signal: AbortSignal.timeout(PATIENCE_MS) });
    if (!res.ok) throw new Error(`Pwned Passwords: ${res.status}`);
    return listsSuffix(await res.text(), hash.slice(5));
  } catch (error) {
    console.warn('Перевірка пароля на витоки не вдалася:', error);
    return false;
  }
}
