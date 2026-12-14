import { cleanText } from "@/lib/defaults";
import { body, err, fail, json } from "@/lib/json";
import { MAX_TITLE } from "@/lib/limits";
import { limit, pruneLimits } from "@/lib/rateLimit";
import { createTree } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const b = await body<{ title?: string; device?: string }>(req);
    if (!(await limit("create:all", 60, 60_000))) return err("Слишком много новых ёлок подряд — подождите минуту", 429);
    if (Math.random() < 0.1) await pruneLimits();
    return json(await createTree(cleanText(b.title, MAX_TITLE)));
  } catch (e) {
    return fail(e);
  }
}
