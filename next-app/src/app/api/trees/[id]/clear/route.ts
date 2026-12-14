import { bearer } from "@/lib/auth";
import { fail, json } from "@/lib/json";
import { clearTree } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    await clearTree(id, bearer(req));
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
