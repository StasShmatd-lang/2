import { cleanDevice } from "@/lib/auth";
import { fail, json } from "@/lib/json";
import { listMine } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const device = cleanDevice(new URL(req.url).searchParams.get("device"));
    return json({ photos: device ? await listMine(id, device) : [] });
  } catch (e) {
    return fail(e);
  }
}
