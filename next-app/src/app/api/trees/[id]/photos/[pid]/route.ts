import { bearer, cleanDevice } from "@/lib/auth";
import { fail, json } from "@/lib/json";
import { deletePhoto } from "@/lib/store";

export const runtime = "nodejs";

/** The guest deletes own photo (by device id) or the host deletes any (by host token). */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string; pid: string }> }) {
  try {
    const { id, pid } = await ctx.params;
    const token = bearer(req);
    const device = cleanDevice(new URL(req.url).searchParams.get("device"));
    await deletePhoto(id, pid, token ? { hostToken: token } : { device });
    return json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
