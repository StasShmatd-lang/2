import { customAlphabet, nanoid } from "nanoid";
import { hashToken, newToken, tokenMatches } from "./auth";
import { sql, withTx } from "./db";
import { cleanSettings, DEFAULT_SETTINGS } from "./defaults";
import { UserError } from "./json";
import { MAX_PHOTO_CHARS, MAX_PHOTOS_PER_TREE, MAX_TREES_GLOBAL, MAX_VIDEO_BYTES, MAX_VIDEOS_PER_TREE, TREE_TTL_DAYS } from "./limits";
import type { Frame, Fx, FxKind, PublicPhoto, Settings, TreeState } from "./types";

/** Short, unambiguous ids for QR links (no 0/O, 1/l). */
const treeId = customAlphabet("23456789abcdefghijkmnpqrstuvwxyz", 10);

type TreeRow = { id: string; host_hash: string; settings: Settings | string; fx: Fx | string; rev: string | number };
type PhotoRow = { id: string; name: string; wish: string; frame: string; created_at: string | Date; has_video?: boolean };
const PHOTO_COLS = "id, name, wish, frame, created_at, (video is not null) as has_video";

const parse = <T,>(v: T | string): T => (typeof v === "string" ? (JSON.parse(v) as T) : v);

function toPhoto(r: PhotoRow): PublicPhoto {
  return {
    id: r.id,
    name: r.name,
    wish: r.wish,
    frame: r.frame as Frame,
    src: `/api/img/${r.id}`,
    ...(r.has_video ? { video: `/api/vid/${r.id}` } : {}),
    at: new Date(r.created_at).getTime(),
  };
}

async function getTreeRow(id: string): Promise<TreeRow> {
  if (!/^[a-z0-9]{6,16}$/.test(id)) throw new UserError("Ёлка не найдена", 404);
  const rows = await sql<TreeRow>("select id, host_hash, settings, fx, rev from trees where id = $1", [id]);
  if (!rows[0]) throw new UserError("Ёлка не найдена — проверьте ссылку", 404);
  return rows[0];
}

async function bump(id: string, patch?: { settings?: Settings; fx?: Fx }) {
  await sql(
    `update trees set rev = rev + 1, updated_at = now(),
       settings = coalesce($2::jsonb, settings), fx = coalesce($3::jsonb, fx)
     where id = $1`,
    [id, patch?.settings ? JSON.stringify(patch.settings) : null, patch?.fx ? JSON.stringify(patch.fx) : null],
  );
}

export async function requireHost(id: string, token: string) {
  const row = await getTreeRow(id);
  if (!tokenMatches(token, row.host_hash)) throw new UserError("Нет доступа ведущего — откройте ссылку ведущего ещё раз", 403);
  return row;
}

/* ---------------- trees ---------------- */

export async function createTree(title: string) {
  // Housekeeping on create (cheap, keeps the free database small).
  await sql(`delete from trees where updated_at < now() - interval '${TREE_TTL_DAYS} days'`);
  const total = await sql<{ n: string }>("select count(*)::text as n from trees");
  if (Number(total[0]?.n ?? 0) >= MAX_TREES_GLOBAL) throw new UserError("Слишком много ёлок на сервере — удалите старые", 429);

  const id = treeId();
  const token = newToken();
  const settings = cleanSettings({ title: title || DEFAULT_SETTINGS.title, seed: Math.floor(Math.random() * 1e6) + 1 });
  await sql("insert into trees (id, host_hash, settings, fx) values ($1, $2, $3::jsonb, '{}'::jsonb)", [
    id,
    hashToken(token),
    JSON.stringify(settings),
  ]);
  return { id, hostToken: token };
}

export async function getState(id: string, sinceRev: number, lite = false): Promise<TreeState> {
  const row = await getTreeRow(id);
  const rev = Number(row.rev);
  const fx = parse<Fx | Record<string, never>>(row.fx);
  const countRows = await sql<{ n: string }>("select count(*)::text as n from photos where tree_id = $1", [id]);
  const state: TreeState = {
    id,
    rev,
    now: Date.now(),
    settings: cleanSettings(parse(row.settings)),
    fx: fx && "seq" in fx ? (fx as Fx) : null,
    count: Number(countRows[0]?.n ?? 0),
  };
  if (!lite && rev !== sinceRev) {
    const rows = await sql<PhotoRow>(
      `select ${PHOTO_COLS} from photos where tree_id = $1 order by created_at asc, id asc`,
      [id],
    );
    state.photos = rows.map(toPhoto);
  }
  return state;
}

export async function updateSettings(id: string, token: string, patch: unknown) {
  const row = await requireHost(id, token);
  const next = cleanSettings(patch, cleanSettings(parse(row.settings)));
  await bump(id, { settings: next });
  return next;
}

export async function fireFx(id: string, token: string, kind: FxKind) {
  const row = await requireHost(id, token);
  const prev = parse<Partial<Fx>>(row.fx);
  const settings = cleanSettings(parse(row.settings));
  const fx: Fx = { seq: (prev?.seq ?? 0) + 1, kind, at: Date.now() };

  if (kind === "raffle") {
    const pick = await sql<PhotoRow>(
      `select ${PHOTO_COLS} from photos where tree_id = $1 order by random() limit 1`,
      [id],
    );
    if (!pick[0]) throw new UserError("На ёлке пока нет фото — розыгрыш не из кого");
    fx.winner = toPhoto(pick[0]);
  }
  let nextSettings: Settings | undefined;
  if (kind === "light") nextSettings = { ...settings, lit: true };
  if (kind === "dark") nextSettings = { ...settings, lit: false };
  if (kind === "shuffle") nextSettings = { ...settings, seed: (settings.seed % 999_999) + 7 };
  await bump(id, { fx, settings: nextSettings });
  return fx;
}

/* ---------------- photos ---------------- */

const JPEG_PREFIX = "data:image/jpeg;base64,";

/**
 * Accept a real JPEG only: base64 alphabet + JPEG magic bytes (FF D8 FF → "/9j/").
 * (Lesson from «Фото-охота»: the old check searched the base64 text for "svg" and
 * rejected every other real photo.)
 */
export function decodeJpeg(dataUrl: unknown): Buffer {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith(JPEG_PREFIX)) throw new UserError("Нужно фото (JPEG)");
  if (dataUrl.length > MAX_PHOTO_CHARS) throw new UserError("Фото слишком большое", 413);
  const b64 = dataUrl.slice(JPEG_PREFIX.length);
  if (!b64.startsWith("/9j/") || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new UserError("Не получилось прочитать фото — попробуйте ещё раз");
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 500) throw new UserError("Фото пустое — попробуйте ещё раз");
  return buf;
}

export async function addPhoto(
  treeIdValue: string,
  input: { device: string; name: string; wish: string; frame: Frame; img: Buffer; video?: { buf: Buffer; type: string } | null },
) {
  const tree = await getTreeRow(treeIdValue);
  const settings = cleanSettings(parse(tree.settings));
  const id = nanoid(16);
  await withTx(async (q) => {
    // Serialize uploads of one tree just for the count check (milliseconds), so limits hold.
    await q("select id from trees where id = $1 for update", [treeIdValue]);
    const counts = await q<{ total: string; mine: string; videos: string }>(
      `select count(*)::text as total,
              count(*) filter (where device = $2)::text as mine,
              count(*) filter (where video is not null)::text as videos
         from photos where tree_id = $1`,
      [treeIdValue, input.device],
    );
    const total = Number(counts[0]?.total ?? 0);
    const mine = Number(counts[0]?.mine ?? 0);
    if (total >= MAX_PHOTOS_PER_TREE) throw new UserError("Ёлка заполнена — мест больше нет 🎄", 409);
    if (mine >= settings.perDevice) {
      throw new UserError(
        settings.perDevice === 1
          ? "С одного телефона — одно фото. Удалите своё, чтобы повесить новое"
          : `С одного телефона можно ${settings.perDevice} фото. Удалите одно из своих, чтобы добавить новое`,
        409,
      );
    }
    if (input.video && Number(counts[0]?.videos ?? 0) >= MAX_VIDEOS_PER_TREE) {
      throw new UserError("Видео на этой ёлке уже очень много — сделайте, пожалуйста, фото", 409);
    }
    await q("insert into photos (id, tree_id, device, name, wish, frame, img, video, video_type) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [
      id,
      treeIdValue,
      input.device,
      input.name,
      input.wish,
      input.frame,
      input.img,
      input.video?.buf ?? null,
      input.video?.type ?? null,
    ]);
    await q("update trees set rev = rev + 1, updated_at = now() where id = $1", [treeIdValue]);
  });
  return { id, src: `/api/img/${id}`, ...(input.video ? { video: `/api/vid/${id}` } : {}) };
}

/**
 * A short guest video: mp4 (iPhone, new Chrome) or webm (Android, older Chrome).
 * Checked by its first bytes, not by what the phone says it is.
 */
export function decodeVideo(dataUrl: unknown): { buf: Buffer; type: string } | null {
  if (dataUrl === undefined || dataUrl === null || dataUrl === "") return null;
  if (typeof dataUrl !== "string") throw new UserError("Видео не получилось — попробуйте ещё раз");
  const m = /^data:(video\/(?:mp4|webm));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!m) throw new UserError("Видео не получилось — попробуйте ещё раз или сделайте фото");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_VIDEO_BYTES) throw new UserError("Видео слишком большое — снимите покороче", 413);
  if (buf.length < 1000) throw new UserError("Видео пустое — снимите ещё раз");
  const isMp4 = buf.subarray(4, 8).toString("latin1") === "ftyp";
  const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  if ((m[1] === "video/mp4" && !isMp4) || (m[1] === "video/webm" && !isWebm)) throw new UserError("Видео не получилось прочитать — снимите ещё раз");
  return { buf, type: m[1] };
}

export async function loadVideo(photoId: string): Promise<{ buf: Buffer; type: string } | null> {
  if (!/^[A-Za-z0-9_-]{16}$/.test(photoId)) return null;
  const rows = await sql<{ video: Buffer | Uint8Array | null; video_type: string | null }>("select video, video_type from photos where id = $1", [photoId]);
  if (!rows[0]?.video) return null;
  return { buf: Buffer.from(rows[0].video), type: rows[0].video_type || "video/mp4" };
}

export async function listMine(treeIdValue: string, device: string) {
  await getTreeRow(treeIdValue);
  const rows = await sql<PhotoRow>(
    `select ${PHOTO_COLS} from photos where tree_id = $1 and device = $2 order by created_at asc`,
    [treeIdValue, device],
  );
  return rows.map(toPhoto);
}

export async function deletePhoto(treeIdValue: string, photoId: string, who: { device?: string; hostToken?: string }) {
  if (!/^[A-Za-z0-9_-]{16}$/.test(photoId)) throw new UserError("Фото не найдено", 404);
  if (who.hostToken) {
    await requireHost(treeIdValue, who.hostToken);
    await sql("delete from photos where id = $1 and tree_id = $2", [photoId, treeIdValue]);
  } else if (who.device) {
    const rows = await sql("delete from photos where id = $1 and tree_id = $2 and device = $3 returning id", [
      photoId,
      treeIdValue,
      who.device,
    ]);
    if (!rows[0]) throw new UserError("Это фото нельзя удалить с этого телефона", 403);
  } else {
    throw new UserError("Нет доступа", 403);
  }
  await bump(treeIdValue);
}

export async function clearTree(treeIdValue: string, token: string) {
  await requireHost(treeIdValue, token);
  await sql("delete from photos where tree_id = $1", [treeIdValue]);
  await bump(treeIdValue);
}

export async function loadImage(photoId: string): Promise<Buffer | null> {
  if (!/^[A-Za-z0-9_-]{16}$/.test(photoId)) return null;
  const rows = await sql<{ img: Buffer | Uint8Array }>("select img from photos where id = $1", [photoId]);
  if (!rows[0]) return null;
  return Buffer.from(rows[0].img);
}
