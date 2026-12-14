import { bearer } from "@/lib/auth";
import { body, fail, json } from "@/lib/json";
import { getState, updateSettings } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Public: the hall screen, the guest page and the host panel all read the tree from here. */
export async function GET(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const q = new URL(req.url).searchParams;
    const rev = Number(q.get("rev") || 0);
    return json(await getState(id, Number.isFinite(rev) ? rev : 0, q.get("lite") === "1"));
  } catch (e) {
    return fail(e);
  }
}

/** Host only: change settings. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const b = await body<{ settings?: unknown }>(req);
    return json({ settings: await updateSettings(id, bearer(req), b.settings) });
  } catch (e) {
    return fail(e);
  }
}

/** Host only: check the host link. */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const { requireHost } = await import("@/lib/store");
    await requireHost(id, bearer(req));
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
