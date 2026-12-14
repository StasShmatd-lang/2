import { dbMode, DB_MISSING_MESSAGE, sql } from "@/lib/db";
import { json } from "@/lib/json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (dbMode === "missing") return json({ ok: false, db: dbMode, message: DB_MISSING_MESSAGE });
  try {
    await sql("select 1 from trees limit 1");
    return json({ ok: true, db: dbMode });
  } catch (e) {
    console.error(e);
    return json({
      ok: false,
      db: dbMode,
      message: "База не отвечает или таблицы не созданы. Сделайте Redeploy в Vercel (таблицы создаются при сборке).",
    });
  }
}
