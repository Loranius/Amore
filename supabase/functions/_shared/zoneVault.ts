// ============================================================
// Правила сховища «Зони» (ADR-0303, поправка 15)
// ------------------------------------------------------------
// Без імпортів і без Deno: ті самі правила читають функція `zone`, гра й
// пульт, а перевіряє vitest (`src/features/zone/content/vault.test.ts`).
// ============================================================

/** 0 — ще нічого; далі ранок, фотосесія, вечеря. */
export type Stage = 0 | 1 | 2 | 3;

/** Яка перепустка який етап відкриває — разом з усіма попередніми. */
export const PASS_STAGE = { morning: 1, session: 2, supper: 3, owner: 3 } as const;
export type PassKind = keyof typeof PASS_STAGE;
export const STAGE_PASSES = ["morning", "session", "supper"] as const satisfies readonly PassKind[];

/** Усі місця для фото й підписів і етап, з якого їх уже можна віддавати. */
export const FRAME_STAGE: Readonly<Record<string, Stage>> = {
  "dyt-kit": 1,
  "lis-cream": 1,
  "kiv-laser": 1,
  "word-praise": 1,
  "kin-1": 1,
  "kin-2": 1,
  "kin-3": 1,
  "kin-4": 1,
  "kin-5": 1,
  "kin-6": 1,
  "pripyat-bouquet": 2,
  "kva-dresser": 2,
  "laz-mask": 2,
  "word-date": 2,
  "word-pet": 3,
  "shc-remote": 3,
  "noh-cream": 3,
  "rea-perfume": 3,
  "lab-developer": 3,
  "roll-1": 3,
  "roll-2": 3,
  "roll-3": 3,
  "own-frame": 3,
  "guide": 3,
};
/** Фото тут не буде: її власний кадр лишається в телефоні, а «слово» — це фраза для сюжету. */
export const CAPTION_ONLY: readonly string[] = ["word-praise", "word-date", "word-pet", "own-frame"];

export interface FrameRow {
  readonly id: string;
  readonly photo_path: string | null;
  readonly caption: string;
}

export interface ZoneLetter {
  readonly greeting: string;
  readonly lines: readonly string[];
  readonly sign: string;
  readonly formula: { readonly name: string; readonly top: string; readonly heart: string; readonly base: string };
}

export interface SentFrame {
  readonly id: string;
  readonly caption: string;
  /** Незмінна назва файлу: за нею телефон упізнає вже завантажене. */
  readonly path: string | null;
  /** Адреса на кілька хвилин. */
  readonly url: string | null;
}

/** Відповідь грі. */
export interface Opening {
  readonly stage: Stage;
  /** Етап кожної надісланої перепустки, у тому ж порядку; 0 — не підійшла. */
  readonly passes: readonly Stage[];
  readonly owner: boolean;
  readonly frames: readonly SentFrame[];
  readonly letter: ZoneLetter | null;
  readonly progress: unknown;
}

/** Відповідь пульту. */
export interface Desk {
  readonly stage: Stage;
  readonly frames: readonly SentFrame[];
  readonly letter: ZoneLetter | null;
  readonly progress: unknown;
  readonly progressAt: string | null;
}

export const LIMITS = { photo: 3 * 1024 * 1024, caption: 300, line: 2000, lines: 40, short: 200, progress: 8000 } as const;

const KEY = /^[A-Za-z0-9_-]{22}$/;
export const isKey = (value: unknown): value is string => typeof value === "string" && KEY.test(value);

const bytes = (text: string) => new TextEncoder().encode(text);

export async function hashOf(key: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(key)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function keyFrom(raw: Uint8Array): string {
  return btoa(String.fromCharCode(...raw.slice(0, 16))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/**
 * Перепустка етапу виводиться з перепустки власника, тож пульт показує QR, а
 * в базі самих секретів нема. Назад — з етапу до власника — дороги нема.
 */
export async function passOf(owner: string, kind: (typeof STAGE_PASSES)[number]): Promise<string> {
  const secret = await crypto.subtle.importKey("raw", bytes(owner), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return keyFrom(new Uint8Array(await crypto.subtle.sign("HMAC", secret, bytes(`zone:${kind}`))));
}

/** До чотирьох перепусток із запиту; сміття стає порожнім рядком, щоб порядок не з'їхав. */
export function readKeys(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.slice(0, 4).map((key) => (isKey(key) ? key : "")) : [];
}

export function readStage(value: unknown): Stage | null {
  return value === 0 || value === 1 || value === 2 || value === 3 ? value : null;
}

/** Відкрито те, що дозволяє найсильніша перепустка або пульт — що більше. Без жодної перепустки не відкрито нічого. */
export function openedStage(passes: readonly Stage[], desk: Stage): Stage {
  const own = passes.reduce<Stage>((most, stage) => (stage > most ? stage : most), 0);
  if (own === 0) return 0;
  return own > desk ? own : desk;
}

/** Лише рядки відкритих етапів, у порядку гри. */
export function framesFor(stage: Stage, rows: readonly FrameRow[]): readonly FrameRow[] {
  return Object.entries(FRAME_STAGE)
    .filter(([, from]) => from <= stage)
    .map(([id]) => rows.find((row) => row.id === id) ?? { id, photo_path: null, caption: "" });
}

const text = (value: unknown, limit: number): string | null =>
  typeof value === "string" && value.trim().length <= limit ? value.trim() : null;

export const readCaption = (value: unknown): string | null => text(value, LIMITS.caption);

/** null — лист не тієї форми або задовгий: краще відмовити, ніж мовчки обрізати. */
export function readLetter(value: unknown): ZoneLetter | null {
  if (typeof value !== "object" || value === null) return null;
  const { greeting, lines, sign, formula } = value as Record<string, unknown>;
  if (!Array.isArray(lines) || lines.length > LIMITS.lines || typeof formula !== "object" || formula === null) return null;
  const notes = formula as Record<string, unknown>;
  const all = [text(greeting, LIMITS.short), text(sign, LIMITS.short), text(notes.name, LIMITS.short), text(notes.top, LIMITS.short), text(notes.heart, LIMITS.short), text(notes.base, LIMITS.short)];
  const body = lines.map((line) => text(line, LIMITS.line));
  if ([...all, ...body].includes(null)) return null;
  const [hello, bye, name, top, heart, base] = all as string[];
  return { greeting: hello!, lines: (body as string[]).filter((line) => line !== ""), sign: bye!, formula: { name: name!, top: top!, heart: heart!, base: base! } };
}

/** Прогрес — назви місць і знахідок; телефон, що його забере, перечитає з недовірою. */
export function readProgress(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  if ((value as Record<string, unknown>).version !== 1) return null;
  return JSON.stringify(value).length <= LIMITS.progress ? (value as Record<string, unknown>) : null;
}

/** За першими байтами, а не за словами запиту. */
export function imageType(data: Uint8Array): "image/jpeg" | "image/webp" | null {
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  const word = (at: number) => String.fromCharCode(...data.slice(at, at + 4));
  return word(0) === "RIFF" && word(8) === "WEBP" ? "image/webp" : null;
}
