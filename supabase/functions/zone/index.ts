// ============================================================
// zone — двері до приватного сховища «Зони» (ADR-0303, поправка 15)
// ------------------------------------------------------------
// Кличуть дві сторінки, `zone.html` і `zone-pult.html`; входу в портал нема.
// Хто кличе, доводить перепустка — 128 випадкових бітів із посилання чи QR.
// У базі лежить лише її SHA-256.
//
//   гра (будь-яка перепустка):
//   { action: 'open', keys }              → Opening: етап, підписи, тимчасові адреси
//   { action: 'stage', keys }             → { stage }
//   { action: 'keep', keys, progress }    → { ok }   — копія прогресу, лише від гравчині
//
//   пульт (перепустка власника):
//   { action: 'desk', keys }              → Desk: усе, навіть зачинене
//   { action: 'set-stage', keys, stage }  → { ok }
//   { action: 'caption', keys, id, caption } → { ok }
//   { action: 'drop-photo', keys, id }    → { ok }
//   { action: 'letter', keys, letter }    → { ok }
//   { action: 'forget', keys }            → { ok }   — стерти копію прогресу
//   байти фото + x-zone-key, x-zone-frame → SentFrame
//
//   { error: 'no_pass' | 'not_owner' | 'bad_request' | 'too_big' | 'server_error' }
//
// Деплой: supabase functions deploy zone
// ============================================================
import { createClient } from "npm:@supabase/supabase-js@2";
import { namedKey } from "../_shared/serverKeys.ts";
import {
  CAPTION_ONLY, FRAME_STAGE, type FrameRow, framesFor, hashOf, imageType, LIMITS, openedStage, type PassKind, PASS_STAGE,
  readCaption, readKeys, readLetter, readProgress, readStage, type SentFrame, type Stage,
} from "../_shared/zoneVault.ts";

const BUCKET = "zone";
/** Телефон забирає фото одразу, тож адреса довше й не потрібна. */
const URL_SECONDS = 600;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-zone-key, x-zone-frame",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });

const connect = () => createClient(
  Deno.env.get("SUPABASE_URL")!,
  namedKey(Deno.env.get("SUPABASE_SECRET_KEYS"), "SUPABASE_SECRET_KEYS"),
  { auth: { persistSession: false } },
);
type Admin = ReturnType<typeof connect>;

/** Помилка бази летить угору: назовні йде `server_error`, подробиці — в журнал. */
function must<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}

async function kindsOf(admin: Admin, keys: readonly string[]): Promise<readonly (PassKind | null)[]> {
  const hashes = await Promise.all(keys.map((key) => (key === "" ? "" : hashOf(key))));
  const rows = must(await admin.from("zone_passes").select("kind, token_hash").in("token_hash", hashes)) as { kind: PassKind; token_hash: string }[];
  return hashes.map((hash) => rows.find((row) => row.token_hash === hash)?.kind ?? null);
}

async function sign(admin: Admin, rows: readonly FrameRow[]): Promise<readonly SentFrame[]> {
  const paths = rows.flatMap(({ photo_path }) => (photo_path === null ? [] : [photo_path]));
  const signed = paths.length === 0 ? [] : must(await admin.storage.from(BUCKET).createSignedUrls(paths, URL_SECONDS)) ?? [];
  const urls = new Map(signed.map(({ path, signedUrl }) => [path, signedUrl]));
  return rows.map(({ id, caption, photo_path }) => {
    const url = photo_path === null ? null : urls.get(photo_path) ?? null;
    // Один загублений файл не зачиняє гри: місце рахується порожнім, і пульт показує його як порожнє.
    if (photo_path !== null && url === null) console.error("zone: у кошику нема файлу", photo_path);
    return { id, caption, path: url === null ? null : photo_path, url };
  });
}

async function takePhoto(req: Request, admin: Admin): Promise<Response> {
  const [kind] = await kindsOf(admin, readKeys([req.headers.get("x-zone-key")]));
  if (kind !== "owner") return json({ error: "not_owner" }, 401);
  const id = req.headers.get("x-zone-frame") ?? "";
  if (!Object.hasOwn(FRAME_STAGE, id) || CAPTION_ONLY.includes(id)) return json({ error: "bad_request" }, 400);
  if (Number(req.headers.get("content-length")) > LIMITS.photo) return json({ error: "too_big" }, 413);
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.length > LIMITS.photo) return json({ error: "too_big" }, 413);
  const type = imageType(data);
  if (type === null) return json({ error: "bad_request" }, 400);

  const files = admin.storage.from(BUCKET);
  const [before] = must(await admin.from("zone_frames").select("photo_path").eq("id", id)) as { photo_path: string | null }[];
  // Щоразу нова назва: за старою телефон і мережа тримали б попереднє фото.
  const path = `${id}/${crypto.randomUUID()}.${type === "image/webp" ? "webp" : "jpg"}`;
  must(await files.upload(path, data, { contentType: type }));
  const { data: row, error } = await admin.from("zone_frames").upsert({ id, photo_path: path }).select("id, photo_path, caption").single();
  if (error) {
    await files.remove([path]);
    throw error;
  }
  if (before?.photo_path) {
    const { error: left } = await files.remove([before.photo_path]);
    if (left) console.error("zone: старе фото лишилось у кошику:", left);
  }
  const [sent] = await sign(admin, [row as FrameRow]);
  return json(sent);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "bad_request" }, 405);
  try {
    const admin = connect();
    if (req.headers.get("content-type")?.startsWith("image/")) return await takePhoto(req, admin);

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const kinds = await kindsOf(admin, readKeys(body?.keys));
    if (kinds.every((kind) => kind === null)) return json({ error: "no_pass" }, 401);
    const owner = kinds.includes("owner");
    const passes = kinds.map((kind): Stage => (kind === null ? 0 : PASS_STAGE[kind]));

    const state = must(await admin.from("zone_state").select("stage, letter, progress, progress_at").single()) as {
      stage: Stage; letter: unknown; progress: unknown; progress_at: string | null;
    };
    const change = async (values: Record<string, unknown>) => {
      must(await admin.from("zone_state").update(values).eq("id", true));
      return json({ ok: true });
    };
    const rowsUpTo = async (stage: Stage) =>
      sign(admin, framesFor(stage, must(await admin.from("zone_frames").select("id, photo_path, caption")) as FrameRow[]));
    const stage = openedStage(passes, state.stage);

    switch (body?.action) {
      case "open":
        return json({
          stage, passes, owner,
          frames: await rowsUpTo(stage),
          letter: stage === 3 ? state.letter : null,
          // Власник ходить сам по собі: чужа дорога на його телефон не лягає.
          progress: owner ? null : state.progress,
        });
      case "stage":
        return json({ stage });
      case "keep": {
        const progress = readProgress(body.progress);
        if (progress === null) return json({ error: "bad_request" }, 400);
        if (owner) return json({ ok: true });
        return await change({ progress, progress_at: new Date().toISOString() });
      }
    }

    if (!owner) return json({ error: "not_owner" }, 401);
    switch (body?.action) {
      case "desk":
        return json({ stage: state.stage, frames: await rowsUpTo(3), letter: state.letter, progress: state.progress, progressAt: state.progress_at });
      case "set-stage": {
        const next = readStage(body.stage);
        return next === null ? json({ error: "bad_request" }, 400) : await change({ stage: next });
      }
      case "caption": {
        const caption = readCaption(body.caption);
        if (caption === null || typeof body.id !== "string" || !Object.hasOwn(FRAME_STAGE, body.id)) return json({ error: "bad_request" }, 400);
        must(await admin.from("zone_frames").upsert({ id: body.id, caption }));
        return json({ ok: true });
      }
      case "drop-photo": {
        if (typeof body.id !== "string") return json({ error: "bad_request" }, 400);
        const [row] = must(await admin.from("zone_frames").select("photo_path").eq("id", body.id)) as { photo_path: string | null }[];
        if (row?.photo_path) {
          must(await admin.storage.from(BUCKET).remove([row.photo_path]));
          must(await admin.from("zone_frames").update({ photo_path: null }).eq("id", body.id));
        }
        return json({ ok: true });
      }
      case "letter": {
        const letter = readLetter(body.letter);
        return letter === null ? json({ error: "bad_request" }, 400) : await change({ letter });
      }
      case "forget":
        return await change({ progress: null, progress_at: null });
    }
    return json({ error: "bad_request" }, 400);
  } catch (error) {
    console.error("zone:", error);
    return json({ error: "server_error" }, 500);
  }
});
