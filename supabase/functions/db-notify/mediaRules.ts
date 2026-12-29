// ============================================================
// Фільм, доданий через пошук. Без Deno: той самий файл тягне Edge Function
// і перевіряє vitest (`src/features/media/mediaNotify.test.ts`).
// ============================================================

import { escapeHtml } from "../_shared/telegramText.ts";

export interface MediaRowLike {
  type?: string | null;
  status?: string | null;
  title?: string | null;
}

/** `null` — мовчати: не фільм, або вже переглянутий чи кинутий. */
export function mediaAddedText(
  row: MediaRowLike,
  author: { name?: string | null; gender?: string | null },
): string | null {
  if (row.type !== "movie") return null;
  if (row.status !== "want" && row.status !== "watching") return null;
  const verb = author.gender === "male" ? "додав" : author.gender === "female" ? "додала" : "додав(ла)";
  return `🎬 <b>${escapeHtml(author.name || "Партнер")}</b> ${verb} новий фільм до перегляду:\n` +
    `<b>${escapeHtml(row.title?.trim() || "без назви")}</b>`;
}
