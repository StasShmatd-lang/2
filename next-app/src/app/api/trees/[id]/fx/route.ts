import { bearer } from "@/lib/auth";
import { body, fail, json, UserError } from "@/lib/json";
import { fireFx } from "@/lib/store";
import { FX_KINDS, type FxKind } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const b = await body<{ kind?: string }>(req);
    if (!FX_KINDS.includes(b.kind as FxKind)) throw new UserError("Неизвестный эффект");
    return json({ fx: await fireFx(id, bearer(req), b.kind as FxKind) });
  } catch (e) {
    return fail(e);
  }
}
