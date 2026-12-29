// ============================================================
// Фільм чи серіал, доданий через пошук. Без Deno: той самий файл тягне Edge Function
// і перевіряє vitest (`src/features/media/mediaNotify.test.ts`).
// ============================================================

import { escapeHtml } from "../_shared/telegramText.ts";

export interface MediaRowLike {
  type?: string | null;
  status?: string | null;
  title?: string | null;
}

const KIND: Readonly<Record<string, string>> = { movie: "новий фільм", series: "новий серіал" };
const DESCRIPTION_LIMIT = 300;

/** Ті самі слова, що на кнопках порталу (`mediaConstants.STATUS_CONFIG`). */
const STATUS: Readonly<Record<string, string>> = {
  want: "В планах", watching: "Дивимось", done: "Бачили", dropped: "Кинули",
};

/** Початок опису, обрізаний по слову; порожньо, якщо опису нема. */
function shortDescription(overview: unknown): string {
  const text = typeof overview === "string" ? overview.replace(/\s+/g, " ").trim() : "";
  if (text.length <= DESCRIPTION_LIMIT) return text;
  const cut = text.slice(0, DESCRIPTION_LIMIT + 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > 0 ? space : DESCRIPTION_LIMIT).replace(/[\s.,;:!?—–-]+$/, "")}…`;
}

/** `null` — мовчати: книга або невідомий статус. */
export function mediaAddedText(
  row: MediaRowLike,
  author: { name?: string | null; gender?: string | null },
  overview?: unknown,
): string | null {
  const kind = KIND[row.type ?? ""];
  const status = STATUS[row.status ?? ""];
  if (!kind || !status) return null;
  const verb = author.gender === "male" ? "додав" : author.gender === "female" ? "додала" : "додав(ла)";
  const description = shortDescription(overview);
  return `🎬 <b>${escapeHtml(author.name || "Партнер")}</b> ${verb} ${kind}:\n` +
    `<b>${escapeHtml(row.title?.trim() || "без назви")}</b>\n📌 ${status}` +
    (description ? `\n\n${escapeHtml(description)}` : "");
}
