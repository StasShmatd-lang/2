"use client";

/**
 * Phone photo → a small normalized canvas.
 * Lessons from «Фото-охота»: createImageBitmap fails on some phones → fall back to <img>;
 * camera files can come with an empty MIME type → let the decoder decide; keep EXIF rotation.
 */
const MAX_SIDE = 1400;

async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; done: () => void }> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { src: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("Не получилось открыть фото. Попробуйте сделать снимок ещё раз или выберите другое фото");
    }
  }
}

export async function loadPhoto(file: File): Promise<HTMLCanvasElement> {
  if (file.type && !file.type.startsWith("image/")) throw new Error("Нужна фотография");
  const img = await decode(file);
  if (!img.w || !img.h) {
    img.done();
    throw new Error("Фото пустое — попробуйте ещё раз");
  }
  const k = Math.min(1, MAX_SIDE / Math.max(img.w, img.h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.w * k));
  c.height = Math.max(1, Math.round(img.h * k));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Браузер не может обработать фото");
  ctx.drawImage(img.src, 0, 0, c.width, c.height);
  img.done();
  return c;
}

export type Crop = { zoom: number; ox: number; oy: number };

export const OUT = 480;

export function baseScale(src: HTMLCanvasElement, size: number) {
  return Math.max(size / src.width, size / src.height);
}

export function clampCrop(src: HTMLCanvasElement, c: Crop): Crop {
  const zoom = Math.min(5, Math.max(1, c.zoom));
  const s = baseScale(src, OUT) * zoom;
  const mx = Math.max(0, (src.width * s - OUT) / 2);
  const my = Math.max(0, (src.height * s - OUT) / 2);
  return { zoom, ox: Math.min(mx, Math.max(-mx, c.ox)), oy: Math.min(my, Math.max(-my, c.oy)) };
}

/** Faces in selfies sit in the upper middle — start a bit above centre. */
export function initialCrop(src: HTMLCanvasElement): Crop {
  const s = baseScale(src, OUT);
  const extraH = Math.max(0, src.height * s - OUT);
  return clampCrop(src, { zoom: 1, ox: 0, oy: extraH * 0.18 });
}

/** Draw the crop into a square canvas of `size` px (preview or final). */
export function drawCrop(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, c: Crop, size: number) {
  const s = baseScale(src, OUT) * c.zoom * (size / OUT);
  const w = src.width * s;
  const h = src.height * s;
  const k = size / OUT;
  ctx.fillStyle = "#111";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (size - w) / 2 + c.ox * k, (size - h) / 2 + c.oy * k, w, h);
}

export function exportCrop(src: HTMLCanvasElement, c: Crop): string {
  const out = document.createElement("canvas");
  out.width = OUT;
  out.height = OUT;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Браузер не может обработать фото");
  drawCrop(ctx, src, c, OUT);
  let q = 0.86;
  let url = out.toDataURL("image/jpeg", q);
  if (!url.startsWith("data:image/jpeg")) throw new Error("Браузер не смог сжать фото");
  while (url.length > 300_000 && q > 0.45) {
    q -= 0.1;
    url = out.toDataURL("image/jpeg", q);
  }
  return url;
}
