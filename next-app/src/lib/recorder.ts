"use client";

/**
 * 3-second guest videos, recorded in the browser into a small square clip (~200 KB),
 * so 300 guests never upload 300 heavy phone videos.
 */
export const VIDEO_SECONDS = 3;
const SIZE = 360;

export function videoMime(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return null;
  const c = document.createElement("canvas");
  if (typeof (c as HTMLCanvasElement & { captureStream?: unknown }).captureStream !== "function") return null;
  // mp4 first: it plays everywhere (iPhone, Mac Safari, Chrome).
  const list = ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  for (const t of list) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      /* ignore */
    }
  }
  return null;
}

export type Clip = { dataUrl: string; type: "video/mp4" | "video/webm"; poster: string; url: string };

/** Square centre crop of a video element; mirrored for the front camera. */
export function drawSquare(ctx: CanvasRenderingContext2D, v: HTMLVideoElement, size: number, mirror: boolean) {
  const w = v.videoWidth;
  const h = v.videoHeight;
  if (!w || !h) return false;
  const side = Math.min(w, h);
  const sx = (w - side) / 2;
  const sy = (h - side) / 2.6; // a bit above centre: faces
  ctx.save();
  if (mirror) {
    ctx.translate(size, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(v, sx, sy, side, side, 0, 0, size, size);
  ctx.restore();
  return true;
}

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

/**
 * Record `seconds` from a playing <video> (live camera or a chosen file).
 * onProgress gets 0..1. Resolves with an upload-ready data URL and a JPEG poster.
 */
export async function recordClip(source: HTMLVideoElement, opts: { mirror: boolean; seconds?: number; onProgress?: (p: number) => void }): Promise<Clip> {
  const mime = videoMime();
  if (!mime) throw new Error("Этот браузер не умеет записывать видео — сделайте фото");
  const seconds = opts.seconds ?? VIDEO_SECONDS;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не может записать видео");
  drawSquare(ctx, source, SIZE, opts.mirror);

  // poster = first frame, bigger and sharper
  const pc = document.createElement("canvas");
  pc.width = 480;
  pc.height = 480;
  const pctx = pc.getContext("2d");
  if (!pctx) throw new Error("Браузер не может записать видео");
  drawSquare(pctx, source, 480, opts.mirror);
  const poster = pc.toDataURL("image/jpeg", 0.82);

  const stream = (canvas as HTMLCanvasElement & { captureStream: (fps?: number) => MediaStream }).captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 650_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    rec.onstop = () => resolve();
  });

  let raf = 0;
  const t0 = performance.now();
  const loop = () => {
    drawSquare(ctx, source, SIZE, opts.mirror);
    const p = Math.min(1, (performance.now() - t0) / (seconds * 1000));
    opts.onProgress?.(p);
    if (p < 1) raf = requestAnimationFrame(loop);
  };
  rec.start(250);
  raf = requestAnimationFrame(loop);
  await new Promise((r) => setTimeout(r, seconds * 1000 + 80));
  cancelAnimationFrame(raf);
  if (rec.state !== "inactive") rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());

  const type: Clip["type"] = mime.startsWith("video/mp4") ? "video/mp4" : "video/webm";
  const blob = new Blob(chunks, { type });
  if (blob.size < 1000) throw new Error("Видео не записалось — попробуйте ещё раз или сделайте фото");
  if (blob.size > 1_500_000) throw new Error("Видео получилось слишком большим — попробуйте ещё раз");
  const dataUrl = `data:${type};base64,${toBase64(await blob.arrayBuffer())}`;
  return { dataUrl, type, poster, url: URL.createObjectURL(blob) };
}

/** A video file from the phone (native camera app) → our 3-second clip. */
export async function clipFromFile(file: File, onProgress?: (p: number) => void): Promise<Clip> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      v.onloadeddata = () => resolve();
      v.onerror = () => reject(new Error("Не получилось открыть видео — снимите ещё раз или сделайте фото"));
      setTimeout(() => reject(new Error("Видео долго открывается — попробуйте ещё раз")), 15000);
    });
    await v.play();
    const secs = Math.min(VIDEO_SECONDS, Number.isFinite(v.duration) && v.duration > 0.5 ? v.duration : VIDEO_SECONDS);
    // Files from the camera app are already the right way round — no mirror.
    return await recordClip(v, { mirror: false, seconds: secs, onProgress });
  } finally {
    v.pause();
    URL.revokeObjectURL(url);
  }
}
