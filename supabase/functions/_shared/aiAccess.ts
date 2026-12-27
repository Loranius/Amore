// ============================================================
// Чи відкрито парі розділи зі ШІ (ADR-0301)
// ------------------------------------------------------------
// Без Deno: правило перевіряє vitest (`src/lib/aiAccess.test.ts`). Питаємо
// базу від імені людини, з її ж токеном: пару визначає база, а не тіло запиту.
// ============================================================

export const AI_CLOSED_TEXT = "Розділ ще в розробці";

/**
 * `true` лише на пряме «так» бази. Без токена — «ні»; збій бази летить далі, а
 * не стає ні «так», ні «ні»: запит до ШІ після нього не піде.
 */
export async function coupleHasAiAccess(
  headers: Headers,
  supabaseUrl: string | undefined,
  publishableKey: string,
  request: typeof fetch = fetch,
): Promise<boolean> {
  if (!supabaseUrl) throw new Error("SUPABASE_URL: змінної немає");
  const authorization = headers.get("authorization");
  if (!authorization) return false;
  const res = await request(`${supabaseUrl}/rest/v1/rpc/couple_ai_access`, {
    method: "POST",
    headers: { apikey: publishableKey, authorization, "content-type": "application/json" },
    body: "{}",
  });
  if (!res.ok) throw new Error(`couple_ai_access: ${res.status}`);
  return (await res.json()) === true;
}
