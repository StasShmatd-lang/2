import { loadImage } from "@/lib/store";

export const runtime = "nodejs";

/** A photo by its random id. Ids never change, so browsers keep them forever. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const bytes = await loadImage(id);
    if (!bytes) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(bytes), {
      headers: {
        "content-type": "image/jpeg",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    console.error(e);
    return new Response("Error", { status: 500 });
  }
}
