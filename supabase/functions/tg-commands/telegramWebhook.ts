// ============================================================
// Чим Telegram доводить, що апдейт справді від нього (ADR-0276)
// ------------------------------------------------------------
// Без імпортів і без Deno: правила перевіряє vitest
// (`src/lib/edgeServerKeys.test.ts`).
// ============================================================

/** Заголовок, у якому Telegram повертає `secret_token` із `setWebhook`. */
export const TELEGRAM_SECRET_HEADER = "x-telegram-bot-api-secret-token";

/**
 * Таємниця вебхука — HMAC від токена бота: її не треба ніде зберігати, а
 * знають її лише функція й Telegram. Змінили токен бота — вебхук треба
 * прив'язати знову, як і без того.
 */
export async function telegramWebhookSecret(botToken: string): Promise<string> {
  if (!botToken) throw new Error("TG_BOT_TOKEN: нема токена бота");
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", bytes.encode(botToken), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, bytes.encode("amore tg-commands webhook"));
  return Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
