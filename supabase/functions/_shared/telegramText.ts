// ============================================================
// Слова пари в повідомленнях Telegram (ADR-0300)
// ------------------------------------------------------------
// Без імпортів і без Deno: правила перевіряє vitest
// (`src/lib/telegramText.test.ts`).
// ============================================================

/**
 * Рядок, який написала людина, — для `parse_mode: "HTML"`. Без цього назва з
 * «<» («Побачення <3») ламає розмітку, і Telegram мовчки відкидає повідомлення.
 */
export function escapeHtml(text: unknown): string {
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const EXCEPTIONS: Readonly<Record<string, string>> = {
  "Ігор": "Ігоря",
  "Лазар": "Лазаря",
  // Третя відміна: знахідний — як називний.
  "Любов": "Любов",
  "Нінель": "Нінель",
};

const CYRILLIC = /^[А-Яа-яЄєІіЇїҐґ'’-]+$/;
const HARD_CONSONANT = /[бвгґджзклмнпрстфхцчшщ]$/i;

/**
 * Ім'я у знахідному: «Привітай Ольгу», «Привітай Кирила». Правило працює лише
 * там, де воно певне; решта (латиниця, рідкісні закінчення) лишається як є.
 * Родовий на екрані — `src/lib/ukrainianGenitive.ts`: звідти edge-функція
 * імпортувати не може.
 */
export function accusativeName(name: string): string {
  const known = EXCEPTIONS[name];
  if (known !== undefined) return known;
  if (!CYRILLIC.test(name)) return name;
  const stem = name.slice(0, -1);
  if (name.endsWith("а")) return `${stem}у`;
  if (name.endsWith("я")) return `${stem}ю`;
  if (name.endsWith("й") || name.endsWith("ь")) return `${stem}я`;
  if (name.endsWith("о")) return `${stem}а`;
  return HARD_CONSONANT.test(name) ? `${name}а` : name;
}
