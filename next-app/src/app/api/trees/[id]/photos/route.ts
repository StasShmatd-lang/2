import { cleanDevice } from "@/lib/auth";
import { cleanFrame, cleanText } from "@/lib/defaults";
import { body, err, fail, json, UserError } from "@/lib/json";
import { MAX_NAME, MAX_WISH } from "@/lib/limits";
import { limit } from "@/lib/rateLimit";
import { addPhoto, decodeJpeg, decodeVideo } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const b = await body<{ device?: string; name?: string; wish?: string; frame?: string; image?: string; video?: string }>(req);
    const device = cleanDevice(b.device);
    if (!device) throw new UserError("Обновите страницу и попробуйте ещё раз");
    const name = cleanText(b.name, MAX_NAME);
    if (!name) throw new UserError("Напишите имя");

    // Per phone + a generous cap for the whole hall. Never per IP: everyone shares the venue Wi-Fi.
    if (!(await limit(`up:${id}:${device}`, 12, 60_000))) return err("Слишком часто — подождите минутку", 429);
    if (!(await limit(`up:${id}:all`, 1500, 60_000))) return err("Сейчас все сразу загружают фото — попробуйте через пару секунд", 429);

    const img = decodeJpeg(b.image);
    const video = decodeVideo(b.video);
    const photo = await addPhoto(id, { device, name, wish: cleanText(b.wish, MAX_WISH), frame: cleanFrame(b.frame), img, video });
    return json({ ok: true, photo });
  } catch (e) {
    return fail(e);
  }
}
