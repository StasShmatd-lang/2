import { loadVideo } from "@/lib/store";

export const runtime = "nodejs";

/**
 * A guest video by id. Supports Range requests — Safari (iPhone, Mac) refuses
 * to play a video without them.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const v = await loadVideo(id);
    if (!v) return new Response("Not found", { status: 404 });
    const size = v.buf.length;
    const base = {
      "content-type": v.type,
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    };
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(size - 1, end);
      if (start > end || start >= size) {
        return new Response(null, { status: 416, headers: { ...base, "content-range": `bytes */${size}` } });
      }
      return new Response(new Uint8Array(v.buf.subarray(start, end + 1)), {
        status: 206,
        headers: { ...base, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
      });
    }
    return new Response(new Uint8Array(v.buf), { headers: { ...base, "content-length": String(size) } });
  } catch (e) {
    console.error(e);
    return new Response("Error", { status: 500 });
  }
}
